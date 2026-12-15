#!/usr/bin/env python3
"""Génère static/oiseaux.min.json (liste envoyée au navigateur) depuis static/oiseau.json.

Retire le champ `url` (inutilisé côté client) et compacte le JSON :
~2 Mo -> ~0,95 Mo (~96 Ko en gzip). L'ordre est conservé (le numéro d'un
oiseau dépend de sa position). Relancer après toute modification de
oiseau.json, puis incrémenter BIRDS_DATA_VERSION dans static/app.js.
"""
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'static', 'oiseau.json')
DST = os.path.join(ROOT, 'static', 'oiseaux.min.json')
KEEP = ('nom_francais', 'nom_scientifique', 'regions')

with open(SRC, encoding='utf-8') as f:
    birds = json.load(f)
slim = [{k: b[k] for k in KEEP if k in b} for b in birds]
with open(DST, 'w', encoding='utf-8') as f:
    json.dump(slim, f, ensure_ascii=False, separators=(',', ':'))
print(f"{len(slim)} oiseaux -> {os.path.relpath(DST, ROOT)} ({os.path.getsize(DST) // 1024} Ko)")
