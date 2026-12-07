import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { qrResolveSchema } from '@/lib/qr/types';
import { resolveQR } from '@/lib/qr/qr-management-service';
import { logger } from '@/lib/logger';

export async function POST(request: Request) {
  try {
    const session = await auth();
    const body = await request.json();
    const parsed = qrResolveSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ success: false, error: 'Validation failed', details: parsed.error.issues }, { status: 400 });
    }

    const result = await resolveQR({ ...parsed.data, user: session?.user });
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    logger.logError(error instanceof Error ? error : new Error(String(error)), { context: '/api/qr/resolve' });
    return NextResponse.json({ success: false, error: 'Failed to resolve QR' }, { status: 500 });
  }
}
