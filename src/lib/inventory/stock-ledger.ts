import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';

export type StockDocumentType =
  | 'OPENING'
  | 'RECEIPT'
  | 'ISSUE'
  | 'TRANSFER'
  | 'ADJUSTMENT'
  | 'PRODUCTION_RECEIPT'
  | 'SHIPMENT'
  | 'RETURN'
  | 'SCRAP'
  | 'REVERSAL';

export interface StockPostingLineInput {
  lineNumber: number;
  partId: string;
  quantity: number;
  unit: string;
  lotNumber?: string | null;
  serialNumber?: string | null;
  fromWarehouseId?: string | null;
  toWarehouseId?: string | null;
  fromLocationCode?: string | null;
  toLocationCode?: string | null;
  reasonCode?: string | null;
  sourceLineId?: string | null;
  metadata?: Prisma.InputJsonValue;
}

export interface StockPostingInput {
  documentNumber: string;
  documentType: StockDocumentType;
  idempotencyKey: string;
  createdById: string;
  documentDate?: Date;
  sourceType?: string | null;
  sourceId?: string | null;
  referenceNumber?: string | null;
  notes?: string | null;
  lines: StockPostingLineInput[];
}

export class StockPostingError extends Error {
  constructor(
    message: string,
    public readonly code:
      | 'INVALID_DOCUMENT'
      | 'INVALID_LINE'
      | 'INSUFFICIENT_STOCK'
      | 'SOURCE_NOT_FOUND'
      | 'LOCATION_MISMATCH'
      | 'CONCURRENT_UPDATE'
  ) {
    super(message);
    this.name = 'StockPostingError';
  }
}

const postedDocumentInclude = {
  lines: { orderBy: { lineNumber: 'asc' as const } },
  movements: { orderBy: { sequence: 'asc' as const } },
};

export function validateStockPostingInput(input: StockPostingInput): void {
  if (!input.documentNumber.trim() || !input.idempotencyKey.trim() || !input.createdById.trim()) {
    throw new StockPostingError(
      'Document number, idempotency key, and creator are required.',
      'INVALID_DOCUMENT'
    );
  }
  if (input.lines.length === 0) {
    throw new StockPostingError('At least one stock line is required.', 'INVALID_DOCUMENT');
  }

  const lineNumbers = new Set<number>();
  for (const line of input.lines) {
    if (!Number.isInteger(line.lineNumber) || line.lineNumber < 1 || lineNumbers.has(line.lineNumber)) {
      throw new StockPostingError('Line numbers must be unique positive integers.', 'INVALID_LINE');
    }
    lineNumbers.add(line.lineNumber);

    if (!line.partId.trim() || !line.unit.trim()) {
      throw new StockPostingError(`Line ${line.lineNumber} is missing part or unit.`, 'INVALID_LINE');
    }
    // Current Inventory balances are integer quantities. Decimal document
    // quantities will be enabled with unit conversion in Phase 10.
    if (!Number.isSafeInteger(line.quantity) || line.quantity <= 0) {
      throw new StockPostingError(
        `Line ${line.lineNumber} quantity must be a positive safe integer.`,
        'INVALID_LINE'
      );
    }
    if (!line.fromWarehouseId && !line.toWarehouseId) {
      throw new StockPostingError(
        `Line ${line.lineNumber} must have a source or destination warehouse.`,
        'INVALID_LINE'
      );
    }
    if (line.fromWarehouseId && line.toWarehouseId && line.fromWarehouseId === line.toWarehouseId) {
      const fromLocation = line.fromLocationCode?.trim() || null;
      const toLocation = line.toLocationCode?.trim() || null;
      if (fromLocation === toLocation) {
        throw new StockPostingError(
          `Line ${line.lineNumber} does not change warehouse or location.`,
          'INVALID_LINE'
        );
      }
    }
  }
}

function inventoryKey(line: StockPostingLineInput, side: 'from' | 'to') {
  const warehouseId = side === 'from' ? line.fromWarehouseId : line.toWarehouseId;
  const locationCode = side === 'from' ? line.fromLocationCode : line.toLocationCode;
  return {
    partId: line.partId,
    warehouseId: warehouseId!,
    lotNumber: line.lotNumber?.trim() || null,
    ...(locationCode?.trim() ? { locationCode: locationCode.trim() } : {}),
  };
}

async function postInTransaction(input: StockPostingInput) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.stockDocument.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
      include: postedDocumentInclude,
    });
    if (existing) return existing;

    const document = await tx.stockDocument.create({
      data: {
        documentNumber: input.documentNumber.trim(),
        documentType: input.documentType,
        status: 'DRAFT',
        sourceType: input.sourceType?.trim() || null,
        sourceId: input.sourceId?.trim() || null,
        referenceNumber: input.referenceNumber?.trim() || null,
        documentDate: input.documentDate || new Date(),
        idempotencyKey: input.idempotencyKey.trim(),
        notes: input.notes?.trim() || null,
        createdById: input.createdById,
        lines: {
          create: input.lines.map((line) => ({
            lineNumber: line.lineNumber,
            partId: line.partId,
            quantity: new Prisma.Decimal(line.quantity),
            unit: line.unit.trim(),
            lotNumber: line.lotNumber?.trim() || null,
            serialNumber: line.serialNumber?.trim() || null,
            fromWarehouseId: line.fromWarehouseId || null,
            toWarehouseId: line.toWarehouseId || null,
            fromLocationCode: line.fromLocationCode?.trim() || null,
            toLocationCode: line.toLocationCode?.trim() || null,
            reasonCode: line.reasonCode?.trim() || null,
            sourceLineId: line.sourceLineId?.trim() || null,
            status: 'PENDING',
            metadata: line.metadata,
          })),
        },
      },
      include: { lines: { orderBy: { lineNumber: 'asc' } } },
    });

    let sequence = 1;
    for (const createdLine of document.lines) {
      const line = input.lines.find((candidate) => candidate.lineNumber === createdLine.lineNumber)!;
      const quantity = line.quantity;

      if (line.fromWarehouseId) {
        const source = await tx.inventory.findFirst({ where: inventoryKey(line, 'from') });
        if (!source) {
          throw new StockPostingError(
            `No source inventory exists for line ${line.lineNumber}.`,
            'SOURCE_NOT_FOUND'
          );
        }
        if (line.fromLocationCode && source.locationCode !== line.fromLocationCode.trim()) {
          throw new StockPostingError(
            `Source location does not match line ${line.lineNumber}.`,
            'LOCATION_MISMATCH'
          );
        }
        const available = source.quantity - source.reservedQty;
        if (available < quantity) {
          throw new StockPostingError(
            `Insufficient available stock on line ${line.lineNumber}. Available: ${available}, requested: ${quantity}.`,
            'INSUFFICIENT_STOCK'
          );
        }

        const sourceAfter = source.quantity - quantity;
        await tx.inventory.update({
          where: { id: source.id },
          data: { quantity: sourceAfter },
        });
        await tx.stockMovement.create({
          data: {
            documentId: document.id,
            documentLineId: createdLine.id,
            sequence,
            movementType: 'OUT',
            partId: line.partId,
            quantity: new Prisma.Decimal(-quantity),
            unit: line.unit,
            lotNumber: line.lotNumber?.trim() || null,
            serialNumber: line.serialNumber?.trim() || null,
            fromWarehouseId: line.fromWarehouseId,
            fromLocationCode: source.locationCode,
            balanceBefore: new Prisma.Decimal(source.quantity),
            balanceAfter: new Prisma.Decimal(sourceAfter),
            idempotencyKey: `${input.idempotencyKey}:L${line.lineNumber}:OUT`,
            createdById: input.createdById,
            metadata: line.metadata,
          },
        });
        sequence += 1;
      }

      if (line.toWarehouseId) {
        const destination = await tx.inventory.findFirst({ where: inventoryKey(line, 'to') });
        if (destination && line.toLocationCode && destination.locationCode !== line.toLocationCode.trim()) {
          throw new StockPostingError(
            `Destination location does not match line ${line.lineNumber}.`,
            'LOCATION_MISMATCH'
          );
        }

        const destinationBefore = destination?.quantity ?? 0;
        const destinationAfter = destinationBefore + quantity;
        if (destination) {
          await tx.inventory.update({
            where: { id: destination.id },
            data: { quantity: destinationAfter },
          });
        } else {
          await tx.inventory.create({
            data: {
              partId: line.partId,
              warehouseId: line.toWarehouseId,
              quantity,
              reservedQty: 0,
              lotNumber: line.lotNumber?.trim() || null,
              locationCode: line.toLocationCode?.trim() || null,
            },
          });
        }
        await tx.stockMovement.create({
          data: {
            documentId: document.id,
            documentLineId: createdLine.id,
            sequence,
            movementType: 'IN',
            partId: line.partId,
            quantity: new Prisma.Decimal(quantity),
            unit: line.unit,
            lotNumber: line.lotNumber?.trim() || null,
            serialNumber: line.serialNumber?.trim() || null,
            toWarehouseId: line.toWarehouseId,
            toLocationCode: destination?.locationCode || line.toLocationCode?.trim() || null,
            balanceBefore: new Prisma.Decimal(destinationBefore),
            balanceAfter: new Prisma.Decimal(destinationAfter),
            idempotencyKey: `${input.idempotencyKey}:L${line.lineNumber}:IN`,
            createdById: input.createdById,
            metadata: line.metadata,
          },
        });
        sequence += 1;
      }

      await tx.stockDocumentLine.update({
        where: { id: createdLine.id },
        data: { status: 'POSTED' },
      });
    }

    return tx.stockDocument.update({
      where: { id: document.id },
      data: {
        status: 'POSTED',
        postedAt: new Date(),
        postedById: input.createdById,
      },
      include: postedDocumentInclude,
    });
  }, {
    isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    maxWait: 5_000,
    timeout: 30_000,
  });
}

export async function postStockDocument(input: StockPostingInput) {
  validateStockPostingInput(input);

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      return await postInTransaction(input);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const existing = await prisma.stockDocument.findUnique({
          where: { idempotencyKey: input.idempotencyKey },
          include: postedDocumentInclude,
        });
        if (existing) return existing;
      }
      const isRetryable = error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034';
      if (!isRetryable || attempt === 3) {
        if (isRetryable) {
          throw new StockPostingError(
            'Stock changed concurrently. Retry the operation.',
            'CONCURRENT_UPDATE'
          );
        }
        throw error;
      }
    }
  }

  throw new StockPostingError('Stock posting failed after retries.', 'CONCURRENT_UPDATE');
}

async function postApprovedInTransaction(documentId: string, postedById: string) {
  return prisma.$transaction(async (tx) => {
    const document = await tx.stockDocument.findUnique({
      where: { id: documentId },
      include: {
        lines: { orderBy: { lineNumber: 'asc' } },
        movements: { orderBy: { sequence: 'asc' } },
      },
    });
    if (!document) {
      throw new StockPostingError('Stock document was not found.', 'INVALID_DOCUMENT');
    }
    if (document.status === 'POSTED') return document;
    if (document.status !== 'APPROVED') {
      throw new StockPostingError('Only an approved stock document can be posted.', 'INVALID_DOCUMENT');
    }
    if (document.movements.length > 0) {
      throw new StockPostingError('Unposted document already contains movements.', 'INVALID_DOCUMENT');
    }

    let sequence = 1;
    for (const line of document.lines) {
      const quantity = Number(line.quantity);
      const postingLine: StockPostingLineInput = {
        lineNumber: line.lineNumber,
        partId: line.partId,
        quantity,
        unit: line.unit,
        lotNumber: line.lotNumber,
        serialNumber: line.serialNumber,
        fromWarehouseId: line.fromWarehouseId,
        toWarehouseId: line.toWarehouseId,
        fromLocationCode: line.fromLocationCode,
        toLocationCode: line.toLocationCode,
        reasonCode: line.reasonCode,
        sourceLineId: line.sourceLineId,
        metadata: line.metadata === null ? undefined : line.metadata as Prisma.InputJsonValue,
      };
      validateStockPostingInput({
        documentNumber: document.documentNumber,
        documentType: document.documentType as StockDocumentType,
        idempotencyKey: document.idempotencyKey || document.id,
        createdById: document.createdById,
        lines: [postingLine],
      });

      if (postingLine.fromWarehouseId) {
        const source = await tx.inventory.findFirst({ where: inventoryKey(postingLine, 'from') });
        if (!source) {
          throw new StockPostingError(
            `No source inventory exists for line ${line.lineNumber}.`,
            'SOURCE_NOT_FOUND'
          );
        }
        const available = source.quantity - source.reservedQty;
        if (available < quantity) {
          throw new StockPostingError(
            `Insufficient available stock on line ${line.lineNumber}. Available: ${available}, requested: ${quantity}.`,
            'INSUFFICIENT_STOCK'
          );
        }
        const sourceAfter = source.quantity - quantity;
        await tx.inventory.update({ where: { id: source.id }, data: { quantity: sourceAfter } });
        await tx.stockMovement.create({
          data: {
            documentId: document.id,
            documentLineId: line.id,
            sequence,
            movementType: 'OUT',
            partId: line.partId,
            quantity: new Prisma.Decimal(-quantity),
            unit: line.unit,
            lotNumber: line.lotNumber,
            serialNumber: line.serialNumber,
            fromWarehouseId: line.fromWarehouseId,
            fromLocationCode: source.locationCode,
            balanceBefore: new Prisma.Decimal(source.quantity),
            balanceAfter: new Prisma.Decimal(sourceAfter),
            idempotencyKey: `${document.idempotencyKey || document.id}:L${line.lineNumber}:OUT`,
            createdById: postedById,
            metadata: postingLine.metadata,
          },
        });
        sequence += 1;
      }

      if (postingLine.toWarehouseId) {
        const destination = await tx.inventory.findFirst({ where: inventoryKey(postingLine, 'to') });
        const destinationBefore = destination?.quantity ?? 0;
        const destinationAfter = destinationBefore + quantity;
        if (destination) {
          await tx.inventory.update({ where: { id: destination.id }, data: { quantity: destinationAfter } });
        } else {
          await tx.inventory.create({
            data: {
              partId: line.partId,
              warehouseId: postingLine.toWarehouseId,
              quantity,
              reservedQty: 0,
              lotNumber: line.lotNumber,
              locationCode: line.toLocationCode,
            },
          });
        }
        await tx.stockMovement.create({
          data: {
            documentId: document.id,
            documentLineId: line.id,
            sequence,
            movementType: 'IN',
            partId: line.partId,
            quantity: new Prisma.Decimal(quantity),
            unit: line.unit,
            lotNumber: line.lotNumber,
            serialNumber: line.serialNumber,
            toWarehouseId: line.toWarehouseId,
            toLocationCode: destination?.locationCode || line.toLocationCode,
            balanceBefore: new Prisma.Decimal(destinationBefore),
            balanceAfter: new Prisma.Decimal(destinationAfter),
            idempotencyKey: `${document.idempotencyKey || document.id}:L${line.lineNumber}:IN`,
            createdById: postedById,
            metadata: postingLine.metadata,
          },
        });
        sequence += 1;
      }

      await tx.stockDocumentLine.update({ where: { id: line.id }, data: { status: 'POSTED' } });
    }

    return tx.stockDocument.update({
      where: { id: document.id },
      data: { status: 'POSTED', postedAt: new Date(), postedById },
      include: postedDocumentInclude,
    });
  }, {
    isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    maxWait: 5_000,
    timeout: 30_000,
  });
}

export async function postApprovedStockDocument(documentId: string, postedById: string) {
  if (!documentId.trim() || !postedById.trim()) {
    throw new StockPostingError('Document and posting user are required.', 'INVALID_DOCUMENT');
  }
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      return await postApprovedInTransaction(documentId, postedById);
    } catch (error) {
      const isRetryable = error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034';
      if (!isRetryable || attempt === 3) {
        if (isRetryable) {
          throw new StockPostingError('Stock changed concurrently. Retry the operation.', 'CONCURRENT_UPDATE');
        }
        throw error;
      }
    }
  }
  throw new StockPostingError('Stock posting failed after retries.', 'CONCURRENT_UPDATE');
}

async function reverseInTransaction(documentId: string, reversedById: string, reason: string) {
  return prisma.$transaction(async (tx) => {
    const original = await tx.stockDocument.findUnique({
      where: { id: documentId },
      include: {
        reversal: { include: postedDocumentInclude },
        movements: { orderBy: { sequence: 'asc' } },
      },
    });
    if (!original) {
      throw new StockPostingError('Posted stock document was not found.', 'INVALID_DOCUMENT');
    }
    if (original.reversal) return original.reversal;
    if (original.status !== 'POSTED') {
      throw new StockPostingError('Only a POSTED document can be reversed.', 'INVALID_DOCUMENT');
    }
    if (original.movements.length === 0) {
      throw new StockPostingError('Posted document has no stock movements to reverse.', 'INVALID_DOCUMENT');
    }

    const reversal = await tx.stockDocument.create({
      data: {
        documentNumber: `REV-${original.documentNumber}`,
        documentType: 'REVERSAL',
        status: 'DRAFT',
        sourceType: 'STOCK_DOCUMENT_REVERSAL',
        sourceId: original.id,
        referenceNumber: original.documentNumber,
        idempotencyKey: `reversal:${original.id}`,
        reversalOfId: original.id,
        notes: reason,
        createdById: reversedById,
        approvedById: reversedById,
      },
    });

    let sequence = 1;
    for (const originalMovement of original.movements) {
      const originalQuantity = Number(originalMovement.quantity);
      const quantity = Math.abs(originalQuantity);
      const reversesInbound = originalQuantity > 0 && Boolean(originalMovement.toWarehouseId);
      const reversesOutbound = originalQuantity < 0 && Boolean(originalMovement.fromWarehouseId);
      if (!Number.isSafeInteger(quantity) || quantity <= 0 || (!reversesInbound && !reversesOutbound)) {
        throw new StockPostingError(
          `Movement ${originalMovement.id} cannot be reversed safely.`,
          'INVALID_DOCUMENT'
        );
      }

      const line = await tx.stockDocumentLine.create({
        data: {
          documentId: reversal.id,
          lineNumber: sequence,
          partId: originalMovement.partId,
          quantity: new Prisma.Decimal(quantity),
          unit: originalMovement.unit,
          lotNumber: originalMovement.lotNumber,
          serialNumber: originalMovement.serialNumber,
          fromWarehouseId: reversesInbound ? originalMovement.toWarehouseId : null,
          toWarehouseId: reversesOutbound ? originalMovement.fromWarehouseId : null,
          fromLocationCode: reversesInbound ? originalMovement.toLocationCode : null,
          toLocationCode: reversesOutbound ? originalMovement.fromLocationCode : null,
          reasonCode: 'REVERSAL',
          sourceLineId: originalMovement.id,
          status: 'POSTED',
          metadata: {
            originalDocumentId: original.id,
            originalMovementId: originalMovement.id,
            reason,
          },
        },
      });

      if (reversesInbound) {
        const source = await tx.inventory.findFirst({
          where: {
            partId: originalMovement.partId,
            warehouseId: originalMovement.toWarehouseId!,
            lotNumber: originalMovement.lotNumber,
            ...(originalMovement.toLocationCode ? { locationCode: originalMovement.toLocationCode } : {}),
          },
        });
        if (!source) {
          throw new StockPostingError(
            `No stock remains to reverse movement ${originalMovement.id}.`,
            'SOURCE_NOT_FOUND'
          );
        }
        const available = source.quantity - source.reservedQty;
        if (available < quantity) {
          throw new StockPostingError(
            `Insufficient available stock to reverse ${original.documentNumber}. Available: ${available}, required: ${quantity}.`,
            'INSUFFICIENT_STOCK'
          );
        }
        const balanceAfter = source.quantity - quantity;
        await tx.inventory.update({ where: { id: source.id }, data: { quantity: balanceAfter } });
        await tx.stockMovement.create({
          data: {
            documentId: reversal.id,
            documentLineId: line.id,
            sequence,
            movementType: 'REVERSAL_OUT',
            partId: originalMovement.partId,
            quantity: new Prisma.Decimal(-quantity),
            unit: originalMovement.unit,
            lotNumber: originalMovement.lotNumber,
            serialNumber: originalMovement.serialNumber,
            fromWarehouseId: originalMovement.toWarehouseId,
            fromLocationCode: source.locationCode,
            balanceBefore: new Prisma.Decimal(source.quantity),
            balanceAfter: new Prisma.Decimal(balanceAfter),
            idempotencyKey: `reversal:${original.id}:M${sequence}:OUT`,
            createdById: reversedById,
            metadata: { originalMovementId: originalMovement.id, reason },
          },
        });
      } else {
        const destination = await tx.inventory.findFirst({
          where: {
            partId: originalMovement.partId,
            warehouseId: originalMovement.fromWarehouseId!,
            lotNumber: originalMovement.lotNumber,
            ...(originalMovement.fromLocationCode ? { locationCode: originalMovement.fromLocationCode } : {}),
          },
        });
        const balanceBefore = destination?.quantity ?? 0;
        const balanceAfter = balanceBefore + quantity;
        if (destination) {
          await tx.inventory.update({ where: { id: destination.id }, data: { quantity: balanceAfter } });
        } else {
          await tx.inventory.create({
            data: {
              partId: originalMovement.partId,
              warehouseId: originalMovement.fromWarehouseId!,
              quantity,
              reservedQty: 0,
              lotNumber: originalMovement.lotNumber,
              locationCode: originalMovement.fromLocationCode,
            },
          });
        }
        await tx.stockMovement.create({
          data: {
            documentId: reversal.id,
            documentLineId: line.id,
            sequence,
            movementType: 'REVERSAL_IN',
            partId: originalMovement.partId,
            quantity: new Prisma.Decimal(quantity),
            unit: originalMovement.unit,
            lotNumber: originalMovement.lotNumber,
            serialNumber: originalMovement.serialNumber,
            toWarehouseId: originalMovement.fromWarehouseId,
            toLocationCode: destination?.locationCode || originalMovement.fromLocationCode,
            balanceBefore: new Prisma.Decimal(balanceBefore),
            balanceAfter: new Prisma.Decimal(balanceAfter),
            idempotencyKey: `reversal:${original.id}:M${sequence}:IN`,
            createdById: reversedById,
            metadata: { originalMovementId: originalMovement.id, reason },
          },
        });
      }
      sequence += 1;
    }

    const postedReversal = await tx.stockDocument.update({
      where: { id: reversal.id },
      data: {
        status: 'POSTED',
        postedAt: new Date(),
        postedById: reversedById,
      },
      include: postedDocumentInclude,
    });
    await tx.stockDocument.update({
      where: { id: original.id },
      data: {
        status: 'REVERSED',
        reversedAt: new Date(),
        reversedById,
      },
    });
    return postedReversal;
  }, {
    isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    maxWait: 5_000,
    timeout: 30_000,
  });
}

export async function reversePostedStockDocument(
  documentId: string,
  reversedById: string,
  reason: string
) {
  if (!documentId.trim() || !reversedById.trim() || reason.trim().length < 3) {
    throw new StockPostingError('Document, user, and reversal reason are required.', 'INVALID_DOCUMENT');
  }
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      return await reverseInTransaction(documentId, reversedById, reason.trim());
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const existing = await prisma.stockDocument.findUnique({
          where: { reversalOfId: documentId },
          include: postedDocumentInclude,
        });
        if (existing) return existing;
      }
      const isRetryable = error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034';
      if (!isRetryable || attempt === 3) {
        if (isRetryable) {
          throw new StockPostingError('Stock changed concurrently. Retry the reversal.', 'CONCURRENT_UPDATE');
        }
        throw error;
      }
    }
  }
  throw new StockPostingError('Stock reversal failed after retries.', 'CONCURRENT_UPDATE');
}
