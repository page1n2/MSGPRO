import { NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { withRoleAuth } from '@/lib/api/with-auth'
import { getDefaultMes2Processes } from '@/lib/mes2/process-catalog'

const employeeSchema = z.object({
  employeeCode: z.string().trim().min(1),
  fullName: z.string().trim().min(1),
  role: z.string().trim().default('operator'),
  department: z.string().trim().default('Production'),
})
const lotSchema = z.object({
  materialCode: z.string().trim().min(1),
  lotNumber: z.string().trim().min(1),
  quantity: z.number().int().positive(),
})
const workOrderSchema = z.object({
  action: z.literal('work-order'),
  woNumber: z.string().trim().min(1),
  boardType: z.string().trim().min(1),
  quantity: z.number().int().positive(),
  firmwareVersion: z.string().trim().min(1),
  orderNumber: z.string().trim().optional(),
})
const employeesSchema = z.object({ action: z.literal('employees'), employees: z.array(employeeSchema).min(1) })
const lotsSchema = z.object({ action: z.literal('lots'), lots: z.array(lotSchema).min(1) })
const processSchema = z.object({ processCode: z.string().min(1), processName: z.string().min(1), parentProcess: z.string().min(1), sequence: z.number().int(), requiredOperators: z.number().int().positive() }).passthrough()
const processesSchema = z.object({
  action: z.literal('processes'),
  boardType: z.string().trim().min(1),
  pottingRounds: z.number().int().min(1).max(10).default(3),
  processes: z.array(processSchema).optional(),
})
const bomSchema = z.object({ action: z.literal('bom'), boardType: z.string().min(1), firmwareVersion: z.string().min(1), materials: z.array(z.object({ materialCode: z.string().min(1), materialName: z.string().min(1), componentRole: z.string().min(1), processCode: z.enum(['boxbuild','potting']), trackLot: z.boolean(), trackSerial: z.boolean(), quantity: z.number().positive() })) })
const initializeSchema = z.discriminatedUnion('action', [processesSchema, bomSchema])

export const GET = withRoleAuth(['admin'], async () => {
  const [employees, workOrders, lots, processSettings] = await Promise.all([
    prisma.employee.findMany({ orderBy: { employeeCode: 'asc' }, select: { id: true, employeeCode: true, firstName: true, lastName: true, department: true, position: true, status: true } }),
    prisma.workOrder.findMany({ where: { status: { notIn: ['completed', 'cancelled'] } }, orderBy: { createdAt: 'desc' }, take: 50, select: { id: true, woNumber: true, quantity: true, status: true, product: { select: { sku: true, name: true } } } }),
    prisma.materialLot.findMany({ orderBy: { createdAt: 'desc' }, take: 100, select: { id: true, lotNumber: true, qtyOnHand: true, status: true, part: { select: { partNumber: true, name: true } } } }),
    prisma.systemSetting.findMany({ where: { key: { startsWith: 'mes2.processes.' } }, select: { key: true, value: true } }),
  ])
  return NextResponse.json({ success: true, employees, workOrders, lots, processModels: processSettings.map((item) => item.key.replace('mes2.processes.', '')) })
})

export const POST = withRoleAuth(['admin'], async (request, _context, session) => {
  const parsed = initializeSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Invalid initialization data', details: parsed.error.flatten() }, { status: 400 })
  const input = parsed.data

  if (input.action === 'employees') {
    const results = []
    for (const item of input.employees) {
      const words = item.fullName.split(/\s+/)
      const firstName = words.pop() || item.fullName
      const lastName = words.join(' ')
      results.push(await prisma.employee.upsert({
        where: { employeeCode: item.employeeCode },
        update: { firstName, lastName, position: item.role, department: item.department, status: 'active' },
        create: { employeeCode: item.employeeCode, firstName, lastName, position: item.role, department: item.department, status: 'active' },
        select: { employeeCode: true, firstName: true, lastName: true, position: true, status: true },
      }))
    }
    return NextResponse.json({ success: true, initialized: results.length, employees: results })
  }

  if (input.action === 'lots') {
    const results = []
    for (const item of input.lots) {
      const part = await prisma.part.findUnique({ where: { partNumber: item.materialCode }, select: { id: true } })
      if (!part) return NextResponse.json({ error: `Material not found: ${item.materialCode}` }, { status: 400 })
      results.push(await prisma.materialLot.upsert({
        where: { lotNumber: item.lotNumber },
        update: { partId: part.id, qtyReceived: item.quantity, qtyOnHand: item.quantity, status: 'AVAILABLE', updatedBy: session.user.id },
        create: { lotNumber: item.lotNumber, partId: part.id, qtyReceived: item.quantity, qtyOnHand: item.quantity, status: 'AVAILABLE', createdBy: session.user.id, updatedBy: session.user.id },
        select: { lotNumber: true, qtyOnHand: true, status: true },
      }))
    }
    return NextResponse.json({ success: true, initialized: results.length, lots: results })
  }

  if (input.action === 'bom') {
    const product = await prisma.product.findUnique({ where: { sku: input.boardType }, select: { id: true } })
    if (!product) return NextResponse.json({ error: `Model not found: ${input.boardType}` }, { status: 400 })
    const bom = await prisma.bomHeader.findUnique({ where: { productId_version: { productId: product.id, version: input.firmwareVersion } }, select: { id: true } })
    if (!bom) return NextResponse.json({ error: `BOM ${input.firmwareVersion} not found` }, { status: 400 })
    const resolved = []
    for (const [index, item] of input.materials.entries()) {
      const part = await prisma.part.upsert({
        where: { partNumber: item.materialCode },
        update: { name: item.materialName, lotControl: item.trackLot, serialControl: item.trackSerial, status: 'active' },
        create: { partNumber: item.materialCode, name: item.materialName, category: 'RAW_MATERIAL', lotControl: item.trackLot, serialControl: item.trackSerial, status: 'active' },
        select: { id: true },
      })
      resolved.push({ item, partId: part.id, lineNumber: index + 1 })
    }
    await prisma.$transaction([
      prisma.bomLine.deleteMany({ where: { bomId: bom.id } }),
      ...resolved.map(({ item, partId, lineNumber }) => prisma.bomLine.create({ data: { bomId: bom.id, lineNumber, partId, quantity: item.quantity, sequence: lineNumber, mesProcess: item.processCode } })),
    ])
    for (const { item, partId } of resolved) {
      await prisma.systemSetting.upsert({
        where: { key: `mes2.material.${partId}` },
        update: { value: JSON.stringify({ componentRole: item.componentRole, processCode: item.processCode, trackLot: item.trackLot, trackSerial: item.trackSerial }), updatedBy: session.user.id },
        create: { key: `mes2.material.${partId}`, value: JSON.stringify({ componentRole: item.componentRole, processCode: item.processCode, trackLot: item.trackLot, trackSerial: item.trackSerial }), updatedBy: session.user.id },
      })
    }
    return NextResponse.json({ success: true, initialized: resolved.length })
  }

  if (input.action === 'processes') {
    const defaults = [
      ...getDefaultMes2Processes('boxbuild'),
      ...getDefaultMes2Processes('potting', input.pottingRounds),
      ...getDefaultMes2Processes('oqc'),
    ]
    const processes = (input.processes?.length ? input.processes : defaults).map((item) => ({
      ...item, status: 'pending', minOperators: item.requiredOperators, maxOperators: item.requiredOperators,
      requiredRoles: ['operator'], process_code: item.processCode, process_name: item.processName,
      parent_process: item.parentProcess, required_operators: item.requiredOperators,
      min_operators: item.requiredOperators, max_operators: item.requiredOperators, required_roles: ['operator'], description: '',
    }))
    await prisma.systemSetting.upsert({
      where: { key: `mes2.processes.${input.boardType}` },
      update: { value: JSON.stringify(processes), updatedBy: session.user.id },
      create: { key: `mes2.processes.${input.boardType}`, value: JSON.stringify(processes), updatedBy: session.user.id },
    })
    return NextResponse.json({ success: true, initialized: processes.length, processes })
  }

  const product = await prisma.product.findUnique({ where: { sku: input.boardType }, select: { id: true } })
  if (!product) return NextResponse.json({ error: `Model not found: ${input.boardType}` }, { status: 400 })
  const bom = await prisma.bomHeader.findUnique({ where: { productId_version: { productId: product.id, version: input.firmwareVersion } }, select: { id: true } })
  if (!bom) return NextResponse.json({ error: `BOM/Firmware ${input.firmwareVersion} not found for ${input.boardType}` }, { status: 400 })
  const workOrder = await prisma.workOrder.upsert({
    where: { woNumber: input.woNumber },
    update: { productId: product.id, quantity: input.quantity, status: 'released', notes: input.orderNumber ? `PO: ${input.orderNumber}` : undefined },
    create: { woNumber: input.woNumber, productId: product.id, quantity: input.quantity, status: 'released', notes: input.orderNumber ? `PO: ${input.orderNumber}` : undefined },
    select: { id: true, woNumber: true, quantity: true, status: true },
  })
  return NextResponse.json({ success: true, initialized: 1, workOrder })
})
