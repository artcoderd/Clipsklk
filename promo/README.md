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

## clipeo-anuncio-tony-30s.mp4
Narrated ad (ElevenLabs voice "Tony - Expressive, Fast and Spontaneous"), app shown inside a phone,
Flow captions synced word by word to the voice, music ducked under the narration.
Source: `source/anuncio-tony/` — `vo.py` makes the voice + word timings (needs an ElevenLabs key),
`music3.py` the music bed and sound effects (uses `music2.py` helpers), `ad.html` the animation
(`N=918 node frames.js $PWD`).

## clipeo-recorrido-real.mp4
Real screen recording of the app (phone size) walking through every section, with Tony's narration
and section titles. The demo video was really processed by Clipeo (38 s, shown at x7).
Source: `source/recorrido/` — `story.py` + `podcast.html`/`pframes.js` make the sample podcast video,
`rec.js` records the walkthrough against a local demo copy (CDP screencast), `make.js` draws the
graphics, `build.py` cuts, speeds up, adds narration (`lines.json`) and music.

## clipeo-recorrido-30s.mp4
30 s cut of the real walkthrough (create → processing x12 → clips → live → publish), shorter
narration by Tony (`source/recorrido/lines30.json`, `build30.py`).

## clipeo-pc-mac.mp4
24 s ad for Clipeo para PC y Mac (Tony's voice): monthly charges → «Se acabó» → the app on a
laptop (real screenshots of the desktop app) → «Sin minutos, sin créditos, sin límites» → videos
stay on your computer → US$39.99 one payment → «Pide tu código en clipeo.us».
Source: `source/pc-mac/` — `python vo.py vo` (voice + words.json, needs an ElevenLabs key),
`python music.py` (bed.wav, helpers from `anuncio-tony/music3.py`), `N=720 node frames.js $PWD`
(fonts in `fonts/` as in anuncio-tony), then mix with ffmpeg (voice delayed 0.25 s, music ducked
with sidechaincompress, loudnorm -14 LUFS).

## clipeo-web-y-pc-mac.mp4
36 s ad for the whole product (Tony's voice): «¿Horas editando?» → «Se acabó» → the real
website on a phone (landing, pasting a link, a vertical clip with Flow subtitles, music and
effects, TikTok/Reels/Shorts, Planes) → «¿Prefieres tu computadora?» → the desktop app on a
laptop (Windows and Mac) → «Sin minutos, sin créditos» → videos stay with you → US$39.99 one
payment → phone and laptop together, «Tú creas, Clipeo corta» → end card with both options.
Source: `source/web-pc-mac/` — `python vo.py vo` (voice + words.json, needs an ElevenLabs key),
`python music.py` (bed.wav, helpers from `pc-mac/music.py`), `N=1098 node frames.js $PWD`
(fonts in `fonts/` as in anuncio-tony; screenshots are real pages of clipeo.us and the app),
then mix with ffmpeg as for clipeo-pc-mac.mp4.

## clipeo-todo-en-uno.mp4
39 s ad for everything in 2.1 (Tony's voice): «¡Ojo! Tu próximo viral ya está grabado» → the
website on a phone (landing, pasting a link) → the AI finding the best moments → vertical clips
with Flow subtitles, music and effects → TikTok/Reels/Shorts → «¿Y en tu computadora?» → the
desktop app on a laptop (Windows and Mac) → recording YouTube/Twitch lives → «Sin minutos, sin
créditos» → «¡Y llegó Reacción!» (a real recording of the Reacción studio with a real Clipeo clip)
→ «Se actualiza solito» → US$39.99 one payment → phone + laptop, «Tú creas, Clipeo corta» → end card.
Source: `source/todo-2-1/` — `python vo.py vo` (voice + words.json, needs an ElevenLabs key),
`python music.py` (bed.wav), `rec.js` recorded `studio.mp4` and `update.png` against a local copy
of the app; make the frames with `mkdir rec recp && ffmpeg -i studio.mp4 -vf scale=904:-2 -q:v 3 rec/r%04d.jpg`
and `ffmpeg -i studio.mp4 -vf "select=gte(n\,330),crop=314:556:861:235,scale=628:1112" -vsync 0 -start_number 330 -q:v 3 recp/p%04d.jpg`,
fonts in `fonts/` (Anton, Montserrat from `web/public/fonts`), `N=1170 node frames.js $PWD`, then `./mix.sh`.
