import { describe, expect, it } from 'vitest';
import { buildWarehouseLocationCode } from '../warehouse-location-code';

describe('buildWarehouseLocationCode', () => {
  it('builds a stable normalized hierarchy path', () => {
    expect(buildWarehouseLocationCode({
      zoneCode: ' rm ',
      aisleCode: 'a01',
      rackCode: 'r02',
      shelfCode: 's03',
      binCode: 'b04',
    })).toBe('RM/A01/R02/S03/B04');
  });

  it('allows controlled underscores and hyphens in a segment', () => {
    expect(buildWarehouseLocationCode({
      zoneCode: 'FG-01',
      aisleCode: 'A_01',
      rackCode: 'R1',
      shelfCode: 'S1',
      binCode: 'B1',
    })).toBe('FG-01/A_01/R1/S1/B1');
  });

  it('rejects empty, path-like, or overlong segments', () => {
    const base = { zoneCode: 'RM', aisleCode: 'A1', rackCode: 'R1', shelfCode: 'S1', binCode: 'B1' };
    expect(() => buildWarehouseLocationCode({ ...base, binCode: '' })).toThrow(/binCode/);
    expect(() => buildWarehouseLocationCode({ ...base, binCode: 'B/1' })).toThrow(/binCode/);
    expect(() => buildWarehouseLocationCode({ ...base, binCode: 'B'.repeat(21) })).toThrow(/binCode/);
  });
});
