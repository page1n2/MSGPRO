import { describe, expect, it } from 'vitest';
import { findDirectBalanceFields } from '../direct-balance-edit-guard';

describe('findDirectBalanceFields', () => {
  it('blocks direct on-hand quantity updates', () => {
    expect(findDirectBalanceFields({ quantity: 25 })).toEqual(['quantity']);
  });

  it('blocks direct reserved quantity updates', () => {
    expect(findDirectBalanceFields({ reservedQty: 2 })).toEqual(['reservedQty']);
  });

  it('reports every blocked balance field in one response', () => {
    expect(findDirectBalanceFields({ quantity: 25, reservedQty: 2 })).toEqual([
      'quantity',
      'reservedQty',
    ]);
  });

  it('allows non-balance inventory metadata', () => {
    expect(findDirectBalanceFields({ lotNumber: 'LOT-1', locationCode: 'A-01' })).toEqual([]);
  });
});
