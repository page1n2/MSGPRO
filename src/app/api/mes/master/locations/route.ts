import { NextResponse } from 'next/server';
import { withAuth } from '@/lib/api/with-auth';
import { getMasterLocations } from '@/lib/mes/master-data-service';

export const GET = withAuth(async () => {
  const data = await getMasterLocations();
  return NextResponse.json({ success: true, data });
});
