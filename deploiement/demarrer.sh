#!/bin/sh
# Crée (ou met à jour) le compte administrateur à partir des variables d'environnement, puis lance le serveur.
set -e
cd /pb
if [ -n "$PB_ADMIN_EMAIL" ] && [ -n "$PB_ADMIN_PASSWORD" ]; then
  ./pocketbase superuser upsert "$PB_ADMIN_EMAIL" "$PB_ADMIN_PASSWORD" >/dev/null
fi
exec ./pocketbase serve --http="0.0.0.0:${PORT:-8090}"
