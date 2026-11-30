"""Clipeo's own frames, songs and start sounds (made in ops/assets/), offered to
everyone next to their own uploads. Render options refer to them as
"builtin:<kind>/<key>", e.g. "builtin:music/epico"."""
from pathlib import Path

ROOT = Path(__file__).parent / "assets" / "builtin"
PREFIX = "builtin:"

BUILTIN: dict[str, dict[str, str]] = {
    "frame": {
        "neon": "Neón", "degradado": "Clipeo", "envivo": "En vivo", "gamer": "Gamer", "pelicula": "Película",
        "fuego": "Fuego", "dorado": "Dorado", "comic": "Cómic", "podcast": "Podcast", "noticias": "Noticias",
        "minimal": "Esquinas", "glitch": "Glitch", "polaroid": "Polaroid", "azul": "Neón azul",
        "corazones": "Corazones", "retrotv": "TV retro", "historia": "Historia", "sigueme": "Sígueme",
    },
    "music": {
        "energia": "Energía", "lofi": "Lo-fi relajado", "epico": "Épico", "trap": "Trap", "suspenso": "Suspenso",
        "divertido": "Divertido", "gaming": "Gaming", "hiphop": "Hip hop", "reggaeton": "Reggaetón",
        "edm": "EDM fiesta", "deephouse": "Deep house", "cinematico": "Cinemático", "acustico": "Acústico feliz",
        "funk": "Funk", "synthwave": "Retro 80s", "drill": "Drill", "piano": "Piano emotivo",
    },
    "sound": {
        "impacto": "Impacto épico", "boom": "Boom cinematográfico", "explosion": "Explosión", "trueno": "Trueno",
        "golpe-bajo": "Golpe de bajo", "riser": "Subida + golpe", "whoosh": "Whoosh", "glitch": "Glitch",
        "suspenso": "Tensión", "victoria": "Victoria", "ding": "Ding", "scratch": "Disco rayado",
        "pop": "Pop", "aplausos": "Aplausos", "redoble": "Redoble", "bocina": "Bocina", "cash": "Caja registradora",
        "buzzer": "Error", "notificacion": "Notificación", "laser": "Láser", "camara": "Cámara",
        "reverse": "Reversa + golpe", "tictac": "Tic tac", "boing": "Boing",
    },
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


def listing() -> list[dict]:
    return [{"id": f"{PREFIX}{kind}/{key}", "kind": kind, "name": name, "builtin": True}
            for kind, items in BUILTIN.items() for key, name in items.items()]
