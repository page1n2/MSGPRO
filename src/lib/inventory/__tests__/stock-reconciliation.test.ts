import { describe, expect, it } from 'vitest';
import { reconcileStockBalances } from '../stock-reconciliation';

describe('reconcileStockBalances', () => {
  it('reports no difference when all three balances agree', () => {
    const result = reconcileStockBalances(
      [{ partId: 'P1', warehouseId: 'W1', lotNumber: 'L1', quantity: 10 }],
      [{ partId: 'P1', warehouseId: 'W1', lotNumber: 'L1', qtyOnHand: 10 }],
      [{ partId: 'P1', fromWarehouseId: null, toWarehouseId: 'W1', lotNumber: 'L1', quantity: 10 }]
    );

    expect(result.summary).toMatchObject({
      differenceKeys: 0,
      inventoryTotal: 10,
      ledgerTotal: 10,
      materialLotTotal: 10,
    });
  });

  it('calculates paired warehouse transfers without changing the ledger total', () => {
    const result = reconcileStockBalances(
      [
        { partId: 'P1', warehouseId: 'W1', lotNumber: 'L1', quantity: 6 },
        { partId: 'P1', warehouseId: 'W2', lotNumber: 'L1', quantity: 4 },
      ],
      [
        { partId: 'P1', warehouseId: 'W1', lotNumber: 'L1', qtyOnHand: 6 },
        { partId: 'P1', warehouseId: 'W2', lotNumber: 'L1', qtyOnHand: 4 },
      ],
      [
        { partId: 'P1', fromWarehouseId: null, toWarehouseId: 'W1', lotNumber: 'L1', quantity: 10 },
        { partId: 'P1', fromWarehouseId: 'W1', toWarehouseId: null, lotNumber: 'L1', quantity: -4 },
        { partId: 'P1', fromWarehouseId: null, toWarehouseId: 'W2', lotNumber: 'L1', quantity: 4 },
      ]
    );

    expect(result.summary.ledgerTotal).toBe(10);
    expect(result.differences).toHaveLength(0);
  });

  it('keeps missing LOT master balances visible as differences', () => {
    const result = reconcileStockBalances(
      [{ partId: 'P1', warehouseId: 'W1', lotNumber: 'L1', quantity: 5 }],
      [],
      []
    );

    expect(result.differences).toEqual([
      expect.objectContaining({
        inventoryVsLedger: 5,
        inventoryVsMaterialLot: 5,
      }),
    ]);
  });
});
