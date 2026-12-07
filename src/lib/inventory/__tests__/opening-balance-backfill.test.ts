import { describe, expect, it } from 'vitest';
import {
  buildOpeningBalancePlan,
  OpeningBalanceBackfillError,
  type OpeningBalanceSourceRow,
} from '../opening-balance-backfill';

const row = (overrides: Partial<OpeningBalanceSourceRow> = {}): OpeningBalanceSourceRow => ({
  inventoryId: 'I1',
  partId: 'P1',
  partNumber: 'PART-001',
  unit: 'PCS',
  warehouseId: 'W1',
  warehouseCode: 'WH-MAIN',
  quantity: 10,
  reservedQty: 0,
  lotNumber: 'LOT-1',
  locationCode: 'A-01',
  ...overrides,
});

describe('buildOpeningBalancePlan', () => {
  it('builds a deterministic plan that matches the approved baseline', () => {
    const result = buildOpeningBalancePlan(
      [row({ inventoryId: 'I2', partId: 'P2', partNumber: 'PART-002', quantity: 5 }), row()],
      { expectedRows: 2, expectedTotal: 15 }
    );

    expect(result.rows.map((item) => item.partNumber)).toEqual(['PART-001', 'PART-002']);
    expect(result.summary).toMatchObject({ rowCount: 2, totalQuantity: 15, reservedQuantity: 0 });
  });

  it('stops when the live balance no longer matches the approved baseline', () => {
    expect(() =>
      buildOpeningBalancePlan([row()], { expectedRows: 1, expectedTotal: 11 })
    ).toThrow(OpeningBalanceBackfillError);
  });

  it('rejects duplicate balance keys', () => {
    expect(() =>
      buildOpeningBalancePlan([row(), row({ inventoryId: 'I2' })], {
        expectedRows: 2,
        expectedTotal: 20,
      })
    ).toThrow(/Duplicate opening balance key/);
  });

  it('rejects invalid or over-reserved balances', () => {
    expect(() =>
      buildOpeningBalancePlan([row({ reservedQty: 11 })], { expectedRows: 1, expectedTotal: 10 })
    ).toThrow(/invalid reserved quantity/);
  });
});
