export const SHARED_STATUSES = [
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

export type SharedStatus = (typeof SHARED_STATUSES)[number];

export function isSharedStatus(status: string): status is SharedStatus {
  return SHARED_STATUSES.includes(status as SharedStatus);
}
