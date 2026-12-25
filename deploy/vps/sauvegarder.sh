#!/bin/sh
# Sauvegarde complète de la base (données, comptes, réglages) et des photos.
# Lancée chaque nuit par cron et avant chaque mise à jour. Garde 14 jours.
# À copier aussi hors du VPS : une copie sur la même machine ne protège pas d'une panne du disque.
set -eu
DEST=${DEST:-/opt/fiveschool/sauvegardes}
STAMP=$(date +%Y-%m-%d_%H%M%S)
mkdir -p "$DEST"
chmod 700 "$DEST"
cd "${SB:-/opt/fiveschool/supabase}"

docker compose exec -T db pg_dumpall -U supabase_admin --clean --if-exists | gzip > "$DEST/base_$STAMP.sql.gz.part"
mv "$DEST/base_$STAMP.sql.gz.part" "$DEST/base_$STAMP.sql.gz"
if [ -d volumes/storage ]; then tar -czf "$DEST/photos_$STAMP.tar.gz" -C volumes storage; fi

find "$DEST" -name 'base_*.sql.gz' -mtime +14 -delete
find "$DEST" -name 'photos_*.tar.gz' -mtime +14 -delete
echo "Sauvegarde : $DEST/base_$STAMP.sql.gz"
