import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { statusChangeSchema } from '@/lib/qr/types';
import { isSharedStatus } from '@/lib/status/shared-status';
import { logStatusChange } from '@/lib/qr/qr-management-service';
import { logger } from '@/lib/logger';

export async function POST(request: Request) {
  try {
    const session = await auth();
    const body = await request.json();
    const parsed = statusChangeSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ success: false, error: 'Validation failed', details: parsed.error.issues }, { status: 400 });
    }

    if (!isSharedStatus(parsed.data.fromStatus) || !isSharedStatus(parsed.data.toStatus)) {
      return NextResponse.json(
        { success: false, error: 'Invalid shared status. Use predefined status set.' },
        { status: 400 }
      );
    }

    const audit = await logStatusChange({ ...parsed.data, user: session?.user });
    return NextResponse.json({ success: true, auditId: audit.id });
  } catch (error) {
    logger.logError(error instanceof Error ? error : new Error(String(error)), { context: '/api/status/change' });
    return NextResponse.json({ success: false, error: 'Failed to log status change' }, { status: 500 });
  }
}
