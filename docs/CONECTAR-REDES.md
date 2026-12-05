# Conectar Facebook, Instagram y TikTok en Clipeo

Clipeo ya trae todo lo necesario para publicar. Solo falta que crees **tus propias apps de desarrollador**
(a tu nombre) en Meta y en TikTok y pongas sus claves en el `.env` del iMac. Las claves nunca van en el código
ni en el chat.

Dirección de vuelta que te pedirán (Redirect URI):

- Meta: `https://clipeo.us/api/social/callback/meta`
- TikTok: `https://clipeo.us/api/social/callback/tiktok`

---

## 1. Facebook + Instagram (una sola app de Meta)

Requisitos: una **Página de Facebook** y una cuenta de Instagram **profesional** (Empresa o Creador)
vinculada a esa Página.

1. Entra a <https://developers.facebook.com> → **Mis apps → Crear app**.
2. Caso de uso: **Otro** → tipo **Empresa** → nombre `Clipeo` → crear.
3. En la app, añade el producto **Inicio de sesión con Facebook** (Facebook Login) → **Configuración**:
   - **URI de redireccionamiento de OAuth válidos**: `https://clipeo.us/api/social/callback/meta`
   - Guarda.
4. **Configuración → Básica**: copia el **Identificador de la app** (App ID) y la **Clave secreta** (App Secret).
   Rellena también la URL de la política de privacidad: `https://clipeo.us/privacidad`.
5. En el iMac (carpeta de Clipeo), añade las claves al `.env` **sin mostrarlas en ningún chat**:
   ```bash
   cd /Users/artkeyfilms/Desktop/Clipeo
   printf '\nMETA_APP_ID=%s\n' "PEGA_AQUI_EL_APP_ID" >> .env
   read -s -p "App Secret de Meta: " S && printf 'META_APP_SECRET=%s\n' "$S" >> .env && unset S && echo
   docker compose -f docker-compose.yml -f docker-compose.tunnel.yml up -d --force-recreate api publisher worker
   ```
6. En Clipeo → **Publicar** → Facebook / Instagram → **Conectar**.

**Modo desarrollo vs. en vivo:** mientras la app está en *desarrollo*, solo pueden conectarse las personas que
añadas en **Roles de la app** (tú y tus testers). Para que **cualquier usuario** de Clipeo conecte sus cuentas:

- Verifica tu negocio (**Configuración del negocio → Verificación**).
- Pide en **Revisión de la app** estos permisos: `pages_show_list`, `pages_read_engagement`,
  `pages_manage_posts`, `business_management`, `instagram_basic`, `instagram_content_publish`.
  Meta pide un video corto mostrando cómo se usa (conectar → publicar un clip).
- Cuando lo aprueben, pasa la app a **En vivo**.

## 2. TikTok

1. Entra a <https://developers.tiktok.com> → **Manage apps → Connect an app** (a tu nombre o empresa).
2. Rellena icono, nombre `Clipeo`, categoría, descripción, **Terms** `https://clipeo.us/terminos` y
   **Privacy** `https://clipeo.us/privacidad`. Plataforma: **Web** → `https://clipeo.us`.
3. Añade los productos **Login Kit** y **Content Posting API**.
   - Login Kit → **Redirect URI**: `https://clipeo.us/api/social/callback/tiktok`
   - Content Posting API: activa **Direct Post** si quieres publicar directo (necesita la auditoría del punto 5).
   - Permisos (scopes): `user.info.basic`, `video.upload`, `video.publish`.
4. Copia el **Client key** y el **Client secret** y añádelos al `.env` del iMac:
   ```bash
   cd /Users/artkeyfilms/Desktop/Clipeo
   printf '\nTIKTOK_CLIENT_KEY=%s\n' "PEGA_AQUI_EL_CLIENT_KEY" >> .env
   read -s -p "Client secret de TikTok: " S && printf 'TIKTOK_CLIENT_SECRET=%s\n' "$S" >> .env && unset S && echo
   docker compose -f docker-compose.yml -f docker-compose.tunnel.yml up -d --force-recreate api publisher worker
   ```
5. Envía la app a **revisión** (Submit for review). Mientras no esté aprobada, TikTok solo deja conectar a
   las cuentas que añadas como *Sandbox / Target users*, y los videos llegan a la **bandeja de borradores**
   de la app de TikTok (`TIKTOK_POST_MODE=inbox`), donde la persona toca «Publicar».
   Cuando TikTok **audite** la app para Direct Post, cambia en el `.env`:
   ```bash
   sed -i '' 's/^TIKTOK_POST_MODE=.*/TIKTOK_POST_MODE=direct/' .env
   ```
   y vuelve a ejecutar el `docker compose … up -d --force-recreate api publisher worker`.

## 3. Comprobar

- **Publicar** debe mostrar el botón **Conectar** en Facebook, Instagram y TikTok (en vez de «Próximamente»).
- Conecta tu cuenta, abre un clip → **Publicar** → elige la red. En «Tus cuentas» verás el estado.
- Si algo falla, el clip queda con el error y puedes **Reintentar** desde la lista de publicaciones.
