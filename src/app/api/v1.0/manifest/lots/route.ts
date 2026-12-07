import { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { authorizeMes2 } from '@/lib/mes2/auth'
import { manifestError, manifestResponse } from '@/lib/mes2/contracts'

export const dynamic = 'force-dynamic'

function requestedOrderNumber(request: NextRequest) {
  return (
    request.nextUrl.searchParams.get('po')?.trim() ||
    request.nextUrl.searchParams.get('order_number')?.trim() ||
    request.nextUrl.searchParams.get('orderNumber')?.trim() ||
    request.nextUrl.searchParams.get('wo')?.trim() ||
    request.nextUrl.searchParams.get('workOrder')?.trim() ||
    request.nextUrl.searchParams.get('work_order')?.trim() ||
    null
  )
}

export async function GET(request: NextRequest) {
  if (!(await authorizeMes2(request))) return manifestError('Unauthorized or disabled', 401, 'UNAUTHORIZED')

  const orderNumberParam = requestedOrderNumber(request)
  const workOrder = orderNumberParam
    ? await prisma.workOrder.findFirst({
        where: { woNumber: orderNumberParam },
        select: { woNumber: true },
      })
    : null

  const inventoryLots = await prisma.inventory.findMany({
    where: {
      lotNumber: { not: null },
      quantity: { gt: 0 },
    },
    orderBy: { updatedAt: 'desc' },
    take: 1000,
    select: {
      partId: true,
      lotNumber: true,
      quantity: true,
      updatedAt: true,
      expiryDate: true,
      part: { select: { partNumber: true } },
      warehouse: { select: { code: true, name: true } },
    },
  })

  const lotNumbers = inventoryLots
    .map((item) => item.lotNumber)
    .filter((value): value is string => Boolean(value))

  const materialLots = lotNumbers.length
    ? await prisma.materialLot.findMany({
        where: { lotNumber: { in: lotNumbers } },
        select: {
          lotNumber: true,
          partId: true,
          qtyReceived: true,
          status: true,
          receivedDate: true,
          expiryDate: true,
          purchaseOrder: { select: { poNumber: true } },
        },
      })
    : []
  const materialLotByKey = new Map(materialLots.map((lot) => [`${lot.lotNumber}|${lot.partId}`, lot]))

  return manifestResponse({
    lots: inventoryLots.map((item) => {
      const lotNumber = item.lotNumber || ''
      const materialLot = materialLotByKey.get(`${lotNumber}|${item.partId}`)
      const orderNumber = materialLot?.purchaseOrder?.poNumber ?? workOrder?.woNumber ?? orderNumberParam ?? null

      return {
        lotSn: lotNumber,
        materialCode: item.part.partNumber,
        orderNumber,
        order_number: orderNumber,
        po: orderNumber,
        qtyIssued: materialLot?.qtyReceived ?? item.quantity,
        qtyRemaining: item.quantity,
        status: materialLot?.status ?? 'AVAILABLE',
        receivedDate: materialLot?.receivedDate ?? item.updatedAt,
        expiryDate: item.expiryDate ?? materialLot?.expiryDate ?? null,
        warehouseCode: item.warehouse.code,
        warehouseName: item.warehouse.name,
      }
    }),
  })
}
