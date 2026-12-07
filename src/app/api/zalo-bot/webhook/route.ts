import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  const botUrl = process.env.ZALO_BOT_URL || 'http://zalo-bot:3010';
  const rawBody = await request.text();
  const secretHeader = request.headers.get('x-bot-api-secret-token');

  try {
    const upstream = await fetch(`${botUrl}/api/zalo-bot/webhook`, {
      method: 'POST',
      headers: {
        'content-type': request.headers.get('content-type') || 'application/json',
        ...(secretHeader ? { 'x-bot-api-secret-token': secretHeader } : {}),
      },
      body: rawBody || '{}',
      cache: 'no-store',
    });
    const payload = await upstream.json().catch(() => ({ ok: upstream.ok }));
    return NextResponse.json(payload, { status: upstream.status });
  } catch {
    return NextResponse.json({ error: 'Zalo webhook service unavailable' }, { status: 503 });
  }
}
