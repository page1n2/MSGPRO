import { timingSafeEqual } from 'crypto'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'

/**
 * MES2_API_KEY is optional for local/internal-network compatibility.
 * Production deployments should always set it and send X-MES2-API-Key.
 */
export async function authorizeMes2(request: NextRequest): Promise<boolean> {
  const connection = await prisma.systemSetting.findUnique({
    where: { key: 'mes2.connection' },
    select: { value: true },
  })
  if (connection) {
    try {
      if (JSON.parse(connection.value).enabled === false) return false
    } catch {
      return false
    }
  }
  if (process.env.MES2_ALLOW_UNAUTHENTICATED === 'true') return true
  const expected = process.env.MES2_API_KEY
  if (!expected) return process.env.NODE_ENV !== 'production'

  const supplied = request.headers.get('x-mes2-api-key') ?? ''
  const expectedBuffer = Buffer.from(expected)
  const suppliedBuffer = Buffer.from(supplied)
  return expectedBuffer.length === suppliedBuffer.length
    && timingSafeEqual(expectedBuffer, suppliedBuffer)
}
