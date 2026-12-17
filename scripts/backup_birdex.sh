#!/bin/bash
# Sauvegarde quotidienne de Birdex (à lancer par cron, utilisateur ubuntu).
#   - base : API backup de SQLite (cohérente même pendant une écriture), puis
#     PRAGMA integrity_check et comptes users / discoveries / photos
#   - .secret_key
#   - photos : archive tar.gz du dossier photos (corbeille .trash comprise)
# Rotation : garde les KEEP_DAYS dernières sauvegardes. Ne supprime QUE des
# dossiers créés par ce script (marqueur .birdex-daily) dans DEST.
#
# Variables : BIRDEX_DATA (défaut /srv/birdex/data),
#             BIRDEX_BACKUP_DEST (défaut ~/Birdex-backups/daily), KEEP_DAYS (14)
set -euo pipefail
umask 077

DATA="${BIRDEX_DATA:-/srv/birdex/data}"
DEST="${BIRDEX_BACKUP_DEST:-$HOME/Birdex-backups/daily}"
KEEP_DAYS="${KEEP_DAYS:-14}"
TS="$(date -u +%Y%m%d-%H%M%S)"
OUT="$DEST/$TS"
log() { echo "$(date -u '+%F %T') $*"; }

mkdir -p "$DEST"
mkdir "$OUT"
touch "$OUT/.birdex-daily"

python3 - "$DATA/ornithedex_v2.db" "$OUT/ornithedex_v2.db" <<'PY'
import json, sqlite3, sys
src, dst = sys.argv[1], sys.argv[2]
s = sqlite3.connect(f"file:{src}?mode=ro", uri=True, timeout=60)
d = sqlite3.connect(dst)
s.backup(d)
s.close()
check = d.execute("PRAGMA integrity_check").fetchone()[0]
counts = {t: d.execute(f"select count(*) from {t}").fetchone()[0] for t in ("users", "discoveries", "photos")}
d.execute("PRAGMA journal_mode=DELETE")  # fichier unique, autonome
d.close()
json.dump({"integrity": check, "counts": counts}, open(dst.rsplit("/", 1)[0] + "/check.json", "w"))
print(f"integrity={check} counts={counts}")
if check != "ok":
    sys.exit(2)
PY

cp "$DATA/.secret_key" "$OUT/secret_key"
if [ -d "$DATA/photos" ]; then
  tar -C "$DATA" -czf "$OUT/photos.tar.gz" photos
fi
( cd "$OUT" && sha256sum ornithedex_v2.db secret_key $( [ -f photos.tar.gz ] && echo photos.tar.gz ) > SHA256SUMS )
log "sauvegarde OK : $OUT ($(du -sh "$OUT" | cut -f1))"

# Rotation : uniquement les dossiers AAAAMMJJ-HHMMSS portant le marqueur
mapfile -t ours < <(find "$DEST" -mindepth 1 -maxdepth 1 -type d -regextype posix-extended -regex '.*/[0-9]{8}-[0-9]{6}' \
                     -exec test -f '{}/.birdex-daily' ';' -print | sort)
excess=$(( ${#ours[@]} - KEEP_DAYS ))
for (( i = 0; i < excess; i++ )); do
  log "rotation : suppression de ${ours[$i]}"
  rm -rf -- "${ours[$i]}"
done
