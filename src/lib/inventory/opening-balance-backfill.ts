export interface OpeningBalanceSourceRow {
  inventoryId: string;
  partId: string;
  partNumber: string;
  unit: string;
  warehouseId: string;
  warehouseCode: string;
  quantity: number;
  reservedQty: number;
  lotNumber: string | null;
  locationCode: string | null;
}

export interface OpeningBalancePlanOptions {
  expectedRows: number;
  expectedTotal: number;
}

export class OpeningBalanceBackfillError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OpeningBalanceBackfillError';
  }
}

function sourceKey(row: OpeningBalanceSourceRow) {
  return [row.partId, row.warehouseId, row.lotNumber || '__NO_LOT__'].join('|');
}

export function buildOpeningBalancePlan(
  sourceRows: OpeningBalanceSourceRow[],
  options: OpeningBalancePlanOptions
) {
  const rows = [...sourceRows].sort((left, right) =>
    [left.partNumber, left.warehouseCode, left.lotNumber || '', left.inventoryId]
      .join('|')
      .localeCompare(
        [right.partNumber, right.warehouseCode, right.lotNumber || '', right.inventoryId].join('|')
      )
  );
  const seen = new Set<string>();

  for (const row of rows) {
    if (!row.inventoryId || !row.partId || !row.warehouseId || !row.partNumber || !row.unit) {
      throw new OpeningBalanceBackfillError('Opening balance source contains an incomplete row.');
    }
    if (!Number.isSafeInteger(row.quantity) || row.quantity <= 0) {
      throw new OpeningBalanceBackfillError(
        `Inventory ${row.inventoryId} has an invalid opening quantity: ${row.quantity}.`
      );
    }
    if (!Number.isSafeInteger(row.reservedQty) || row.reservedQty < 0 || row.reservedQty > row.quantity) {
      throw new OpeningBalanceBackfillError(
        `Inventory ${row.inventoryId} has an invalid reserved quantity: ${row.reservedQty}.`
      );
    }
    const key = sourceKey(row);
    if (seen.has(key)) {
      throw new OpeningBalanceBackfillError(
        `Duplicate opening balance key for ${row.partNumber}, ${row.warehouseCode}, ${row.lotNumber || 'NO LOT'}.`
      );
    }
    seen.add(key);
  }

  const total = rows.reduce((sum, row) => sum + row.quantity, 0);
  if (rows.length !== options.expectedRows || total !== options.expectedTotal) {
    throw new OpeningBalanceBackfillError(
      `Baseline changed. Expected ${options.expectedRows} rows / ${options.expectedTotal} units, found ${rows.length} rows / ${total} units.`
    );
  }

  return {
    rows,
    summary: {
      rowCount: rows.length,
      totalQuantity: total,
      reservedQuantity: rows.reduce((sum, row) => sum + row.reservedQty, 0),
      lotControlledRows: rows.filter((row) => row.lotNumber).length,
      warehouseCount: new Set(rows.map((row) => row.warehouseId)).size,
      partCount: new Set(rows.map((row) => row.partId)).size,
    },
  };
}
