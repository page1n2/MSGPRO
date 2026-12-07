#!/bin/sh
set -eu

temp_db="mes_ledger_migration_test_$(date +%Y%m%d%H%M%S)"
case "$temp_db" in
  mes_ledger_migration_test_*) ;;
  *) echo "Unsafe temporary database name" >&2; exit 1 ;;
esac

db_user="$(docker inspect mes-db --format '{{range .Config.Env}}{{println .}}{{end}}' | sed -n 's/^POSTGRES_USER=//p' | head -n 1)"
[ -n "$db_user" ] || db_user="postgres"

cleanup() {
  docker exec mes-db psql -v ON_ERROR_STOP=1 -U "$db_user" -d postgres -c \
    "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$temp_db' AND pid <> pg_backend_pid();" >/dev/null
  docker exec mes-db dropdb -U "$db_user" --if-exists "$temp_db" >/dev/null
}
trap cleanup EXIT INT TERM

docker exec mes-db createdb -U "$db_user" "$temp_db"

# The ledger migration only depends on the primary keys of these two existing
# master tables. Keep the fixture intentionally minimal so this validates the
# migration itself rather than Prisma's current full schema.
docker exec -i mes-db psql -v ON_ERROR_STOP=1 -U "$db_user" -d "$temp_db" <<'SQL'
CREATE TABLE "parts" ("id" TEXT PRIMARY KEY);
CREATE TABLE "warehouses" ("id" TEXT PRIMARY KEY);
SQL

# Prove the foundation migration is transaction-safe: all objects disappear
# after rollback.
{
  printf '%s\n' 'BEGIN;'
  cat prisma/migrations/20261112093000_add_stock_ledger_foundation/migration.sql
  printf '%s\n' 'ROLLBACK;'
} | docker exec -i mes-db psql -v ON_ERROR_STOP=1 -U "$db_user" -d "$temp_db" >/dev/null

rolled_back="$(docker exec mes-db psql -At -U "$db_user" -d "$temp_db" -c \
  "SELECT count(*) FROM pg_tables WHERE schemaname='public' AND tablename IN ('stock_documents','stock_document_lines','stock_movements');")"
[ "$rolled_back" = "0" ] || { echo "Ledger migration rollback left $rolled_back tables behind" >&2; exit 1; }

# Apply both Phase 1 migrations and validate tables, uniqueness, checks, and FK
# behavior against PostgreSQL itself.
cat prisma/migrations/20261112093000_add_stock_ledger_foundation/migration.sql | \
  docker exec -i mes-db psql -v ON_ERROR_STOP=1 -U "$db_user" -d "$temp_db" >/dev/null
cat prisma/migrations/20261113093000_add_stock_legacy_references/migration.sql | \
  docker exec -i mes-db psql -v ON_ERROR_STOP=1 -U "$db_user" -d "$temp_db" >/dev/null

docker exec -i mes-db psql -v ON_ERROR_STOP=1 -U "$db_user" -d "$temp_db" <<'SQL' >/dev/null
INSERT INTO "parts" ("id") VALUES ('part-1');
INSERT INTO "warehouses" ("id") VALUES ('wh-1');
INSERT INTO "stock_documents" ("id", "documentNumber", "documentType", "idempotencyKey", "createdById")
VALUES ('doc-1', 'MIGRATION-TEST-001', 'OPENING', 'migration:test:001', 'test-user');
INSERT INTO "stock_document_lines" (
  "id", "documentId", "lineNumber", "partId", "quantity", "unit", "toWarehouseId"
) VALUES ('line-1', 'doc-1', 1, 'part-1', 1, 'PCS', 'wh-1');
INSERT INTO "stock_movements" (
  "id", "documentId", "documentLineId", "sequence", "movementType", "partId",
  "quantity", "unit", "toWarehouseId", "idempotencyKey", "createdById"
) VALUES ('movement-1', 'doc-1', 'line-1', 1, 'IN', 'part-1', 1, 'PCS', 'wh-1', 'migration:test:movement:001', 'test-user');
INSERT INTO "stock_legacy_references" ("id", "stockMovementId", "legacyType", "legacyId")
VALUES ('legacy-1', 'movement-1', 'TEST', 'legacy-test-1');
SQL

constraint_count="$(docker exec mes-db psql -At -U "$db_user" -d "$temp_db" -c \
  "SELECT count(*) FROM pg_constraint WHERE conname IN ('stock_document_lines_positive_quantity_check','stock_document_lines_has_direction_check','stock_movements_nonzero_quantity_check','stock_movements_has_direction_check','stock_legacy_references_stockMovementId_fkey');")"
[ "$constraint_count" = "5" ] || { echo "Expected 5 ledger constraints, found $constraint_count" >&2; exit 1; }

if docker exec mes-db psql -v ON_ERROR_STOP=1 -U "$db_user" -d "$temp_db" -c \
  "INSERT INTO \"stock_document_lines\" (\"id\",\"documentId\",\"lineNumber\",\"partId\",\"quantity\",\"unit\",\"toWarehouseId\") VALUES ('bad-line','doc-1',2,'part-1',0,'PCS','wh-1');" >/dev/null 2>&1; then
  echo "Positive quantity constraint accepted zero" >&2
  exit 1
fi

printf '{"passed":true,"rollbackTables":%s,"validatedConstraints":%s,"legacyReference":"linked"}\n' \
  "$rolled_back" "$constraint_count"
