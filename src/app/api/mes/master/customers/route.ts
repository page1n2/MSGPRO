import { NextResponse } from 'next/server';
import { withAuth } from '@/lib/api/with-auth';
import { getMasterCustomers } from '@/lib/mes/master-data-service';

export const GET = withAuth(async () => {
  const data = await getMasterCustomers();
  return NextResponse.json({ success: true, data });
});
