import { describe, expect, it } from 'vitest';
import { buildLegacyReferencePlan } from '../legacy-reference-migration';

describe('buildLegacyReferencePlan', () => {
  it('maps only an exact and unique Part + LOT identity', () => {
    const result = buildLegacyReferencePlan(
      [{ id: 'M1', partId: 'P1', lotNumber: 'L1' }],
      [{ legacyType: 'LOT_TRANSACTION', legacyId: 'T1', partId: 'P1', lotNumber: 'L1' }]
    );
    expect(result.rows[0]).toMatchObject({ stockMovementId: 'M1', matchStatus: 'EXACT' });
  });

  it('preserves unmatched references without fuzzy matching', () => {
    const result = buildLegacyReferencePlan(
      [{ id: 'M1', partId: 'P1', lotNumber: 'LOT-001-L2' }],
      [{ legacyType: 'MATERIAL_LOT', legacyId: 'L1', partId: 'P1', lotNumber: 'LOT-001-2' }]
    );
    expect(result.rows[0]).toMatchObject({ stockMovementId: null, matchStatus: 'UNMAPPED' });
  });

  it('does not guess when more than one movement has the same identity', () => {
    const result = buildLegacyReferencePlan(
      [
        { id: 'M1', partId: 'P1', lotNumber: 'L1' },
        { id: 'M2', partId: 'P1', lotNumber: 'L1' },
      ],
      [{ legacyType: 'GRN_ITEM', legacyId: 'G1', partId: 'P1', lotNumber: 'L1' }]
    );
    expect(result.rows[0]).toMatchObject({ stockMovementId: null, matchStatus: 'AMBIGUOUS' });
  });
});
