import { Prisma, PrismaClient } from '@prisma/client';
import { buildOpeningBalancePlan } from '../../src/lib/inventory/opening-balance-backfill';

const prisma = new PrismaClient();
const DOCUMENT_NUMBER = 'OPENING-20261112';
const IDEMPOTENCY_KEY = 'inventory-ledger-opening-20261112-v1';
const SYSTEM_USER = 'system:inventory-ledger-migration';
const EXPECTED_ROWS = 287;
const EXPECTED_TOTAL = 797_406;
const apply = process.argv.includes('--apply');

async function main() {
  const source = await prisma.inventory.findMany({
    select: {
      id: true,
      partId: true,
      warehouseId: true,
      quantity: true,
      reservedQty: true,
      lotNumber: true,
      locationCode: true,
      part: { select: { partNumber: true, unit: true } },
      warehouse: { select: { code: true } },
    },
  });
  const plan = buildOpeningBalancePlan(
    source.map((row) => ({
      inventoryId: row.id,
      partId: row.partId,
      partNumber: row.part.partNumber,
      unit: row.part.unit,
      warehouseId: row.warehouseId,
      warehouseCode: row.warehouse.code,
      quantity: row.quantity,
      reservedQty: row.reservedQty,
      lotNumber: row.lotNumber,
      locationCode: row.locationCode,
    })),
    { expectedRows: EXPECTED_ROWS, expectedTotal: EXPECTED_TOTAL }
  );

  console.log(JSON.stringify({ mode: apply ? 'APPLY' : 'DRY_RUN', documentNumber: DOCUMENT_NUMBER, ...plan.summary }, null, 2));
  if (!apply) return;

  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.stockDocument.findUnique({
      where: { idempotencyKey: IDEMPOTENCY_KEY },
      include: { _count: { select: { lines: true, movements: true } } },
    });
    if (existing) return { existing: true, document: existing };

    const document = await tx.stockDocument.create({
      data: {
        documentNumber: DOCUMENT_NUMBER,
        documentType: 'OPENING',
        status: 'DRAFT',
        sourceType: 'LEGACY_INVENTORY_SNAPSHOT',
        sourceId: 'inventory-baseline-20261112',
        referenceNumber: 'PHASE-1.8',
        documentDate: new Date('2026-11-12T00:00:00+07:00'),
        idempotencyKey: IDEMPOTENCY_KEY,
        notes: 'Opening ledger balances copied from validated Inventory rows. Inventory quantities were not changed.',
        createdById: SYSTEM_USER,
      },
    });

    for (let index = 0; index < plan.rows.length; index += 1) {
      const row = plan.rows[index];
      const lineNumber = index + 1;
      const line = await tx.stockDocumentLine.create({
        data: {
          documentId: document.id,
          lineNumber,
          partId: row.partId,
          quantity: new Prisma.Decimal(row.quantity),
          unit: row.unit,
          lotNumber: row.lotNumber,
          toWarehouseId: row.warehouseId,
          toLocationCode: row.locationCode,
          reasonCode: 'OPENING_BALANCE',
          sourceLineId: row.inventoryId,
          status: 'POSTED',
          metadata: {
            inventoryId: row.inventoryId,
            partNumber: row.partNumber,
            warehouseCode: row.warehouseCode,
            reservedQty: row.reservedQty,
          },
        },
      });
      await tx.stockMovement.create({
        data: {
          documentId: document.id,
          documentLineId: line.id,
          sequence: lineNumber,
          movementType: 'OPENING_IN',
          partId: row.partId,
          quantity: new Prisma.Decimal(row.quantity),
          unit: row.unit,
          lotNumber: row.lotNumber,
          toWarehouseId: row.warehouseId,
          toLocationCode: row.locationCode,
          balanceBefore: new Prisma.Decimal(0),
          balanceAfter: new Prisma.Decimal(row.quantity),
          idempotencyKey: `${IDEMPOTENCY_KEY}:L${lineNumber}:IN`,
          createdById: SYSTEM_USER,
          metadata: { inventoryId: row.inventoryId, openingBalance: true },
        },
      });
    }

    const posted = await tx.stockDocument.update({
      where: { id: document.id },
      data: { status: 'POSTED', postedAt: new Date(), postedById: SYSTEM_USER },
      include: { _count: { select: { lines: true, movements: true } } },
    });
    return { existing: false, document: posted };
  }, {
    isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    maxWait: 10_000,
    timeout: 120_000,
  });

  console.log(JSON.stringify({
    applied: !result.existing,
    documentId: result.document.id,
    status: result.document.status,
    lines: result.document._count.lines,
    movements: result.document._count.movements,
  }, null, 2));
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
