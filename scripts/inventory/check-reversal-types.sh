#!/bin/sh
set -eu

npx tsc --noEmit >/tmp/tsc-reversal.log 2>&1 || true
printf 'TOTAL_ERRORS='
grep -c 'error TS' /tmp/tsc-reversal.log || true
echo 'REVERSAL_ERRORS'
grep -E 'stock-ledger|inventory-adjustment-workflow-dialog|adjustments/.*/reverse' /tmp/tsc-reversal.log || true
