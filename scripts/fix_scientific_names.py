#!/usr/bin/env python3
"""Corrige les noms scientifiques de static/oiseau.json à partir de la liste IOC.

Dans oiseau.json, ~90 % des espèces avaient pour « nom scientifique » le nom
français (parfois collé à un nom alternatif : « Bécasseau à cou rouxBécasseau à
col roux »). Ce script retrouve le vrai nom latin via la liste multilingue du
IOC World Bird List (colonne French), en comparant les noms sans accents ni
ponctuation. Quand aucune correspondance n'est trouvée, le nom scientifique
reprend le nom français (le front ne l'affiche pas dans ce cas).

L'ordre, les noms français et les régions ne changent pas : les numéros des
oiseaux (qui dépendent de l'ordre et du tri par région) restent identiques.

Usage :
    pip install openpyxl
    python3 scripts/fix_scientific_names.py "Multiling IOC 15.2.xlsx"
    python3 scripts/build_birds_min.py
puis incrémenter BIRDS_DATA_VERSION dans static/app.js et templates/share.html.

Source : https://www.worldbirdnames.org/ioc-lists/master-list-2/
"""
import json
import os
import re
import sys
import unicodedata

import openpyxl

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'static', 'oiseau.json')

# Espèces françaises absentes de la colonne French de l'IOC sous ce nom
MANUAL = {
    'Grand Gravelot': 'Charadrius hiaticula',
    'Petit Gravelot': 'Charadrius dubius',
    'Pinson des arbres africain': 'Fringilla spodiogenys',
    'Sterne à dos pâle': 'Thalasseus albididorsalis',
}


def norm(s):
    s = (s or '').replace('’', "'").replace('ʼ', "'")
    s = s.replace('œ', 'oe').replace('Œ', 'Oe').replace('æ', 'ae')
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()
    s = re.sub(r"[^a-z ]", ' ', s.replace("'", ' ').replace('-', ' '))
    return re.sub(r'\s+', ' ', s).strip()


def main(xlsx):
    ws = openpyxl.load_workbook(xlsx, read_only=True).active
    rows = ws.iter_rows(values_only=True)
    header = next(rows)
    fr_col = header.index('French')
    sci_col = next(i for i, h in enumerate(header) if str(h).startswith('IOC_'))
    by_french = {}
    for r in rows:
        if r[fr_col] and r[sci_col]:
            by_french.setdefault(norm(r[fr_col]), r[sci_col].strip())

    with open(SRC, encoding='utf-8', newline='') as f:
        text = f.read()
    newline = '\r\n' if '\r\n' in text[:200] else '\n'  # garder les fins de ligne du fichier
    birds = json.loads(text)

    matched = 0
    for b in birds:
        name = b['nom_francais']
        raw = b.get('nom_scientifique') or ''
        candidates = [name]
        if raw != name and raw.startswith(name):
            candidates.append(raw[len(name):])  # nom alternatif collé
        sci = MANUAL.get(name)
        for c in candidates:
            if sci:
                break
            sci = by_french.get(norm(c))
        if sci:
            matched += 1
        b['nom_scientifique'] = sci or name

    with open(SRC, 'w', encoding='utf-8', newline=newline) as f:
        f.write(json.dumps(birds, ensure_ascii=False, indent=2))
    print(f'{matched}/{len(birds)} noms scientifiques trouvés')


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
