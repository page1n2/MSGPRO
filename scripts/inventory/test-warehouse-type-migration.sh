#!/bin/sh
set -eu

temp_db="mes_warehouse_type_test_$(date +%Y%m%d%H%M%S)"
case "$temp_db" in
  mes_warehouse_type_test_*) ;;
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
docker exec -i mes-db psql -v ON_ERROR_STOP=1 -U "$db_user" -d "$temp_db" <<'SQL' >/dev/null
CREATE TABLE "warehouses" (
  "id" TEXT PRIMARY KEY,
  "code" TEXT NOT NULL UNIQUE,
  "name" TEXT NOT NULL,
  "type" TEXT
);
INSERT INTO "warehouses" ("id", "code", "name", "type") VALUES
  ('1','WH-RECEIVING','Receiving Area','RECEIVING'),
  ('2','WH-QUARANTINE','Quarantine Area','QUARANTINE'),
  ('3','WH-MAIN','Main Warehouse','MAIN'),
  ('4','WH-WIP','WIP Warehouse','WIP'),
  ('5','WH-FG','Finished Goods Warehouse','FINISHED_GOODS'),
  ('6','WH-HOLD','Hold Area','HOLD'),
  ('7','WH-SHIPPING','Shipping Staging','SHIPPING'),
  ('8','WH-SCRAP','Scrap Area','SCRAP');
SQL

{
  printf '%s\n' 'BEGIN;'
  cat prisma/migrations/20261117100000_standardize_warehouse_types/migration.sql
  printf '%s\n' 'ROLLBACK;'
} | docker exec -i mes-db psql -v ON_ERROR_STOP=1 -U "$db_user" -d "$temp_db" >/dev/null

legacy_after_rollback="$(docker exec mes-db psql -At -U "$db_user" -d "$temp_db" -c \
  "SELECT count(*) FROM \"warehouses\" WHERE \"type\" IN ('MAIN','HOLD');")"
[ "$legacy_after_rollback" = "2" ] || { echo "Warehouse migration rollback did not restore legacy types" >&2; exit 1; }

cat prisma/migrations/20261117100000_standardize_warehouse_types/migration.sql | \
  docker exec -i mes-db psql -v ON_ERROR_STOP=1 -U "$db_user" -d "$temp_db" >/dev/null

canonical_count="$(docker exec mes-db psql -At -U "$db_user" -d "$temp_db" -c \
  "SELECT count(DISTINCT \"type\") FROM \"warehouses\";")"
legacy_count="$(docker exec mes-db psql -At -U "$db_user" -d "$temp_db" -c \
  "SELECT count(*) FROM \"warehouses\" WHERE \"type\" IN ('MAIN','HOLD');")"
mapped_count="$(docker exec mes-db psql -At -U "$db_user" -d "$temp_db" -c \
  "SELECT count(*) FROM \"warehouses\" WHERE (\"code\"='WH-MAIN' AND \"type\"='RAW_MATERIAL') OR (\"code\"='WH-HOLD' AND \"type\"='OQC_HOLD');")"
[ "$canonical_count" = "8" ] && [ "$legacy_count" = "0" ] && [ "$mapped_count" = "2" ] || {
  echo "Warehouse type mapping failed" >&2
  exit 1
}

if docker exec mes-db psql -v ON_ERROR_STOP=1 -U "$db_user" -d "$temp_db" -c \
  "INSERT INTO \"warehouses\" (\"id\",\"code\",\"name\",\"type\") VALUES ('9','WH-STORE','Retail Store','RETAIL_STORE');" >/dev/null 2>&1; then
  echo "Warehouse type constraint accepted an unsupported retail type" >&2
  exit 1
fi

printf '{"passed":true,"rollbackLegacyTypes":%s,"canonicalTypes":%s,"mappedLegacyRows":%s}\n' \
  "$legacy_after_rollback" "$canonical_count" "$mapped_count"
