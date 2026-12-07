import { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { manifestError, manifestResponse } from '@/lib/mes2/contracts'
import { decodeMaterialMappings, toManifestMaterial } from '@/lib/mes2/manifest'
import { authorizeMes2 } from '@/lib/mes2/auth'

export const dynamic = 'force-dynamic'

function parseModelCode(value?: string | null) {
  if (!value) return ''
  try {
    const parsed = JSON.parse(value) as { modelCode?: unknown }
    return String(parsed.modelCode || '').trim()
  } catch {
    return ''
  }
}

export async function GET(request: NextRequest) {
  if (!(await authorizeMes2(request))) return manifestError('Unauthorized or disabled', 401, 'UNAUTHORIZED')
  const po = request.nextUrl.searchParams.get('po')?.trim()
  const boardType = request.nextUrl.searchParams.get('board_type')?.trim()
  const firmware = request.nextUrl.searchParams.get('firmware')?.trim()
  if (!po || !boardType || !firmware) {
    return manifestError(
      'po, board_type and firmware are required',
      400,
      'MISSING_QUERY_PARAMETERS'
    )
  }

  const workOrders = await prisma.workOrder.findMany({
    where: {
      status: { notIn: ['cancelled', 'completed', 'CANCELLED', 'COMPLETED', 'closed', 'CLOSED'] },
      OR: [
        { id: po },
        { woNumber: po },
        { salesOrder: { orderNumber: po } },
      ],
    },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      woNumber: true,
      quantity: true,
      salesOrder: { select: { orderNumber: true } },
      product: {
        select: {
          sku: true,
          name: true,
          bomHeaders: {
            where: { status: 'active' },
            orderBy: { effectiveDate: 'desc' },
            take: 1,
            select: {
              id: true,
              version: true,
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
                      unit: true,
                    },
                  },
                },
              },
            },
          },
        },
      },
      allocations: {
        select: {
          requiredQty: true,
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
  })

  if (!workOrders.length) {
    return manifestError('Work order not found', 404, 'WORK_ORDER_NOT_FOUND')
  }

  const modelSettings = await prisma.systemSetting.findMany({
    where: { key: { in: workOrders.map((item) => `mes2.model.${item.product.sku}`) } },
    select: { key: true, value: true },
  })
  const modelBySku = new Map(
    modelSettings.map((setting) => [
      setting.key.replace('mes2.model.', ''),
      parseModelCode(setting.value),
    ])
  )

  const exactWorkOrder = workOrders.find((item) => item.id === po || item.woNumber === po)
  const modelWorkOrder = workOrders.find((item) => {
    const model = modelBySku.get(item.product.sku) || item.product.sku
    return model.toLowerCase() === boardType.toLowerCase() || item.product.sku.toLowerCase() === boardType.toLowerCase()
  })
  // The workstation collapses duplicate PO rows by keeping the last row from
  // the newest-first order list. Keep the same deterministic fallback here.
  const workOrder = exactWorkOrder || modelWorkOrder || workOrders[workOrders.length - 1]
  const resolvedBoardType = modelBySku.get(workOrder.product.sku) || workOrder.product.sku
  const orderNumber = workOrder.salesOrder?.orderNumber || po

  const bom = workOrder.product.bomHeaders[0]
  if (bom && bom.version !== firmware) {
    return manifestError('Firmware/BOM version does not match', 409, 'WRONG_FIRMWARE')
  }

  const mappingSettings = await prisma.systemSetting.findMany({
    where: { key: { startsWith: 'mes2.material.' } },
    select: { key: true, value: true },
  })
  const mappings = decodeMaterialMappings(mappingSettings)
  const bomProcesses = bom
    ? await prisma.$queryRaw<Array<{ id: string; mesProcess: string }>>`
        SELECT id, "mesProcess" FROM bom_lines WHERE "bomId" = ${bom.id}
      `
    : []
  const processByLine = new Map(bomProcesses.map((row) => [row.id, row.mesProcess]))
  const materials = bom?.bomLines.length
    ? bom.bomLines.map((line) =>
        toManifestMaterial(line.part, line.quantity, processByLine.get(line.id) || 'both', mappings[line.part.id])
      )
    : workOrder.allocations.map((item) =>
        toManifestMaterial(
          item.part,
          workOrder.quantity ? item.requiredQty / workOrder.quantity : item.requiredQty,
          null,
          mappings[item.part.id]
        )
      )

  return manifestResponse({
    po: orderNumber,
    orderNumber,
    order_number: orderNumber,
    workOrder: workOrder.woNumber,
    work_order: workOrder.woNumber,
    sku: workOrder.product.sku,
    productName: workOrder.product.name,
    product_name: workOrder.product.name,
    boardType: resolvedBoardType,
    board_type: resolvedBoardType,
    requestedBoardType: boardType,
    requested_board_type: boardType,
    firmwareVersion: bom?.version || firmware,
    firmware_version: bom?.version || firmware,
    materials,
  })
}
