#!/bin/bash
# Updates Clipeo on the Mac from the newest ZIP downloaded from GitHub.
#   1) GitHub → branch claude/clipeo-web-architecture-mal43t → Code → Download ZIP
#   2) In Terminal, inside your Clipeo folder:  bash ops/update-mac.sh
# Your .env (passwords, keys) and your data are kept.
set -euo pipefail
{ # read whole before running: this script replaces itself while it works
cd "$(dirname "$0")/.."

# Every GitHub ZIP carries ops/VERSION = "<commit time> <commit id>" (see .gitattributes), so
# the newest code is picked even when Descargas holds several old copies with odd dates.
stamp() { local v; v=$(head -1 "$1/ops/VERSION" 2>/dev/null || true); [[ "$v" =~ ^[0-9]+ ]] && echo "${v%% *}" || echo 0; }
for z in ~/Downloads/Clipsklk-*.zip; do            # a ZIP that was not opened yet
  [ -f "$z" ] || continue
  d="${z%.zip}"; [ -d "$d" ] && [ "$z" -ot "$d" ] && continue
  rm -rf "$d"; unzip -q -o "$z" -d ~/Downloads
done
NEW=""; BEST=-1
for d in ~/Downloads/Clipsklk-*/; do
  [ -f "$d/docker-compose.yml" ] || continue
  s=$(stamp "$d")
  if [ "$s" -gt "$BEST" ]; then BEST=$s; NEW=$d; fi
done
if [ -z "$NEW" ]; then
  echo "No encuentro la descarga (una carpeta Clipsklk-… en Descargas). Descarga el ZIP de GitHub y ábrelo primero."
  exit 1
fi
MINE=$(stamp .)
if [ "$BEST" -gt 0 ] && [ "$MINE" -gt "$BEST" ]; then
  echo "La descarga más nueva ($NEW) es más vieja que lo que ya tienes instalado."
  echo "Descarga otra vez el ZIP de GitHub (rama claude/clipeo-web-architecture-mal43t) y vuelve a intentar."
  exit 1
fi
echo "Actualizando desde: $NEW  (versión $(cut -d' ' -f2 "$NEW/ops/VERSION" 2>/dev/null || echo '?'))"
# Code folders are replaced whole, so no file from an older version is left behind.
for dir in api web ops desktop; do
  [ -d "$NEW$dir" ] || continue
  rm -rf "./$dir.old"; [ -d "$dir" ] && mv "$dir" "$dir.old"
  cp -R "$NEW$dir" "./$dir"
done
find "$NEW" -maxdepth 1 -type f ! -name '.env' -exec cp {} . \;
rm -rf api.old web.old ops.old desktop.old
chmod -R a+rX api web ops
docker compose -f docker-compose.yml -f docker-compose.tunnel.yml up -d --build
echo
echo "Listo. Abre https://clipeo.us (si no ves los cambios, recarga con ⌘+Shift+R)."
exit 0
}
