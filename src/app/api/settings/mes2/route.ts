import { NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { withRoleAuth } from '@/lib/api/with-auth'
import { parseJsonObject } from '@/lib/mes2/contracts'

const connectionSchema = z.object({
  action: z.literal('connection'),
  enabled: z.boolean(),
  baseUrl: z.string().url(),
})

const recipeSchema = z.object({
  action: z.literal('recipe'),
  boardType: z.string().min(1),
  trayCapacity: z.number().int().positive(),
  pottingRounds: z.number().int().min(1).max(10),
  waitBetweenRoundsSec: z.array(z.number().int().nonnegative()).min(1),
  glueLotAPart: z.string().min(1),
  glueLotBPart: z.string().min(1),
  mixRatio: z.string().min(1),
  minWaitHours: z.number().nonnegative(),
  minWaitSeconds: z.number().int().nonnegative(),
})

const materialSchema = z.object({
  action: z.literal('material'),
  partId: z.string().min(1),
  componentRole: z.string().min(1),
  processCode: z.enum(['boxbuild', 'potting']),
  pcbaPrefix: z.string().optional(),
  trackLot: z.boolean(),
  trackSerial: z.boolean(),
})

const modelSchema = z.object({
  action: z.literal('model'),
  sku: z.string().trim().min(1).max(100),
  modelCode: z.string().trim().min(2).max(100),
  name: z.string().trim().min(2).max(200),
  description: z.string().trim().max(500).optional(),
  bomVersion: z.string().trim().min(1).max(50),
  effectiveDate: z.string().date(),
})

const productionLockSchema = z.object({
  action: z.literal('production-lock'),
  boardType: z.string().trim().min(1),
  process: z.enum(['boxbuild', 'potting']),
  locked: z.boolean(),
  reason: z.string().trim().max(500).optional(),
})

const updateSchema = z.discriminatedUnion('action', [
  connectionSchema,
  recipeSchema,
  materialSchema,
  modelSchema,
  productionLockSchema,
])

export const GET = withRoleAuth(['admin'], async () => {
  const [connectionSetting, recipeSettings, mappingSettings, productionLockSettings, modelSettings, products, events] = await Promise.all([
    prisma.systemSetting.findUnique({ where: { key: 'mes2.connection' } }),
    prisma.systemSetting.findMany({ where: { key: { startsWith: 'mes2.recipe.' } } }),
    prisma.systemSetting.findMany({ where: { key: { startsWith: 'mes2.material.' } } }),
    prisma.systemSetting.findMany({ where: { key: { startsWith: 'mes2.productionLock.' } } }),
    prisma.systemSetting.findMany({ where: { key: { startsWith: 'mes2.model.' } } }),
    prisma.product.findMany({
      where: { status: 'active' },
      orderBy: { sku: 'asc' },
      select: {
        id: true,
        sku: true,
        name: true,
        description: true,
        bomHeaders: {
          where: { status: 'active' },
          orderBy: { effectiveDate: 'desc' },
          select: {
            id: true,
            version: true,
            effectiveDate: true,
            bomLines: {
              orderBy: { lineNumber: 'asc' },
              select: {
                id: true,
                quantity: true,
                part: {
                  select: {
                    id: true,
                    partNumber: true,
                    name: true,
                    lotControl: true,
                    serialControl: true,
                  },
                },
              },
            },
          },
        },
        workOrders: {
          where: { status: { notIn: ['completed', 'cancelled'] } },
          select: { woNumber: true, status: true, quantity: true },
        },
      },
    }),
    prisma.mes2ProcessEvent.findMany({
      orderBy: { processedAt: 'desc' },
      take: 25,
      select: {
        id: true,
        businessKey: true,
        line: true,
        action: true,
        processStatus: true,
        processedAt: true,
      },
    }),
  ])

  const mappings = Object.fromEntries(mappingSettings.map((setting) => [
    setting.key.replace('mes2.material.', ''),
    parseJsonObject(setting.value),
  ]))
  const recipes = Object.fromEntries(recipeSettings.map((setting) => [
    setting.key.replace('mes2.recipe.', ''),
    parseJsonObject(setting.value),
  ]))
  const productionLocks = Object.fromEntries(productionLockSettings.map((setting) => [
    setting.key.replace('mes2.productionLock.', ''),
    parseJsonObject(setting.value),
  ]))
  const modelMetadata = Object.fromEntries(modelSettings.map((setting) => [
    setting.key.replace('mes2.model.', ''),
    parseJsonObject(setting.value),
  ]))

  return NextResponse.json({
    success: true,
    connection: connectionSetting
      ? parseJsonObject(connectionSetting.value)
      : { enabled: true, baseUrl: process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3006' },
    apiKeyConfigured: Boolean(process.env.MES2_API_KEY),
    products: products.map((product) => ({
      ...product,
      modelCode: String((modelMetadata[product.sku] as { modelCode?: unknown } | undefined)?.modelCode || product.sku),
    })),
    mappings,
    recipes,
    productionLocks,
    events: events.map((event) => ({
      id: event.id,
      entityId: event.businessKey,
      entityName: `${event.line}:${event.action}`,
      metadata: { processStatus: event.processStatus },
      createdAt: event.processedAt,
    })),
  })
})

export const PUT = withRoleAuth(['admin'], async (request, _context, session) => {
  const parsed = updateSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid MES2 settings', details: parsed.error.flatten() }, { status: 400 })
  }

  const input = parsed.data
  if (input.action === 'recipe' && input.waitBetweenRoundsSec.length !== input.pottingRounds) {
    return NextResponse.json(
      { error: 'waitBetweenRoundsSec must contain exactly one value per potting round' },
      { status: 400 }
    )
  }
  if (input.action === 'model') {
    const product = await prisma.product.findUnique({
      where: { sku: input.sku },
    })

    if (!product) {
      return NextResponse.json(
        { error: 'Model không tồn tại. Màn hình này chỉ cho phép cập nhật.' },
        { status: 404 }
      )
    }

    const [activeBom, selectedBom] = await Promise.all([
      prisma.bomHeader.findFirst({
        where: { productId: product.id, status: 'active' },
        orderBy: { effectiveDate: 'desc' },
      }),
      prisma.bomHeader.findUnique({
        where: { productId_version: { productId: product.id, version: input.bomVersion } },
      }),
    ])

    if (!activeBom && !selectedBom) {
      return NextResponse.json(
        { error: 'BOM không tồn tại. Màn hình này chỉ cho phép cập nhật.' },
        { status: 409 }
      )
    }

    const bomToUpdate = selectedBom ?? activeBom!
    await prisma.$transaction([
      prisma.product.update({
        where: { id: product.id },
        data: { name: input.name, description: input.description || null, status: 'active' },
      }),
      prisma.bomHeader.update({
        where: { id: bomToUpdate.id },
        data: {
          version: input.bomVersion,
          effectiveDate: new Date(`${input.effectiveDate}T00:00:00Z`),
          status: 'active',
          expiryDate: null,
        },
      }),
      prisma.bomHeader.updateMany({
        where: { productId: product.id, id: { not: bomToUpdate.id }, status: 'active' },
        data: { status: 'inactive' },
      }),
      prisma.systemSetting.upsert({
        where: { key: `mes2.model.${input.sku}` },
        update: { value: JSON.stringify({ modelCode: input.modelCode }), updatedBy: session.user.id },
        create: { key: `mes2.model.${input.sku}`, value: JSON.stringify({ modelCode: input.modelCode }), updatedBy: session.user.id },
      }),
    ])
  } else if (input.action === 'connection') {
    await prisma.systemSetting.upsert({
      where: { key: 'mes2.connection' },
      update: { value: JSON.stringify({ enabled: input.enabled, baseUrl: input.baseUrl }), updatedBy: session.user.id },
      create: { key: 'mes2.connection', value: JSON.stringify({ enabled: input.enabled, baseUrl: input.baseUrl }), updatedBy: session.user.id },
    })
  } else if (input.action === 'production-lock') {
    await prisma.systemSetting.upsert({
      where: { key: `mes2.productionLock.${input.boardType}.${input.process}` },
      update: {
        value: JSON.stringify({ locked: input.locked, reason: input.reason || '' }),
        updatedBy: session.user.id,
      },
      create: {
        key: `mes2.productionLock.${input.boardType}.${input.process}`,
        value: JSON.stringify({ locked: input.locked, reason: input.reason || '' }),
        updatedBy: session.user.id,
      },
    })
  } else if (input.action === 'recipe') {
    const materialCount = await prisma.part.count({
      where: { partNumber: { in: [input.glueLotAPart, input.glueLotBPart] }, status: 'active' },
    })
    if (materialCount !== 2) {
      return NextResponse.json({ error: 'Glue A/B must reference two active Parts' }, { status: 400 })
    }
    const { action: _, boardType, ...recipe } = input
    await prisma.systemSetting.upsert({
      where: { key: `mes2.recipe.${boardType}` },
      update: { value: JSON.stringify(recipe), updatedBy: session.user.id },
      create: { key: `mes2.recipe.${boardType}`, value: JSON.stringify(recipe), updatedBy: session.user.id },
    })
  } else {
    const part = await prisma.part.update({
      where: { id: input.partId },
      data: { lotControl: input.trackLot, serialControl: input.trackSerial },
      select: { id: true },
    })
    const { action: _, partId: __, ...mapping } = input
    await prisma.systemSetting.upsert({
      where: { key: `mes2.material.${part.id}` },
      update: { value: JSON.stringify(mapping), updatedBy: session.user.id },
      create: { key: `mes2.material.${part.id}`, value: JSON.stringify(mapping), updatedBy: session.user.id },
    })
  }

  return NextResponse.json({ success: true })
})
