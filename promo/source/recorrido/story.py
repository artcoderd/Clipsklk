import json, base64, urllib.request
TEXT = ("Oye, te tengo que contar lo que me pasó ayer, porque todavía no me lo creo. "
        "Estaba en pleno directo, con más de dos mil personas mirando... y de repente, ¡se va la luz en todo el edificio! Todo negro. "
        "Y yo pensando: se acabó, perdí a todos. Pero no. Cuando volvió la luz, el chat estaba lleno: ¡no te vayas! ¡sigue! "
        "Y ahí entendí algo muy importante. La gente no viene por el video perfecto. Viene por ti. Por lo que dices, por cómo reaccionas. "
        "Así que mi consejo es este: no esperes a tener la cámara perfecta, ni la luz perfecta. Graba hoy. Publica hoy. "
        "Los mejores momentos casi nunca se planean. ¿Y sabes qué fue lo mejor? Ese apagón se volvió mi clip más visto de todo el mes. "
        "¡Un millón de vistas! ¡Por un apagón! Increíble. "
        "Bueno, cuéntame en los comentarios: ¿cuál ha sido el momento más loco que te ha pasado en un directo?")
body = {"text": TEXT, "model_id": "eleven_multilingual_v2",
        "voice_settings": {"stability": 0.35, "similarity_boost": 0.8, "style": 0.6, "use_speaker_boost": True, "speed": 1.0}}
req = urllib.request.Request("https://api.elevenlabs.io/v1/text-to-speech/851ejYcv2BoNPjrkw93G?output_format=mp3_44100_192",
                             data=json.dumps(body).encode(), headers={"xi-api-key": "proxy-injected", "content-type": "application/json"})
open("story.mp3", "wb").write(urllib.request.urlopen(req).read())
