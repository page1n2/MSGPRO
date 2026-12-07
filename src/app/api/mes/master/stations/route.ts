import { NextResponse } from 'next/server';
import { withAuth } from '@/lib/api/with-auth';
import { getMasterStations } from '@/lib/mes/master-data-service';

export const GET = withAuth(async () => {
  const data = await getMasterStations();
  return NextResponse.json({ success: true, data });
});
