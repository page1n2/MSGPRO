import { NextResponse } from 'next/server'
import { z } from 'zod'
import { withRoleAuth } from '@/lib/api/with-auth'

const schema = z.object({
  path: z.string().refine(
    (path) => path.startsWith('/api/v1.0/manifest/') || path === '/api/v1.0/manifest/orders',
    'Only MES2 Manifest paths can be tested'
  ),
})

export const POST = withRoleAuth(['admin'], async (request) => {
  const parsed = schema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid test request' }, { status: 400 })
  }

  const response = await fetch(new URL(parsed.data.path, request.nextUrl.origin), {
    headers: process.env.MES2_API_KEY
      ? { 'x-mes2-api-key': process.env.MES2_API_KEY }
      : {},
    cache: 'no-store',
  })
  const body = await response.json().catch(() => ({ error: 'Invalid JSON response' }))
  return NextResponse.json({ status: response.status, ok: response.ok, body })
})
