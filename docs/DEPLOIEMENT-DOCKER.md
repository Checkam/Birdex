# Bascule de Birdex vers Docker (plan à valider)

Principe : **bleu/vert**. Le conteneur tourne sur `127.0.0.1:10005` à côté de
l'ancienne app (`screen` Birdex, port 10004). nginx bascule de l'une à
l'autre : le retour arrière se fait en remettant l'ancienne config nginx.

Coupure estimée : **2 à 3 minutes** d'écriture impossible (de l'arrêt de
l'ancienne app au rechargement de nginx). La lecture du site redevient
normale dès le rechargement.

## 0. Préparation (sans coupure, la veille ou juste avant)

```bash
# Code : clone séparé, ~/Birdex reste intact pour le retour arrière
git clone https://github.com/Checkam/Birdex.git ~/birdex-app
cd ~/birdex-app && git checkout main        # après fusion de docker-migration

# Dossier de données hors de /home (nginx doit pouvoir lire les photos)
sudo mkdir -p /srv/birdex/data/photos
sudo chown -R ubuntu:ubuntu /srv/birdex
chmod 711 /srv/birdex /srv/birdex/data      # traversable, pas listable
chmod 755 /srv/birdex/data/photos

cp .env.example .env && chmod 600 .env       # puis renseigner BIRDEX_ADMIN_PASSWORD si besoin
# BIRDEX_DATA_HOST=/srv/birdex/data  BIRDEX_PORT=10005  BIRDEX_X_ACCEL_PREFIX=/_birdex_photos

sudo docker compose build
sudo cp /etc/nginx/sites-available/birdex.bzh-cloud.fr ~/Birdex-backups/nginx-birdex-avant-docker.conf
```

## 1. Bascule

```bash
# a) Arrêter l'ancienne app (les écritures s'arrêtent) — PID de "python3 app.py"
sudo kill <PID>            # le screen "Birdex" reste ouvert, on ne relance rien

# b) Sauvegarde (API backup SQLite) + .secret_key, integrity_check, comptes
TS=$(date -u +%Y%m%d-%H%M%S); B=~/Birdex-backups/pre-docker-$TS; mkdir -p $B
python3 - "$B" <<'EOF'
import sqlite3, sys
b = sys.argv[1]
s = sqlite3.connect("file:/home/ubuntu/Birdex/ornithedex_v2.db?mode=ro", uri=True)
d = sqlite3.connect(b + "/ornithedex_v2.db"); s.backup(d)
t = sqlite3.connect("/srv/birdex/data/ornithedex_v2.db"); s.backup(t)   # copie pour Docker
for c, name in ((d, "sauvegarde"), (t, "données Docker")):
    print(name, c.execute("PRAGMA integrity_check").fetchone()[0],
          {x: c.execute(f"select count(*) from {x}").fetchone()[0] for x in ("users", "discoveries", "photos")})
EOF
cp -p ~/Birdex/.secret_key $B/secret_key
install -m 600 ~/Birdex/.secret_key /srv/birdex/data/.secret_key   # même clé : personne n'est déconnecté
chmod 600 /srv/birdex/data/ornithedex_v2.db

# c) Photos de la base vers le disque (idempotent, ne touche pas aux données en base)
cd ~/birdex-app && sudo docker compose run --rm --no-deps birdex python scripts/migrate_photos_to_disk.py

# d) Démarrage + vérifications locales
sudo docker compose up -d
sudo docker inspect -f '{{.State.Health.Status}}' birdex      # attendre "healthy"
curl -s http://127.0.0.1:10005/healthz

# e) nginx : config de deploy/nginx-birdex.bzh-cloud.fr.conf
#    (proxy_pass 127.0.0.1:10005, location internal /_birdex_photos/, client_max_body_size 20m)
sudo cp deploy/nginx-birdex.bzh-cloud.fr.conf /etc/nginx/sites-available/birdex.bzh-cloud.fr
sudo nginx -t && sudo systemctl reload nginx
```

## 2. Vérifications après bascule

- `https://birdex.bzh-cloud.fr` répond, connexion OK, photos affichées.
- Enregistrer une observation avec photo depuis un téléphone, la retrouver
  après rechargement ; vérifier qu'elle est dans `/srv/birdex/data/photos/`.
- Comptes users / discoveries / photos identiques à la sauvegarde de l'étape b.
- `sudo docker logs --tail 50 birdex` sans erreur.

## 3. Retour arrière

**Rapide (le problème vient de Docker ou de nginx)** : remettre l'ancienne
config nginx, arrêter le conteneur, relancer la NOUVELLE version du code
hors Docker sur les mêmes données (elle sait lire les anciens et les nouveaux
mots de passe) :

```bash
sudo cp ~/Birdex-backups/nginx-birdex-avant-docker.conf /etc/nginx/sites-available/birdex.bzh-cloud.fr
cd ~/birdex-app && sudo docker compose down
sudo screen -S Birdex -p 0 -X stuff "cd /home/ubuntu/birdex-app && BIRDEX_DATA_DIR=/srv/birdex/data BIRDEX_TRUST_PROXY=1 /home/ubuntu/Birdex/.BirdexEnv/bin/python3 app.py\n"
sudo nginx -t && sudo systemctl reload nginx
# (le screen tourne en root : avant de relancer Docker plus tard,
#  sudo chown -R ubuntu:ubuntu /srv/birdex/data)
```

**Complet (le problème vient du nouveau code)** : revenir à l'ancienne app
`~/Birdex` (base d'avant la bascule, jamais modifiée) avec l'ancienne config
nginx. Les observations faites depuis la bascule ne sont pas dans cette base :
elles sont dans `/srv/birdex/data/ornithedex_v2.db` (photos comprises tant que
`BIRDEX_PHOTO_DB_COPY=1`) et doivent être réintégrées à la main. Les comptes
qui se sont connectés depuis la bascule ont un mot de passe au nouveau format
(scrypt), que l'ancien code ne sait pas vérifier : réinitialisation par
l'admin nécessaire.

## 4. Après quelques semaines

- Passer `BIRDEX_PHOTO_DB_COPY=0` dans `.env` puis `sudo docker compose up -d`
  (la base cesse de grossir ; le retour à l'ancien code n'est alors plus possible
  sans perte des nouvelles photos).
- Vider `/srv/birdex/data/photos/.trash/` après vérification.
- Les sauvegardes doivent inclure `/srv/birdex/data/photos/` en plus de la base.

## 5. Sauvegardes quotidiennes

`scripts/backup_birdex.sh` (API backup SQLite + integrity_check + comptes,
`.secret_key`, archive des photos, sommes SHA-256) dans
`~/Birdex-backups/daily/AAAAMMJJ-HHMMSS/`, 14 jours gardés. La rotation ne
supprime que les dossiers créés par le script (marqueur `.birdex-daily`).

```bash
crontab -e   # utilisateur ubuntu
17 3 * * * /home/ubuntu/birdex-app/scripts/backup_birdex.sh >> /home/ubuntu/Birdex-backups/daily.log 2>&1
```

Environ 22 Mo par jour aujourd'hui (≈ 300 Mo pour 14 jours). Pensez à une
copie hors du VPS (par exemple rapatriement régulier sur le PC).
