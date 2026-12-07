import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';

export interface ReconciliationBalanceRow {
  partId: string;
  warehouseId: string | null;
  lotNumber: string | null;
  inventoryQuantity: number;
  ledgerQuantity: number;
  materialLotQuantity: number;
}

export interface ReconciliationDifference extends ReconciliationBalanceRow {
  inventoryVsLedger: number;
  inventoryVsMaterialLot: number;
}

interface InventoryBalanceInput {
  partId: string;
  warehouseId: string;
  lotNumber: string | null;
  quantity: number;
}

interface MaterialLotBalanceInput {
  partId: string;
  warehouseId: string | null;
  lotNumber: string;
  qtyOnHand: number;
}

interface MovementBalanceInput {
  partId: string;
  quantity: Prisma.Decimal | number | string;
  lotNumber: string | null;
  fromWarehouseId: string | null;
  toWarehouseId: string | null;
}

const EMPTY_LOT = '__NO_LOT__';
const EMPTY_WAREHOUSE = '__NO_WAREHOUSE__';

function balanceKey(partId: string, warehouseId: string | null, lotNumber: string | null) {
  return [partId, warehouseId || EMPTY_WAREHOUSE, lotNumber || EMPTY_LOT].join('|');
}

function addBalance(target: Map<string, ReconciliationBalanceRow>, row: ReconciliationBalanceRow) {
  const key = balanceKey(row.partId, row.warehouseId, row.lotNumber);
  const existing = target.get(key) || {
    partId: row.partId,
    warehouseId: row.warehouseId,
    lotNumber: row.lotNumber,
    inventoryQuantity: 0,
    ledgerQuantity: 0,
    materialLotQuantity: 0,
  };
  existing.inventoryQuantity += row.inventoryQuantity;
  existing.ledgerQuantity += row.ledgerQuantity;
  existing.materialLotQuantity += row.materialLotQuantity;
  target.set(key, existing);
}

export function reconcileStockBalances(
  inventory: InventoryBalanceInput[],
  materialLots: MaterialLotBalanceInput[],
  movements: MovementBalanceInput[]
) {
  const balances = new Map<string, ReconciliationBalanceRow>();

  for (const row of inventory) {
    addBalance(balances, {
      partId: row.partId,
      warehouseId: row.warehouseId,
      lotNumber: row.lotNumber,
      inventoryQuantity: row.quantity,
      ledgerQuantity: 0,
      materialLotQuantity: 0,
    });
  }

  for (const lot of materialLots) {
    addBalance(balances, {
      partId: lot.partId,
      warehouseId: lot.warehouseId,
      lotNumber: lot.lotNumber,
      inventoryQuantity: 0,
      ledgerQuantity: 0,
      materialLotQuantity: lot.qtyOnHand,
    });
  }

  for (const movement of movements) {
    const quantity = Number(movement.quantity);
    if (movement.fromWarehouseId) {
      addBalance(balances, {
        partId: movement.partId,
        warehouseId: movement.fromWarehouseId,
        lotNumber: movement.lotNumber,
        inventoryQuantity: 0,
        ledgerQuantity: quantity < 0 ? quantity : -quantity,
        materialLotQuantity: 0,
      });
    }
    if (movement.toWarehouseId) {
      addBalance(balances, {
        partId: movement.partId,
        warehouseId: movement.toWarehouseId,
        lotNumber: movement.lotNumber,
        inventoryQuantity: 0,
        ledgerQuantity: quantity > 0 ? quantity : -quantity,
        materialLotQuantity: 0,
      });
    }
  }

  const rows = [...balances.values()].sort((left, right) =>
    balanceKey(left.partId, left.warehouseId, left.lotNumber).localeCompare(
      balanceKey(right.partId, right.warehouseId, right.lotNumber)
    )
  );
  const differences: ReconciliationDifference[] = rows
    .map((row) => ({
      ...row,
      inventoryVsLedger: row.inventoryQuantity - row.ledgerQuantity,
      inventoryVsMaterialLot: row.inventoryQuantity - row.materialLotQuantity,
    }))
    .filter((row) => row.inventoryVsLedger !== 0 || row.inventoryVsMaterialLot !== 0);

  return {
    generatedAt: new Date(),
    summary: {
      balanceKeys: rows.length,
      differenceKeys: differences.length,
      inventoryTotal: rows.reduce((sum, row) => sum + row.inventoryQuantity, 0),
      ledgerTotal: rows.reduce((sum, row) => sum + row.ledgerQuantity, 0),
      materialLotTotal: rows.reduce((sum, row) => sum + row.materialLotQuantity, 0),
    },
    rows,
    differences,
  };
}

export async function runStockReconciliation() {
  const [inventory, materialLots, movements] = await prisma.$transaction([
    prisma.inventory.findMany({
      select: { partId: true, warehouseId: true, lotNumber: true, quantity: true },
    }),
    prisma.materialLot.findMany({
      select: { partId: true, warehouseId: true, lotNumber: true, qtyOnHand: true },
    }),
    prisma.stockMovement.findMany({
      select: {
        partId: true,
        quantity: true,
        lotNumber: true,
        fromWarehouseId: true,
        toWarehouseId: true,
      },
      orderBy: [{ occurredAt: 'asc' }, { sequence: 'asc' }],
    }),
  ]);

  return reconcileStockBalances(inventory, materialLots, movements);
}
