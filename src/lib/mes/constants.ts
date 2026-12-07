export const MES_QR_TYPES = [
  'USER_QR',
  'ASSET_QR',
  'LOT_QR',
  'PCBA_QR',
  'PRODUCT_QR',
  'BOX_QR',
  'DEFECT_QR',
] as const;

export type MesQrType = (typeof MES_QR_TYPES)[number];

export const MES_SHARED_STATUSES = [
  'PENDING',
  'OK',
  'PASS',
  'NG',
  'REJECT',
  'HOLD',
  'REWORK',
  'SCRAP',
  'READY',
  'RUNNING',
  'DOWN',
  'MAINTENANCE',
  'PACKED',
  'FINISHED_GOODS',
  'SHIPPED',
] as const;

export type MesSharedStatus = (typeof MES_SHARED_STATUSES)[number];
