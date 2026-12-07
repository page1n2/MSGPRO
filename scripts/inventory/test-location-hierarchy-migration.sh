#!/bin/sh
set -eu

temp_db="mes_location_hierarchy_test_$(date +%Y%m%d%H%M%S)"
case "$temp_db" in
  mes_location_hierarchy_test_*) ;;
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
CREATE TABLE "warehouses" ("id" TEXT PRIMARY KEY, "code" TEXT NOT NULL UNIQUE);
INSERT INTO "warehouses" ("id", "code") VALUES ('wh-1', 'WH-MAIN'), ('wh-2', 'WH-WIP');
SQL

{
  printf '%s\n' 'BEGIN;'
  cat prisma/migrations/20261117113000_add_warehouse_location_hierarchy/migration.sql
  printf '%s\n' 'ROLLBACK;'
} | docker exec -i mes-db psql -v ON_ERROR_STOP=1 -U "$db_user" -d "$temp_db" >/dev/null

rollback_tables="$(docker exec mes-db psql -At -U "$db_user" -d "$temp_db" -c \
  "SELECT count(*) FROM pg_tables WHERE schemaname='public' AND tablename IN ('warehouse_zones','warehouse_aisles','warehouse_racks','warehouse_shelves','warehouse_bins');")"
[ "$rollback_tables" = "0" ] || { echo "Location rollback left $rollback_tables tables behind" >&2; exit 1; }

cat prisma/migrations/20261117113000_add_warehouse_location_hierarchy/migration.sql | \
  docker exec -i mes-db psql -v ON_ERROR_STOP=1 -U "$db_user" -d "$temp_db" >/dev/null

docker exec -i mes-db psql -v ON_ERROR_STOP=1 -U "$db_user" -d "$temp_db" <<'SQL' >/dev/null
INSERT INTO "warehouse_zones" ("id","warehouseId","code","name") VALUES ('z1','wh-1','RM','Raw Material');
INSERT INTO "warehouse_aisles" ("id","warehouseId","zoneId","code","name") VALUES ('a1','wh-1','z1','A01','Aisle 01');
INSERT INTO "warehouse_racks" ("id","warehouseId","aisleId","code","name") VALUES ('r1','wh-1','a1','R01','Rack 01');
INSERT INTO "warehouse_shelves" ("id","warehouseId","rackId","code","name") VALUES ('s1','wh-1','r1','S01','Shelf 01');
INSERT INTO "warehouse_bins" ("id","warehouseId","shelfId","code","name","locationCode")
VALUES ('b1','wh-1','s1','B01','Bin 01','RM/A01/R01/S01/B01');
SQL

table_count="$(docker exec mes-db psql -At -U "$db_user" -d "$temp_db" -c \
  "SELECT count(*) FROM pg_tables WHERE schemaname='public' AND tablename IN ('warehouse_zones','warehouse_aisles','warehouse_racks','warehouse_shelves','warehouse_bins');")"
fk_count="$(docker exec mes-db psql -At -U "$db_user" -d "$temp_db" -c \
  "SELECT count(*) FROM pg_constraint WHERE conname LIKE 'warehouse_%_fkey';")"
[ "$table_count" = "5" ] && [ "$fk_count" = "9" ] || {
  echo "Expected 5 hierarchy tables and 9 foreign keys; found $table_count and $fk_count" >&2
  exit 1
}

if docker exec mes-db psql -v ON_ERROR_STOP=1 -U "$db_user" -d "$temp_db" -c \
  "INSERT INTO \"warehouse_bins\" (\"id\",\"warehouseId\",\"shelfId\",\"code\",\"name\",\"locationCode\") VALUES ('b2','wh-1','s1','B02','Duplicate path','RM/A01/R01/S01/B01');" >/dev/null 2>&1; then
  echo "Warehouse-scoped location code uniqueness was not enforced" >&2
  exit 1
fi

if docker exec mes-db psql -v ON_ERROR_STOP=1 -U "$db_user" -d "$temp_db" -c \
  "DELETE FROM \"warehouse_zones\" WHERE \"id\"='z1';" >/dev/null 2>&1; then
  echo "Hierarchy parent delete restriction was not enforced" >&2
  exit 1
fi

printf '{"passed":true,"rollbackTables":%s,"hierarchyTables":%s,"foreignKeys":%s,"location":"RM/A01/R01/S01/B01"}\n' \
  "$rollback_tables" "$table_count" "$fk_count"
