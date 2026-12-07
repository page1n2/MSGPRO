import { NextResponse } from 'next/server';
import { withAuth } from '@/lib/api/with-auth';
import { MES_SHARED_STATUSES } from '@/lib/mes/constants';

export const GET = withAuth(async () => {
  return NextResponse.json({ success: true, data: MES_SHARED_STATUSES });
});
