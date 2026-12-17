# Configuration gunicorn pour Birdex (Docker).
# UN seul processus avec plusieurs threads : l'app garde un cache en mémoire
# (Flask-Caching SimpleCache) invalidé à chaque sauvegarde. Avec plusieurs
# processus, un worker pourrait renvoyer des données périmées.
import os

bind = "0.0.0.0:8000"          # dans le conteneur ; publié sur 127.0.0.1 par compose
workers = 1
worker_class = "gthread"
threads = int(os.environ.get("BIRDEX_THREADS", "8"))
timeout = 120                  # envois de photos sur réseau lent
graceful_timeout = 30
worker_tmp_dir = "/dev/shm"    # le système de fichiers est en lecture seule
accesslog = "-"
errorlog = "-"
forwarded_allow_ips = "*"      # le port n'est joignable que depuis l'hôte (nginx)
