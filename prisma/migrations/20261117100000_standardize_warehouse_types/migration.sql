-- Phase 2.1: canonical manufacturing warehouse purposes.
-- Warehouse identities and stock balances are unchanged. Only the two legacy
-- type labels are mapped to their explicit manufacturing meanings.

UPDATE "warehouses" SET "type" = 'RAW_MATERIAL' WHERE "type" = 'MAIN';
UPDATE "warehouses" SET "type" = 'OQC_HOLD' WHERE "type" = 'HOLD';

ALTER TABLE "warehouses"
  ADD CONSTRAINT "warehouses_type_check"
  CHECK (
    "type" IS NULL OR "type" IN (
      'RECEIVING',
      'QUARANTINE',
      'RAW_MATERIAL',
      'WIP',
      'FINISHED_GOODS',
      'OQC_HOLD',
      'SHIPPING',
      'SCRAP'
    )
  );
