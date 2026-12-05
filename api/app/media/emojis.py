"""Emojis that pop up over the video with what's being said («dinero» 💰, «jajaja» 😂…).

The pictures are Noto Color Emoji (SIL Open Font License, app/assets/emoji/LICENSE.txt),
saved as PNG so the server needs no emoji font. At most one emoji every ~2 s and
never the same one twice in a row, so they add flavour without covering the video.
"""
import re
import unicodedata
from dataclasses import dataclass
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent / "assets" / "emoji"

# word stem (accents removed, lower case) -> emoji. A stem matches words that start with it.
EMOJI_WORDS: dict[str, str] = {
    # dinero / negocio
    "dinero": "💰", "plata": "💰", "pisto": "💰", "lana": "💰", "money": "💰", "millon": "🤑", "rico": "🤑",
    "dolar": "💵", "euro": "💶", "pago": "💸", "pagar": "💸", "gratis": "🆓", "precio": "🏷️", "vend": "🛒",
    "compr": "🛒", "negocio": "💼", "trabajo": "💼", "gane": "🏆", "gana": "🏆", "ganamos": "🏆", "ganar": "🏆", "ganaste": "🏆", "ganador": "🏆", "empresa": "🏢", "client": "🤝", # emociones
    "jaja": "😂", "jeje": "😂", "risa": "😂", "gracios": "🤣", "chiste": "🤣", "lol": "🤣",
    "amor": "❤️", "lind": "😍", "hermos": "😍", "bonit": "😍", "guap": "😍",
    "feliz": "😄", "alegr": "😄", "content": "😊", "triste": "😢", "llor": "😭", "dolor": "💔",
    "miedo": "😱", "susto": "😱", "terror": "😱", "grit": "😱", "enoj": "😡", "rabia": "😡", "odio": "😤",
    "sorpres": "😮", "increib": "🤯", "loco": "🤪", "locura": "🤪", "wow": "🤩", "guau": "🤩", "brutal": "🔥",
    "fuego": "🔥", "caliente": "🔥", "epic": "🔥", "genial": "🙌", "perfect": "👌", "verdad": "💯", "mentira": "🤥", "secreto": "🤫", "silencio": "🤫", "pens": "🤔", "idea": "💡",
    "pregunt": "❓", "cuidado": "⚠️", "peligro": "⚠️", "error": "❌", "nunca": "🚫", "prohib": "🚫",
    "atencion": "👀", "ojo": "👀", "escucha": "👂", "beso": "😘", "corazon": "❤️", "cansad": "😴", "dormi": "😴", "sueño": "💤", "suerte": "🍀",
    "gracias": "🙏", "por favor": "🙏", "dios": "🙏", "orar": "🙏", "fuerza": "💪", "fuerte": "💪",
    "gym": "💪", "gimnasio": "💪", "ejercicio": "🏋️", "correr": "🏃", "rapid": "⚡", "energia": "⚡",
    "manana": "📅", "fiesta": "🎉", "celebr": "🥳",
    "cumple": "🎂", "regalo": "🎁", "sorteo": "🎁", "musica": "🎵", "cancion": "🎶", "bail": "💃",
    "cant": "🎤", "juego": "🎮", "jug": "🎮", "gamer": "🎮", "futbol": "⚽", "gol": "⚽", "basket": "🏀",
    "comida": "🍔", "comer": "🍽️", "hambre": "🤤", "pizza": "🍕", "taco": "🌮", "cafe": "☕", "cerveza": "🍺",
    "agua": "💧", "casa": "🏠", "carro": "🚗", "coche": "🚗", "auto": "🚗", "viaj": "✈️", "avion": "✈️",
    "playa": "🏖️", "sol": "☀️", "lluvia": "🌧️", "frio": "🥶", "calor": "🥵", "mundo": "🌎", "pais": "🌎",
    "telefono": "📱", "celular": "📱", "movil": "📱", "video": "🎬", "foto": "📸", "camara": "📸",
    "internet": "🌐", "redes": "📲", "tiktok": "📲", "instagram": "📲", "youtube": "▶️", "seguidor": "👥",
    "like": "👍", "viral": "🚀", "exito": "🚀", "crec": "📈", "subir": "📈", "baj": "📉", "meta": "🎯",
    "objetivo": "🎯", "aprend": "📚", "libro": "📚", "escuela": "🏫", "estudi": "📚",
    "salud": "🩺", "medic": "💊", "bebe": "👶", "nino": "🧒", "mama": "👩", "madre": "👩", "papa": "👨",
    "padre": "👨", "familia": "👨‍👩‍👧", "amig": "🫂", "herman": "🫂", "perro": "🐶", "gato": "🐱",
    "rey": "👑", "reina": "👑", "jefe": "😎", "estrella": "⭐", "magia": "✨", "brill": "✨", "nuevo": "🆕",
    "primer": "🥇", "mejor": "🥇", "numero uno": "🥇", "top": "🔝", "fin": "🏁", "listo": "✅", "ayuda": "🆘", "problema": "😬", "drama": "🎭", "pelea": "🥊", "guerra": "⚔️", "muert": "💀", "morir": "💀", "jugar": "🎮", "jugando": "🎮", "juega": "🎮", "metas": "🎯",
    "mor": "💀", "fantasma": "👻", "extraterrestre": "👽", "robot": "🤖", "inteligencia artificial": "🤖",
}
# Short stems only match the whole word (so «sol» isn't «soldado», «no» isn't «noche»).
_WHOLE = {k for k in EMOJI_WORDS if len(k) <= 3} | {"mor", "cant", "jug", "baj", "rey", "ojo", "auto", "fin", "top",
                                                     "gane", "gana", "mama", "papa", "padre", "madre", "meta"}
MIN_GAP = 2.2     # seconds between emojis
SHOW = 1.5        # how long each one stays


def _norm(word: str) -> str:
    w = unicodedata.normalize("NFD", word.lower())
    w = "".join(c for c in w if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9ñ ]", "", w.replace("ñ", "n"))


def emoji_for(word: str) -> str | None:
    w = _norm(word)
    if len(w) < 2:
        return None
    if w in EMOJI_WORDS:
        return EMOJI_WORDS[w]
    if w.startswith("jaja") or w.startswith("jeje") or w.startswith("jajs"):
        return "😂"
    best = None
    for stem, emo in EMOJI_WORDS.items():
        if stem in _WHOLE or " " in stem:
            continue
        if w.startswith(stem) and (best is None or len(stem) > len(best[0])):
            best = (stem, emo)
    return best[1] if best else None


def file_name(emoji: str) -> str:
    return "-".join(f"{ord(c):x}" for c in emoji if ord(c) not in (0xFE0F,)) + ".png"


def pick(words: list[dict]) -> list[tuple[float, str]]:
    """[(time, emoji)] for these words (absolute times), spaced out, no repeats in a row."""
    out: list[tuple[float, str]] = []
    joined = [(w["start"], _norm(w["word"])) for w in words]
    for i, w in enumerate(words):
        emo = emoji_for(w["word"])
        if emo is None and i + 1 < len(words):   # two-word phrases («por favor», «numero uno»)
            pair = f"{joined[i][1]} {joined[i + 1][1]}"
            emo = EMOJI_WORDS.get(pair)
        if emo is None or not (ROOT / file_name(emo)).exists():
            continue
        t = float(w["start"])
        if out and (t - out[-1][0] < MIN_GAP or emo == out[-1][1]):
            continue
        out.append((t, emo))
    return out


@dataclass
class _Shown:
    t: float
    img: np.ndarray      # BGRA, full size


class EmojiTrack:
    """Draws the emojis on output frames: a quick pop, a gentle float, then a fade."""

    def __init__(self, events: list[tuple[float, str]], out_size: tuple[int, int], y: float):
        import cv2
        ow, oh = out_size
        self.size = int(min(ow, oh) * 0.17)
        self.cx, self.cy = ow // 2, int(oh * y)
        self.items: list[_Shown] = []
        cache: dict[str, np.ndarray] = {}
        for t, emo in events:
            if emo not in cache:
                img = cv2.imread(str(ROOT / file_name(emo)), cv2.IMREAD_UNCHANGED)
                if img is None or img.ndim != 3 or img.shape[2] != 4:
                    continue
                cache[emo] = img
            self.items.append(_Shown(t, cache[emo]))

    def draw(self, out: np.ndarray, t: float) -> None:
        import cv2
        for it in self.items:
            dt = t - it.t
            if not 0 <= dt < SHOW:
                continue
            # pop: 0 -> 1.25 -> 1 in 0.25 s; float up a little; fade the last 0.25 s
            if dt < 0.14:
                s = 1.25 * dt / 0.14
            elif dt < 0.26:
                s = 1.25 - 0.25 * (dt - 0.14) / 0.12
            else:
                s = 1.0
            alpha = 1.0 if dt < SHOW - 0.25 else max(0.0, (SHOW - dt) / 0.25)
            size = max(4, int(self.size * s))
            img = cv2.resize(it.img, (size, size), interpolation=cv2.INTER_AREA if size < it.img.shape[0] else cv2.INTER_LINEAR)
            angle = 8 * np.sin(dt * 7) * (1 - min(1.0, dt / SHOW))
            if abs(angle) > 0.5:
                m = cv2.getRotationMatrix2D((size / 2, size / 2), angle, 1.0)
                img = cv2.warpAffine(img, m, (size, size), borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0, 0))
            x0 = self.cx - size // 2
            y0 = int(self.cy - size // 2 - self.size * 0.25 * min(1.0, dt / SHOW))
            oh, ow = out.shape[:2]
            xa, ya, xb, yb = max(0, x0), max(0, y0), min(ow, x0 + size), min(oh, y0 + size)
            if xb <= xa or yb <= ya:
                continue
            sub = img[ya - y0:yb - y0, xa - x0:xb - x0]
            a = sub[:, :, 3:4].astype(np.float32) / 255 * alpha
            roi = out[ya:yb, xa:xb]
            roi[:] = (roi * (1 - a) + sub[:, :, :3] * a).astype(np.uint8)
