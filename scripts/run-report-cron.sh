#!/bin/sh
cd /home/sysadmin/msg2026 || exit 1
CRON_VALUE=$(sed -n 's/^CRON_SECRET=//p' .env.vm | tail -1)
[ -n "$CRON_VALUE" ] || exit 1
curl -fsS --max-time 300 -H "Authorization: Bearer $CRON_VALUE" http://127.0.0.1:3006/api/cron/reports
