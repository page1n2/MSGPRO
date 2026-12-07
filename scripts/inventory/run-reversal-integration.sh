#!/bin/sh
set -eu

builder_image="${1:-msg2026-builder:phase1-reversal-20261116}"
temp_db="mes_reversal_test_$(date +%Y%m%d%H%M%S)"
case "$temp_db" in
  mes_reversal_test_*) ;;
  *) echo "Unsafe temporary database name" >&2; exit 1 ;;
esac

db_user="$(docker inspect mes-db --format '{{range .Config.Env}}{{println .}}{{end}}' | sed -n 's/^POSTGRES_USER=//p' | head -n 1)"
[ -n "$db_user" ] || db_user="postgres"
network="$(docker inspect mes-app --format '{{range $name, $_ := .NetworkSettings.Networks}}{{println $name}}{{end}}' | head -n 1)"
live_url="$(docker inspect mes-app --format '{{range .Config.Env}}{{println .}}{{end}}' | sed -n 's/^DATABASE_URL=//p' | head -n 1)"
[ -n "$network" ] && [ -n "$live_url" ]

cleanup() {
  docker exec mes-db psql -v ON_ERROR_STOP=1 -U "$db_user" -d postgres -c \
    "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$temp_db' AND pid <> pg_backend_pid();" >/dev/null
  docker exec mes-db dropdb -U "$db_user" --if-exists "$temp_db"
}
trap cleanup EXIT INT TERM

docker exec mes-db createdb -U "$db_user" "$temp_db"
url_prefix="${live_url%/*}"
case "$live_url" in
  *\?*) test_url="$url_prefix/$temp_db?${live_url#*\?}" ;;
  *) test_url="$url_prefix/$temp_db" ;;
esac

docker run --rm --network "$network" -e DATABASE_URL="$test_url" "$builder_image" sh -lc \
  'npx prisma db push --skip-generate && npx tsx scripts/inventory/test-adjustment-workflow.ts'
