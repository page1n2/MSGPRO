import { describe, expect, it } from 'vitest';
import { isValidMesQrType, resolveEntityTypeForMesQR } from '@/lib/mes/qr-mapping';

describe('MES QR mapping', () => {
  it('validates supported mes qr type', () => {
    expect(isValidMesQrType('USER_QR')).toBe(true);
    expect(isValidMesQrType('INVALID_QR')).toBe(false);
  });

  it('maps default qr types to entity types', () => {
    expect(resolveEntityTypeForMesQR('USER_QR')).toBe('EMPLOYEE');
    expect(resolveEntityTypeForMesQR('ASSET_QR')).toBe('MACHINE');
    expect(resolveEntityTypeForMesQR('LOT_QR')).toBe('MATERIAL_LOT');
    expect(resolveEntityTypeForMesQR('DEFECT_QR')).toBe('DEFECT_CODE');
  });

  it('accepts explicit supported entity type', () => {
    expect(resolveEntityTypeForMesQR('PRODUCT_QR', 'MATERIAL_LOT')).toBe('MATERIAL_LOT');
  });

  it('throws for reserved qr type without explicit mapping', () => {
    expect(() => resolveEntityTypeForMesQR('PRODUCT_QR')).toThrow(/reserved for later phase/i);
  });
});
