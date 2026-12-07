export const DIRECT_BALANCE_FIELDS = ['quantity', 'reservedQty'] as const;

export function findDirectBalanceFields(payload: unknown): string[] {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return [];
  return DIRECT_BALANCE_FIELDS.filter((field) =>
    Object.prototype.hasOwnProperty.call(payload, field)
  );
}
