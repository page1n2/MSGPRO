import { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { authorizeMes2 } from '@/lib/mes2/auth'
import { manifestError, manifestResponse } from '@/lib/mes2/contracts'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest, { params }: { params: { sn: string } }) {
  if (!(await authorizeMes2(request))) return manifestError('Unauthorized or disabled', 401, 'UNAUTHORIZED')
  const serialNumber = decodeURIComponent(params.sn).trim()
  if (!serialNumber) return manifestError('Serial number is required', 400, 'MISSING_SERIAL_NUMBER')

  const item = await prisma.mes2TrayItem.findFirst({
    where: { productSn: serialNumber },
    orderBy: { updatedAt: 'desc' },
    include: { tray: true },
  })
  if (!item) {
    return manifestResponse({
      serialNumber,
      serial_number: serialNumber,
      known: false,
      eligible: true,
      reason: 'Serial has no MES2 execution history',
      currentStage: null,
      current_stage: null,
    })
  }

  const completed = item.status === 'OUT' || item.tray.status === 'COMPLETED'
  const failed = item.verdict === 'FAIL'
  return manifestResponse({
    serialNumber,
    serial_number: serialNumber,
    known: true,
    eligible: !completed && !failed,
    reason: completed
      ? 'Serial has completed production'
      : failed
        ? 'Serial has a failed verdict'
        : 'Serial is eligible for the next production step',
    currentStage: item.status,
    current_stage: item.status,
    trayId: item.tray.trayId,
    tray_id: item.tray.trayId,
    orderNumber: item.tray.orderNumber,
    order_number: item.tray.orderNumber,
    roundsDone: item.roundsDone,
    rounds_done: item.roundsDone,
    roundsRequired: item.tray.expectedRounds,
    rounds_required: item.tray.expectedRounds,
  })
}
