import { NextRequest } from 'next/server';
import { errorResponse, withPermission } from '@/lib/api/with-permission';

async function disabledLegacyAdjustment(_request: NextRequest) {
  return errorResponse(
    'Direct inventory adjustment is disabled. Create an adjustment draft at /api/inventory/adjustments.',
    410,
    { code: 'ADJUSTMENT_WORKFLOW_REQUIRED' }
  );
}

export const POST = withPermission(disabledLegacyAdjustment, { create: 'inventory:adjust' });
