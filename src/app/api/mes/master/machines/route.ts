import { NextResponse } from 'next/server';
import { withAuth } from '@/lib/api/with-auth';
import { getMasterMachines } from '@/lib/mes/master-data-service';

export const GET = withAuth(async () => {
  const data = await getMasterMachines();
  return NextResponse.json({ success: true, data });
});
