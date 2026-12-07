import { z } from 'zod';
import { errorResponse, successResponse, withManagerOrAdmin } from '@/lib/api/with-permission';
import { checkWriteEndpointLimit } from '@/lib/rate-limit';
import { reversePostedStockDocument, StockPostingError } from '@/lib/inventory/stock-ledger';

const reverseSchema = z.object({ reason: z.string().trim().min(3).max(500) }).strict();

export const POST = withManagerOrAdmin(async (request, { params, user }) => {
  const rateLimitResult = await checkWriteEndpointLimit(request);
  if (rateLimitResult) return rateLimitResult;
  const id = params?.id;
  if (!id) return errorResponse('Adjustment document ID is required.', 400);
  const parsed = reverseSchema.safeParse(await request.json());
  if (!parsed.success) return errorResponse('A reversal reason of at least 3 characters is required.', 400);
  try {
    const document = await reversePostedStockDocument(id, user.id, parsed.data.reason);
    return successResponse({ document });
  } catch (error) {
    if (error instanceof StockPostingError) {
      const status = ['INSUFFICIENT_STOCK', 'SOURCE_NOT_FOUND', 'INVALID_DOCUMENT'].includes(error.code) ? 409 : 400;
      return errorResponse(error.message, status, { code: error.code });
    }
    throw error;
  }
});
