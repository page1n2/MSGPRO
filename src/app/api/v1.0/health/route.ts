import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { authorizeMes2 } from '@/lib/mes2/auth'
import { manifestError } from '@/lib/mes2/contracts'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  if (!(await authorizeMes2(request))) return manifestError('Unauthorized or disabled', 401, 'UNAUTHORIZED')
  try {
    await prisma.$queryRaw`SELECT 1`
    const health = {
      status: 'ok',
      service: 'mes2',
      database: 'ok',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
    }
    // Keep the legacy envelope while also exposing flat health fields for
    // workstation clients that read response.status directly.
    return NextResponse.json({
      success: true,
      ok: true,
      online: true,
      code: 200,
      message: 'OK',
      ...health,
      data: health,
    })
  } catch {
    return manifestError('Service unavailable', 503, 'SERVICE_UNAVAILABLE')
  }
}
