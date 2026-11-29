#!/bin/bash
# Updates Clipeo on the Mac from the newest ZIP downloaded from GitHub.
#   1) GitHub → branch claude/clipeo-web-architecture-mal43t → Code → Download ZIP
#   2) In Terminal, inside your Clipeo folder:  bash ops/update-mac.sh
# Your .env (passwords, keys) and your data are kept.
set -euo pipefail
cd "$(dirname "$0")/.."
NEW=$(ls -td ~/Downloads/Clipsklk-*/ 2>/dev/null | head -1 || true)
if [ -z "$NEW" ]; then
  echo "No encuentro la descarga (una carpeta Clipsklk-… en Descargas). Descarga el ZIP de GitHub y ábrelo primero."
  exit 1
fi
echo "Actualizando desde: $NEW"
cp -R "$NEW". .
chmod -R a+rX api web ops
docker compose -f docker-compose.yml -f docker-compose.tunnel.yml up -d --build
echo
echo "Listo. Abre https://clipeo.us (si no ves los cambios, recarga con ⌘+Shift+R)."
