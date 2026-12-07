import { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { authorizeMes2 } from '@/lib/mes2/auth'
import { manifestError, manifestResponse } from '@/lib/mes2/contracts'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  if (!(await authorizeMes2(request))) return manifestError('Unauthorized or disabled', 401, 'UNAUTHORIZED')
  const records = await prisma.mes2TrayItem.findMany({
    orderBy: { updatedAt: 'desc' },
    take: 1000,
    select: {
      productSn: true,
      status: true,
      verdict: true,
      roundsDone: true,
      updatedAt: true,
      tray: { select: { trayId: true, orderNumber: true, partNumber: true, expectedRounds: true } },
    },
  })
  const workOrders = await prisma.workOrder.findMany({
    where: { woNumber: { in: [...new Set(records.map((record) => record.tray.orderNumber))] } },
    select: {
      woNumber: true,
      product: {
        select: {
          bomHeaders: {
            where: { status: 'active' },
            orderBy: { effectiveDate: 'desc' },
            take: 1,
            select: { version: true },
          },
        },
      },
    },
  })
  const firmware = Object.fromEntries(workOrders.map((wo) => [wo.woNumber, wo.product.bomHeaders[0]?.version ?? null]))
  return manifestResponse({
    serials: records.map((record) => ({
      serial_number: record.productSn,
      order_number: record.tray.orderNumber,
      board_type: record.tray.partNumber,
      firmware_version: firmware[record.tray.orderNumber],
      tray_id: record.tray.trayId,
      status: record.status.toLowerCase(),
      stage: record.status === 'OUT' ? 'Post-Potting' : 'Potting',
      fct_status: record.verdict === 'PASS' ? 'GOOD' : 'FAIL',
      rounds_done: record.roundsDone,
      rounds_required: record.tray.expectedRounds,
      updated_at: record.updatedAt,
    })),
  })
}
