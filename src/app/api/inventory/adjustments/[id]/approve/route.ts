import { prisma } from '@/lib/prisma';
import { errorResponse, successResponse, withManagerOrAdmin } from '@/lib/api/with-permission';
import { checkWriteEndpointLimit } from '@/lib/rate-limit';

export const POST = withManagerOrAdmin(async (request, { params, user }) => {
  const rateLimitResult = await checkWriteEndpointLimit(request);
  if (rateLimitResult) return rateLimitResult;
  const id = params?.id;
  if (!id) return errorResponse('Adjustment document ID is required.', 400);

  const updated = await prisma.stockDocument.updateMany({
    where: { id, documentType: 'ADJUSTMENT', status: 'DRAFT' },
    data: { status: 'APPROVED', approvedById: user.id },
  });
  if (updated.count !== 1) {
    const current = await prisma.stockDocument.findUnique({ where: { id }, select: { status: true } });
    return errorResponse(
      current ? `Only a DRAFT adjustment can be approved. Current status: ${current.status}.` : 'Adjustment document was not found.',
      current ? 409 : 404
    );
  }
  const document = await prisma.stockDocument.findUnique({ where: { id }, include: { lines: true } });
  return successResponse({ document });
});
