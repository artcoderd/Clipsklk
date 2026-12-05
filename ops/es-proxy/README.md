# Entrada para España (es.clipeo.us)

En España, durante los partidos de LaLiga, las operadoras bloquean direcciones de
Cloudflare y clipeo.us deja de cargar. Esta entrada es un servidor pequeño **fuera
de España** con su propia IP (sin Cloudflare) que pasa todo a clipeo.us.

1. Contrata un servidor Ubuntu pequeño en Europa (Hetzner CX22 en Alemania/Finlandia,
   ~4 €/mes, u otro). Anota su IP.
2. Cloudflare → clipeo.us → DNS → Add record: **A** · Name `es` · IPv4 = la IP del
   servidor · **nube gris (DNS only)**. Importante: gris, si no volvería a pasar por Cloudflare.
3. En el servidor:
   ```bash
   git clone <tu repositorio> clipeo && cd clipeo/ops/es-proxy   # o copia esta carpeta
   sudo bash setup.sh
   ```
   Saca el certificado HTTPS solo y al final muestra dos líneas para el .env del iMac.
4. En el iMac, añade al `.env` de Clipeo `WEB_URL_ES=...` y `EDGE_SECRET=...` y reinicia:
   `docker compose -f docker-compose.yml -f docker-compose.tunnel.yml up -d --force-recreate api`
5. En el Panel, al invitar, elige **«Enlace para: España»**.
