import { NextResponse } from 'next/server';
import { z } from 'zod';
import { withAuth } from '@/lib/api/with-auth';
import { generateAndLinkQR } from '@/lib/qr/qr-management-service';
import { isValidMesQrType, resolveEntityTypeForMesQR } from '@/lib/mes/qr-mapping';

const generateMesQrSchema = z.object({
  qrType: z.string().min(1),
  refId: z.string().min(1),
  entityType: z.string().optional(),
  metadata: z.record(z.unknown()).optional(),
});

export const POST = withAuth(async (request, _context, session) => {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = generateMesQrSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: 'Validation failed', details: parsed.error.issues }, { status: 400 });
  }

  if (!isValidMesQrType(parsed.data.qrType)) {
    return NextResponse.json({ success: false, error: `Unsupported qrType: ${parsed.data.qrType}` }, { status: 400 });
  }

  try {
    const entityType = resolveEntityTypeForMesQR(parsed.data.qrType, parsed.data.entityType);
    const result = await generateAndLinkQR({
      entityType,
      entityId: parsed.data.refId,
      metadata: {
        ...parsed.data.metadata,
        mes: {
          qrType: parsed.data.qrType,
          version: 1,
        },
      },
      user: session.user,
    });

    return NextResponse.json({
      success: true,
      data: {
        qrType: parsed.data.qrType,
        code: result.linked.barcodeValue,
        refId: parsed.data.refId,
        entityType,
        version: result.payload.version,
        createdAt: result.linked.createdAt,
        payload: result.payload,
        qrDataUrl: result.qrDataUrl,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to generate MES QR';
    const status = message === 'Entity not found' ? 404 : 400;
    return NextResponse.json({ success: false, error: message }, { status });
  }
});
