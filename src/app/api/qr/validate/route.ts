import { NextResponse } from 'next/server';
import { qrValidateSchema } from '@/lib/qr/types';
import { isValidQREntityType } from '@/lib/qr/qr-management-service';

export async function POST(request: Request) {
  const body = await request.json();
  const parsed = qrValidateSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json({ success: false, error: 'Validation failed', details: parsed.error.issues }, { status: 400 });
  }

  const valid = isValidQREntityType(parsed.data.entityType);
  return NextResponse.json({
    success: true,
    valid,
    entityType: parsed.data.entityType,
    normalizedType: parsed.data.entityType.toUpperCase(),
  });
}
