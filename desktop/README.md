# Clipeo para PC y Mac

Clipeo completo en la computadora del cliente. **Todo se guarda y se procesa allí**
(videos, clips, base de datos): sin minutos ni créditos, y sin usar el servidor de
Clipeo. La web clipeo.us sigue igual con sus planes.

| Archivo | Para |
|---|---|
| `Clipeo-Mac-Intel.dmg` | Mac con Intel y con Apple M1–M4 (en Apple corre con Rosetta) · macOS 12+ |
| `Clipeo-Mac-Apple.dmg` | Versión nativa para Apple M1–M4: solo se arma al lanzar el flujo a mano (Actions → App de escritorio → Run workflow), porque GitHub casi nunca tiene esas máquinas libres |
| `Clipeo-Windows.exe` | Windows 10/11 de 64 bits |

Se descargan desde **clipeo.us/descargar** y desde la tarjeta «Clipeo para PC y Mac» de
**Planes**.

## Cómo se vende

1. El cliente paga (US$39.99 por defecto; el precio se cambia en el Panel).
2. En **Panel → 💻 Clipeo para PC y Mac** tocas «Crear código» y se lo envías
   (CLIP-XXXX-XXXX-XXXX).
3. El cliente instala la app y escribe el código. Cada código sirve en 2 computadoras
   (se cambia en el Panel). Desde el Panel ves dónde está activado, quitas una
   computadora o bloqueas el código.

La app solo usa clipeo.us para comprobar el código (si no hay internet, sigue
funcionando) y para avisar de versiones nuevas.

## Qué lleva dentro

- **Motor**: la API y el procesador de videos de Clipeo (Python, empaquetado con
  PyInstaller: `api/clipeo-engine.spec`, arranca con `api/local_main.py`). Base de datos
  SQLite y cola de trabajos dentro del mismo programa (sin Redis ni Postgres).
- **Web**: la misma web de Clipeo (Next.js standalone), sin Planes, Tienda, Publicar ni
  Panel.
- **ffmpeg** para el video.

Los videos y clips quedan en la carpeta **Videos/Clipeo** del usuario (menú Ir → «Abrir
la carpeta de mis videos»). La IA para elegir momentos y la Voz IA usan las claves
propias del cliente (en «Mi cuenta»); sin clave, los momentos se eligen sin IA. La
primera vez se descarga el modelo de subtítulos (una sola vez).

## Publicar una versión nueva

1. Cambia `"version"` en `desktop/package.json` (por ejemplo `2.0.1`).
2. Sube el cambio. GitHub Actions («App de escritorio») construye los tres instaladores
   y crea el release `desktop-v2.0.1`. La página de descarga apunta sola al más nuevo.
3. Las apps instaladas avisan de la nueva versión.

## Probar en una computadora de desarrollo

```bash
cd web && npm run build && cp -r .next/static .next/standalone/.next/ && cp -r public .next/standalone/
cd ../desktop && npm install
CLIPEO_ENGINE_CMD="python ../api/local_main.py" CLIPEO_WEB_DIR=../web/.next/standalone npm start
```

`CLIPEO_ACTIVATION_URL=http://localhost:8080` usa tu Clipeo local para los códigos.

## Firmar la app (opcional, quita los avisos de seguridad)

Sin firma, Mac pide «Abrir igualmente» la primera vez y Windows muestra «Windows
protegió su PC». Para quitarlos:

- **Mac:** cuenta de Apple Developer (US$99/año). En GitHub → Settings → Secrets →
  Actions agrega `MAC_CERT_P12_BASE64` (certificado «Developer ID Application» en .p12,
  en base64), `MAC_CERT_PASSWORD`, `APPLE_ID`, `APPLE_APP_PASSWORD` (contraseña de app)
  y `APPLE_TEAM_ID`. El siguiente build sale firmado y notarizado.
- **Windows:** un certificado de firma de código (por ejemplo Azure Trusted Signing).
