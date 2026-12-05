#!/usr/bin/env bash
# Installs the Spain entry on a fresh Ubuntu server:  sudo bash setup.sh
set -euo pipefail
cd "$(dirname "$0")"
[ "$(id -u)" -eq 0 ] || { echo "Ejecútalo con sudo: sudo bash setup.sh"; exit 1; }

if ! command -v docker >/dev/null; then
  curl -fsSL https://get.docker.com | sh || { apt-get update && apt-get install -y docker.io docker-compose-v2; }
fi
systemctl enable --now docker >/dev/null
if command -v ufw >/dev/null; then
  ufw allow OpenSSH >/dev/null; ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; ufw allow 443/udp >/dev/null
  ufw --force enable >/dev/null
fi

if [ ! -f .env ]; then
  read -rp "Dirección para España [es.clipeo.us]: " ES; ES=${ES:-es.clipeo.us}
  read -rp "Dominio principal [clipeo.us]: " MAIN; MAIN=${MAIN:-clipeo.us}
  SECRET=$(openssl rand -hex 24)
  printf 'ES_HOST=%s\nORIGIN_HOST=%s\nORIGIN_URL=https://%s\nEDGE_SECRET=%s\n' "$ES" "$MAIN" "$MAIN" "$SECRET" > .env
  chmod 600 .env
fi
docker compose up -d
sleep 3
docker compose ps --format '{{.Service}}: {{.Status}}'
. ./.env
cat <<MSG

Listo. Ahora, en el iMac, añade estas dos líneas al archivo .env de Clipeo
(y reinicia la API):

  WEB_URL_ES=https://$ES_HOST
  EDGE_SECRET=$EDGE_SECRET

Guarda EDGE_SECRET en tu gestor de contraseñas; no lo compartas.
MSG
