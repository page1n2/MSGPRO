import { describe, expect, it } from 'vitest';
import {
  isWarehouseType,
  normalizeWarehouseType,
  WAREHOUSE_TYPE_DEFINITIONS,
  WAREHOUSE_TYPES,
} from '../warehouse-types';

describe('warehouse types', () => {
  it('defines the eight manufacturing warehouse purposes exactly once', () => {
    expect(WAREHOUSE_TYPES).toHaveLength(8);
    expect(new Set(WAREHOUSE_TYPES).size).toBe(8);
    expect(WAREHOUSE_TYPE_DEFINITIONS.map((entry) => entry.type)).toEqual(WAREHOUSE_TYPES);
  });

  it('normalizes the two legacy production values', () => {
    expect(normalizeWarehouseType('MAIN')).toBe('RAW_MATERIAL');
    expect(normalizeWarehouseType('HOLD')).toBe('OQC_HOLD');
  });

  it('accepts canonical values and rejects unknown values', () => {
    expect(isWarehouseType('RECEIVING')).toBe(true);
    expect(isWarehouseType('RAW_MATERIAL')).toBe(true);
    expect(isWarehouseType('MAIN')).toBe(false);
    expect(normalizeWarehouseType('retail_store')).toBeNull();
    expect(normalizeWarehouseType(null)).toBeNull();
  });
});
