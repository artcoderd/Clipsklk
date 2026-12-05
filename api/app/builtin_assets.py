"""Clipeo's own frames, songs and sound effects (made in ops/assets/), offered to
everyone next to their own uploads. Render options refer to them as
"builtin:<kind>/<key>", e.g. "builtin:music/epico".

Songs carry moods and an energy level so the automatic editor can match them
to the video, and the second where they get going (so a clip doesn't start on
a quiet intro). Sound effects have a category. Some frames have texts and a
colour the user can change (see app/media/frames.py)."""
from pathlib import Path

ROOT = Path(__file__).parent / "assets" / "builtin"
PREFIX = "builtin:"

MOODS = {
    "alegre": "Alegre", "divertida": "Divertida", "fiesta": "Fiesta", "latina": "Latina", "urbana": "Urbana",
    "epica": "Épica", "motivacion": "Motivación", "tension": "Tensión", "triste": "Triste", "romantica": "Romántica",
    "relajada": "Relajada", "gamer": "Gamer", "retro": "Retro",
}
SOUND_GROUPS = {"impacto": "Impactos", "transicion": "Transiciones", "reaccion": "Reacciones", "comico": "Cómicos",
                "ambiente": "Ambiente", "interfaz": "Interfaz"}

# key: (name, moods, energy 0..1, start second)
MUSIC: dict[str, tuple[str, tuple[str, ...], float, float]] = {
    "energia": ("Energía", ("alegre", "fiesta", "motivacion"), 0.75, 7.7),
    "lofi": ("Lo-fi relajado", ("relajada",), 0.2, 6.0),
    "epico": ("Épico", ("epica", "motivacion"), 0.8, 21.3),
    "trap": ("Trap", ("urbana", "tension"), 0.7, 6.9),
    "suspenso": ("Suspenso", ("tension",), 0.45, 9.6),
    "divertido": ("Divertido", ("divertida", "alegre"), 0.6, 4.1),
    "gaming": ("Gaming", ("gamer", "alegre", "retro"), 0.7, 7.5),
    "hiphop": ("Hip hop", ("urbana", "relajada"), 0.5, 5.3),
    "reggaeton": ("Reggaetón", ("latina", "fiesta", "urbana"), 0.75, 5.1),
    "edm": ("EDM fiesta", ("fiesta", "epica"), 0.95, 15.0),
    "deephouse": ("Deep house", ("relajada", "alegre"), 0.5, 4.0),
    "cinematico": ("Cinemático", ("epica", "motivacion", "romantica"), 0.45, 0.0),
    "acustico": ("Acústico feliz", ("alegre", "relajada", "romantica"), 0.4, 9.6),
    "funk": ("Funk", ("divertida", "alegre", "retro"), 0.65, 4.4),
    "synthwave": ("Retro 80s", ("retro", "gamer"), 0.6, 9.6),
    "drill": ("Drill", ("urbana", "tension"), 0.75, 6.8),
    "piano": ("Piano emotivo", ("triste", "romantica", "motivacion"), 0.2, 0.0),
    "dembow": ("Dembow", ("latina", "fiesta", "urbana"), 0.9, 0.0),
    "bachata": ("Bachata", ("latina", "romantica"), 0.45, 0.0),
    "merengue": ("Merengue", ("latina", "fiesta", "alegre"), 0.85, 0.0),
    "salsa": ("Salsa", ("latina", "fiesta", "alegre"), 0.75, 0.0),
    "cumbia": ("Cumbia", ("latina", "alegre", "divertida"), 0.6, 0.0),
    "traplatino": ("Trap latino", ("latina", "urbana", "tension"), 0.65, 6.4),
    "triste": ("Triste", ("triste",), 0.15, 0.0),
    "tension": ("Tensión", ("tension", "epica"), 0.6, 0.0),
}

# key: (name, group)
SOUNDS: dict[str, tuple[str, str]] = {
    "impacto": ("Impacto épico", "impacto"), "boom": ("Boom cinematográfico", "impacto"),
    "explosion": ("Explosión", "impacto"), "trueno": ("Trueno", "ambiente"), "golpe-bajo": ("Golpe de bajo", "impacto"),
    "riser": ("Subida + golpe", "transicion"), "whoosh": ("Whoosh", "transicion"), "glitch": ("Glitch", "transicion"),
    "suspenso": ("Tensión", "reaccion"), "victoria": ("Victoria", "reaccion"), "ding": ("Ding", "interfaz"),
    "scratch": ("Disco rayado", "comico"), "pop": ("Pop", "interfaz"), "aplausos": ("Aplausos", "reaccion"),
    "redoble": ("Redoble", "reaccion"), "bocina": ("Bocina", "comico"), "cash": ("Caja registradora", "interfaz"),
    "buzzer": ("Error", "interfaz"), "notificacion": ("Notificación", "interfaz"), "laser": ("Láser", "comico"),
    "camara": ("Cámara", "interfaz"), "reverse": ("Reversa + golpe", "transicion"), "tictac": ("Tic tac", "ambiente"),
    "boing": ("Boing", "comico"), "swipe": ("Swipe", "transicion"), "zoomin": ("Zoom in", "transicion"),
    "sorpresa": ("Sorpresa", "reaccion"), "fallo": ("Fallo", "reaccion"), "exito": ("Éxito", "reaccion"),
    "dramatico": ("Dramático", "reaccion"), "resorte": ("Resorte", "comico"), "deslizar": ("Deslizar", "comico"),
    "golpe": ("Golpe", "impacto"), "campana": ("Campana", "interfaz"), "corazon": ("Latido", "ambiente"),
    "viento": ("Viento", "ambiente"), "tecleo": ("Tecleo", "interfaz"), "moneda": ("Moneda", "comico"),
    "subida": ("Subida corta", "transicion"),
}

FRAMES: dict[str, str] = {
    "neon": "Neón", "degradado": "Clipeo", "envivo": "En vivo", "gamer": "Gamer", "pelicula": "Película",
    "fuego": "Fuego", "dorado": "Dorado", "comic": "Cómic", "podcast": "Podcast", "noticias": "Noticias",
    "minimal": "Esquinas", "glitch": "Glitch", "polaroid": "Polaroid", "azul": "Neón azul",
    "corazones": "Corazones", "retrotv": "TV retro", "historia": "Historia", "sigueme": "Sígueme",
    "suave": "Suave", "tiktok": "TikTok", "cinta": "Cinta", "brillos": "Brillos", "marquesina": "Marquesina",
    "redes": "Tus redes", "parte": "Parte 1",
}

BUILTIN: dict[str, dict[str, str]] = {
    "frame": FRAMES,
    "music": {k: v[0] for k, v in MUSIC.items()},
    "sound": {k: v[0] for k, v in SOUNDS.items()},
}
_DIR = {"frame": ("frames", ".png", "image/png"), "music": ("music", ".mp3", "audio/mpeg"),
        "sound": ("sounds", ".mp3", "audio/mpeg")}


def is_builtin(value) -> bool:
    return isinstance(value, str) and value.startswith(PREFIX)


def parse(value: str) -> tuple[str, str] | None:
    """"builtin:music/epico" -> ("music", "epico") when it exists."""
    kind, _, key = value.removeprefix(PREFIX).partition("/")
    return (kind, key) if key in BUILTIN.get(kind, {}) else None


def path(kind: str, key: str, thumb: bool = False) -> Path:
    folder, ext, _ = _DIR[kind]
    return ROOT / folder / ("thumbs" if thumb else "") / f"{key}{ext}"


def content_type(kind: str) -> str:
    return _DIR[kind][2]


def music_start(value: str | None) -> float:
    found = parse(value) if is_builtin(value) else None
    return MUSIC[found[1]][3] if found and found[0] == "music" else 0.0


def listing() -> list[dict]:
    from app.media.frames import EDITABLE
    out = []
    for key, name in FRAMES.items():
        spec = EDITABLE.get(key)
        out.append({"id": f"{PREFIX}frame/{key}", "kind": "frame", "name": name, "builtin": True,
                    "fields": [{"id": f.id, "label": f.label, "default": f.default, "max": f.max} for f in spec.fields]
                    if spec else [], "color": spec.color if spec else None})
    for key, (name, moods, energy, _) in MUSIC.items():
        out.append({"id": f"{PREFIX}music/{key}", "kind": "music", "name": name, "builtin": True,
                    "moods": list(moods), "energy": energy})
    for key, (name, group) in SOUNDS.items():
        out.append({"id": f"{PREFIX}sound/{key}", "kind": "sound", "name": name, "builtin": True, "group": group})
    return out
