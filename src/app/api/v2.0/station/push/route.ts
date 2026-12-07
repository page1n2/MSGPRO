import { createHash } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { stableStringify, toMesTimestamp, type Mes2PushEnvelope } from '@/lib/mes2/contracts'
import { authorizeMes2 } from '@/lib/mes2/auth'
import { getProductionControl } from '@/lib/mes2/production-control'

const verdictSchema = z.enum(['Pass', 'Fail', 'PASS', 'FAIL', 'pass', 'fail'])
  .transform((value): 'Pass' | 'Fail' => value.toLowerCase() === 'pass' ? 'Pass' : 'Fail')

const componentSchema = z.object({
  partNumber: z.string().min(1),
  scanResult: z.string().nullable().optional(),
  lotSn: z.string().nullable().optional(),
  processResult: verdictSchema,
}).passthrough()

const itemSchema = z.object({
  slot: z.union([z.string(), z.number()]).transform(String),
  partNumber: z.string().optional(),
  orderNumber: z.string().optional(),
  scanResult: z.string().nullable().optional(),
  processResult: verdictSchema,
  failReason: z.string().optional(),
  errorCode: z.string().optional(),
  components: z.array(componentSchema).optional(),
}).passthrough()

const requestSchema = z.object({
  station: z.string().min(1),
  stationId: z.string().min(1),
  parameters: z.object({
    line: z.enum(['boxbuild', 'potting_check', 'potting_tray', 'potting', 'potting_outcheck', 'oqc']),
    worker: z.string().min(1),
    timestamp: z.string().min(1),
    action: z.string().optional(),
    batchStatus: z.string().optional(),
    trayId: z.string().optional(),
    scanResult: z.string().optional(),
    processResult: verdictSchema.optional(),
    pottingTime: z.number().int().positive().optional(),
    orderNumber: z.string().optional(),
    model: z.string().min(1).optional(),
    boardType: z.string().min(1).optional(),
    partNumber: z.string().optional(),
    productSymbol: z.string().optional(),
    glueLots: z.array(z.object({ lotNumber: z.string().min(1) })).optional(),
    pottingRounds: z.number().int().positive().optional(),
    waitBetweenRoundsSec: z.array(z.number().int().nonnegative()).optional(),
    productSns: z.array(z.string().min(1)).optional(),
    items: z.array(itemSchema).min(1),
  }).passthrough(),
})

type StationPayload = z.infer<typeof requestSchema>

function payloadModel(payload: StationPayload): string | undefined {
  const p = payload.parameters
  return p.model || p.boardType || p.partNumber || p.items.find((item) => item.partNumber)?.partNumber
}

function pushResponse(
  processStatus: 'G' | 'F' | 'N',
  processMessage: string,
  processData: Record<string, unknown>,
  status = 200
) {
  const body: Mes2PushEnvelope<Record<string, unknown>> = {
    errorCode: status < 400 ? 0 : status,
    message: status < 400 ? 'Processed' : 'Rejected',
    data: {
      isprocess: processStatus === 'G' ? 'Y' : 'N',
      processStatus,
      processMessage,
      processData,
      processed: toMesTimestamp(),
    },
  }
  return NextResponse.json(body, { status })
}

function validateBusinessRules(payload: StationPayload): string | null {
  const p = payload.parameters
  if (p.line === 'boxbuild') {
    if (p.action && !['print_confirm', 'batch_result'].includes(p.action)) return 'Unsupported boxbuild action'
    if (p.action === 'batch_result' && p.batchStatus !== 'PARTIAL_FAIL_BLOCKED') return 'batch_result requires PARTIAL_FAIL_BLOCKED'
    if (!p.orderNumber && p.items.some((item) => !item.orderNumber)) {
      return 'boxbuild requires orderNumber at batch or item level'
    }
  } else if (p.line === 'potting_check') {
    if (!p.orderNumber || !payloadModel(payload)) return 'potting_check requires orderNumber and model'
    if (!p.items.some((item) => item.scanResult)) return 'potting_check requires at least one product serial'
  } else if (p.line !== 'oqc') {
    if (!p.trayId && !p.scanResult) return 'Potting events require trayId or scanResult'
    if (!p.orderNumber || !payloadModel(payload)) return 'Potting events require orderNumber and model'
    if (!p.glueLots?.length) return 'Potting events require glueLots'
  } else {
    if (p.action && !['confirm', 'inspection', 'result', 'batch_result'].includes(p.action)) {
      return 'Unsupported OQC action'
    }
    if (!p.items.some((item) => item.scanResult)) return 'OQC requires at least one product serial'
  }
  if (p.line === 'potting_tray') {
    if (p.action !== 'print_confirm') return 'potting_tray requires action=print_confirm'
    if (!p.pottingRounds || p.waitBetweenRoundsSec?.length !== p.pottingRounds) return 'potting_tray requires valid rounds and wait times'
    if (p.processResult !== 'Pass' || p.items.some((item) => item.processResult !== 'Pass' || !item.components?.length)) {
      return 'potting_tray requires Pass items with components'
    }
  }
  if (p.line === 'potting' && (p.action !== 'confirm' || !p.pottingTime)) return 'potting requires action=confirm and pottingTime'
  if (p.line === 'potting_outcheck' && (!p.productSns?.length || (p.action && p.action !== 'confirm'))) return 'potting_outcheck requires productSns'
  for (const item of p.items) {
    if (item.processResult === 'Pass' && !item.scanResult) return 'Pass items require scanResult'
    if (item.processResult === 'Fail') {
      if (p.line === 'oqc' && !item.scanResult) return 'OQC Fail items require scanResult'
      if (p.line !== 'oqc' && (!item.failReason || !item.errorCode)) return 'Fail items require failReason and errorCode'
    }
  }
  return null
}

function businessKey(payload: StationPayload): string {
  const p = payload.parameters
  const tray = p.trayId || p.scanResult
  if (p.line === 'potting_tray') return `potting-tray:${tray}:print_confirm`
  if (p.line === 'potting') return `potting-round:${tray}:${p.pottingTime}`
  if (p.line === 'potting_outcheck') return `potting-out:${tray}`
  if (p.line === 'potting_check') {
    const serials = p.items.map((item) => item.scanResult || item.slot).sort().join('|')
    return `potting-check:${payload.stationId}:${createHash('sha256').update(serials).digest('hex')}`
  }
  if (p.line === 'oqc') {
    const digest = createHash('sha256').update(stableStringify(payload)).digest('hex')
    return `oqc:${payload.stationId}:${digest}`
  }
  const serials = p.items.map((item) => item.scanResult || `FAIL:${item.slot}:${item.errorCode}`).sort().join('|')
  return p.action === 'batch_result'
    ? `boxbuild-batch:${payload.stationId}:${createHash('sha256').update(serials).digest('hex')}`
    : `boxbuild-print:${createHash('sha256').update(serials).digest('hex')}`
}


function passedBoxbuildItemsByOrder(payload: StationPayload): Map<string, Set<string>> {
  const byOrder = new Map<string, Set<string>>()
  if (payload.parameters.line !== 'boxbuild') return byOrder

  for (const item of payload.parameters.items) {
    if (item.processResult !== 'Pass' || !item.scanResult) continue
    const orderNumber = item.orderNumber || payload.parameters.orderNumber
    if (!orderNumber) continue
    const serials = byOrder.get(orderNumber) ?? new Set<string>()
    serials.add(item.scanResult)
    byOrder.set(orderNumber, serials)
  }
  return byOrder
}

async function applyBoxbuildProgress(payload: StationPayload, tx: Prisma.TransactionClient) {
  const byOrder = passedBoxbuildItemsByOrder(payload)
  if (byOrder.size === 0) return []

  const requestedModel = payloadModel(payload)?.trim().toLowerCase() || ''
  const updates: Array<{ workOrderNumber: string; addedQty: number; completedQty: number; quantity: number }> = []

  for (const [orderNumber, serials] of byOrder.entries()) {
    const candidates = await tx.workOrder.findMany({
      where: {
        OR: [
          { woNumber: orderNumber },
          { salesOrder: { orderNumber } },
        ],
      },
      orderBy: { createdAt: 'desc' },
      take: 25,
      select: {
        id: true,
        woNumber: true,
        quantity: true,
        completedQty: true,
        status: true,
        product: { select: { sku: true } },
      },
    })

    const isOpen = (status: string) => !['completed', 'cancelled', 'closed', 'on_hold'].includes(status.toLowerCase())
    const matchesModel = (sku: string) => {
      const normalizedSku = sku.toLowerCase()
      return !requestedModel
        || requestedModel === normalizedSku
        || requestedModel.startsWith(`${normalizedSku}.`)
        || normalizedSku.startsWith(`${requestedModel}.`)
    }
    const workOrder = candidates.find((item) => isOpen(item.status) && matchesModel(item.product.sku))
      || candidates.find((item) => isOpen(item.status))
      || candidates[0]

    if (!workOrder) continue

    const addedQty = serials.size
    const completedQty = Math.min(workOrder.quantity, workOrder.completedQty + addedQty)
    const nextStatus = completedQty >= workOrder.quantity ? 'COMPLETED' : workOrder.status
    await tx.workOrder.update({
      where: { id: workOrder.id },
      data: {
        completedQty,
        status: nextStatus,
      },
    })
    updates.push({ workOrderNumber: workOrder.woNumber, addedQty, completedQty, quantity: workOrder.quantity })
  }

  return updates
}

async function validateProductionControl(payload: StationPayload): Promise<{
  message: string
  errorCode: string
  details?: Record<string, unknown>
} | null> {
  const parameters = payload.parameters
  const orderNumber = parameters.orderNumber
    || parameters.items.find((item) => item.orderNumber)?.orderNumber
  if (!orderNumber) return null

  const requestedModel = payloadModel(payload)?.trim().toLowerCase() || ''
  const workOrders = await prisma.workOrder.findMany({
    where: {
      OR: [
        { woNumber: orderNumber },
        { salesOrder: { orderNumber } },
      ],
    },
    orderBy: { createdAt: 'desc' },
    take: 25,
    select: {
      id: true,
      woNumber: true,
      status: true,
      salesOrder: { select: { orderNumber: true } },
      product: {
        select: {
          sku: true,
          bomHeaders: {
            where: { status: 'active' },
            orderBy: { effectiveDate: 'desc' },
            take: 1,
            select: {
              id: true,
              bomLines: {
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
                      unit: true,
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  })
  const isOpen = (status: string) => !['completed', 'cancelled', 'closed', 'on_hold'].includes(status.toLowerCase())
  const matchesModel = (sku: string) => {
    const normalizedSku = sku.toLowerCase()
    return !requestedModel
      || requestedModel === normalizedSku
      || requestedModel.startsWith(`${normalizedSku}.`)
      || normalizedSku.startsWith(`${requestedModel}.`)
  }
  const workOrder = workOrders.find((item) => isOpen(item.status) && matchesModel(item.product.sku))
    || workOrders.find((item) => isOpen(item.status))
    || workOrders[0]

  if (!workOrder) {
    return { message: 'Work Order không tồn tại', errorCode: 'WORK_ORDER_NOT_FOUND' }
  }

  if (parameters.line === 'potting_check' || parameters.line === 'potting_tray') {
    const productSerials = [...new Set(
      parameters.items
        .map((item) => item.scanResult?.trim())
        .filter((value): value is string => Boolean(value))
    )]
    const orderReferences = [...new Set(
      [orderNumber, workOrder.woNumber, workOrder.salesOrder?.orderNumber]
        .filter((value): value is string => Boolean(value))
    )]
    const registeredSerials = productSerials.length > 0
      ? await prisma.$queryRaw<Array<{ productSn: string }>>(Prisma.sql`
          SELECT DISTINCT item->>'scanResult' AS "productSn"
          FROM mes2_process_events event
          CROSS JOIN LATERAL jsonb_array_elements(
            event."requestPayload"->'parameters'->'items'
          ) AS item
          WHERE event.line = 'boxbuild'
            AND event."processStatus" = 'G'
            AND item->>'scanResult' IN (${Prisma.join(productSerials)})
            AND (
              item->>'orderNumber' IN (${Prisma.join(orderReferences)})
              OR event."requestPayload"->'parameters'->>'orderNumber' IN (${Prisma.join(orderReferences)})
            )
        `)
      : []
    const registeredSet = new Set(registeredSerials.map((item) => item.productSn))
    const unknownSerials = productSerials.filter((serial) => !registeredSet.has(serial))
    if (unknownSerials.length > 0) {
      return {
        message: 'Product SN không thuộc Work Order đã chọn',
        errorCode: 'PRODUCT_SN_NOT_IN_WORK_ORDER',
        details: {
          workOrder: workOrder.woNumber,
          orderNumber: workOrder.salesOrder?.orderNumber ?? orderNumber,
          unknownSerials,
        },
      }
    }
  }

  const process = parameters.line === 'boxbuild'
    ? 'boxbuild'
    : parameters.line === 'oqc'
      ? 'oqc'
      : 'potting'
  const control = await getProductionControl({
    sku: workOrder.product.sku,
    process,
    // OQC is allowed after production completion; manual OQC locks still apply.
    workOrderStatus: process === 'oqc' ? undefined : workOrder.status,
    bom: workOrder.product.bomHeaders[0] ?? null,
  })
  if (!control.productionAllowed) {
    return {
      message: control.lockReason || 'Sản xuất đã bị khóa trên web',
      errorCode: control.lockCode || 'PRODUCTION_LOCKED',
      details: { productionControl: control },
    }
  }

  if (process === 'boxbuild' && control.requiredLotMaterials.length > 0) {
    const requiredCodes = control.requiredLotMaterials.map((material) => material.materialCode)
    const missingBySlot = parameters.items
      .filter((item) => item.processResult === 'Pass')
      .map((item) => {
        const scannedLots = new Set(
          (item.components ?? [])
            .filter((component) => component.lotSn?.trim())
            .map((component) => component.partNumber)
        )
        return {
          slot: item.slot,
          missingMaterials: requiredCodes.filter((code) => !scannedLots.has(code)),
        }
      })
      .filter((item) => item.missingMaterials.length > 0)

    if (missingBySlot.length > 0) {
      return {
        message: 'Chưa quét đủ LOT nguyên vật liệu bắt buộc',
        errorCode: 'MATERIAL_LOT_REQUIRED',
        details: {
          lotScanRequired: true,
          requiredLotMaterials: control.requiredLotMaterials,
          missingBySlot,
        },
      }
    }
  }

  return null
}

async function loadExpectedRounds(partNumber: string): Promise<number | null> {
  const baseModel = partNumber.split('.')[0]
  const setting = await prisma.systemSetting.findFirst({
    where: { key: { in: [`mes2.recipe.${partNumber}`, `mes2.recipe.${baseModel}`] } },
    orderBy: { key: 'desc' },
    select: { value: true },
  })
  if (!setting) return null
  try {
    const value = JSON.parse(setting.value) as { pottingRounds?: number }
    return value.pottingRounds ?? null
  } catch {
    return null
  }
}

function processOqc(payload: StationPayload): {
  status: 'G'
  message: string
  data: Record<string, unknown>
} {
  const items = payload.parameters.items
  const passed = items.filter((item) => item.processResult === 'Pass').length
  const failed = items.length - passed
  return {
    status: 'G',
    message: 'OQC result recorded',
    data: {
      accepted: items.length,
      passed,
      failed,
      overallResult: failed > 0 ? 'FAIL' : 'PASS',
      serials: items.map((item) => ({
        slot: item.slot,
        productSn: item.scanResult,
        result: item.processResult.toUpperCase(),
        failReason: item.failReason ?? null,
        errorCode: item.errorCode ?? null,
      })),
    },
  }
}

function processPottingCheck(payload: StationPayload): {
  status: 'G'
  message: string
  data: Record<string, unknown>
} {
  const items = payload.parameters.items
  const passed = items.filter((item) => item.processResult === 'Pass').length
  const failed = items.length - passed
  return {
    status: 'G',
    message: 'Potting serial check recorded',
    data: {
      accepted: items.length,
      passed,
      failed,
      overallResult: failed > 0 ? 'FAIL' : 'PASS',
      serials: items.map((item) => ({
        slot: item.slot,
        productSn: item.scanResult,
        result: item.processResult.toUpperCase(),
        failReason: item.failReason ?? null,
        errorCode: item.errorCode ?? null,
      })),
    },
  }
}

async function processPotting(payload: StationPayload): Promise<{
  status: 'G' | 'F'
  message: string
  data: Record<string, unknown>
  httpStatus?: number
}> {
  const p = payload.parameters
  const trayCode = (p.trayId || p.scanResult) as string

  if (p.line === 'potting_tray') {
    const model = payloadModel(payload) as string
    const configuredRounds = await loadExpectedRounds(model)
    if (!configuredRounds) return { status: 'F', message: 'Recipe not found', data: { errorCode: 'RECIPE_NOT_FOUND' }, httpStatus: 409 }
    if (configuredRounds !== p.pottingRounds) return { status: 'F', message: 'pottingRounds does not match recipe', data: { errorCode: 'WRONG_RECIPE' }, httpStatus: 409 }

    const tray = await prisma.mes2Tray.create({
      data: {
        trayId: trayCode,
        stationId: payload.stationId,
        orderNumber: p.orderNumber as string,
        partNumber: model,
        productSymbol: p.productSymbol,
        expectedRounds: configuredRounds,
        waitBetweenRoundsSec: p.waitBetweenRoundsSec as Prisma.InputJsonValue,
        glueLots: p.glueLots as Prisma.InputJsonValue,
        items: {
          create: p.items.map((item) => ({
            slot: item.slot,
            productSn: item.scanResult as string,
            verdict: item.processResult.toUpperCase(),
            components: item.components as Prisma.InputJsonValue,
          })),
        },
      },
      include: { items: true },
    })
    return { status: 'G', message: 'Tray print confirmed', data: { trayCode, itemCount: tray.items.length, expectedRounds: tray.expectedRounds } }
  }

  const tray = await prisma.mes2Tray.findUnique({ where: { trayId: trayCode }, include: { items: true } })
  if (!tray) return { status: 'F', message: 'Tray not found', data: { errorCode: 'TRAY_NOT_FOUND' }, httpStatus: 404 }

  if (p.line === 'potting') {
    const round = p.pottingTime as number
    if (round > tray.expectedRounds) return { status: 'F', message: `Recipe only allows ${tray.expectedRounds} rounds`, data: { errorCode: 'ROUND_OUT_OF_RANGE' }, httpStatus: 409 }
    const previousRound = round === 1 || tray.items.every((item) => item.roundsDone >= round - 1)
    if (!previousRound) return { status: 'F', message: `Potting round ${round - 1} must be completed first`, data: { errorCode: 'INVALID_PROCESS_SEQUENCE' }, httpStatus: 409 }
    const sentSerials = new Set(p.items.map((item) => item.scanResult))
    const missingSerials = tray.items.filter((item) => !sentSerials.has(item.productSn)).map((item) => item.productSn)
    const unexpectedSerials = p.items.filter((item) => !tray.items.some((stored) => stored.productSn === item.scanResult)).map((item) => item.scanResult)
    if (missingSerials.length || unexpectedSerials.length) {
      return {
        status: 'F',
        message: 'Potting round items do not match tray',
        data: { errorCode: 'TRAY_ITEM_MISMATCH', missing: missingSerials, unexpected: unexpectedSerials },
        httpStatus: 409,
      }
    }
    await prisma.$transaction([
      prisma.mes2TrayItem.updateMany({ where: { trayId: tray.id, roundsDone: { lt: round } }, data: { roundsDone: round } }),
      prisma.mes2Tray.update({ where: { id: tray.id }, data: { status: round === tray.expectedRounds ? 'POTTING_COMPLETE' : `ROUND_${round}_COMPLETE` } }),
    ])
    return { status: 'G', message: `Potting round ${round} confirmed`, data: { trayCode, round, expectedRounds: tray.expectedRounds } }
  }

  const sent = new Set(p.productSns)
  const stored = new Set(tray.items.map((item) => item.productSn))
  const missing = [...stored].filter((serial) => !sent.has(serial))
  const unexpected = [...sent].filter((serial) => !stored.has(serial))
  const incomplete = tray.items.filter((item) => item.roundsDone < tray.expectedRounds).map((item) => item.productSn)
  const matched = [...stored].filter((serial) => sent.has(serial) && !incomplete.includes(serial))
  const passed = missing.length === 0 && unexpected.length === 0 && incomplete.length === 0

  if (passed) {
    await prisma.$transaction([
      prisma.mes2Tray.update({ where: { id: tray.id }, data: { status: 'COMPLETED', outAt: new Date() } }),
      prisma.mes2TrayItem.updateMany({ where: { trayId: tray.id }, data: { status: 'OUT', verdict: 'PASS' } }),
    ])
  }
  return {
    status: passed ? 'G' : 'F',
    message: passed ? 'OUTCHECK OK — all tray serials matched' : 'OUTCHECK failed reconciliation',
    data: {
      trayCode,
      matchedCount: matched.length,
      missingCount: missing.length,
      unexpectedCount: unexpected.length,
      incompleteCount: incomplete.length,
      missing,
      unexpected,
      incomplete,
      items: tray.items.map((item) => ({
        slot: item.slot,
        productSn: item.productSn,
        roundsDone: item.roundsDone,
        verdict: incomplete.includes(item.productSn) ? 'FAIL' : item.verdict,
        status: missing.includes(item.productSn) ? 'missing' : incomplete.includes(item.productSn) ? 'incomplete' : 'matched',
      })),
    },
  }
}

export async function POST(request: NextRequest) {
  if (!(await authorizeMes2(request))) return pushResponse('F', 'Unauthorized or disabled', { errorCode: 'UNAUTHORIZED' }, 401)
  const rawPayload = await request.json().catch(() => null)
  // Older Potting clients omit processResult for the serial pre-check because
  // reaching this call already means MES check passed. Normalize that legacy
  // payload to Pass while keeping strict validation for every other line.
  if (
    rawPayload
    && typeof rawPayload === 'object'
    && rawPayload.parameters?.line === 'potting_check'
    && Array.isArray(rawPayload.parameters.items)
  ) {
    rawPayload.parameters.items = rawPayload.parameters.items.map((item: Record<string, unknown>) => ({
      ...item,
      processResult: item.processResult ?? 'Pass',
    }))
  }
  // The deployed Potting desktop client predates the explicit action field and
  // asks the server to allocate a tray code with scanResult=SERVER_GEN.
  if (
    rawPayload
    && typeof rawPayload === 'object'
    && rawPayload.parameters?.line === 'potting_tray'
  ) {
    rawPayload.parameters.action = rawPayload.parameters.action ?? 'print_confirm'
    if (!rawPayload.parameters.trayId && rawPayload.parameters.scanResult === 'SERVER_GEN') {
      const now = new Date()
      const stamp = now.toISOString().replace(/[-:TZ.]/g, '').slice(0, 14)
      const suffix = createHash('sha256')
        .update(`${rawPayload.stationId}:${stamp}:${Math.random()}`)
        .digest('hex')
        .slice(0, 6)
        .toUpperCase()
      rawPayload.parameters.trayId = `TRAY-${stamp}-${suffix}`
    }
  }
  const parsed = requestSchema.safeParse(rawPayload)
  if (!parsed.success) return pushResponse('F', 'Invalid station push payload', { issues: parsed.error.flatten().fieldErrors }, 400)
  const payload = parsed.data
  const validationError = validateBusinessRules(payload)
  if (validationError) return pushResponse('F', validationError, { errorCode: 'INVALID_BUSINESS_PAYLOAD' }, 422)
  const productionControlError = await validateProductionControl(payload)
  if (productionControlError) {
    return pushResponse(
      'F',
      productionControlError.message,
      {
        errorCode: productionControlError.errorCode,
        ...productionControlError.details,
      },
      409
    )
  }

  const key = businessKey(payload)
  const duplicate = await prisma.mes2ProcessEvent.findUnique({ where: { businessKey: key } })
  if (duplicate) {
    const data = (duplicate.responsePayload as Record<string, unknown> | null) ?? { businessKey: key }
    return pushResponse(duplicate.processStatus as 'G' | 'F', 'Already processed', { ...data, duplicate: true })
  }

  const result = payload.parameters.line === 'boxbuild'
    ? {
        status: 'G' as const,
        message: payload.parameters.items.some((item) => item.processResult === 'Fail')
          ? 'Batch result recorded'
          : 'Boxbuild print confirmed',
        data: {
          accepted: payload.parameters.items.filter((item) => item.processResult === 'Pass').length,
          rejected: payload.parameters.items.filter((item) => item.processResult === 'Fail').length,
        },
      }
    : payload.parameters.line === 'oqc'
      ? processOqc(payload)
      : payload.parameters.line === 'potting_check'
        ? processPottingCheck(payload)
        : await processPotting(payload)

  const progressUpdates = result.status === 'G'
    ? await prisma.$transaction(async (tx) => {
        const updates = await applyBoxbuildProgress(payload, tx)
        const responseData = { businessKey: key, line: payload.parameters.line, model: payloadModel(payload), ...result.data, progressUpdates: updates }
        await tx.mes2ProcessEvent.create({
          data: {
            businessKey: key,
            stationId: payload.stationId,
            line: payload.parameters.line,
            action: payload.parameters.action ?? 'print_confirm',
            trayCode: payload.parameters.trayId ?? payload.parameters.scanResult,
            productSn: ['boxbuild', 'oqc'].includes(payload.parameters.line) && payload.parameters.items.length === 1
              ? payload.parameters.items[0].scanResult
              : null,
            processStatus: result.status,
            processMessage: result.message,
            requestPayload: JSON.parse(stableStringify(payload)),
            responsePayload: responseData as Prisma.InputJsonValue,
          },
        })
        return updates
      })
    : []

  const responseData = { businessKey: key, line: payload.parameters.line, model: payloadModel(payload), ...result.data, progressUpdates }
  if (result.status !== 'G') {
    await prisma.mes2ProcessEvent.create({
      data: {
        businessKey: key,
        stationId: payload.stationId,
        line: payload.parameters.line,
        action: payload.parameters.action ?? 'print_confirm',
        trayCode: payload.parameters.trayId ?? payload.parameters.scanResult,
        productSn: ['boxbuild', 'oqc'].includes(payload.parameters.line) && payload.parameters.items.length === 1
          ? payload.parameters.items[0].scanResult
          : null,
        processStatus: result.status,
        processMessage: result.message,
        requestPayload: JSON.parse(stableStringify(payload)),
        responsePayload: responseData as Prisma.InputJsonValue,
      },
    })
  }

  return pushResponse(result.status, result.message, responseData, result.httpStatus ?? 200)
}
