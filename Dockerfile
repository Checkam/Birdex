# Birdex : image de production (amd64 et arm64, le VPS Oracle est en arm64).
# Le front est compilé hors image (npm run build) et static/app.bundle.js est
# versionné dans git : l'image n'a besoin ni de Node ni de npm.
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    BIRDEX_DATA_DIR=/data

WORKDIR /app

COPY requirements.txt .
RUN pip install -r requirements.txt

# Code en lecture seule, propriété de root : l'utilisateur de l'app ne peut pas le modifier.
COPY app.py gunicorn.conf.py ./
COPY static ./static
COPY templates ./templates
COPY scripts/migrate_photos_to_disk.py ./scripts/

# Utilisateur non-root (UID/GID surchargés par docker-compose pour correspondre
# au propriétaire du dossier de données sur l'hôte).
RUN groupadd --system --gid 10001 birdex \
 && useradd --system --uid 10001 --gid birdex --no-create-home --shell /usr/sbin/nologin birdex \
 && mkdir -p /data && chown birdex:birdex /data
USER birdex

VOLUME ["/data"]
EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/healthz', timeout=4).status == 200 else 1)"

CMD ["gunicorn", "-c", "gunicorn.conf.py", "app:app"]
