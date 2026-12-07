export const WAREHOUSE_TYPES = [
  'RECEIVING',
  'QUARANTINE',
  'RAW_MATERIAL',
  'WIP',
  'FINISHED_GOODS',
  'OQC_HOLD',
  'SHIPPING',
  'SCRAP',
] as const;

export type WarehouseType = (typeof WAREHOUSE_TYPES)[number];

export const WAREHOUSE_TYPE_DEFINITIONS: ReadonlyArray<{
  type: WarehouseType;
  label: string;
  purpose: string;
}> = [
  { type: 'RECEIVING', label: 'Receiving', purpose: 'Physical receipt before incoming inspection.' },
  { type: 'QUARANTINE', label: 'Quarantine', purpose: 'Material blocked by IQC or pending disposition.' },
  { type: 'RAW_MATERIAL', label: 'Raw Material', purpose: 'Released material available for production.' },
  { type: 'WIP', label: 'Work in Process', purpose: 'Material issued to or produced within manufacturing.' },
  { type: 'FINISHED_GOODS', label: 'Finished Goods', purpose: 'Completed products awaiting final release or shipment.' },
  { type: 'OQC_HOLD', label: 'OQC / Hold', purpose: 'Finished products pending OQC or placed on quality hold.' },
  { type: 'SHIPPING', label: 'Shipping Staging', purpose: 'Released products staged for approved customer shipment.' },
  { type: 'SCRAP', label: 'Scrap', purpose: 'Rejected stock isolated for controlled disposal.' },
];

const LEGACY_WAREHOUSE_TYPE_ALIASES: Readonly<Record<string, WarehouseType>> = {
  MAIN: 'RAW_MATERIAL',
  HOLD: 'OQC_HOLD',
};

export function normalizeWarehouseType(value: string | null | undefined): WarehouseType | null {
  const normalized = value?.trim().toUpperCase();
  if (!normalized) return null;
  const aliased = LEGACY_WAREHOUSE_TYPE_ALIASES[normalized] || normalized;
  return WAREHOUSE_TYPES.includes(aliased as WarehouseType) ? aliased as WarehouseType : null;
}

export function isWarehouseType(value: string | null | undefined): value is WarehouseType {
  return normalizeWarehouseType(value) === value;
}
