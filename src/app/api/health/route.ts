import { NextResponse } from 'next/server';

// Health must execute at request time, never during static generation.
export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({
    status: 'ok',
    app: 'mrp',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  }, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
}
