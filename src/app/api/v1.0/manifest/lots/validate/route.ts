import { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { manifestError, manifestResponse } from '@/lib/mes2/contracts'
import { authorizeMes2 } from '@/lib/mes2/auth'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  if (!(await authorizeMes2(request))) return manifestError('Unauthorized or disabled', 401, 'UNAUTHORIZED')
  const lotSn = request.nextUrl.searchParams.get('lot_sn')?.trim()
  const materialCode = request.nextUrl.searchParams.get('material_code')?.trim()
  const po = request.nextUrl.searchParams.get('po')?.trim()
  if (!lotSn) return manifestError('lot_sn is required', 400, 'MISSING_LOT_SN')

  const inventory = await prisma.inventory.findFirst({
    where: {
      lotNumber: lotSn,
      quantity: { gt: 0 },
      ...(materialCode ? { part: { partNumber: materialCode } } : {}),
    },
    orderBy: { updatedAt: 'desc' },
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

  if (!inventory) {
    return manifestResponse({
      valid: false,
      errorCode: 'LOT_NOT_FOUND',
      message: 'LOT not found in inventory',
      lots: [],
    })
  }

  const materialLot = await prisma.materialLot.findFirst({
    where: { lotNumber: lotSn, partId: inventory.partId },
    select: {
      lotNumber: true,
      qtyReceived: true,
      status: true,
      receivedDate: true,
      expiryDate: true,
      purchaseOrder: { select: { poNumber: true } },
    },
  })

  const orderNumber = materialLot?.purchaseOrder?.poNumber ?? po ?? null
  const status = materialLot?.status ?? 'AVAILABLE'
  const normalized = {
    lotSn: inventory.lotNumber || lotSn,
    materialCode: inventory.part.partNumber,
    orderNumber,
    order_number: orderNumber,
    po: orderNumber,
    status,
    qtyIssued: materialLot?.qtyReceived ?? inventory.quantity,
    qtyRemaining: inventory.quantity,
    receivedDate: materialLot?.receivedDate ?? inventory.updatedAt,
    expiryDate: inventory.expiryDate ?? materialLot?.expiryDate ?? null,
    warehouseCode: inventory.warehouse.code,
    warehouseName: inventory.warehouse.name,
  }

  if (materialCode && inventory.part.partNumber !== materialCode) {
    return manifestResponse({
      valid: false,
      errorCode: 'WRONG_MATERIAL',
      message: `LOT does not belong to material ${materialCode}`,
      lots: [normalized],
    })
  }
  if (po && !po.toUpperCase().startsWith('WO-') && materialLot?.purchaseOrder?.poNumber && materialLot.purchaseOrder.poNumber !== po) {
    return manifestResponse({
      valid: false,
      errorCode: 'WRONG_ORDER',
      message: `LOT does not belong to order ${po}`,
      lots: [normalized],
    })
  }
  if (normalized.expiryDate && normalized.expiryDate < new Date()) {
    return manifestResponse({
      valid: false,
      errorCode: 'LOT_EXPIRED',
      message: 'LOT has expired',
      lots: [normalized],
    })
  }
  if (inventory.quantity <= 0 || !['ACTIVE', 'AVAILABLE', 'RELEASED', 'OK'].includes(status.toUpperCase())) {
    return manifestResponse({
      valid: false,
      errorCode: 'LOT_NOT_AVAILABLE',
      message: 'LOT is not available',
      lots: [normalized],
    })
  }

  return manifestResponse({ valid: true, lot: normalized, lots: [normalized] })
}
