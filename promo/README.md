# Video promo de Clipeo (30 s, vertical 1080×1920)

- `clipeo-promo-30s.mp4`: el video listo para TikTok, Reels y Shorts.
- La música y los sonidos están sintetizados desde cero (`source/music.py`), así que no tienen derechos de autor de terceros.
- `source/`: la animación (`promo.html`) y los scripts que la convierten en video, por si quieres cambiar textos o colores.

## clipeo-promo-impacto-23s.mp4
Second promo: fast, attention-grabbing (word slams, 3 horas → 30 segundos, link → 10 clips,
Flow subtitles, 8 rapid feature cards, CLIPEO logo). 128 BPM original track synthesized from scratch.
Source: `source/impacto/` (fonts from `ops/assets` / Google Fonts, put them in `fonts/`):
`python music2.py music.wav && N=705 node frames.js $PWD`, then
`ffmpeg -framerate 30 -i frames/f%04d.jpg -i music.wav -c:v libx264 -crf 19 -pix_fmt yuv420p -c:a aac -shortest out.mp4`.
