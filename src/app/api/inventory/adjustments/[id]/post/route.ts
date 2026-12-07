import { errorResponse, successResponse, withManagerOrAdmin } from '@/lib/api/with-permission';
import { checkWriteEndpointLimit } from '@/lib/rate-limit';
import { postApprovedStockDocument, StockPostingError } from '@/lib/inventory/stock-ledger';

export const POST = withManagerOrAdmin(async (request, { params, user }) => {
  const rateLimitResult = await checkWriteEndpointLimit(request);
  if (rateLimitResult) return rateLimitResult;
  const id = params?.id;
  if (!id) return errorResponse('Adjustment document ID is required.', 400);
  try {
    const document = await postApprovedStockDocument(id, user.id);
    return successResponse({ document });
  } catch (error) {
    if (error instanceof StockPostingError) {
      const status = error.code === 'INSUFFICIENT_STOCK' || error.code === 'INVALID_DOCUMENT' ? 409 : 400;
      return errorResponse(error.message, status, { code: error.code });
    }
    throw error;
  }
});
