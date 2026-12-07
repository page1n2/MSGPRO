export interface WarehouseLocationPath {
  zoneCode: string;
  aisleCode: string;
  rackCode: string;
  shelfCode: string;
  binCode: string;
}

const LOCATION_SEGMENT_PATTERN = /^[A-Z0-9][A-Z0-9_-]{0,19}$/;

function normalizeSegment(value: string, field: keyof WarehouseLocationPath): string {
  const normalized = value.trim().toUpperCase();
  if (!LOCATION_SEGMENT_PATTERN.test(normalized)) {
    throw new Error(`${field} must contain 1-20 letters, numbers, underscores, or hyphens.`);
  }
  return normalized;
}

export function buildWarehouseLocationCode(path: WarehouseLocationPath): string {
  return ([
    normalizeSegment(path.zoneCode, 'zoneCode'),
    normalizeSegment(path.aisleCode, 'aisleCode'),
    normalizeSegment(path.rackCode, 'rackCode'),
    normalizeSegment(path.shelfCode, 'shelfCode'),
    normalizeSegment(path.binCode, 'binCode'),
  ]).join('/');
}
