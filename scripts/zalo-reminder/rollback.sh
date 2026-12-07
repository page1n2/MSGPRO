#!/bin/sh
set -eu
cd /home/sysadmin/msg2026
if ! sudo docker image inspect msg2026-app:pre-zalo >/dev/null 2>&1; then
  echo "Chưa có image msg2026-app:pre-zalo"
  exit 1
fi
sudo docker tag msg2026-app:pre-zalo msg2026-app:latest
sudo docker compose -f docker-compose.vm.yml up -d --no-deps --force-recreate app
sudo docker stop zalo-bot >/dev/null 2>&1 || true
sudo docker exec mes-db psql -U mes -d mes -c 'DROP TABLE IF EXISTS "zalo_send_logs", "zalo_reminders", "zalo_groups", "zalo_session", "zalo_bot_settings" CASCADE;'
echo "Đã trả website về image trước module Zalo và xóa bảng zalo_*"
