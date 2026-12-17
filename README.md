# Clipsklk · Landing de ClipForja

Página de venta (landing page) de una sola página, hecha con HTML, CSS y JavaScript puros. No necesita instalación ni compilación.

## Verla en local

```bash
python3 -m http.server 8000
# abre http://localhost:8000
```

También puedes abrir `index.html` directamente en el navegador.

## Estructura

```
index.html            Contenido y secciones
assets/css/styles.css Estilos (paleta en :root, al principio del archivo)
assets/js/main.js     Animaciones: reel del hero, carruseles, demo, texto que se escribe solo
assets/img/logo.svg   Logo y favicon
```

## Antes de publicar: qué cambiar

1. **Nombre**: busca y reemplaza `ClipForja` (y `Clip<em>Forja</em>` en el logo).
2. **Enlace de pago**: en `index.html`, cambia `href="#comprar"` (botón de la oferta) por tu link de Stripe, Hotmart, Gumroad…
3. **Precio**: busca `19` en la sección de oferta, en la comparación y en la barra fija.
4. **Reseñas**: las tarjetas de la sección oscura son **textos de ejemplo**. Sustitúyelas por opiniones reales de tus clientes (o borra el bloque `tests-row`).
5. **Colores**: cambia las variables `--ac` (violeta), `--lime` (lima) y `--pink` en `assets/css/styles.css`.
6. **Videos reales (opcional)**: el teléfono del hero y las tarjetas de estilos usan ilustraciones animadas en SVG. Cuando tengas tus propios videos, puedes ponerlos en su lugar.
