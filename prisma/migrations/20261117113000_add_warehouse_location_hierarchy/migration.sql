-- Phase 2.2: additive warehouse location hierarchy.
-- Existing Inventory.locationCode values and all stock balances remain unchanged.

CREATE TABLE "warehouse_zones" (
  "id" TEXT NOT NULL,
  "warehouseId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "sequence" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "warehouse_zones_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "warehouse_aisles" (
  "id" TEXT NOT NULL,
  "warehouseId" TEXT NOT NULL,
  "zoneId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "sequence" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "warehouse_aisles_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "warehouse_racks" (
  "id" TEXT NOT NULL,
  "warehouseId" TEXT NOT NULL,
  "aisleId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "sequence" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "warehouse_racks_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "warehouse_shelves" (
  "id" TEXT NOT NULL,
  "warehouseId" TEXT NOT NULL,
  "rackId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "sequence" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "warehouse_shelves_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "warehouse_bins" (
  "id" TEXT NOT NULL,
  "warehouseId" TEXT NOT NULL,
  "shelfId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "locationCode" TEXT NOT NULL,
  "sequence" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "warehouse_bins_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "warehouse_zones_warehouseId_code_key" ON "warehouse_zones"("warehouseId", "code");
CREATE INDEX "warehouse_zones_warehouseId_sequence_idx" ON "warehouse_zones"("warehouseId", "sequence");
CREATE UNIQUE INDEX "warehouse_aisles_zoneId_code_key" ON "warehouse_aisles"("zoneId", "code");
CREATE INDEX "warehouse_aisles_warehouseId_sequence_idx" ON "warehouse_aisles"("warehouseId", "sequence");
CREATE INDEX "warehouse_aisles_zoneId_sequence_idx" ON "warehouse_aisles"("zoneId", "sequence");
CREATE UNIQUE INDEX "warehouse_racks_aisleId_code_key" ON "warehouse_racks"("aisleId", "code");
CREATE INDEX "warehouse_racks_warehouseId_sequence_idx" ON "warehouse_racks"("warehouseId", "sequence");
CREATE INDEX "warehouse_racks_aisleId_sequence_idx" ON "warehouse_racks"("aisleId", "sequence");
CREATE UNIQUE INDEX "warehouse_shelves_rackId_code_key" ON "warehouse_shelves"("rackId", "code");
CREATE INDEX "warehouse_shelves_warehouseId_sequence_idx" ON "warehouse_shelves"("warehouseId", "sequence");
CREATE INDEX "warehouse_shelves_rackId_sequence_idx" ON "warehouse_shelves"("rackId", "sequence");
CREATE UNIQUE INDEX "warehouse_bins_shelfId_code_key" ON "warehouse_bins"("shelfId", "code");
CREATE UNIQUE INDEX "warehouse_bins_warehouseId_locationCode_key" ON "warehouse_bins"("warehouseId", "locationCode");
CREATE INDEX "warehouse_bins_warehouseId_sequence_idx" ON "warehouse_bins"("warehouseId", "sequence");
CREATE INDEX "warehouse_bins_shelfId_sequence_idx" ON "warehouse_bins"("shelfId", "sequence");

ALTER TABLE "warehouse_zones" ADD CONSTRAINT "warehouse_zones_warehouseId_fkey"
  FOREIGN KEY ("warehouseId") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "warehouse_aisles" ADD CONSTRAINT "warehouse_aisles_warehouseId_fkey"
  FOREIGN KEY ("warehouseId") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "warehouse_aisles" ADD CONSTRAINT "warehouse_aisles_zoneId_fkey"
  FOREIGN KEY ("zoneId") REFERENCES "warehouse_zones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "warehouse_racks" ADD CONSTRAINT "warehouse_racks_warehouseId_fkey"
  FOREIGN KEY ("warehouseId") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "warehouse_racks" ADD CONSTRAINT "warehouse_racks_aisleId_fkey"
  FOREIGN KEY ("aisleId") REFERENCES "warehouse_aisles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "warehouse_shelves" ADD CONSTRAINT "warehouse_shelves_warehouseId_fkey"
  FOREIGN KEY ("warehouseId") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "warehouse_shelves" ADD CONSTRAINT "warehouse_shelves_rackId_fkey"
  FOREIGN KEY ("rackId") REFERENCES "warehouse_racks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "warehouse_bins" ADD CONSTRAINT "warehouse_bins_warehouseId_fkey"
  FOREIGN KEY ("warehouseId") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "warehouse_bins" ADD CONSTRAINT "warehouse_bins_shelfId_fkey"
  FOREIGN KEY ("shelfId") REFERENCES "warehouse_shelves"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
