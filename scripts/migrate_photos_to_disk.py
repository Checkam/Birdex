#!/usr/bin/env python3
"""Copie les photos stockées en base (base64) vers des fichiers sur disque.

- Idempotent : ne traite que les photos sans fichier (file_name vide ou
  fichier absent). On peut le relancer autant de fois que nécessaire.
- Ne supprime ni ne modifie AUCUNE donnée image en base : photo_data et
  photo_thumbnail restent intacts (retour arrière toujours possible). Seules
  les colonnes file_name / thumb_name sont renseignées.
- Image complète : octets d'origine conservés (aucune perte de qualité),
  réencodés en WebP seulement s'ils contiennent des métadonnées EXIF.
  Miniature : WebP 400 px générée à partir de l'image complète.

Usage :
  python3 scripts/migrate_photos_to_disk.py --db /data/ornithedex_v2.db \\
      --photo-dir /data/photos [--dry-run]
Sans arguments, utilise BIRDEX_DB_PATH / BIRDEX_PHOTO_DIR / BIRDEX_DATA_DIR
comme l'application.
"""
import argparse
import base64
import io
import os
import sqlite3
import sys
import uuid

from PIL import Image, ImageOps

THUMB_MAX = (400, 400)


def decode(data_url):
    payload = data_url.split(',', 1)[1] if data_url.startswith('data:') and ',' in data_url else data_url
    return base64.b64decode(payload)


def write_atomic(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = f"{path}.tmp-{uuid.uuid4().hex}"
    with open(tmp, 'wb') as f:
        f.write(data)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, path)


def to_rgb(img):
    img = ImageOps.exif_transpose(img)
    if img.mode in ('RGBA', 'LA', 'P'):
        img = img.convert('RGBA')
        bg = Image.new('RGB', img.size, (255, 255, 255))
        bg.paste(img, mask=img.split()[-1])
        return bg
    return img.convert('RGB') if img.mode != 'RGB' else img


def webp(img, max_size, quality):
    out = img.copy()
    out.thumbnail(max_size, Image.Resampling.LANCZOS)
    buf = io.BytesIO()
    out.save(buf, format='WEBP', quality=quality, method=4)
    return buf.getvalue()


def main():
    data_dir = os.environ.get('BIRDEX_DATA_DIR', os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--db', default=os.environ.get('BIRDEX_DB_PATH', os.path.join(data_dir, 'ornithedex_v2.db')))
    ap.add_argument('--photo-dir', default=os.environ.get('BIRDEX_PHOTO_DIR', os.path.join(data_dir, 'photos')))
    ap.add_argument('--dry-run', action='store_true', help="n'écrit rien, affiche ce qui serait fait")
    args = ap.parse_args()

    conn = sqlite3.connect(args.db, timeout=30)
    conn.row_factory = sqlite3.Row
    cols = [r[1] for r in conn.execute("PRAGMA table_info(photos)")]
    missing = [c for c in ('file_name', 'thumb_name', 'upload_hash') if c not in cols]
    if missing:
        if args.dry_run:
            print(f"(dry-run) colonnes à ajouter : {missing}")
        else:
            for c in missing:
                conn.execute(f"ALTER TABLE photos ADD COLUMN {c} TEXT")
            conn.commit()

    sel_cols = "id, user_id, photo_data" + ("" if missing else ", file_name, thumb_name")
    rows = conn.execute(f"SELECT {sel_cols} FROM photos ORDER BY id").fetchall()
    done = skipped = failed = 0
    for row in rows:
        fname = None if missing else row['file_name']
        tname = None if missing else row['thumb_name']
        if fname and tname and os.path.isfile(os.path.join(args.photo_dir, fname)) \
                and os.path.isfile(os.path.join(args.photo_dir, tname)):
            skipped += 1
            continue
        if not row['photo_data']:
            print(f"photo {row['id']}: aucune donnée en base et pas de fichier", file=sys.stderr)
            failed += 1
            continue
        try:
            raw = decode(row['photo_data'])
            img = Image.open(io.BytesIO(raw))
            img.load()
            fmt = (img.format or 'JPEG').upper()
            if img.info.get('exif') or fmt not in ('JPEG', 'WEBP', 'PNG'):
                full, ext = webp(to_rgb(img), (1600, 1600), 85), 'webp'
            else:
                full, ext = raw, {'JPEG': 'jpg', 'WEBP': 'webp', 'PNG': 'png'}[fmt]
            thumb = webp(to_rgb(img), THUMB_MAX, 75)
            key = uuid.uuid4().hex
            fname = f"{int(row['user_id'])}/{key}.{ext}"
            tname = f"{int(row['user_id'])}/{key}_t.webp"
            if args.dry_run:
                print(f"(dry-run) photo {row['id']} -> {fname} ({len(full)} o), {tname} ({len(thumb)} o)")
                done += 1
                continue
            write_atomic(os.path.join(args.photo_dir, fname), full)
            write_atomic(os.path.join(args.photo_dir, tname), thumb)
            # Vérification : les fichiers se relisent comme des images
            Image.open(os.path.join(args.photo_dir, fname)).verify()
            Image.open(os.path.join(args.photo_dir, tname)).verify()
            conn.execute("UPDATE photos SET file_name = ?, thumb_name = ? WHERE id = ?",
                         (fname, tname, row['id']))
            conn.commit()
            done += 1
        except Exception as e:  # une photo illisible n'arrête pas la migration
            print(f"photo {row['id']}: ÉCHEC {e}", file=sys.stderr)
            failed += 1

    total = len(rows)
    print(f"photos : {total} | migrées : {done} | déjà sur disque : {skipped} | échecs : {failed}")
    conn.close()
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main())
