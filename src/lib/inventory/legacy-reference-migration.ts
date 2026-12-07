export interface LegacyOpeningMovement {
  id: string;
  partId: string;
  lotNumber: string | null;
}

export interface LegacyReferenceSource {
  legacyType: 'LOT_TRANSACTION' | 'GRN_ITEM' | 'MATERIAL_LOT';
  legacyId: string;
  partId: string | null;
  lotNumber: string | null;
}

export interface LegacyReferencePlanRow extends LegacyReferenceSource {
  stockMovementId: string | null;
  matchStatus: 'EXACT' | 'UNMAPPED' | 'AMBIGUOUS';
}

const exactKey = (partId: string, lotNumber: string) => `${partId}|${lotNumber}`;

export function buildLegacyReferencePlan(
  movements: LegacyOpeningMovement[],
  sources: LegacyReferenceSource[]
) {
  const movementIndex = new Map<string, string[]>();
  for (const movement of movements) {
    if (!movement.partId || !movement.lotNumber) continue;
    const key = exactKey(movement.partId, movement.lotNumber);
    movementIndex.set(key, [...(movementIndex.get(key) || []), movement.id]);
  }

  const seen = new Set<string>();
  const rows: LegacyReferencePlanRow[] = sources.map((source) => {
    const sourceIdentity = `${source.legacyType}|${source.legacyId}`;
    if (seen.has(sourceIdentity)) throw new Error(`Duplicate legacy reference: ${sourceIdentity}`);
    seen.add(sourceIdentity);

    if (!source.partId || !source.lotNumber) {
      return { ...source, stockMovementId: null, matchStatus: 'UNMAPPED' };
    }
    const candidates = movementIndex.get(exactKey(source.partId, source.lotNumber)) || [];
    if (candidates.length === 1) {
      return { ...source, stockMovementId: candidates[0], matchStatus: 'EXACT' };
    }
    return {
      ...source,
      stockMovementId: null,
      matchStatus: candidates.length === 0 ? 'UNMAPPED' : 'AMBIGUOUS',
    };
  });

  return {
    rows,
    summary: {
      total: rows.length,
      exact: rows.filter((row) => row.matchStatus === 'EXACT').length,
      unmapped: rows.filter((row) => row.matchStatus === 'UNMAPPED').length,
      ambiguous: rows.filter((row) => row.matchStatus === 'AMBIGUOUS').length,
    },
  };
}
