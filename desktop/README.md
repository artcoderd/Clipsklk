# Clipeo para PC y Mac

App de escritorio (Electron) que abre https://clipeo.us en su propia ventana. Los videos
se procesan en el servidor, así que la app es liviana.

| Archivo | Para |
|---|---|
| `Clipeo-Mac.dmg` | Mac con Intel y con Apple M1, M2, M3, M4 (un solo instalador, macOS 12+) |
| `Clipeo-Windows-x64.exe` | Windows 10/11, la mayoría de las PC |
| `Clipeo-Windows-arm64.exe` | Windows en ARM (Surface Pro X, Snapdragon) |

Se descargan desde **clipeo.us/descargar**.

## Publicar una versión nueva

1. Cambia `"version"` en `desktop/package.json` (por ejemplo `1.0.1`).
2. Sube el cambio. GitHub Actions («App de escritorio») construye los instaladores y
   crea el release `desktop-v1.0.1`. La página de descarga apunta sola al más nuevo.
3. Las apps instaladas avisan de la nueva versión en unas horas.

Como la app solo muestra la web, **casi nunca hace falta una versión nueva**: cada
mejora de Clipeo aparece sola en la app.

## Probar en tu computadora

```bash
cd desktop
npm install
npm start                                   # abre clipeo.us
CLIPEO_URL=http://localhost:8080 npm start  # abre tu Clipeo local
```

## Firmar la app (opcional, quita los avisos de seguridad)

Sin firma, Mac pide «Abrir igualmente» la primera vez y Windows muestra «Windows
protegió su PC». Para quitarlos:

- **Mac:** cuenta de Apple Developer (US$99/año). En GitHub → Settings → Secrets →
  Actions agrega `MAC_CERT_P12_BASE64` (certificado «Developer ID Application» en .p12,
  en base64), `MAC_CERT_PASSWORD`, `APPLE_ID`, `APPLE_APP_PASSWORD` (contraseña de app)
  y `APPLE_TEAM_ID`. El siguiente build sale firmado y notarizado.
- **Windows:** un certificado de firma de código (por ejemplo Azure Trusted Signing).
