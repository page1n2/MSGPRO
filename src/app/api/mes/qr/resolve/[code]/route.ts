import { NextResponse } from 'next/server';
import { withAuth } from '@/lib/api/with-auth';
import { resolveQR } from '@/lib/qr/qr-management-service';

export const GET = withAuth(async (request, context, session) => {
  const params = await context.params;
  const code = params.code;
  if (!code) {
    return NextResponse.json({ success: false, error: 'QR code is required' }, { status: 400 });
  }

  const { searchParams } = new URL(request.url);
  const scanContext = searchParams.get('scanContext') || 'LOOKUP';
  const actionTaken = searchParams.get('actionTaken') || 'RESOLVE';
  const deviceId = searchParams.get('deviceId') || undefined;
  const deviceType = searchParams.get('deviceType') || undefined;
  const latitude = searchParams.get('latitude');
  const longitude = searchParams.get('longitude');

  const result = await resolveQR({
    barcodeValue: decodeURIComponent(code),
    scanContext,
    actionTaken,
    deviceId,
    deviceType,
    latitude: latitude ? Number(latitude) : undefined,
    longitude: longitude ? Number(longitude) : undefined,
    user: session.user,
  });

  return NextResponse.json({
    success: true,
    data: {
      found: result.found,
      code: decodeURIComponent(code),
      definition: result.definition,
      entity: result.entity,
    },
  });
});
