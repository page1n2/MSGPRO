import assert from 'node:assert/strict';
import { PrismaClient } from '@prisma/client';
import {
  postApprovedStockDocument,
  reversePostedStockDocument,
  StockPostingError,
} from '../../src/lib/inventory/stock-ledger';

const prisma = new PrismaClient();
const userId = 'integration-test-user';

async function createAdjustment(
  inventoryId: string,
  type: 'ADD' | 'SUBTRACT',
  quantity: number,
  status = 'APPROVED'
) {
  const inventory = await prisma.inventory.findUniqueOrThrow({ where: { id: inventoryId } });
  return prisma.stockDocument.create({
    data: {
      documentNumber: `TEST-${type}-${Date.now()}-${Math.random()}`,
      documentType: 'ADJUSTMENT',
      status,
      idempotencyKey: `test:${type}:${Date.now()}:${Math.random()}`,
      createdById: userId,
      approvedById: status === 'APPROVED' ? userId : null,
      lines: {
        create: {
          lineNumber: 1,
          partId: inventory.partId,
          quantity,
          unit: 'PCS',
          lotNumber: inventory.lotNumber,
          fromWarehouseId: type === 'SUBTRACT' ? inventory.warehouseId : null,
          toWarehouseId: type === 'ADD' ? inventory.warehouseId : null,
          fromLocationCode: type === 'SUBTRACT' ? inventory.locationCode : null,
          toLocationCode: type === 'ADD' ? inventory.locationCode : null,
          reasonCode: type,
          sourceLineId: inventory.id,
        },
      },
    },
  });
}

async function main() {
  const part = await prisma.part.create({
    data: { partNumber: 'TEST-PART-001', name: 'Adjustment Test Part', category: 'TEST', unit: 'PCS' },
  });
  const warehouse = await prisma.warehouse.create({
    data: { code: 'TEST-WH', name: 'Adjustment Test Warehouse', type: 'RAW_MATERIAL' },
  });
  const primaryInventory = await prisma.inventory.create({
    data: {
      partId: part.id,
      warehouseId: warehouse.id,
      quantity: 10,
      reservedQty: 0,
      lotNumber: 'TEST-LOT-001',
      locationCode: 'TEST-A-01',
    },
  });

  const add = await createAdjustment(primaryInventory.id, 'ADD', 3);
  const addPosted = await postApprovedStockDocument(add.id, userId);
  assert.equal(addPosted.status, 'POSTED');
  assert.equal((await prisma.inventory.findUniqueOrThrow({ where: { id: primaryInventory.id } })).quantity, 13);

  const subtract = await createAdjustment(primaryInventory.id, 'SUBTRACT', 4);
  await postApprovedStockDocument(subtract.id, userId);
  assert.equal((await prisma.inventory.findUniqueOrThrow({ where: { id: primaryInventory.id } })).quantity, 9);
  assert.equal(await prisma.stockMovement.count(), 2);

  await postApprovedStockDocument(subtract.id, userId);
  assert.equal(await prisma.stockMovement.count(), 2, 'Repeat post must not duplicate movements.');

  const subtractReversal = await reversePostedStockDocument(subtract.id, userId, 'Integration test reversal');
  assert.equal(subtractReversal.documentType, 'REVERSAL');
  assert.equal(subtractReversal.status, 'POSTED');
  assert.equal((await prisma.inventory.findUniqueOrThrow({ where: { id: primaryInventory.id } })).quantity, 13);
  assert.equal((await prisma.stockDocument.findUniqueOrThrow({ where: { id: subtract.id } })).status, 'REVERSED');
  assert.equal(await prisma.stockMovement.count(), 3);

  const repeatedSubtractReversal = await reversePostedStockDocument(subtract.id, userId, 'Repeated integration test reversal');
  assert.equal(repeatedSubtractReversal.id, subtractReversal.id, 'Repeat reversal must return the existing reversal.');
  assert.equal(await prisma.stockMovement.count(), 3, 'Repeat reversal must not duplicate movements.');

  const addReversal = await reversePostedStockDocument(add.id, userId, 'Return to opening quantity');
  assert.equal(addReversal.documentType, 'REVERSAL');
  assert.equal((await prisma.inventory.findUniqueOrThrow({ where: { id: primaryInventory.id } })).quantity, 10);
  assert.equal((await prisma.stockDocument.findUniqueOrThrow({ where: { id: add.id } })).status, 'REVERSED');
  assert.equal(await prisma.stockMovement.count(), 4);
  assert.equal(await prisma.stockDocument.count({ where: { documentType: 'REVERSAL' } }), 2);

  const draft = await createAdjustment(primaryInventory.id, 'ADD', 5, 'DRAFT');
  await assert.rejects(
    () => postApprovedStockDocument(draft.id, userId),
    (error: unknown) => error instanceof StockPostingError && /approved/.test(error.message)
  );
  assert.equal((await prisma.inventory.findUniqueOrThrow({ where: { id: primaryInventory.id } })).quantity, 10);

  // Two approved issues race for the same ten units. Serializable posting must
  // allow only one seven-unit issue and must never leave a negative balance.
  const racePart = await prisma.part.create({
    data: { partNumber: 'TEST-RACE-PART-001', name: 'Concurrency Test Part', category: 'TEST', unit: 'PCS' },
  });
  const raceInventory = await prisma.inventory.create({
    data: {
      partId: racePart.id,
      warehouseId: warehouse.id,
      quantity: 10,
      reservedQty: 0,
      lotNumber: 'TEST-RACE-LOT-001',
      locationCode: 'TEST-RACE-A-01',
    },
  });
  const raceIssueA = await createAdjustment(raceInventory.id, 'SUBTRACT', 7);
  const raceIssueB = await createAdjustment(raceInventory.id, 'SUBTRACT', 7);
  const raceResults = await Promise.allSettled([
    postApprovedStockDocument(raceIssueA.id, userId),
    postApprovedStockDocument(raceIssueB.id, userId),
  ]);
  assert.equal(raceResults.filter((result) => result.status === 'fulfilled').length, 1);
  assert.equal(raceResults.filter((result) => result.status === 'rejected').length, 1);
  assert.equal((await prisma.inventory.findUniqueOrThrow({ where: { id: raceInventory.id } })).quantity, 3);
  assert.equal(await prisma.stockMovement.count({
    where: { documentId: { in: [raceIssueA.id, raceIssueB.id] } },
  }), 1, 'The losing concurrent issue must not create a movement.');

  const postedRaceIssue = await prisma.stockDocument.findFirstOrThrow({
    where: { id: { in: [raceIssueA.id, raceIssueB.id] }, status: 'POSTED' },
  });

  // Concurrent reversal requests must converge on the same immutable reversal
  // document and restore stock only once.
  const reversalResults = await Promise.all([
    reversePostedStockDocument(postedRaceIssue.id, userId, 'Concurrent reversal test A'),
    reversePostedStockDocument(postedRaceIssue.id, userId, 'Concurrent reversal test B'),
  ]);
  assert.equal(reversalResults[0].id, reversalResults[1].id);
  assert.equal((await prisma.inventory.findUniqueOrThrow({ where: { id: raceInventory.id } })).quantity, 10);
  assert.equal(await prisma.stockDocument.count({ where: { reversalOfId: postedRaceIssue.id } }), 1);
  assert.equal(await prisma.stockMovement.count({ where: { documentId: reversalResults[0].id } }), 1);

  console.log(JSON.stringify({
    passed: true,
    finalQuantity: 10,
    negativeStockRace: {
      successfulIssues: 1,
      rejectedIssues: 1,
      finalQuantity: 10,
    },
    concurrentReversalDocumentId: reversalResults[0].id,
    movements: await prisma.stockMovement.count(),
    reversalDocuments: await prisma.stockDocument.count({ where: { documentType: 'REVERSAL' } }),
  }, null, 2));
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
