-- Phase 1: additive stock-ledger foundation.
-- This migration does not modify Inventory, MaterialLot, LotTransaction, or
-- any current stock balance. Backfill is a separately approved checkpoint.

CREATE TABLE "stock_documents" (
  "id" TEXT NOT NULL,
  "documentNumber" TEXT NOT NULL,
  "documentType" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "sourceType" TEXT,
  "sourceId" TEXT,
  "referenceNumber" TEXT,
  "documentDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "postedAt" TIMESTAMP(3),
  "reversedAt" TIMESTAMP(3),
  "idempotencyKey" TEXT,
  "reversalOfId" TEXT,
  "notes" TEXT,
  "createdById" TEXT NOT NULL,
  "approvedById" TEXT,
  "postedById" TEXT,
  "reversedById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "stock_documents_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "stock_document_lines" (
  "id" TEXT NOT NULL,
  "documentId" TEXT NOT NULL,
  "lineNumber" INTEGER NOT NULL,
  "partId" TEXT NOT NULL,
  "quantity" DECIMAL(18,4) NOT NULL,
  "unit" TEXT NOT NULL,
  "lotNumber" TEXT,
  "serialNumber" TEXT,
  "fromWarehouseId" TEXT,
  "toWarehouseId" TEXT,
  "fromLocationCode" TEXT,
  "toLocationCode" TEXT,
  "reasonCode" TEXT,
  "sourceLineId" TEXT,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "stock_document_lines_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "stock_movements" (
  "id" TEXT NOT NULL,
  "documentId" TEXT NOT NULL,
  "documentLineId" TEXT,
  "sequence" INTEGER NOT NULL,
  "movementType" TEXT NOT NULL,
  "partId" TEXT NOT NULL,
  "quantity" DECIMAL(18,4) NOT NULL,
  "unit" TEXT NOT NULL,
  "lotNumber" TEXT,
  "serialNumber" TEXT,
  "fromWarehouseId" TEXT,
  "toWarehouseId" TEXT,
  "fromLocationCode" TEXT,
  "toLocationCode" TEXT,
  "balanceBefore" DECIMAL(18,4),
  "balanceAfter" DECIMAL(18,4),
  "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "idempotencyKey" TEXT NOT NULL,
  "createdById" TEXT NOT NULL,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "stock_movements_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "stock_documents_documentNumber_key" ON "stock_documents"("documentNumber");
CREATE UNIQUE INDEX "stock_documents_idempotencyKey_key" ON "stock_documents"("idempotencyKey");
CREATE UNIQUE INDEX "stock_documents_reversalOfId_key" ON "stock_documents"("reversalOfId");
CREATE INDEX "stock_documents_documentType_status_idx" ON "stock_documents"("documentType", "status");
CREATE INDEX "stock_documents_sourceType_sourceId_idx" ON "stock_documents"("sourceType", "sourceId");
CREATE INDEX "stock_documents_documentDate_idx" ON "stock_documents"("documentDate");
CREATE INDEX "stock_documents_postedAt_idx" ON "stock_documents"("postedAt");

CREATE UNIQUE INDEX "stock_document_lines_documentId_lineNumber_key" ON "stock_document_lines"("documentId", "lineNumber");
CREATE INDEX "stock_document_lines_partId_idx" ON "stock_document_lines"("partId");
CREATE INDEX "stock_document_lines_lotNumber_idx" ON "stock_document_lines"("lotNumber");
CREATE INDEX "stock_document_lines_serialNumber_idx" ON "stock_document_lines"("serialNumber");
CREATE INDEX "stock_document_lines_fromWarehouseId_idx" ON "stock_document_lines"("fromWarehouseId");
CREATE INDEX "stock_document_lines_toWarehouseId_idx" ON "stock_document_lines"("toWarehouseId");

CREATE UNIQUE INDEX "stock_movements_idempotencyKey_key" ON "stock_movements"("idempotencyKey");
CREATE UNIQUE INDEX "stock_movements_documentId_sequence_key" ON "stock_movements"("documentId", "sequence");
CREATE INDEX "stock_movements_documentLineId_idx" ON "stock_movements"("documentLineId");
CREATE INDEX "stock_movements_partId_occurredAt_idx" ON "stock_movements"("partId", "occurredAt");
CREATE INDEX "stock_movements_lotNumber_occurredAt_idx" ON "stock_movements"("lotNumber", "occurredAt");
CREATE INDEX "stock_movements_serialNumber_idx" ON "stock_movements"("serialNumber");
CREATE INDEX "stock_movements_fromWarehouseId_idx" ON "stock_movements"("fromWarehouseId");
CREATE INDEX "stock_movements_toWarehouseId_idx" ON "stock_movements"("toWarehouseId");
CREATE INDEX "stock_movements_movementType_occurredAt_idx" ON "stock_movements"("movementType", "occurredAt");

ALTER TABLE "stock_documents"
  ADD CONSTRAINT "stock_documents_reversalOfId_fkey"
  FOREIGN KEY ("reversalOfId") REFERENCES "stock_documents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "stock_document_lines"
  ADD CONSTRAINT "stock_document_lines_documentId_fkey"
  FOREIGN KEY ("documentId") REFERENCES "stock_documents"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "stock_document_lines_partId_fkey"
  FOREIGN KEY ("partId") REFERENCES "parts"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "stock_document_lines_fromWarehouseId_fkey"
  FOREIGN KEY ("fromWarehouseId") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "stock_document_lines_toWarehouseId_fkey"
  FOREIGN KEY ("toWarehouseId") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "stock_movements"
  ADD CONSTRAINT "stock_movements_documentId_fkey"
  FOREIGN KEY ("documentId") REFERENCES "stock_documents"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "stock_movements_documentLineId_fkey"
  FOREIGN KEY ("documentLineId") REFERENCES "stock_document_lines"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "stock_movements_partId_fkey"
  FOREIGN KEY ("partId") REFERENCES "parts"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "stock_movements_fromWarehouseId_fkey"
  FOREIGN KEY ("fromWarehouseId") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "stock_movements_toWarehouseId_fkey"
  FOREIGN KEY ("toWarehouseId") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "stock_document_lines"
  ADD CONSTRAINT "stock_document_lines_positive_quantity_check" CHECK ("quantity" > 0),
  ADD CONSTRAINT "stock_document_lines_has_direction_check" CHECK ("fromWarehouseId" IS NOT NULL OR "toWarehouseId" IS NOT NULL);

ALTER TABLE "stock_movements"
  ADD CONSTRAINT "stock_movements_nonzero_quantity_check" CHECK ("quantity" <> 0),
  ADD CONSTRAINT "stock_movements_has_direction_check" CHECK ("fromWarehouseId" IS NOT NULL OR "toWarehouseId" IS NOT NULL);
