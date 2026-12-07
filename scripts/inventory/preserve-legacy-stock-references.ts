import { Prisma, PrismaClient } from '@prisma/client';
import {
  buildLegacyReferencePlan,
  type LegacyReferenceSource,
} from '../../src/lib/inventory/legacy-reference-migration';

const prisma = new PrismaClient();
const apply = process.argv.includes('--apply');
const EXPECTED = {
  lotTransactions: 378,
  grnItems: 27,
  materialLots: 10,
  total: 415,
  exact: 359,
};

async function main() {
  const [movements, lotTransactions, grnItems, materialLots] = await Promise.all([
    prisma.stockMovement.findMany({
      where: { movementType: 'OPENING_IN' },
      select: { id: true, partId: true, lotNumber: true },
    }),
    prisma.lotTransaction.findMany({
      select: {
        id: true,
        transactionType: true,
        partId: true,
        lotNumber: true,
        quantity: true,
        poId: true,
        poLineNumber: true,
        workOrderId: true,
        salesOrderId: true,
        inspectionId: true,
        ncrId: true,
        fromWarehouseId: true,
        toWarehouseId: true,
        fromLocation: true,
        toLocation: true,
        createdAt: true,
        notes: true,
      },
    }),
    prisma.gRNItem.findMany({
      select: {
        id: true,
        grnId: true,
        poLineId: true,
        partId: true,
        lotNumber: true,
        quantityOrdered: true,
        quantityReceived: true,
        quantityAccepted: true,
        quantityRejected: true,
        expiryDate: true,
        createdAt: true,
        grn: { select: { grnNumber: true, purchaseOrderId: true, receivedDate: true } },
      },
    }),
    prisma.materialLot.findMany({
      select: {
        id: true,
        partId: true,
        lotNumber: true,
        poId: true,
        poLineId: true,
        qtyReceived: true,
        qtyOnHand: true,
        warehouseId: true,
        locationCode: true,
        status: true,
        receivedDate: true,
        expiryDate: true,
        purchaseOrder: { select: { poNumber: true } },
      },
    }),
  ]);

  if (
    lotTransactions.length !== EXPECTED.lotTransactions ||
    grnItems.length !== EXPECTED.grnItems ||
    materialLots.length !== EXPECTED.materialLots
  ) {
    throw new Error(
      `Legacy baseline changed. LOT_TX=${lotTransactions.length}, GRN_ITEM=${grnItems.length}, MATERIAL_LOT=${materialLots.length}.`
    );
  }

  const sources: LegacyReferenceSource[] = [
    ...lotTransactions.map((row) => ({
      legacyType: 'LOT_TRANSACTION' as const,
      legacyId: row.id,
      partId: row.partId,
      lotNumber: row.lotNumber,
    })),
    ...grnItems.map((row) => ({
      legacyType: 'GRN_ITEM' as const,
      legacyId: row.id,
      partId: row.partId,
      lotNumber: row.lotNumber,
    })),
    ...materialLots.map((row) => ({
      legacyType: 'MATERIAL_LOT' as const,
      legacyId: row.id,
      partId: row.partId,
      lotNumber: row.lotNumber,
    })),
  ];
  const plan = buildLegacyReferencePlan(movements, sources);
  if (plan.summary.total !== EXPECTED.total || plan.summary.exact !== EXPECTED.exact || plan.summary.ambiguous !== 0) {
    throw new Error(
      `Legacy mapping changed. Total=${plan.summary.total}, exact=${plan.summary.exact}, ambiguous=${plan.summary.ambiguous}.`
    );
  }

  console.log(JSON.stringify({
    mode: apply ? 'APPLY' : 'DRY_RUN',
    sourceCounts: {
      lotTransactions: lotTransactions.length,
      grnItems: grnItems.length,
      materialLots: materialLots.length,
    },
    mapping: plan.summary,
  }, null, 2));
  if (!apply) return;

  const movementBySource = new Map(
    plan.rows.map((row) => [`${row.legacyType}|${row.legacyId}`, row])
  );
  const data: Prisma.StockLegacyReferenceCreateManyInput[] = [
    ...lotTransactions.map((row) => {
      const match = movementBySource.get(`LOT_TRANSACTION|${row.id}`)!;
      return {
        id: `legacy:LOT_TRANSACTION:${row.id}`,
        stockMovementId: match.stockMovementId,
        legacyType: 'LOT_TRANSACTION',
        legacyId: row.id,
        legacyDocumentId: row.poId || row.workOrderId || row.salesOrderId || row.inspectionId || null,
        transactionType: row.transactionType,
        partId: row.partId,
        lotNumber: row.lotNumber,
        quantity: new Prisma.Decimal(row.quantity),
        occurredAt: row.createdAt,
        poId: row.poId,
        workOrderId: row.workOrderId,
        salesOrderId: row.salesOrderId,
        inspectionId: row.inspectionId,
        ncrId: row.ncrId,
        metadata: {
          matchStatus: match.matchStatus,
          poLineNumber: row.poLineNumber,
          fromWarehouseId: row.fromWarehouseId,
          toWarehouseId: row.toWarehouseId,
          fromLocation: row.fromLocation,
          toLocation: row.toLocation,
          notes: row.notes,
        },
      };
    }),
    ...grnItems.map((row) => {
      const match = movementBySource.get(`GRN_ITEM|${row.id}`)!;
      return {
        id: `legacy:GRN_ITEM:${row.id}`,
        stockMovementId: match.stockMovementId,
        legacyType: 'GRN_ITEM',
        legacyId: row.id,
        legacyDocumentId: row.grnId,
        legacyDocumentNumber: row.grn.grnNumber,
        transactionType: 'GRN_RECEIPT',
        partId: row.partId,
        lotNumber: row.lotNumber,
        quantity: new Prisma.Decimal(row.quantityAccepted),
        occurredAt: row.grn.receivedDate,
        poId: row.grn.purchaseOrderId,
        poLineId: row.poLineId,
        metadata: {
          matchStatus: match.matchStatus,
          quantityOrdered: row.quantityOrdered,
          quantityReceived: row.quantityReceived,
          quantityRejected: row.quantityRejected,
          expiryDate: row.expiryDate?.toISOString() || null,
          sourceCreatedAt: row.createdAt.toISOString(),
        },
      };
    }),
    ...materialLots.map((row) => {
      const match = movementBySource.get(`MATERIAL_LOT|${row.id}`)!;
      return {
        id: `legacy:MATERIAL_LOT:${row.id}`,
        stockMovementId: match.stockMovementId,
        legacyType: 'MATERIAL_LOT',
        legacyId: row.id,
        legacyDocumentId: row.poId,
        legacyDocumentNumber: row.purchaseOrder?.poNumber || null,
        transactionType: 'MATERIAL_LOT_MASTER',
        partId: row.partId,
        lotNumber: row.lotNumber,
        quantity: new Prisma.Decimal(row.qtyOnHand),
        occurredAt: row.receivedDate,
        poId: row.poId,
        poLineId: row.poLineId,
        metadata: {
          matchStatus: match.matchStatus,
          qtyReceived: row.qtyReceived,
          warehouseId: row.warehouseId,
          locationCode: row.locationCode,
          status: row.status,
          expiryDate: row.expiryDate?.toISOString() || null,
        },
      };
    }),
  ];

  const inserted = await prisma.stockLegacyReference.createMany({ data, skipDuplicates: true });
  const total = await prisma.stockLegacyReference.count();
  console.log(JSON.stringify({ inserted: inserted.count, total }, null, 2));
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
