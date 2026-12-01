import json, base64, sys, urllib.request
TEXT = ("¡Para! ¿Todavía editas tus videos a mano? Mira esto. "
        "Pegas un link de YouTube, TikTok o tu directo... y Clipeo encuentra los mejores momentos. Solito. "
        "Los corta en vertical, les pone subtítulos que bailan con tu voz, música y efectos. "
        "¿Estás en vivo? Clipeo graba y saca clips mientras tú transmites. "
        "Y los publicas en TikTok, Instagram y Facebook con un toque. "
        "Tú creas. Clipeo corta. Entra ya a clipeo punto u ese.")
body = {"text": TEXT, "model_id": sys.argv[2] if len(sys.argv) > 2 else "eleven_multilingual_v2",
        "voice_settings": {"stability": 0.35, "similarity_boost": 0.8, "style": 0.55, "use_speaker_boost": True, "speed": 1.05}}
req = urllib.request.Request("https://api.elevenlabs.io/v1/text-to-speech/851ejYcv2BoNPjrkw93G/with-timestamps?output_format=mp3_44100_192",
                             data=json.dumps(body).encode(), headers={"xi-api-key": "proxy-injected", "content-type": "application/json"})
d = json.load(urllib.request.urlopen(req))
open(sys.argv[1] + ".mp3", "wb").write(base64.b64decode(d["audio_base64"]))
json.dump(d["alignment"], open(sys.argv[1] + ".json", "w"), ensure_ascii=False)
a = d["alignment"]; print("dur", a["character_end_times_seconds"][-1])
