CREATE TABLE "stock_legacy_references" (
    "id" TEXT NOT NULL,
    "stockMovementId" TEXT,
    "legacyType" TEXT NOT NULL,
    "legacyId" TEXT NOT NULL,
    "legacyDocumentId" TEXT,
    "legacyDocumentNumber" TEXT,
    "transactionType" TEXT,
    "partId" TEXT,
    "lotNumber" TEXT,
    "quantity" DECIMAL(18,4),
    "occurredAt" TIMESTAMP(3),
    "poId" TEXT,
    "poLineId" TEXT,
    "workOrderId" TEXT,
    "salesOrderId" TEXT,
    "inspectionId" TEXT,
    "ncrId" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_legacy_references_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "stock_legacy_references_legacyType_legacyId_key"
    ON "stock_legacy_references"("legacyType", "legacyId");
CREATE INDEX "stock_legacy_references_stockMovementId_idx"
    ON "stock_legacy_references"("stockMovementId");
CREATE INDEX "stock_legacy_references_partId_lotNumber_idx"
    ON "stock_legacy_references"("partId", "lotNumber");
CREATE INDEX "stock_legacy_references_poId_idx"
    ON "stock_legacy_references"("poId");
CREATE INDEX "stock_legacy_references_workOrderId_idx"
    ON "stock_legacy_references"("workOrderId");
CREATE INDEX "stock_legacy_references_legacyDocumentNumber_idx"
    ON "stock_legacy_references"("legacyDocumentNumber");

ALTER TABLE "stock_legacy_references"
    ADD CONSTRAINT "stock_legacy_references_stockMovementId_fkey"
    FOREIGN KEY ("stockMovementId") REFERENCES "stock_movements"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
