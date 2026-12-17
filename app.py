from flask import Flask, jsonify, request, render_template, session, make_response, send_from_directory, send_file, abort
import json
import sqlite3
import hashlib
import hmac
import re
import gzip
import secrets
import uuid
import os
import io
import base64
from PIL import Image, ImageOps
from werkzeug.security import generate_password_hash, check_password_hash
from werkzeug.middleware.proxy_fix import ProxyFix
from functools import lru_cache, wraps
from flask_caching import Cache
import time
from flask_cors import CORS
from datetime import datetime
import logging
import bleach

# Configuration du logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Obtenir le répertoire du script
basedir = os.path.abspath(os.path.dirname(__file__))

app = Flask(__name__,
            static_folder=os.path.join(basedir, 'static'),
            template_folder=os.path.join(basedir, 'templates'))

# ----------------------------------------------------------------------------
# Emplacements des données (configurables par variables d'environnement).
# Par défaut tout reste à côté de app.py : le lancement historique
# (screen + python3 app.py) continue de fonctionner sans rien changer.
# En Docker, BIRDEX_DATA_DIR pointe vers le volume de données (/data).
# ----------------------------------------------------------------------------
DATA_DIR = os.environ.get('BIRDEX_DATA_DIR', basedir)
DB_PATH = os.environ.get('BIRDEX_DB_PATH', os.path.join(DATA_DIR, 'ornithedex_v2.db'))
SECRET_KEY_FILE = os.environ.get('BIRDEX_SECRET_KEY_FILE', os.path.join(DATA_DIR, '.secret_key'))
PHOTO_DIR = os.environ.get('BIRDEX_PHOTO_DIR', os.path.join(DATA_DIR, 'photos'))
# Préfixe de la location nginx "internal" qui sert PHOTO_DIR (X-Accel-Redirect).
# Vide = Flask envoie lui-même le fichier (instance de test sans nginx).
X_ACCEL_PREFIX = os.environ.get('BIRDEX_X_ACCEL_PREFIX', '').rstrip('/')
# Copie de sécurité des nouvelles photos dans la base (base64), pour pouvoir
# revenir à l'ancienne version sans perdre de photo. À désactiver (0) une fois
# la migration validée, pour que la base cesse de grossir.
PHOTO_DB_COPY = os.environ.get('BIRDEX_PHOTO_DB_COPY', '1') == '1'

# Derrière nginx : faire confiance à X-Forwarded-Proto/For (HTTPS, IP réelle).
if os.environ.get('BIRDEX_TRUST_PROXY') == '1':
    app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)

# Utiliser une clé secrète persistante (stockée dans un fichier)
if os.path.exists(SECRET_KEY_FILE):
    with open(SECRET_KEY_FILE, 'r') as f:
        app.secret_key = f.read().strip()
else:
    # Générer une nouvelle clé et la sauvegarder
    app.secret_key = secrets.token_hex(32)
    fd = os.open(SECRET_KEY_FILE, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)  # lisible par l'app seule
    with os.fdopen(fd, 'w') as f:
        f.write(app.secret_key)

# Configuration des sessions avec cookies persistants
# IMPORTANT: None pour SameSite permet aux cookies de fonctionner en mode PWA
app.config['SESSION_COOKIE_SECURE'] = True  # HTTPS activé via Nginx
app.config['SESSION_COOKIE_HTTPONLY'] = True  # Sécurité contre XSS
app.config['SESSION_COOKIE_SAMESITE'] = 'Lax'  # ajusté par requête, voir adjust_session_cookie_security
app.config['PERMANENT_SESSION_LIFETIME'] = 2592000  # 30 jours en secondes

# Augmenter la limite de taille pour les POST avec images
app.config['MAX_CONTENT_LENGTH'] = 50 * 1024 * 1024  # 50 MB

# Configuration du cache
app.config['CACHE_TYPE'] = 'SimpleCache'
app.config['CACHE_DEFAULT_TIMEOUT'] = 300
cache = Cache(app)

# Configuration CORS (autoriser uniquement votre domaine en production)
# CORS : uniquement les origines de confiance. Le site, l'app mobile (Capacitor
# avec server.url) et le dev local font des requêtes same-origin, qui n'ont pas
# besoin de CORS. Ne JAMAIS remettre "*" avec supports_credentials=True : cela
# permettrait à n'importe quel site de lire l'API au nom d'un utilisateur connecté.
# Autres origines (séparées par des virgules) : variable BIRDEX_CORS_ORIGINS.
CORS_ORIGINS = [o.strip() for o in os.environ.get(
    'BIRDEX_CORS_ORIGINS', 'https://birdex.bzh-cloud.fr').split(',') if o.strip()]
CORS(app,
     supports_credentials=True,
     origins=CORS_ORIGINS,
     allow_headers=["Content-Type", "Authorization"],
     methods=["GET", "POST", "PUT", "DELETE"])

# Note: CSRF désactivé pour API REST JSON
# La sécurité est assurée par SESSION_COOKIE_HTTPONLY + SESSION_COOKIE_SAMESITE + HTTPS

# Fonction de sanitisation contre XSS
def sanitize_input(text):
    """Nettoie les entrées utilisateur pour éviter les attaques XSS"""
    if not text or not isinstance(text, str):
        return text
    return bleach.clean(text, tags=[], strip=True)

# ----------------------------------------------------------------------------
# Anti force brute : nombre d'échecs par clé (IP, ou utilisateur) sur une
# fenêtre glissante, en mémoire. Suffisant avec un seul processus gunicorn
# (voir gunicorn.conf.py) ; remis à zéro au redémarrage.
# Derrière nginx, l'IP réelle n'est connue qu'avec BIRDEX_TRUST_PROXY=1.
# ----------------------------------------------------------------------------
import threading
from collections import deque

class FailureLimiter:
    def __init__(self, max_failures, window_seconds):
        self.max_failures = max_failures
        self.window = window_seconds
        self._events = {}
        self._lock = threading.Lock()

    def _prune(self, key, now):
        q = self._events.get(key)
        while q and q[0] <= now - self.window:
            q.popleft()
        if q is not None and not q:
            del self._events[key]
        return self._events.get(key)

    def retry_after(self, key):
        """Secondes à attendre si la clé est bloquée, sinon 0."""
        now = time.monotonic()
        with self._lock:
            q = self._prune(key, now)
            if q and len(q) >= self.max_failures:
                return max(1, int(q[0] + self.window - now) + 1)
            return 0

    def record(self, key):
        now = time.monotonic()
        with self._lock:
            self._prune(key, now)
            self._events.setdefault(key, deque()).append(now)
            if len(self._events) > 50000:  # garde-fou mémoire
                self._events.clear()

LOGIN_LIMITER = FailureLimiter(max_failures=10, window_seconds=15 * 60)      # échecs de connexion / IP
REGISTER_LIMITER = FailureLimiter(max_failures=10, window_seconds=60 * 60)   # inscriptions / IP
PASSWORD_LIMITER = FailureLimiter(max_failures=5, window_seconds=15 * 60)    # mauvais mot de passe actuel / compte

def client_ip():
    return request.remote_addr or 'inconnue'

def too_many_attempts(retry_after):
    minutes = max(1, (retry_after + 59) // 60)
    resp = jsonify({"error": f"Trop de tentatives. Réessayez dans {minutes} minute(s)."})
    resp.status_code = 429
    resp.headers['Retry-After'] = str(retry_after)
    return resp

# Décorateur pour ajouter un délai de connexion
def login_delay(seconds=2):
    """Ajoute un délai avant l'exécution de la fonction pour prévenir les attaques par force brute"""
    def decorator(f):
        @wraps(f)
        def decorated_function(*args, **kwargs):
            time.sleep(seconds)
            return f(*args, **kwargs)
        return decorated_function
    return decorator


# ============================================================================
# NOUVEAU MODÈLE DE BASE DE DONNÉES (avec toutes les migrations intégrées)
# ============================================================================

def init_db():
    """Initialise la base de données avec le nouveau schéma optimisé"""
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()

    # Table des utilisateurs (COMPLÈTE avec toutes les migrations)
    c.execute('''CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        theme TEXT DEFAULT 'pokemon',
        is_admin INTEGER DEFAULT 0,
        share_token TEXT UNIQUE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )''')

    # Table des découvertes (OPTIMISÉE - stocke uniquement les métadonnées)
    c.execute('''CREATE TABLE IF NOT EXISTS discoveries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        bird_number TEXT NOT NULL,
        discovered_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id),
        UNIQUE(user_id, bird_number)
    )''')

    # Table des photos (NOUVELLE - stockage optimisé séparé)
    c.execute('''CREATE TABLE IF NOT EXISTS photos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        discovery_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        bird_number TEXT NOT NULL,
        photo_data TEXT NOT NULL,
        photo_thumbnail TEXT,
        location TEXT,
        city TEXT,
        region TEXT,
        country TEXT,
        coordinates TEXT,
        date TEXT,
        sex TEXT,
        note TEXT,
        file_size INTEGER,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (discovery_id) REFERENCES discoveries(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )''')

    # Index pour optimiser les requêtes
    c.execute('CREATE INDEX IF NOT EXISTS idx_photos_user_bird ON photos(user_id, bird_number)')
    c.execute('CREATE INDEX IF NOT EXISTS idx_photos_discovery ON photos(discovery_id)')
    c.execute('CREATE INDEX IF NOT EXISTS idx_discoveries_user ON discoveries(user_id)')

    # Table de statistiques (pour les admins)
    c.execute('''CREATE TABLE IF NOT EXISTS stats (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        action TEXT NOT NULL,
        details TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id)
    )''')

    # Table des messages (contact utilisateur -> admin)
    c.execute('''CREATE TABLE IF NOT EXISTS messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        username TEXT NOT NULL,
        subject TEXT NOT NULL,
        message TEXT NOT NULL,
        is_read INTEGER DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )''')

    # Index pour optimiser les requêtes
    c.execute('CREATE INDEX IF NOT EXISTS idx_messages_user ON messages(user_id)')
    c.execute('CREATE INDEX IF NOT EXISTS idx_messages_read ON messages(is_read)')

    # Créer le compte admin s'il n'existe pas.
    # Le mot de passe n'est JAMAIS dans le code : variable d'environnement
    # BIRDEX_ADMIN_PASSWORD, sinon mot de passe aléatoire affiché une seule fois.
    admin_username = 'admin'
    admin_exists = c.execute("SELECT id FROM users WHERE username = ?", (admin_username,)).fetchone()

    if not admin_exists:
        admin_password = os.environ.get('BIRDEX_ADMIN_PASSWORD')
        generated = not admin_password
        if generated:
            admin_password = secrets.token_urlsafe(12)
        admin_password_hash = generate_password_hash(admin_password)
        c.execute("""
            INSERT INTO users (username, password_hash, is_admin)
            VALUES (?, ?, 1)
        """, (admin_username, admin_password_hash))
        if generated:
            print(f"✓ Compte admin créé : {admin_username} / mot de passe généré : {admin_password}")
            print("  (définissez BIRDEX_ADMIN_PASSWORD pour choisir le mot de passe)")
        else:
            print(f"✓ Compte admin créé : {admin_username} (mot de passe depuis BIRDEX_ADMIN_PASSWORD)")
    else:
        print(f"✓ Compte admin existe déjà : {admin_username}")

    conn.commit()
    conn.close()
    print("OK Base de donnees initialisee avec le nouveau schema")

# Initialiser la DB au démarrage
init_db()

# Mode WAL : les lectures ne bloquent plus pendant une écriture (et
# inversement). Réglage persistant dans le fichier de base ; il crée deux
# fichiers à côté (-wal, -shm), d'où un dossier de données accessible en
# écriture. Désactivable avec BIRDEX_SQLITE_WAL=0.
def enable_wal():
    if os.environ.get('BIRDEX_SQLITE_WAL', '1') != '1':
        return
    conn = sqlite3.connect(DB_PATH, timeout=30)
    try:
        mode = conn.execute("PRAGMA journal_mode=WAL").fetchone()[0]
        logger.info(f"✓ SQLite journal_mode={mode}")
    except Exception as e:
        logger.error(f"Mode WAL impossible: {e}")
    finally:
        conn.close()

enable_wal()

# Migration: Ajouter la colonne show_map si elle n'existe pas
def add_show_map_column():
    """Ajoute la colonne show_map à la table users"""
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    try:
        # Vérifier si la colonne existe déjà
        c.execute("PRAGMA table_info(users)")
        columns = [column[1] for column in c.fetchall()]

        if 'show_map' not in columns:
            c.execute("ALTER TABLE users ADD COLUMN show_map INTEGER DEFAULT 1")
            conn.commit()
            logger.info("✓ Colonne show_map ajoutée à la table users")
    except Exception as e:
        logger.error(f"Erreur lors de l'ajout de la colonne show_map: {e}")
    finally:
        conn.close()

add_show_map_column()

# Migration: Ajouter les colonnes pour les profils publics (additif, sûr)
def add_profile_columns():
    """Ajoute les colonnes de profil public à la table users (additif uniquement)"""
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    try:
        c.execute("PRAGMA table_info(users)")
        columns = [column[1] for column in c.fetchall()]

        # Photo de profil choisie par l'utilisateur parmi ses photos
        if 'profile_photo' not in columns:
            c.execute("ALTER TABLE users ADD COLUMN profile_photo TEXT")
            logger.info("✓ Colonne profile_photo ajoutée à la table users")

        # ID de la photo choisie comme photo de profil (référence photos.id)
        if 'profile_photo_id' not in columns:
            c.execute("ALTER TABLE users ADD COLUMN profile_photo_id INTEGER")
            logger.info("✓ Colonne profile_photo_id ajoutée à la table users")

        # Nombre de visites du profil public
        if 'visit_count' not in columns:
            c.execute("ALTER TABLE users ADD COLUMN visit_count INTEGER DEFAULT 0")
            logger.info("✓ Colonne visit_count ajoutée à la table users")

        # Dernière activité de l'utilisateur
        if 'last_active' not in columns:
            c.execute("ALTER TABLE users ADD COLUMN last_active TIMESTAMP")
            logger.info("✓ Colonne last_active ajoutée à la table users")

        # Inscription à l'annuaire public des profils (1 = visible, 0 = masqué)
        if 'profile_listed' not in columns:
            c.execute("ALTER TABLE users ADD COLUMN profile_listed INTEGER DEFAULT 1")
            logger.info("✓ Colonne profile_listed ajoutée à la table users")

        # Templates de story personnalisés (JSON)
        if 'story_templates' not in columns:
            c.execute("ALTER TABLE users ADD COLUMN story_templates TEXT")
            logger.info("✓ Colonne story_templates ajoutée à la table users")

        conn.commit()
    except Exception as e:
        logger.error(f"Erreur lors de l'ajout des colonnes de profil: {e}")
    finally:
        conn.close()

add_profile_columns()

# Migration: colonnes du stockage des photos sur disque (additif, sûr)
def add_photo_file_columns():
    """file_name / thumb_name : chemins relatifs dans PHOTO_DIR.
    upload_hash : empreinte de l'image envoyée, pour reconnaître une photo
    renvoyée par le client sans son id (évite les doublons)."""
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    try:
        c.execute("PRAGMA table_info(photos)")
        columns = [column[1] for column in c.fetchall()]
        for col in ('file_name', 'thumb_name', 'upload_hash'):
            if col not in columns:
                c.execute(f"ALTER TABLE photos ADD COLUMN {col} TEXT")
                logger.info(f"✓ Colonne {col} ajoutée à la table photos")
        conn.commit()
    except Exception as e:
        logger.error(f"Erreur lors de l'ajout des colonnes photos: {e}")
    finally:
        conn.close()

add_photo_file_columns()

# Migration: description personnelle de l'oiseau ("Ma description"), additif
def add_discovery_description_column():
    conn = sqlite3.connect(DB_PATH)
    try:
        columns = [col[1] for col in conn.execute("PRAGMA table_info(discoveries)").fetchall()]
        if 'description' not in columns:
            conn.execute("ALTER TABLE discoveries ADD COLUMN description TEXT")
            conn.commit()
            logger.info("✓ Colonne description ajoutée à la table discoveries")
    except Exception as e:
        logger.error(f"Erreur lors de l'ajout de la colonne description: {e}")
    finally:
        conn.close()

add_discovery_description_column()

# ============================================================================
# MIDDLEWARE DE LOGGING ET DEBUGGING
# ============================================================================

@app.before_request
def adjust_session_cookie_security():
    """Adapte les cookies de session au protocole utilisé.
    En HTTPS (production via Nginx) : cookie Secure + SameSite=None (PWA).
    En HTTP (docker local / test) : cookie non-secure + SameSite=Lax,
    sinon le navigateur ne renvoie pas le cookie au rechargement -> déconnexion."""
    # SameSite=Lax dans les deux cas : c'est ce que la prod utilisait de fait
    # (nginx sans ProxyFix -> request.is_secure faux) et cela protège l'API
    # JSON contre le CSRF. La PWA est same-origin, Lax lui suffit.
    if request.is_secure:
        app.config['SESSION_COOKIE_SECURE'] = True
        app.config['SESSION_COOKIE_SAMESITE'] = 'Lax'
    else:
        app.config['SESSION_COOKIE_SECURE'] = False
        app.config['SESSION_COOKIE_SAMESITE'] = 'Lax'

@app.before_request
def log_request_info():
    """Log uniquement les POST pour debugging + met à jour last_active"""
    # Mettre à jour la dernière activité de l'utilisateur connecté (uniquement sur les appels API,
    # pas sur les assets statiques, pour éviter des écritures DB inutiles)
    user_id = session.get('user_id')
    if user_id and request.path.startswith('/api/') \
            and not request.path.startswith('/api/auth/login') \
            and not request.path.startswith('/api/auth/register'):
        try:
            conn = sqlite3.connect(DB_PATH)
            c = conn.cursor()
            c.execute("UPDATE users SET last_active = CURRENT_TIMESTAMP WHERE id = ?", (user_id,))
            conn.commit()
            conn.close()
        except Exception as e:
            logger.error(f"Erreur mise à jour last_active: {e}")

    if request.method == 'POST':
        logger.info('='*60)
        logger.info(f'POST {request.path}')
        logger.info(f'Session: user_id={session.get("user_id")}')
        logger.info(f'Cookies: {list(request.cookies.keys())}')

@app.after_request
def log_response_info(response):
    """Log uniquement les réponses POST"""
    if request.method == 'POST':
        logger.info(f'→ RESPONSE: {response.status}')
        logger.info('='*60)
    return response

# ============================================================================
# PERFORMANCE RÉSEAU : compression gzip + cache navigateur
# Pensé pour les connexions lentes (3G, campagne) : moins d'octets et moins
# d'allers-retours. Fonctionne derrière nginx (qui ne recompresse pas une
# réponse déjà encodée) comme en local / Docker.
# ============================================================================

GZIP_MIN_SIZE = 1024
GZIP_MIMETYPES = {
    'application/json', 'application/javascript', 'text/javascript',
    'application/manifest+json', 'image/svg+xml',
}
_gzip_static_cache = {}  # (chemin, etag) -> octets gzip, pour ne compresser qu'une fois


def _is_compressible(mimetype):
    return bool(mimetype) and (mimetype.startswith('text/') or mimetype in GZIP_MIMETYPES)


@app.after_request
def optimize_response(response):
    """Ajoute les en-têtes de cache des fichiers statiques puis compresse en gzip."""
    path = request.path

    # Cache navigateur : les URL versionnées (?v=...) ne changent jamais -> 1 an.
    # Les autres fichiers statiques : 1 jour (puis revalidation via ETag).
    # sw.js / manifest.json / HTML / API ne sont pas concernés.
    if path.startswith('/static/') and response.status_code in (200, 304):
        if request.args.get('v'):
            response.headers['Cache-Control'] = 'public, max-age=31536000, immutable'
        else:
            response.headers['Cache-Control'] = 'public, max-age=86400'

    if (response.status_code != 200
            or response.headers.get('Content-Encoding')
            or 'gzip' not in request.headers.get('Accept-Encoding', '').lower()
            or not _is_compressible(response.mimetype)):
        return response

    response.vary.add('Accept-Encoding')
    if response.content_length is not None and response.content_length < GZIP_MIN_SIZE:
        return response

    is_static = path.startswith('/static/') or path in ('/sw.js', '/manifest.json')
    cache_key = (path, response.headers.get('ETag')) if is_static and response.headers.get('ETag') else None

    compressed = _gzip_static_cache.get(cache_key) if cache_key else None
    if compressed is None:
        response.direct_passthrough = False
        data = response.get_data()
        if len(data) < GZIP_MIN_SIZE:
            return response
        compressed = gzip.compress(data, compresslevel=6)
        if cache_key:
            _gzip_static_cache[cache_key] = compressed

    else:
        # Version gzip déjà en mémoire : refermer le fichier ouvert par send_file
        close = getattr(response.response, 'close', None)
        if callable(close):
            close()

    response.direct_passthrough = False
    response.set_data(compressed)
    response.headers['Content-Encoding'] = 'gzip'
    response.headers['Content-Length'] = str(len(compressed))
    return response

# ============================================================================
# SYSTÈME DE COMPRESSION D'IMAGES OPTIMISÉ
# ============================================================================

def compress_image(image_data, max_size=(800, 800), quality=85):
    """
    Compresse une image en base64 de manière optimisée
    Args:
        image_data: Image en base64 (avec ou sans header data:)
        max_size: Taille maximale (largeur, hauteur)
        quality: Qualité JPEG (1-100)
    Returns:
        dict: {
            'full': image complète en base64,
            'thumbnail': miniature en base64,
            'size': taille en octets
        }
    """
    try:
        # Nettoyer les données d'entrée
        if not image_data:
            raise ValueError("Données d'image vides")

        # Extraire le header et les données
        header = 'data:image/jpeg;base64,'
        if ',' in image_data:
            parts = image_data.split(',', 1)
            if len(parts) == 2:
                header, image_data = parts
                header += ','
            else:
                raise ValueError("Format de données invalide")

        # Décoder le base64
        try:
            img_bytes = base64.b64decode(image_data)
        except Exception as e:
            raise ValueError(f"Erreur de décodage base64: {e}")

        # Ouvrir l'image avec Pillow
        img = Image.open(io.BytesIO(img_bytes))

        # Convertir en RGB si nécessaire
        if img.mode in ('RGBA', 'LA', 'P'):
            background = Image.new('RGB', img.size, (255, 255, 255))
            if img.mode == 'P':
                img = img.convert('RGBA')
            if img.mode in ('RGBA', 'LA'):
                background.paste(img, mask=img.split()[-1])
            else:
                background.paste(img)
            img = background

        # Créer l'image complète compressée
        img_full = img.copy()
        img_full.thumbnail(max_size, Image.Resampling.LANCZOS)

        output_full = io.BytesIO()
        img_full.save(output_full, format='JPEG', quality=quality, optimize=True)
        full_data = base64.b64encode(output_full.getvalue()).decode('utf-8')
        full_size = len(output_full.getvalue())

        # Créer la miniature (200x200)
        img_thumb = img.copy()
        img_thumb.thumbnail((200, 200), Image.Resampling.LANCZOS)

        output_thumb = io.BytesIO()
        img_thumb.save(output_thumb, format='JPEG', quality=75, optimize=True)
        thumb_data = base64.b64encode(output_thumb.getvalue()).decode('utf-8')

        return {
            'full': f"{header}{full_data}",
            'thumbnail': f"{header}{thumb_data}",
            'size': full_size
        }

    except Exception as e:
        print(f"Erreur compression image: {e}")
        # Retourner une structure par défaut en cas d'erreur
        return {
            'full': image_data if ',' in str(image_data) else f"data:image/jpeg;base64,{image_data}",
            'thumbnail': None,
            'size': 0
        }

# ============================================================================
# PHOTOS SUR DISQUE
# Fichiers dans PHOTO_DIR/<user_id>/<uuid>.webp (+ _t.webp pour la miniature),
# sans EXIF. Le navigateur reçoit des URL signées /media/<id>/<full|thumb>?s=…
# (HMAC avec la clé secrète) : seul le serveur peut les fabriquer, et il ne
# les donne qu'à ceux qui ont le droit de voir la photo (propriétaire, ou
# visiteur d'un profil partagé). Les photos encore en base (avant migration)
# sont servies depuis la base, de façon transparente.
# ============================================================================

PHOTO_FULL_MAX = (1600, 1600)
PHOTO_THUMB_MAX = (400, 400)
_MEDIA_RE = re.compile(r'/media/(\d+)/(full|thumb)\?s=([0-9a-f]{32})')


def photo_sig(photo_id, kind):
    msg = f"{int(photo_id)}:{kind}".encode()
    return hmac.new(app.secret_key.encode(), msg, hashlib.sha256).hexdigest()[:32]


def photo_url(photo_id, kind='full'):
    return f"/media/{int(photo_id)}/{kind}?s={photo_sig(photo_id, kind)}"


def photo_id_from_url(value):
    """Retrouve l'id d'une photo à partir d'une URL /media/ signée (ou None)."""
    if not isinstance(value, str) or value.startswith('data:'):
        return None
    m = _MEDIA_RE.search(value)
    if not m:
        return None
    pid, kind, sig = int(m.group(1)), m.group(2), m.group(3)
    return pid if hmac.compare_digest(sig, photo_sig(pid, kind)) else None


def _decode_data_url(data_url):
    if not isinstance(data_url, str) or not data_url:
        raise ValueError("image vide")
    payload = data_url.split(',', 1)[1] if data_url.startswith('data:') and ',' in data_url else data_url
    return base64.b64decode(payload)


def _to_rgb(img):
    img = ImageOps.exif_transpose(img)  # applique l'orientation EXIF avant de la jeter
    if img.mode in ('RGBA', 'LA', 'P'):
        img = img.convert('RGBA')
        background = Image.new('RGB', img.size, (255, 255, 255))
        background.paste(img, mask=img.split()[-1])
        return background
    return img.convert('RGB') if img.mode != 'RGB' else img


def _webp_bytes(img, max_size, quality):
    out = img.copy()
    out.thumbnail(max_size, Image.Resampling.LANCZOS)
    buf = io.BytesIO()
    out.save(buf, format='WEBP', quality=quality, method=4)  # aucun EXIF n'est écrit
    return buf.getvalue()


def _write_atomic(rel_path, data):
    path = os.path.join(PHOTO_DIR, rel_path)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = f"{path}.tmp-{uuid.uuid4().hex}"
    with open(tmp, 'wb') as f:
        f.write(data)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, path)


def store_photo_files(user_id, data_url):
    """Traite une image envoyée (data URL) : WebP 1600 px + miniature 400 px,
    sans EXIF, écrites dans PHOTO_DIR. Retourne un dict de métadonnées."""
    img = Image.open(io.BytesIO(_decode_data_url(data_url)))
    img.load()
    img = _to_rgb(img)
    full = _webp_bytes(img, PHOTO_FULL_MAX, 82)
    thumb = _webp_bytes(img, PHOTO_THUMB_MAX, 75)
    key = uuid.uuid4().hex
    file_name = f"{int(user_id)}/{key}.webp"
    thumb_name = f"{int(user_id)}/{key}_t.webp"
    _write_atomic(file_name, full)
    _write_atomic(thumb_name, thumb)
    return {'file_name': file_name, 'thumb_name': thumb_name, 'size': len(full),
            'full_bytes': full, 'thumb_bytes': thumb}


def trash_photo_files(names):
    """Ne supprime jamais un fichier photo : il est déplacé dans PHOTO_DIR/.trash
    (à vider à la main après vérification)."""
    for name in names:
        if not name:
            continue
        src = os.path.join(PHOTO_DIR, name)
        if os.path.isfile(src):
            dst = os.path.join(PHOTO_DIR, '.trash', name)
            try:
                os.makedirs(os.path.dirname(dst), exist_ok=True)
                os.replace(src, dst)
            except OSError as e:
                logger.error(f"Mise à la corbeille impossible pour {name}: {e}")


def _safe_photo_path(rel):
    if not rel:
        return None
    path = os.path.realpath(os.path.join(PHOTO_DIR, rel))
    root = os.path.realpath(PHOTO_DIR)
    if not path.startswith(root + os.sep) or not os.path.isfile(path):
        return None
    return path


def _mime_from_data_url(data_url, default='image/jpeg'):
    if isinstance(data_url, str) and data_url.startswith('data:') and ';' in data_url:
        return data_url[5:data_url.index(';')] or default
    return default


def photo_bytes(row, kind):
    """(octets, type MIME) d'une photo depuis le disque, sinon depuis la base."""
    rel = row['thumb_name'] if kind == 'thumb' else row['file_name']
    path = _safe_photo_path(rel)
    if path:
        with open(path, 'rb') as f:
            return f.read(), ('image/webp' if path.endswith('.webp') else
                              'image/png' if path.endswith('.png') else 'image/jpeg')
    data = (row['photo_thumbnail'] or row['photo_data']) if kind == 'thumb' else row['photo_data']
    if not data:
        return None, None
    return _decode_data_url(data), _mime_from_data_url(data)


def photo_data_url(row, kind='thumb'):
    content, mime = photo_bytes(row, kind)
    if not content:
        return None
    return f"data:{mime};base64,{base64.b64encode(content).decode()}"

# ============================================================================
# FONCTIONS UTILITAIRES
# ============================================================================

def get_db():
    conn = sqlite3.connect(DB_PATH, timeout=15)  # attend un verrou d'écriture au lieu d'échouer
    conn.row_factory = sqlite3.Row
    return conn

# Mots de passe : scrypt salé (werkzeug, fourni avec Flask), format
# "scrypt:32768:8:1$<sel>$<hash>". Les anciens comptes ont un SHA-256 non salé
# (64 caractères hexadécimaux) : il reste accepté et est remplacé par le
# nouveau format à la première connexion réussie.
def hash_password(password):
    return generate_password_hash(password)

def _is_legacy_hash(stored):
    return isinstance(stored, str) and len(stored) == 64 and all(ch in '0123456789abcdef' for ch in stored)

def verify_password(stored, password):
    """Retourne (mot de passe correct, hash à mettre à jour)."""
    if not stored or not password:
        return False, False
    if _is_legacy_hash(stored):
        ok = hmac.compare_digest(stored, hashlib.sha256(password.encode()).hexdigest())
        return ok, ok
    try:
        return check_password_hash(stored, password), False
    except (ValueError, TypeError):
        return False, False

@lru_cache(maxsize=1)
def load_birds_data():
    with open(os.path.join(basedir, 'static', 'oiseau.json'), 'r', encoding='utf-8') as f:
        return json.load(f)

birds_data = load_birds_data()

# ============================================================================
# ROUTES PRINCIPALES
# ============================================================================

@app.route('/healthz')
def healthz():
    """Sonde de santé (Docker healthcheck) : l'app répond et la base est lisible."""
    try:
        conn = sqlite3.connect(DB_PATH, timeout=5)
        conn.execute("SELECT 1 FROM users LIMIT 1").fetchall()
        conn.close()
        return jsonify({"status": "ok"})
    except Exception as e:
        logger.error(f"healthz: {e}")
        return jsonify({"status": "error"}), 503

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/share/<token>')
def share_profile(token):
    return render_template('share.html')

@app.route('/profiles')
def profiles_directory():
    return render_template('profiles.html')

@app.route('/media/<int:photo_id>/<kind>')
def serve_photo(photo_id, kind):
    """Sert une photo. Contrôle d'accès : signature HMAC de l'URL, que le
    serveur ne délivre qu'à ceux qui peuvent voir la photo."""
    if kind not in ('full', 'thumb'):
        abort(404)
    if not hmac.compare_digest(request.args.get('s', ''), photo_sig(photo_id, kind)):
        abort(403)
    conn = get_db()
    row = conn.execute("""SELECT id, file_name, thumb_name, photo_data, photo_thumbnail
                          FROM photos WHERE id = ?""", (photo_id,)).fetchone()
    conn.close()
    if not row:
        abort(404)
    cache_header = 'private, max-age=31536000, immutable'  # le contenu d'un id ne change jamais
    rel = row['thumb_name'] if kind == 'thumb' else row['file_name']
    path = _safe_photo_path(rel)
    if path and X_ACCEL_PREFIX:
        # nginx envoie le fichier lui-même (location "internal")
        resp = make_response('')
        resp.headers['X-Accel-Redirect'] = f"{X_ACCEL_PREFIX}/{rel}"
        resp.headers['Content-Type'] = 'image/webp' if rel.endswith('.webp') else 'image/jpeg'
        resp.headers['Cache-Control'] = cache_header
        return resp
    if path:
        resp = send_file(path, max_age=31536000, conditional=True)
        resp.headers['Cache-Control'] = cache_header
        return resp
    content, mime = photo_bytes(row, kind)  # photo pas encore migrée : depuis la base
    if not content:
        abort(404)
    resp = make_response(content)
    resp.headers['Content-Type'] = mime
    resp.headers['Cache-Control'] = cache_header
    return resp

# ============================================================================
# PWA SUPPORT
# ============================================================================

@app.route('/service-worker.js')
@app.route('/sw.js')
def service_worker():
    """Serve service worker with correct MIME type"""
    response = make_response(send_from_directory('static', 'sw.js'))
    response.headers['Content-Type'] = 'application/javascript'
    response.headers['Service-Worker-Allowed'] = '/'
    return response

@app.route('/manifest.json')
def manifest():
    """Serve manifest with correct MIME type"""
    response = make_response(send_from_directory('static', 'manifest.json'))
    response.headers['Content-Type'] = 'application/manifest+json'
    return response

# ============================================================================

@app.route('/api/birds')
@cache.cached(timeout=600)
def get_birds():
    return jsonify(birds_data)

# ============================================================================
# AUTHENTIFICATION
# ============================================================================

@app.route('/api/auth/register', methods=['POST'])
def register():
    data = request.json
    username = sanitize_input(data.get('username'))
    password = data.get('password')  # Ne pas sanitiser le password (permet caractères spéciaux)

    if not username or not password:
        return jsonify({"error": "Username et password requis"}), 400

    if len(username) < 3:
        return jsonify({"error": "Username doit contenir au moins 3 caractères"}), 400

    if len(password) < 6:
        return jsonify({"error": "Le mot de passe doit contenir au moins 6 caractères"}), 400

    wait = REGISTER_LIMITER.retry_after(client_ip())
    if wait:
        return too_many_attempts(wait)

    conn = get_db()
    try:
        c = conn.cursor()
        password_hash = hash_password(password)
        c.execute("INSERT INTO users (username, password_hash) VALUES (?, ?)",
                  (username, password_hash))
        conn.commit()
        user_id = c.lastrowid
        REGISTER_LIMITER.record(client_ip())

        session.permanent = True
        session['user_id'] = user_id
        session['username'] = username

        return jsonify({"success": True, "username": username})
    except sqlite3.IntegrityError:
        return jsonify({"error": "Ce nom d'utilisateur existe déjà"}), 400
    finally:
        conn.close()

@app.route('/api/auth/login', methods=['POST'])
def login():
    data = request.json
    username = sanitize_input(data.get('username'))
    password = data.get('password')

    if not username or not password:
        return jsonify({"error": "Username et password requis"}), 400

    # Protection contre la force brute : 10 échecs max par IP sur 15 min
    ip = client_ip()
    wait = LOGIN_LIMITER.retry_after(ip)
    if wait:
        logger.warning(f"Connexion bloquée (trop d'échecs) pour {ip}")
        return too_many_attempts(wait)

    conn = get_db()
    c = conn.cursor()
    user = c.execute("SELECT * FROM users WHERE username = ?", (username,)).fetchone()
    ok, needs_rehash = verify_password(user['password_hash'], password) if user else (False, False)
    if ok and needs_rehash:
        # Ancien hash SHA-256 : on le remplace par le format salé
        try:
            c.execute("UPDATE users SET password_hash = ? WHERE id = ? AND password_hash = ?",
                      (hash_password(password), user['id'], user['password_hash']))
            conn.commit()
            logger.info(f"Mot de passe de l'utilisateur id={user['id']} migré vers scrypt")
        except Exception as e:
            logger.error(f"Migration du hash impossible (id={user['id']}): {e}")
    conn.close()

    if ok:
        session.permanent = True
        session['user_id'] = user['id']
        session['username'] = user['username']
        return jsonify({"success": True, "username": user['username']})
    else:
        LOGIN_LIMITER.record(ip)
        return jsonify({"error": "Identifiants incorrects"}), 401

@app.route('/api/auth/logout', methods=['POST'])
def logout():
    session.clear()
    return jsonify({"success": True})

@app.route('/api/auth/me')
def get_current_user():
    if 'user_id' in session:
        conn = get_db()
        c = conn.cursor()
        user = c.execute("""SELECT theme, is_admin, profile_photo, profile_photo_id,
                                   visit_count, last_active, profile_listed, share_token
                           FROM users WHERE id = ?""",
                        (session['user_id'],)).fetchone()
        conn.close()

        return jsonify({
            "logged_in": True,
            "username": session['username'],
            "user_id": session['user_id'],
            "theme": user['theme'] if user else 'pokemon',
            "is_admin": bool(user['is_admin']) if user else False,
            "profile_photo": user['profile_photo'] if user else None,
            "profile_photo_id": user['profile_photo_id'] if user else None,
            "visit_count": user['visit_count'] if user else 0,
            "last_active": user['last_active'] if user else None,
            "profile_listed": bool(user['profile_listed']) if user and user['profile_listed'] is not None else True,
            "has_share_token": bool(user and user['share_token'])
        })
    else:
        return jsonify({"logged_in": False})

# ============================================================================
# GESTION DES DÉCOUVERTES (NOUVEAU SYSTÈME)
# ============================================================================

@app.route('/api/discoveries', methods=['GET'])
def get_discoveries():
    """Récupère les découvertes de l'utilisateur (nouveau format)"""
    if 'user_id' not in session:
        return jsonify({"error": "Non authentifié"}), 401

    user_id = session['user_id']
    cache_key = f'discoveries_v2_{user_id}'

    # Vérifier le cache
    cached = cache.get(cache_key)
    if cached:
        return jsonify(cached)

    conn = get_db()
    c = conn.cursor()

    # Récupérer toutes les découvertes avec leurs photos
    discoveries = c.execute("""
        SELECT d.bird_number, d.discovered_at, d.description,
               p.id as photo_id,
               p.location, p.city, p.region, p.country, p.coordinates,
               p.date, p.sex, p.note
        FROM discoveries d
        LEFT JOIN photos p ON d.id = p.discovery_id
        WHERE d.user_id = ?
        ORDER BY d.bird_number, p.created_at
    """, (user_id,)).fetchall()

    conn.close()

    # Organiser les données par oiseau
    result = {}
    for row in discoveries:
        bird_num = row['bird_number']

        if bird_num not in result:
            result[bird_num] = {
                'discovered_at': row['discovered_at'],
                'description': row['description'] or '',
                'photos': []
            }

        # Ajouter la photo si elle existe
        if row['photo_id']:
            # Convertir les coordonnées JSON string en dict
            coordinates = row['coordinates']
            if coordinates and isinstance(coordinates, str):
                try:
                    coordinates = json.loads(coordinates)
                except:
                    coordinates = ''

            result[bird_num]['photos'].append({
                'id': row['photo_id'],
                'photo': photo_url(row['photo_id'], 'full'),
                'thumbnail': photo_url(row['photo_id'], 'thumb'),
                'location': row['location'],
                'city': row['city'],
                'region': row['region'],
                'country': row['country'],
                'coordinates': coordinates,
                'date': row['date'],
                'sex': row['sex'],
                'note': row['note']
            })

    # Mettre en cache
    cache.set(cache_key, result, timeout=300)

    return jsonify(result)

@app.route('/api/discoveries', methods=['POST'])
def save_discoveries():
    """Sauvegarde les découvertes (nouveau système)"""
    if 'user_id' not in session:
        logger.error(f"❌ Non authentifié - cookies: {list(request.cookies.keys())}")
        return jsonify({"error": "Non authentifié"}), 401

    user_id = session['user_id']
    data = request.json

    if not data:
        logger.error("❌ Aucune donnée reçue")
        return jsonify({"error": "Aucune donnée"}), 400

    logger.info(f"💾 Saving {len(data)} birds for user_id={user_id}")

    conn = get_db()
    c = conn.cursor()
    new_files, removed_files = [], []

    try:
        # Vérifier la limite de 10000 photos par utilisateur
        current_photo_count = c.execute("""
            SELECT COUNT(*) as count FROM photos WHERE user_id = ?
        """, (user_id,)).fetchone()['count']

        if current_photo_count >= 10000:
            conn.close()
            logger.warning(f"⚠️ User {user_id} a atteint la limite de 10000 photos")
            return jsonify({"error": "Limite de 10000 photos atteinte. Veuillez supprimer des photos avant d'en ajouter de nouvelles."}), 400

        # Pour chaque oiseau découvert
        for bird_number, bird_data in data.items():
            # Créer ou récupérer la découverte
            discovery = c.execute("""
                SELECT id FROM discoveries
                WHERE user_id = ? AND bird_number = ?
            """, (user_id, bird_number)).fetchone()

            if not discovery:
                c.execute("""
                    INSERT INTO discoveries (user_id, bird_number)
                    VALUES (?, ?)
                """, (user_id, bird_number))
                discovery_id = c.lastrowid
            else:
                discovery_id = discovery['id']
                c.execute("""
                    UPDATE discoveries
                    SET updated_at = CURRENT_TIMESTAMP
                    WHERE id = ?
                """, (discovery_id,))

            # "Ma description" : enregistrée seulement si le client l'envoie
            if isinstance(bird_data, dict) and isinstance(bird_data.get('description'), str):
                c.execute("UPDATE discoveries SET description = ? WHERE id = ?",
                          (sanitize_input(bird_data['description'])[:5000], discovery_id))

            # Envoi sans clé "photos" (ex. description seule) : on ne touche pas aux photos
            if not isinstance(bird_data, dict) or 'photos' not in bird_data:
                continue

            # GARDE-FOU ANTI-PERTE DE DONNÉES (bug du 15/12/2026)
            # Le client peut envoyer des oiseaux dont les photos ne sont pas
            # chargées (compteurs vides du chargement léger, ou pas de clé
            # "photos"). On ne supprime une photo QUE si la liste reçue est
            # complète (chaque élément contient une image). Sinon on ne
            # supprime rien et on ajoute seulement les nouvelles photos.
            photos_in = bird_data.get('photos') if isinstance(bird_data, dict) else None
            complete = isinstance(photos_in, list) and all(
                isinstance(p, dict) and p.get('photo') for p in photos_in)
            if not complete:
                logger.warning(f"⚠️ Oiseau {bird_number} (user {user_id}) : liste de photos incomplète, "
                               f"aucune suppression")

            existing = {row['id']: row for row in c.execute("""
                SELECT id, upload_hash, file_name, thumb_name FROM photos
                WHERE discovery_id = ? AND user_id = ?
            """, (discovery_id, user_id)).fetchall()}
            by_hash = {row['upload_hash']: pid for pid, row in existing.items() if row['upload_hash']}
            kept = set()

            for photo_in in (photos_in or []):
                if not isinstance(photo_in, dict) or not photo_in.get('photo'):
                    continue
                image = photo_in['photo']

                # Photo déjà enregistrée ? (par id, par URL /media/ signée,
                # ou par empreinte si le client la renvoie sans id)
                pid = None
                try:
                    if photo_in.get('id') is not None and int(photo_in['id']) in existing:
                        pid = int(photo_in['id'])
                except (TypeError, ValueError):
                    pid = None
                if pid is None:
                    url_pid = photo_id_from_url(image)
                    if url_pid in existing:
                        pid = url_pid
                upload_hash = None
                if pid is None and isinstance(image, str) and image.startswith('data:'):
                    upload_hash = hashlib.sha256(image.encode()).hexdigest()
                    if by_hash.get(upload_hash) in existing:
                        pid = by_hash[upload_hash]

                coordinates = photo_in.get('coordinates', '')
                if isinstance(coordinates, dict):
                    coordinates = json.dumps(coordinates)
                fields = (
                    sanitize_input(photo_in.get('location', '')),
                    sanitize_input(photo_in.get('city', '')),
                    sanitize_input(photo_in.get('region', '')),
                    sanitize_input(photo_in.get('country', '')),
                    coordinates,
                    sanitize_input(photo_in.get('date', '')),
                    sanitize_input(photo_in.get('sex', '')),
                    sanitize_input(photo_in.get('note', '')),
                )

                if pid is not None:
                    kept.add(pid)
                    if complete:
                        # Mise à jour des informations, l'image ne change pas
                        c.execute("""
                            UPDATE photos SET location = ?, city = ?, region = ?, country = ?,
                                   coordinates = ?, date = ?, sex = ?, note = ?,
                                   updated_at = CURRENT_TIMESTAMP
                            WHERE id = ? AND user_id = ?
                        """, fields + (pid, user_id))
                    continue

                if not (isinstance(image, str) and image.startswith('data:image')):
                    # URL inconnue (photo d'un autre utilisateur, signature invalide…)
                    logger.warning(f"⚠️ Photo ignorée pour l'oiseau {bird_number} (user {user_id}) : image non reconnue")
                    continue

                # Nouvelle photo : fichiers WebP sur disque (+ copie en base si activée)
                stored = store_photo_files(user_id, image)
                new_files.extend([stored['file_name'], stored['thumb_name']])
                if PHOTO_DB_COPY:
                    db_full = "data:image/webp;base64," + base64.b64encode(stored['full_bytes']).decode()
                    db_thumb = "data:image/webp;base64," + base64.b64encode(stored['thumb_bytes']).decode()
                else:
                    db_full, db_thumb = '', None
                c.execute("""
                    INSERT INTO photos (
                        discovery_id, user_id, bird_number,
                        photo_data, photo_thumbnail, file_size,
                        location, city, region, country, coordinates,
                        date, sex, note,
                        file_name, thumb_name, upload_hash
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, (discovery_id, user_id, bird_number,
                      db_full, db_thumb, stored['size']) + fields +
                     (stored['file_name'], stored['thumb_name'], upload_hash))
                new_id = c.lastrowid
                kept.add(new_id)
                if upload_hash:
                    by_hash[upload_hash] = new_id
                    existing[new_id] = {'id': new_id, 'upload_hash': upload_hash,
                                        'file_name': stored['file_name'], 'thumb_name': stored['thumb_name']}

            if complete:
                # Liste complète : les photos absentes ont été supprimées par l'utilisateur
                for pid, row in existing.items():
                    if pid not in kept:
                        c.execute("DELETE FROM photos WHERE id = ? AND user_id = ?", (pid, user_id))
                        removed_files.extend([row['file_name'], row['thumb_name']])

        conn.commit()
        logger.info(f"✓ Données sauvegardées avec succès pour user_id={user_id}")
        trash_photo_files(removed_files)
        new_files = []

        # Invalider le cache
        cache.delete(f'discoveries_v2_{user_id}')
        cache.delete(f'metadata_v2_{user_id}')
        cache.delete(f'discoveries_light_{user_id}')

        return jsonify({"status": "success"})

    except Exception as e:
        conn.rollback()
        trash_photo_files(new_files)  # fichiers écrits pour une sauvegarde annulée
        logger.error(f"ERREUR lors de la sauvegarde: {e}", exc_info=True)
        return jsonify({"error": str(e)}), 500
    finally:
        conn.close()

# ============================================================================
# MÉTADONNÉES ET STATISTIQUES
# ============================================================================

@app.route('/api/discoveries/metadata', methods=['GET'])
def discoveries_metadata():
    """Récupère uniquement les métadonnées (sans photos)"""
    if 'user_id' not in session:
        return jsonify({"error": "Non authentifié"}), 401

    user_id = session['user_id']
    cache_key = f'metadata_v2_{user_id}'

    cached = cache.get(cache_key)
    if cached:
        return jsonify(cached)

    conn = get_db()
    c = conn.cursor()

    # Compter les découvertes et photos
    stats = c.execute("""
        SELECT
            COUNT(DISTINCT d.bird_number) as discovered_count,
            COUNT(p.id) as total_photos,
            SUM(p.file_size) as total_size
        FROM discoveries d
        LEFT JOIN photos p ON d.id = p.discovery_id
        WHERE d.user_id = ?
    """, (user_id,)).fetchone()

    # Détails par oiseau
    birds = c.execute("""
        SELECT
            d.bird_number, d.description,
            COUNT(p.id) as photo_count,
            GROUP_CONCAT(p.date) as dates,
            MAX(CASE WHEN p.coordinates != '' THEN 1 ELSE 0 END) as has_gps
        FROM discoveries d
        LEFT JOIN photos p ON d.id = p.discovery_id
        WHERE d.user_id = ?
        GROUP BY d.id
    """, (user_id,)).fetchall()

    result = {
        "discovered_count": stats['discovered_count'] or 0,
        "total_photos": stats['total_photos'] or 0,
        "total_size_mb": round((stats['total_size'] or 0) / (1024 * 1024), 2),
        "birds": {}
    }

    for bird in birds:
        result["birds"][bird['bird_number']] = {
            "photo_count": bird['photo_count'],
            "description": bird['description'] or '',
            "dates": bird['dates'].split(',') if bird['dates'] else [],
            "has_gps": bool(bird['has_gps'])
        }

    conn.close()

    cache.set(cache_key, result, timeout=120)
    return jsonify(result)

# ============================================================================
# GALERIE PAGINÉE
# ============================================================================

@app.route('/api/discoveries/gallery', methods=['GET'])
def discoveries_gallery():
    """Galerie paginée avec miniatures"""
    if 'user_id' not in session:
        return jsonify({"error": "Non authentifié"}), 401

    user_id = session['user_id']
    page = int(request.args.get('page', 1))
    per_page = int(request.args.get('per_page', 12))

    conn = get_db()
    c = conn.cursor()

    # Compter le total
    total = c.execute("""
        SELECT COUNT(*) as count
        FROM photos
        WHERE user_id = ?
    """, (user_id,)).fetchone()['count']

    # Récupérer les photos avec pagination
    photos = c.execute("""
        SELECT
            p.id, p.bird_number,
            p.date, p.location, p.city
        FROM photos p
        WHERE p.user_id = ?
        ORDER BY p.created_at DESC
        LIMIT ? OFFSET ?
    """, (user_id, per_page, (page - 1) * per_page)).fetchall()

    conn.close()

    total_pages = (total + per_page - 1) // per_page

    return jsonify({
        "photos": [dict(row, photo_thumbnail=photo_url(row['id'], 'thumb')) for row in photos],
        "total": total,
        "page": page,
        "per_page": per_page,
        "total_pages": total_pages
    })

# ============================================================================
# COMPATIBILITE AVEC L'ANCIEN FRONTEND
# ============================================================================

@app.route('/api/discoveries/light', methods=['GET'])
def get_discoveries_light():
    """Endpoint de compatibilite - retourne les decouvertes avec photos completes"""
    if 'user_id' not in session:
        return jsonify({"error": "Non authentifie"}), 401

    user_id = session['user_id']
    cache_key = f'discoveries_light_{user_id}'

    cached = cache.get(cache_key)
    if cached:
        return jsonify(cached)

    conn = get_db()
    c = conn.cursor()

    discoveries = c.execute("""
        SELECT d.bird_number, d.discovered_at, d.description,
               p.id as photo_id,
               p.location, p.city, p.region, p.country, p.coordinates,
               p.date, p.sex, p.note
        FROM discoveries d
        LEFT JOIN photos p ON d.id = p.discovery_id
        WHERE d.user_id = ?
        ORDER BY d.bird_number, p.created_at
    """, (user_id,)).fetchall()

    conn.close()

    # Organiser par oiseau avec photos completes
    result = {}
    for row in discoveries:
        bird_num = row['bird_number']

        if bird_num not in result:
            result[bird_num] = {'description': row['description'] or '', 'photos': []}

        if row['photo_id']:
            # Convertir les coordonnées JSON string en dict
            coordinates = row['coordinates']
            if coordinates and isinstance(coordinates, str):
                try:
                    coordinates = json.loads(coordinates)
                except:
                    coordinates = ''

            result[bird_num]['photos'].append({
                'id': row['photo_id'],
                'photo': photo_url(row['photo_id'], 'full'),
                'thumbnail': photo_url(row['photo_id'], 'thumb'),
                'location': row['location'],
                'city': row['city'],
                'region': row['region'],
                'country': row['country'],
                'coordinates': coordinates,
                'date': row['date'],
                'sex': row['sex'],
                'note': row['note']
            })

    cache.set(cache_key, result, timeout=300)
    return jsonify(result)

@app.route('/api/discoveries/bird/<bird_number>', methods=['GET'])
def get_bird_discoveries(bird_number):
    """Retourne les photos et infos d'UN SEUL oiseau (léger, pour la vue détail)"""
    if 'user_id' not in session:
        return jsonify({"error": "Non authentifie"}), 401

    user_id = session['user_id']
    conn = get_db()
    c = conn.cursor()

    discovery = c.execute("""
        SELECT d.bird_number, d.discovered_at, d.description,
               p.id as photo_id,
               p.location, p.city, p.region, p.country, p.coordinates,
               p.date, p.sex, p.note
        FROM discoveries d
        LEFT JOIN photos p ON d.id = p.discovery_id
        WHERE d.user_id = ? AND d.bird_number = ?
        ORDER BY p.created_at
    """, (user_id, bird_number)).fetchall()

    conn.close()

    if not discovery or not discovery[0]['bird_number']:
        return jsonify({"error": "Découverte introuvable"}), 404

    photos = []
    for row in discovery:
        if row['photo_id']:
            coordinates = row['coordinates']
            if coordinates and isinstance(coordinates, str):
                try:
                    coordinates = json.loads(coordinates)
                except:
                    coordinates = ''
            photos.append({
                'id': row['photo_id'],
                'photo': photo_url(row['photo_id'], 'full'),
                'thumbnail': photo_url(row['photo_id'], 'thumb'),
                'location': row['location'],
                'city': row['city'],
                'region': row['region'],
                'country': row['country'],
                'coordinates': coordinates,
                'date': row['date'],
                'sex': row['sex'],
                'note': row['note']
            })

    return jsonify({
        "bird_number": bird_number,
        "discovered_at": discovery[0]['discovered_at'],
        "description": discovery[0]['description'] or '',
        "photos": photos
    })

@app.route('/api/photo/<bird_number>/<int:photo_id>', methods=['GET'])
def get_photo(bird_number, photo_id):
    """Endpoint pour servir une photo individuelle"""
    if 'user_id' not in session:
        return jsonify({"error": "Non authentifie"}), 401

    user_id = session['user_id']
    conn = get_db()
    c = conn.cursor()

    photo = c.execute("""
        SELECT id
        FROM photos
        WHERE id = ? AND user_id = ? AND bird_number = ?
    """, (photo_id, user_id, bird_number)).fetchone()

    conn.close()

    if not photo:
        return jsonify({"error": "Photo non trouvee"}), 404

    return jsonify({"photo": photo_url(photo['id'], 'full')})

# ============================================================================
# GESTION DU THÈME
# ============================================================================

@app.route('/api/theme', methods=['POST'])
def update_theme():
    if 'user_id' not in session:
        return jsonify({"error": "Non authentifié"}), 401

    data = request.json
    theme = data.get('theme')

    if theme not in ['pokemon', 'dark', 'white', 'modern']:
        return jsonify({"error": "Thème invalide"}), 400

    user_id = session['user_id']
    conn = get_db()
    c = conn.cursor()
    c.execute("UPDATE users SET theme = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
              (theme, user_id))
    conn.commit()
    conn.close()

    return jsonify({"status": "success", "theme": theme})

@app.route('/api/share/show-map', methods=['POST'])
def update_show_map():
    """Active ou désactive l'affichage de la carte sur le profil public"""
    if 'user_id' not in session:
        return jsonify({"error": "Non authentifié"}), 401

    data = request.json
    show_map = data.get('show_map', 1)

    # Convertir en entier (0 ou 1)
    show_map = 1 if show_map else 0

    user_id = session['user_id']
    conn = get_db()
    c = conn.cursor()
    c.execute("UPDATE users SET show_map = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
              (show_map, user_id))
    conn.commit()
    conn.close()

    logger.info(f"User {session['username']} a {'activé' if show_map else 'désactivé'} la carte sur son profil public")
    return jsonify({"status": "success", "show_map": show_map})

# ============================================================================
# PARTAGE
# ============================================================================

@app.route('/api/share/token', methods=['GET'])
def get_share_token():
    if 'user_id' not in session:
        return jsonify({"error": "Non authentifié"}), 401

    user_id = session['user_id']
    conn = get_db()
    c = conn.cursor()

    user = c.execute("SELECT share_token, show_map FROM users WHERE id = ?", (user_id,)).fetchone()

    if not user or not user['share_token']:
        share_token = str(uuid.uuid4())
        c.execute("UPDATE users SET share_token = ? WHERE id = ?", (share_token, user_id))
        conn.commit()
    else:
        share_token = user['share_token']

    show_map = user['show_map'] if user['show_map'] is not None else 1

    conn.close()
    return jsonify({"share_token": share_token, "show_map": show_map})

@app.route('/api/share/regenerate', methods=['POST'])
def regenerate_share_token():
    if 'user_id' not in session:
        return jsonify({"error": "Non authentifié"}), 401

    user_id = session['user_id']
    share_token = str(uuid.uuid4())

    conn = get_db()
    c = conn.cursor()
    c.execute("UPDATE users SET share_token = ? WHERE id = ?", (share_token, user_id))
    conn.commit()
    conn.close()

    return jsonify({"share_token": share_token})

@app.route('/api/share/<token>', methods=['GET'])
def get_shared_profile(token):
    conn = get_db()
    c = conn.cursor()

    user = c.execute("""
        SELECT id, username, created_at, theme, show_map,
               profile_photo, visit_count, last_active
        FROM users
        WHERE share_token = ?
    """, (token,)).fetchone()

    if not user:
        conn.close()
        return jsonify({"error": "Profil non trouvé"}), 404

    # Incrémenter le compteur de visites du profil public
    c.execute("UPDATE users SET visit_count = COALESCE(visit_count, 0) + 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
              (user['id'],))
    conn.commit()

    # Récupérer les découvertes
    discoveries = c.execute("""
        SELECT d.bird_number,
               p.id as photo_id, p.location, p.city, p.region,
               p.country, p.coordinates, p.date, p.sex, p.note
        FROM discoveries d
        LEFT JOIN photos p ON d.id = p.discovery_id
        WHERE d.user_id = ?
        ORDER BY d.bird_number, p.created_at
    """, (user['id'],)).fetchall()

    conn.close()

    # Organiser les données
    discoveries_data = {}
    for row in discoveries:
        bird_num = row['bird_number']

        # Créer l'entrée pour l'oiseau si elle n'existe pas
        if bird_num not in discoveries_data:
            discoveries_data[bird_num] = {'photos': []}

        # Ajouter la photo uniquement si elle existe
        if row['photo_id']:
            # Convertir les coordonnées JSON string en dict
            coordinates = row['coordinates']
            if coordinates and isinstance(coordinates, str):
                try:
                    coordinates = json.loads(coordinates)
                except:
                    coordinates = ''

            discoveries_data[bird_num]['photos'].append({
                'photo': photo_url(row['photo_id'], 'full'),
                'thumbnail': photo_url(row['photo_id'], 'thumb'),
                'location': row['location'],
                'city': row['city'],
                'region': row['region'],
                'country': row['country'],
                'coordinates': coordinates,
                'date': row['date'],
                'sex': row['sex'],
                'note': row['note']
            })

    return jsonify({
        "username": user['username'],
        "member_since": user['created_at'],
        "theme": user['theme'] or 'pokemon',
        "show_map": user['show_map'] if user['show_map'] is not None else 1,
        "profile_photo": user['profile_photo'],
        "last_active": user['last_active'],
        "discovered_count": len(discoveries_data),
        "total_photos": sum(len(d['photos']) for d in discoveries_data.values()),
        "discoveries": discoveries_data
    })

# ============================================================================
# PHOTO DE PROFIL + VISITES + ACTIVITÉ
# ============================================================================

@app.route('/api/photos/thumbnails', methods=['GET'])
def get_photos_thumbnails():
    """Miniatures de toutes les photos de l'utilisateur (sélecteur photo de profil)"""
    if 'user_id' not in session:
        return jsonify({"error": "Non authentifié"}), 401

    conn = get_db()
    c = conn.cursor()
    photos = c.execute("""
        SELECT p.id, p.bird_number
        FROM photos p
        WHERE p.user_id = ?
        ORDER BY p.created_at DESC
    """, (session['user_id'],)).fetchall()
    conn.close()

    return jsonify({
        "photos": [{
            "id": row['id'],
            "bird_number": row['bird_number'],
            "thumbnail": photo_url(row['id'], 'thumb')
        } for row in photos]
    })

@app.route('/api/profile/photo', methods=['POST'])
def set_profile_photo():
    """Permet à l'utilisateur de choisir une de ses photos comme photo de profil"""
    if 'user_id' not in session:
        return jsonify({"error": "Non authentifié"}), 401

    data = request.json
    photo_id = data.get('photo_id')
    photo_data = data.get('photo')

    if not photo_id and not photo_data:
        return jsonify({"error": "photo_id ou photo requis"}), 400

    user_id = session['user_id']
    conn = get_db()
    c = conn.cursor()

    # Si un photo_id est fourni, vérifier que la photo appartient à l'utilisateur
    if photo_id:
        photo = c.execute(
            "SELECT id, file_name, thumb_name, photo_data, photo_thumbnail FROM photos WHERE id = ? AND user_id = ?",
            (photo_id, user_id)).fetchone()
        if not photo:
            conn.close()
            return jsonify({"error": "Photo introuvable ou non autorisée"}), 404
        # Miniature 400 px copiée dans le profil (indépendante du fichier photo)
        thumbnail = photo_data_url(photo, 'thumb')
        photo_data = thumbnail

    # Sinon compresser l'image fournie (petite photo de profil)
    else:
        compressed = compress_image(photo_data, max_size=(400, 400), quality=75)
        photo_data = compressed['full']
        thumbnail = compressed['thumbnail']

    c.execute("""UPDATE users
                 SET profile_photo = ?, profile_photo_id = ?,
                     updated_at = CURRENT_TIMESTAMP
                 WHERE id = ?""",
              (thumbnail or photo_data, photo_id or None, user_id))
    conn.commit()
    conn.close()

    return jsonify({"status": "success", "profile_photo": thumbnail or photo_data})

@app.route('/api/profile/photo', methods=['DELETE'])
def clear_profile_photo():
    """Retire la photo de profil (revient à l'avatar par défaut)"""
    if 'user_id' not in session:
        return jsonify({"error": "Non authentifié"}), 401

    user_id = session['user_id']
    conn = get_db()
    c = conn.cursor()
    c.execute("UPDATE users SET profile_photo = NULL, profile_photo_id = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
              (user_id,))
    conn.commit()
    conn.close()
    return jsonify({"status": "success"})

@app.route('/api/profile/listed', methods=['POST'])
def update_profile_listed():
    """Active/désactive l'apparition du profil dans l'annuaire public"""
    if 'user_id' not in session:
        return jsonify({"error": "Non authentifié"}), 401

    data = request.json
    profile_listed = 1 if data.get('profile_listed', 1) else 0

    user_id = session['user_id']
    conn = get_db()
    c = conn.cursor()
    c.execute("UPDATE users SET profile_listed = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
              (profile_listed, user_id))
    conn.commit()
    conn.close()
    return jsonify({"status": "success", "profile_listed": profile_listed})

# ============================================================================
# TEMPLATES DE STORY PERSONNALISÉS
# ============================================================================

@app.route('/api/story-templates', methods=['GET'])
def get_story_templates():
    """Retourne les templates de story personnalisés de l'utilisateur"""
    if 'user_id' not in session:
        return jsonify({"error": "Non authentifié"}), 401

    user_id = session['user_id']
    conn = get_db()
    c = conn.cursor()
    row = c.execute("SELECT story_templates FROM users WHERE id = ?", (user_id,)).fetchone()
    conn.close()

    try:
        templates = json.loads(row['story_templates']) if row and row['story_templates'] else []
    except (ValueError, TypeError):
        templates = []
    return jsonify({"templates": templates})

@app.route('/api/story-templates', methods=['POST'])
def save_story_template():
    """Crée ou met à jour un template de story personnalisé"""
    if 'user_id' not in session:
        return jsonify({"error": "Non authentifié"}), 401

    data = request.json or {}
    template_id = data.get('id')
    name = (data.get('name') or 'Mon template').strip()[:40]
    config = data.get('config')

    if not isinstance(config, dict):
        return jsonify({"error": "config (objet) requis"}), 400

    user_id = session['user_id']
    conn = get_db()
    c = conn.cursor()
    row = c.execute("SELECT story_templates FROM users WHERE id = ?", (user_id,)).fetchone()
    try:
        templates = json.loads(row['story_templates']) if row and row['story_templates'] else []
    except (ValueError, TypeError):
        templates = []
    if not isinstance(templates, list):
        templates = []

    if template_id:
        # Mise à jour d'un template existant (appartenance vérifiée)
        idx = next((i for i, t in enumerate(templates) if t.get('id') == template_id), None)
        if idx is None:
            conn.close()
            return jsonify({"error": "Template introuvable"}), 404
        templates[idx] = {**templates[idx], 'name': name, 'config': config}
    else:
        # Nouveau template (id généré côté serveur)
        template_id = f"custom-{uuid.uuid4().hex[:8]}"
        templates.append({'id': template_id, 'name': name, 'config': config})

    if len(templates) > 10:
        conn.close()
        return jsonify({"error": "Limite de 10 templates personnalisés atteinte"}), 400

    c.execute("UPDATE users SET story_templates = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
              (json.dumps(templates), user_id))
    conn.commit()
    conn.close()

    return jsonify({"status": "success", "id": template_id, "templates": templates})

@app.route('/api/story-templates/<template_id>', methods=['DELETE'])
def delete_story_template(template_id):
    """Supprime un template de story personnalisé"""
    if 'user_id' not in session:
        return jsonify({"error": "Non authentifié"}), 401

    user_id = session['user_id']
    conn = get_db()
    c = conn.cursor()
    row = c.execute("SELECT story_templates FROM users WHERE id = ?", (user_id,)).fetchone()
    try:
        templates = json.loads(row['story_templates']) if row and row['story_templates'] else []
    except (ValueError, TypeError):
        templates = []

    new_templates = [t for t in templates if t.get('id') != template_id]
    if len(new_templates) == len(templates):
        conn.close()
        return jsonify({"error": "Template introuvable"}), 404

    c.execute("UPDATE users SET story_templates = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
              (json.dumps(new_templates), user_id))
    conn.commit()
    conn.close()
    return jsonify({"status": "success", "templates": new_templates})

@app.route('/api/profiles', methods=['GET'])
def get_public_profiles():
    """Retourne la liste des profils publics (annuaire de cards)"""
    conn = get_db()
    c = conn.cursor()

    # Comptages par sous-requêtes : évite le produit cartésien
    # (106 découvertes x 113 photos = 11978 au lieu de 113)
    profiles = c.execute("""
        SELECT u.id, u.username, u.profile_photo, u.visit_count,
               u.last_active, u.share_token, u.created_at,
               (SELECT COUNT(DISTINCT d.bird_number) FROM discoveries d
                WHERE d.user_id = u.id) as discovered_count,
               (SELECT COUNT(p.id) FROM photos p
                WHERE p.user_id = u.id) as total_photos
        FROM users u
        WHERE u.share_token IS NOT NULL
          AND u.share_token != ''
          AND (u.profile_listed IS NULL OR u.profile_listed = 1)
        ORDER BY u.last_active IS NULL, u.last_active DESC
    """).fetchall()

    conn.close()

    return jsonify({
        "profiles": [
            {
                "id": row['id'],
                "username": row['username'],
                "profile_photo": row['profile_photo'],
                "visit_count": row['visit_count'] or 0,
                "last_active": row['last_active'],
                "share_token": row['share_token'],
                "member_since": row['created_at'],
                "discovered_count": row['discovered_count'] or 0,
                "total_photos": row['total_photos'] or 0
            }
            for row in profiles
        ]
    })

# ============================================================================
# ADMIN
# ============================================================================

@app.route('/api/admin/stats', methods=['GET'])
def get_admin_stats():
    if 'user_id' not in session:
        return jsonify({"error": "Non authentifié"}), 401

    conn = get_db()
    c = conn.cursor()

    user = c.execute("SELECT is_admin FROM users WHERE id = ?",
                    (session['user_id'],)).fetchone()

    if not user or not user['is_admin']:
        conn.close()
        return jsonify({"error": "Accès refusé - Admin requis"}), 403

    # Statistiques
    total_users = c.execute("SELECT COUNT(*) as count FROM users").fetchone()['count']
    total_discoveries = c.execute("SELECT COUNT(*) as count FROM discoveries").fetchone()['count']
    total_photos = c.execute("SELECT COUNT(*) as count FROM photos").fetchone()['count']

    # Utilisateurs actifs = utilisateurs avec au moins 1 photo
    active_users = c.execute("""
        SELECT COUNT(DISTINCT user_id) as count
        FROM photos
    """).fetchone()['count']

    storage = c.execute("SELECT SUM(file_size) as total FROM photos").fetchone()
    storage_mb = (storage['total'] or 0) / (1024 * 1024)

    # Comptages par sous-requêtes : évite le produit cartésien
    # (découvertes x photos multipliaient les compteurs)
    user_stats = c.execute("""
        SELECT u.id, u.username, u.created_at,
               (SELECT COUNT(d.id) FROM discoveries d
                WHERE d.user_id = u.id) as discoveries_count,
               (SELECT COUNT(p.id) FROM photos p
                WHERE p.user_id = u.id) as photos_count,
               (SELECT SUM(p.file_size) FROM photos p
                WHERE p.user_id = u.id) as storage_used
        FROM users u
        ORDER BY u.created_at DESC
    """).fetchall()

    conn.close()

    return jsonify({
        "total_users": total_users,
        "active_users": active_users,
        "total_discoveries": total_discoveries,
        "total_photos": total_photos,
        "storage_mb": round(storage_mb, 2),
        "users": [dict(row) for row in user_stats]
    })

@app.route('/api/admin/promote/<int:user_id>', methods=['POST'])
def promote_user(user_id):
    if 'user_id' not in session:
        return jsonify({"error": "Non authentifié"}), 401

    conn = get_db()
    c = conn.cursor()

    user = c.execute("SELECT is_admin FROM users WHERE id = ?",
                    (session['user_id'],)).fetchone()

    if not user or not user['is_admin']:
        conn.close()
        return jsonify({"error": "Accès refusé - Admin requis"}), 403

    c.execute("UPDATE users SET is_admin = 1 WHERE id = ?", (user_id,))
    conn.commit()
    conn.close()

    return jsonify({"status": "success"})

def _is_admin_user():
    """Vérifie que l'utilisateur courant est admin. Retourne (bool, conn)."""
    if 'user_id' not in session:
        return False, None
    conn = get_db()
    c = conn.cursor()
    admin = c.execute("SELECT is_admin FROM users WHERE id = ?", (session['user_id'],)).fetchone()
    if not admin or not admin['is_admin']:
        conn.close()
        return False, None
    return True, conn

@app.route('/api/admin/user/<int:user_id>/photos', methods=['GET'])
def admin_user_photos(user_id):
    """Admin: voir les photos d'un compte quelconque"""
    is_admin, conn = _is_admin_user()
    if not is_admin:
        return jsonify({"error": "Accès refusé - Admin requis"}), 403

    c = conn.cursor()
    target = c.execute("SELECT username FROM users WHERE id = ?", (user_id,)).fetchone()
    if not target:
        conn.close()
        return jsonify({"error": "Utilisateur non trouvé"}), 404

    photos = c.execute("""
        SELECT p.id, p.bird_number,
               p.date, p.location, p.city, p.region, p.country, p.sex, p.note
        FROM photos p
        WHERE p.user_id = ?
        ORDER BY p.created_at DESC
    """, (user_id,)).fetchall()

    # Compter les découvertes
    discovered = c.execute("SELECT COUNT(DISTINCT bird_number) as n FROM discoveries WHERE user_id = ?",
                           (user_id,)).fetchone()['n']

    conn.close()

    return jsonify({
        "username": target['username'],
        "user_id": user_id,
        "discovered_count": discovered or 0,
        "total_photos": len(photos),
        "photos": [dict(row, photo_data=photo_url(row['id'], 'full'),
                        photo_thumbnail=photo_url(row['id'], 'thumb')) for row in photos]
    })

@app.route('/api/admin/delete-user/<int:user_id>', methods=['POST'])
def admin_delete_user(user_id):
    """Admin: supprimer un compte définitivement (utilisateur + données liées)"""
    is_admin, conn = _is_admin_user()
    if not is_admin:
        return jsonify({"error": "Accès refusé - Admin requis"}), 403

    c = conn.cursor()

    # Empêcher la suppression de son propre compte
    if user_id == session['user_id']:
        conn.close()
        return jsonify({"error": "Vous ne pouvez pas supprimer votre propre compte"}), 400

    target = c.execute("SELECT username FROM users WHERE id = ?", (user_id,)).fetchone()
    if not target:
        conn.close()
        return jsonify({"error": "Utilisateur non trouvé"}), 404

    files = []
    for row in c.execute("SELECT file_name, thumb_name FROM photos WHERE user_id = ?", (user_id,)).fetchall():
        files.extend([row['file_name'], row['thumb_name']])
    try:
        # Supprimer dans l'ordre (contraintes de clés étrangères)
        c.execute("DELETE FROM stats WHERE user_id = ?", (user_id,))
        c.execute("DELETE FROM messages WHERE user_id = ?", (user_id,))
        c.execute("DELETE FROM photos WHERE user_id = ?", (user_id,))
        c.execute("DELETE FROM discoveries WHERE user_id = ?", (user_id,))
        c.execute("DELETE FROM users WHERE id = ?", (user_id,))
        conn.commit()
        trash_photo_files(files)
    except Exception as e:
        conn.rollback()
        conn.close()
        logger.error(f"Erreur suppression utilisateur {user_id}: {e}")
        return jsonify({"error": f"Erreur lors de la suppression: {e}"}), 500

    # Invalider les caches
    cache.delete(f'discoveries_v2_{user_id}')
    cache.delete(f'metadata_v2_{user_id}')
    cache.delete(f'discoveries_light_{user_id}')

    conn.close()
    logger.info(f"Admin {session['username']} a supprimé le compte {target['username']} (id={user_id})")

    return jsonify({
        "status": "success",
        "username": target['username'],
        "message": f"Le compte de {target['username']} a été supprimé définitivement."
    })

@app.route('/api/admin/reset-password/<int:user_id>', methods=['POST'])
@login_delay(1)
def admin_reset_password(user_id):
    """Admin peut réinitialiser le mot de passe d'un utilisateur"""
    if 'user_id' not in session:
        return jsonify({"error": "Non authentifié"}), 401

    conn = get_db()
    c = conn.cursor()

    # Vérifier que c'est un admin
    admin = c.execute("SELECT is_admin FROM users WHERE id = ?",
                     (session['user_id'],)).fetchone()

    if not admin or not admin['is_admin']:
        conn.close()
        return jsonify({"error": "Accès refusé - Admin requis"}), 403

    # Vérifier que l'utilisateur cible existe
    target_user = c.execute("SELECT username FROM users WHERE id = ?",
                           (user_id,)).fetchone()

    if not target_user:
        conn.close()
        return jsonify({"error": "Utilisateur non trouvé"}), 404

    # Générer un mot de passe temporaire
    temp_password = secrets.token_urlsafe(12)  # Mot de passe aléatoire sécurisé
    password_hash = hash_password(temp_password)

    # Mettre à jour le mot de passe
    c.execute("UPDATE users SET password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
              (password_hash, user_id))
    conn.commit()
    conn.close()

    logger.info(f"Admin {session['username']} a réinitialisé le mot de passe de l'utilisateur {target_user['username']}")

    return jsonify({
        "status": "success",
        "username": target_user['username'],
        "temporary_password": temp_password,
        "message": "Mot de passe réinitialisé. Communiquez ce mot de passe temporaire à l'utilisateur."
    })

@app.route('/api/auth/change-password', methods=['POST'])
def change_password():
    """Permet à un utilisateur de changer son propre mot de passe"""
    if 'user_id' not in session:
        return jsonify({"error": "Non authentifié"}), 401

    data = request.json
    current_password = data.get('current_password')
    new_password = data.get('new_password')

    if not current_password or not new_password:
        return jsonify({"error": "Mot de passe actuel et nouveau requis"}), 400

    if len(new_password) < 6:
        return jsonify({"error": "Le nouveau mot de passe doit contenir au moins 6 caractères"}), 400

    conn = get_db()
    c = conn.cursor()

    # Vérifier le mot de passe actuel
    user = c.execute("SELECT password_hash FROM users WHERE id = ?",
                    (session['user_id'],)).fetchone()

    if not user:
        conn.close()
        return jsonify({"error": "Utilisateur non trouvé"}), 404

    limiter_key = f"user:{session['user_id']}"
    wait = PASSWORD_LIMITER.retry_after(limiter_key)
    if wait:
        conn.close()
        return too_many_attempts(wait)
    ok, _ = verify_password(user['password_hash'], current_password)
    if not ok:
        PASSWORD_LIMITER.record(limiter_key)
        conn.close()
        return jsonify({"error": "Mot de passe actuel incorrect"}), 401

    # Mettre à jour avec le nouveau mot de passe
    new_hash = hash_password(new_password)
    c.execute("UPDATE users SET password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
              (new_hash, session['user_id']))
    conn.commit()
    conn.close()

    logger.info(f"Utilisateur {session['username']} a changé son mot de passe")

    return jsonify({"status": "success", "message": "Mot de passe changé avec succès"})

# ============================================================================
# SYSTÈME DE MESSAGERIE (CONTACT UTILISATEUR -> ADMIN)
# ============================================================================

@app.route('/api/messages/send', methods=['POST'])
@login_delay(1)  # Délai pour éviter le spam
def send_message():
    """Permet à un utilisateur d'envoyer un message à l'admin"""
    if 'user_id' not in session:
        return jsonify({"error": "Non authentifié"}), 401

    data = request.json
    subject = sanitize_input(data.get('subject', ''))
    message = sanitize_input(data.get('message', ''))

    if not subject or not message:
        return jsonify({"error": "Sujet et message requis"}), 400

    if len(subject) < 3 or len(subject) > 100:
        return jsonify({"error": "Le sujet doit contenir entre 3 et 100 caractères"}), 400

    if len(message) < 10 or len(message) > 1000:
        return jsonify({"error": "Le message doit contenir entre 10 et 1000 caractères"}), 400

    conn = get_db()
    c = conn.cursor()

    try:
        c.execute("""
            INSERT INTO messages (user_id, username, subject, message)
            VALUES (?, ?, ?, ?)
        """, (session['user_id'], session['username'], subject, message))
        conn.commit()

        logger.info(f"Message reçu de {session['username']}: {subject[:50]}")

        return jsonify({
            "status": "success",
            "message": "Message envoyé avec succès. L'administrateur vous répondra prochainement."
        })
    except Exception as e:
        conn.rollback()
        logger.error(f"Erreur envoi message: {e}")
        return jsonify({"error": "Erreur lors de l'envoi du message"}), 500
    finally:
        conn.close()

@app.route('/api/messages/list', methods=['GET'])
def get_messages():
    """Admin: Récupérer tous les messages"""
    if 'user_id' not in session:
        return jsonify({"error": "Non authentifié"}), 401

    conn = get_db()
    c = conn.cursor()

    # Vérifier que c'est un admin
    admin = c.execute("SELECT is_admin FROM users WHERE id = ?",
                     (session['user_id'],)).fetchone()

    if not admin or not admin['is_admin']:
        conn.close()
        return jsonify({"error": "Accès refusé - Admin requis"}), 403

    # Récupérer tous les messages, triés par date (plus récents en premier)
    messages = c.execute("""
        SELECT id, user_id, username, subject, message, is_read, created_at
        FROM messages
        ORDER BY is_read ASC, created_at DESC
    """).fetchall()

    conn.close()

    return jsonify({
        "messages": [dict(row) for row in messages],
        "total": len(messages),
        "unread": sum(1 for m in messages if not m['is_read'])
    })

@app.route('/api/messages/mark-read/<int:message_id>', methods=['POST'])
def mark_message_read(message_id):
    """Admin: Marquer un message comme lu"""
    if 'user_id' not in session:
        return jsonify({"error": "Non authentifié"}), 401

    conn = get_db()
    c = conn.cursor()

    # Vérifier que c'est un admin
    admin = c.execute("SELECT is_admin FROM users WHERE id = ?",
                     (session['user_id'],)).fetchone()

    if not admin or not admin['is_admin']:
        conn.close()
        return jsonify({"error": "Accès refusé - Admin requis"}), 403

    # Marquer le message comme lu
    c.execute("UPDATE messages SET is_read = 1 WHERE id = ?", (message_id,))
    conn.commit()
    conn.close()

    return jsonify({"status": "success"})

@app.route('/api/messages/delete/<int:message_id>', methods=['DELETE'])
@login_delay(0.5)
def delete_message(message_id):
    """Admin: Supprimer un message"""
    if 'user_id' not in session:
        return jsonify({"error": "Non authentifié"}), 401

    conn = get_db()
    c = conn.cursor()

    # Vérifier que c'est un admin
    admin = c.execute("SELECT is_admin FROM users WHERE id = ?",
                     (session['user_id'],)).fetchone()

    if not admin or not admin['is_admin']:
        conn.close()
        return jsonify({"error": "Accès refusé - Admin requis"}), 403

    # Supprimer le message
    c.execute("DELETE FROM messages WHERE id = ?", (message_id,))
    conn.commit()
    conn.close()

    logger.info(f"Admin {session['username']} a supprimé le message {message_id}")

    return jsonify({"status": "success"})

@app.route('/api/messages/unread-count', methods=['GET'])
def get_unread_count():
    """Admin: Récupérer le nombre de messages non lus"""
    if 'user_id' not in session:
        return jsonify({"error": "Non authentifié"}), 401

    conn = get_db()
    c = conn.cursor()

    # Vérifier que c'est un admin
    admin = c.execute("SELECT is_admin FROM users WHERE id = ?",
                     (session['user_id'],)).fetchone()

    if not admin or not admin['is_admin']:
        conn.close()
        return jsonify({"unread": 0})

    # Compter les messages non lus
    unread = c.execute("SELECT COUNT(*) as count FROM messages WHERE is_read = 0").fetchone()
    conn.close()

    return jsonify({"unread": unread['count'] if unread else 0})

# ============================================================================
# MIGRATION DEPUIS L'ANCIEN SYSTÈME
# ============================================================================

@app.route('/api/migrate/from-old', methods=['POST'])
def migrate_from_old():
    """Migration depuis l'ancienne base de données"""
    if 'user_id' not in session:
        return jsonify({"error": "Non authentifié"}), 401

    old_db_path = os.path.join(basedir, 'ornithedex.db')

    if not os.path.exists(old_db_path):
        return jsonify({"error": "Ancienne base de données introuvable"}), 404

    try:
        # Connexion à l'ancienne base
        old_conn = sqlite3.connect(old_db_path)
        old_conn.row_factory = sqlite3.Row
        old_c = old_conn.cursor()

        # Connexion à la nouvelle base
        new_conn = get_db()
        new_c = new_conn.cursor()

        user_id = session['user_id']

        # Récupérer les anciennes découvertes
        old_discovery = old_c.execute("""
            SELECT data FROM discoveries WHERE user_id = ?
        """, (user_id,)).fetchone()

        if not old_discovery:
            old_conn.close()
            new_conn.close()
            return jsonify({"message": "Aucune donnée à migrer"})

        old_data = json.loads(old_discovery['data'])
        migrated_count = 0

        # Migrer chaque oiseau
        for bird_number, bird_data in old_data.items():
            # Créer la découverte
            new_c.execute("""
                INSERT OR IGNORE INTO discoveries (user_id, bird_number)
                VALUES (?, ?)
            """, (user_id, bird_number))

            discovery_id = new_c.execute("""
                SELECT id FROM discoveries
                WHERE user_id = ? AND bird_number = ?
            """, (user_id, bird_number)).fetchone()['id']

            # Migrer les photos
            if 'photos' in bird_data:
                for photo in bird_data['photos']:
                    if 'photo' in photo and photo['photo']:
                        compressed = compress_image(photo['photo'])

                        new_c.execute("""
                            INSERT INTO photos (
                                discovery_id, user_id, bird_number,
                                photo_data, photo_thumbnail, file_size,
                                location, city, region, country, coordinates,
                                date, sex, note
                            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """, (
                            discovery_id, user_id, bird_number,
                            compressed['full'], compressed['thumbnail'], compressed['size'],
                            photo.get('location', ''),
                            photo.get('city', ''),
                            photo.get('region', ''),
                            photo.get('country', ''),
                            photo.get('coordinates', ''),
                            photo.get('date', ''),
                            photo.get('sex', ''),
                            photo.get('note', '')
                        ))
                        migrated_count += 1

        new_conn.commit()
        old_conn.close()
        new_conn.close()

        # Invalider le cache
        cache.delete(f'discoveries_v2_{user_id}')
        cache.delete(f'metadata_v2_{user_id}')

        return jsonify({
            "status": "success",
            "migrated_photos": migrated_count
        })

    except Exception as e:
        print(f"Erreur migration: {e}")
        return jsonify({"error": str(e)}), 500

if __name__ == '__main__':
    app.run(debug=False, host='0.0.0.0', port=10004)
