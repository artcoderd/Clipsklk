import json, base64, sys, urllib.request
TEXT = ("¡Ojo! Tu próximo viral ya está grabado. Esto es Clipeo. "
        "Pegas el link de tu video o de tu directo, y Clipeo encuentra los mejores momentos: "
        "clips verticales, con subtítulos que bailan, música y efectos. Listos para TikTok, Reels y Shorts. "
        "¿Y en tu computadora? Clipeo para PC y Mac. Graba tus directos de YouTube y Twitch, sin minutos y sin créditos. "
        "¡Y llegó Reacción! Enciende tu cámara, y reacciona a tus clips. "
        "Se actualiza solito. Un solo pago, y es tuyo. "
        "En tu teléfono o en tu compu: tú creas, Clipeo corta. Entra ya a clipeo punto u ese.")
body = {"text": TEXT, "model_id": "eleven_multilingual_v2",
        "voice_settings": {"stability": 0.35, "similarity_boost": 0.8, "style": 0.55, "use_speaker_boost": True, "speed": 1.05}}
req = urllib.request.Request("https://api.elevenlabs.io/v1/text-to-speech/851ejYcv2BoNPjrkw93G/with-timestamps?output_format=mp3_44100_192",
                             data=json.dumps(body).encode(), headers={"xi-api-key": "proxy-injected", "content-type": "application/json"})
d = json.load(urllib.request.urlopen(req))
open(sys.argv[1] + ".mp3", "wb").write(base64.b64decode(d["audio_base64"]))
a = d["alignment"]
# words with start/end times
words, cur, st = [], "", None
for ch, s, e in zip(a["characters"], a["character_start_times_seconds"], a["character_end_times_seconds"]):
    if ch.isspace():
        if cur: words.append([cur, st, last]); cur = ""
        continue
    if not cur: st = s
    cur += ch; last = e
if cur: words.append([cur, st, last])
json.dump(words, open("words.json", "w"), ensure_ascii=False)
open("words.js", "w").write("const WORDS=" + json.dumps(words, ensure_ascii=False) + ";")
print("dur", a["character_end_times_seconds"][-1]); print(len(words))
for i, w in enumerate(words): print(i, w[0], round(w[1], 2))
