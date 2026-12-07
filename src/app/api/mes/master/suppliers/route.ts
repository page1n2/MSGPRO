import { NextResponse } from 'next/server';
import { withAuth } from '@/lib/api/with-auth';
import { getMasterSuppliers } from '@/lib/mes/master-data-service';

export const GET = withAuth(async () => {
  const data = await getMasterSuppliers();
  return NextResponse.json({ success: true, data });
});
