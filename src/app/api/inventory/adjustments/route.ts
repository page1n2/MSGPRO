import { NextRequest } from 'next/server';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import {
  type AuthUser,
  errorResponse,
  successResponse,
  validationErrorResponse,
  withPermission,
} from '@/lib/api/with-permission';
import { checkReadEndpointLimit, checkWriteEndpointLimit } from '@/lib/rate-limit';

const createAdjustmentSchema = z.object({
  inventoryId: z.string().min(1),
  adjustmentType: z.enum(['ADD', 'SUBTRACT']),
  quantity: z.number().int().positive(),
  reason: z.string().trim().min(3).max(500),
  notes: z.string().trim().max(2000).optional(),
}).strict();

async function listHandler(request: NextRequest) {
  const rateLimitResult = await checkReadEndpointLimit(request);
  if (rateLimitResult) return rateLimitResult;
  const status = new URL(request.url).searchParams.get('status');
  const documents = await prisma.stockDocument.findMany({
    where: {
      documentType: 'ADJUSTMENT',
      ...(status && status !== 'ALL' ? { status } : {}),
    },
    include: {
      lines: {
        include: {
          part: { select: { partNumber: true, name: true } },
          fromWarehouse: { select: { code: true, name: true } },
          toWarehouse: { select: { code: true, name: true } },
        },
        orderBy: { lineNumber: 'asc' },
      },
      _count: { select: { movements: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
  return successResponse({ documents });
}

async function createHandler(
  request: NextRequest,
  { user }: { params?: Record<string, string>; user: AuthUser }
) {
  const rateLimitResult = await checkWriteEndpointLimit(request);
  if (rateLimitResult) return rateLimitResult;
  const parsed = createAdjustmentSchema.safeParse(await request.json());
  if (!parsed.success) {
    const errors: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join('.') || 'body';
      errors[key] = [...(errors[key] || []), issue.message];
    }
    return validationErrorResponse(errors);
  }

  const { inventoryId, adjustmentType, quantity, reason, notes } = parsed.data;
  const inventory = await prisma.inventory.findUnique({
    where: { id: inventoryId },
    include: { part: { select: { unit: true } }, warehouse: { select: { code: true } } },
  });
  if (!inventory) return errorResponse('Inventory balance was not found.', 404);
  if (adjustmentType === 'SUBTRACT' && inventory.quantity - inventory.reservedQty < quantity) {
    return errorResponse(
      `Insufficient available stock. Available: ${inventory.quantity - inventory.reservedQty}.`,
      409
    );
  }

  const token = randomUUID();
  const timestamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
  const document = await prisma.stockDocument.create({
    data: {
      documentNumber: `ADJ-${timestamp}-${token.slice(0, 8).toUpperCase()}`,
      documentType: 'ADJUSTMENT',
      status: 'DRAFT',
      sourceType: 'INVENTORY_MANUAL_ADJUSTMENT',
      sourceId: inventory.id,
      idempotencyKey: `inventory-adjustment:${token}`,
      notes: notes || reason,
      createdById: user.id,
      lines: {
        create: {
          lineNumber: 1,
          partId: inventory.partId,
          quantity,
          unit: inventory.part.unit,
          lotNumber: inventory.lotNumber,
          fromWarehouseId: adjustmentType === 'SUBTRACT' ? inventory.warehouseId : null,
          toWarehouseId: adjustmentType === 'ADD' ? inventory.warehouseId : null,
          fromLocationCode: adjustmentType === 'SUBTRACT' ? inventory.locationCode : null,
          toLocationCode: adjustmentType === 'ADD' ? inventory.locationCode : null,
          reasonCode: adjustmentType,
          sourceLineId: inventory.id,
          status: 'PENDING',
          metadata: {
            reason,
            adjustmentType,
            inventoryQuantityAtDraft: inventory.quantity,
            reservedQuantityAtDraft: inventory.reservedQty,
            warehouseCode: inventory.warehouse.code,
          },
        },
      },
    },
    include: { lines: true },
  });
  return successResponse({ document }, 201);
}

export const GET = withPermission(listHandler, { read: 'inventory:view' });
export const POST = withPermission(createHandler, { create: 'inventory:adjust' });
