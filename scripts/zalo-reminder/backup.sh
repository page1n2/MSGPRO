#!/bin/sh
set -eu
STAMP=$(date +%Y%m%d-%H%M)
DEST="/home/sysadmin/zalo-prechange-$STAMP"
mkdir -p "$DEST"
sudo docker exec mes-db pg_dump -U mes -d mes -Fc -f /tmp/mes-zalo-backup.dump
sudo docker cp mes-db:/tmp/mes-zalo-backup.dump "$DEST/mes.dump"
sudo docker exec mes-db rm -f /tmp/mes-zalo-backup.dump
sudo chown sysadmin:sysadmin "$DEST/mes.dump"
tar -C /home/sysadmin -czf "$DEST/msg2026-source.tar.gz" \
  --exclude=msg2026/node_modules --exclude=msg2026/.next --exclude=msg2026/backups msg2026
sha256sum "$DEST/mes.dump" "$DEST/msg2026-source.tar.gz" > "$DEST/SHA256SUMS"
echo "$DEST"
