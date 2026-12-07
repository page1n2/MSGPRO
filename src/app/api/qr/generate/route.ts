import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { qrGenerateSchema } from '@/lib/qr/types';
import { generateAndLinkQR } from '@/lib/qr/qr-management-service';
import { logger } from '@/lib/logger';

export async function POST(request: Request) {
  try {
    const session = await auth();
    const body = await request.json();
    const parsed = qrGenerateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ success: false, error: 'Validation failed', details: parsed.error.issues }, { status: 400 });
    }

    const result = await generateAndLinkQR({
      entityType: parsed.data.entityType,
      entityId: parsed.data.entityId,
      metadata: parsed.data.metadata,
      user: session?.user,
    });

    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    logger.logError(error instanceof Error ? error : new Error(String(error)), { context: '/api/qr/generate' });
    const message = error instanceof Error ? error.message : 'Failed to generate QR';
    const status = message === 'Entity not found' ? 404 : 500;
    return NextResponse.json({ success: false, error: message }, { status });
  }
}
