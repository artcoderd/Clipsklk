"""Frames whose texts and colour each user can change ("ÚLTIMA HORA", the
@user of a story, the follow button…).

The frame art without its texts lives in assets/builtin/frames/bare/; here
the texts are drawn on top with the same fonts, and single-colour frames are
re-coloured. The result is a transparent 1080x1920 PNG used like any frame."""
import re
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / "assets"
FRAMES = ROOT / "builtin" / "frames"
FONTS = ROOT / "fonts"
W, H = 1080, 1920


@dataclass(frozen=True)
class Field:
    id: str
    label: str
    default: str
    max: int = 24


@dataclass(frozen=True)
class Spec:
    fields: tuple[Field, ...] = ()
    color: str | None = None          # default accent colour (None = can't be re-coloured)
    tint: bool = False                # re-colour the frame art itself
    solid: bool = False               # white art: take the colour fully (no white core)


EDITABLE: dict[str, Spec] = {
    "noticias": Spec((Field("label", "Etiqueta", "ÚLTIMA HORA", 20), Field("text", "Titular", "MIRA ESTO", 28)),
                     "#dc2626", tint=True),
    "historia": Spec((Field("user", "Usuario", "tu_canal", 22), Field("time", "Hace", "2 h", 8))),
    "sigueme": Spec((Field("button", "Botón", "SÍGUEME", 16), Field("handle", "Tu @", "@tu_canal", 22)), "#ef4444"),
    "podcast": Spec((Field("name", "Nombre", "PODCAST", 22),), "#c084fc"),
    "envivo": Spec((Field("label", "Etiqueta", "EN VIVO", 14), Field("extra", "Texto a la derecha", "LIVE", 12)),
                   "#ef4444", tint=True),
    "polaroid": Spec((Field("text", "Frase", "momentos", 22),), "#1f2937"),
    "gamer": Spec((Field("tag", "Texto", "GG", 14),), "#67e8f9", tint=True),
    "comic": Spec((Field("burst", "Exclamación", "¡WOW!", 9),), "#ef4444"),
    "redes": Spec((Field("handle", "Tu @ o tus redes", "@tu_canal", 26),), "#000000"),
    "parte": Spec((Field("label", "Texto", "PARTE 1", 16),), "#facc15"),
    "suave": Spec((), "#ffffff", tint=True, solid=True),
    "marquesina": Spec((), "#ffd166", tint=True),
    "neon": Spec((), "#d946ef", tint=True),
    "azul": Spec((), "#06b6d4", tint=True),
    "minimal": Spec((), "#ffffff", tint=True, solid=True),
}

_HEX = re.compile(r"^#[0-9a-fA-F]{6}$")
_ODD = re.compile("[\U0001F000-\U0001FFFF☀-➿️‍]")   # emoji: the fonts don't have them


def clean_texts(key: str, texts: dict | None) -> dict[str, str]:
    spec = EDITABLE.get(key)
    if not spec:
        return {}
    out = {}
    for f in spec.fields:
        v = (texts or {}).get(f.id)
        v = f.default if v is None else _ODD.sub("", str(v)).strip()[: f.max]
        out[f.id] = v
    return out


def clean_color(key: str, color: str | None) -> str | None:
    spec = EDITABLE.get(key)
    if not spec or not spec.color:
        return None
    return color if color and _HEX.match(color) else spec.color


def _rgb(hexcolor: str) -> tuple[int, int, int]:
    return tuple(int(hexcolor[i:i + 2], 16) for i in (1, 3, 5))


@lru_cache(maxsize=32)
def _font(name: str, size: int):
    from PIL import ImageFont
    return ImageFont.truetype(str(FONTS / name), size)


def _fit(text: str, name: str, size: int, max_w: int):
    """The font at `size` or smaller so the text fits in max_w."""
    while size > 18:
        f = _font(name, size)
        if f.getlength(text) <= max_w:
            return f
        size -= 4
    return _font(name, size)


def _tint(img, hexcolor: str, solid: bool = False):
    """Re-colours the art: dark→colour, bright core→white (keeps the glow look)."""
    import numpy as np
    from PIL import Image
    a = np.asarray(img.convert("RGBA")).astype(np.float32)
    lum = (0.299 * a[..., 0] + 0.587 * a[..., 1] + 0.114 * a[..., 2]) / 255
    seen = lum[a[..., 3] > 40]
    top = max(0.3, float(np.percentile(seen, 90))) if seen.size else 1.0    # the art's own brightest colour
    c = np.array(_rgb(hexcolor), np.float32)
    base = c * np.clip(lum / min(top, 0.8), 0, 1)[..., None]
    white = np.zeros_like(lum)[..., None] if solid else np.clip((lum - 0.85) / 0.15, 0, 1)[..., None]
    rgb = base * (1 - white) + 255 * white
    out = np.concatenate([rgb, a[..., 3:4]], axis=-1).clip(0, 255).astype(np.uint8)
    return Image.fromarray(out, "RGBA")


def _shadow_text(draw_img, xy, text, font, fill, anchor="la", stroke=0, stroke_fill=None, glow=None):
    from PIL import Image, ImageDraw, ImageFilter
    layer = Image.new("RGBA", draw_img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    d.text((xy[0] + 3, xy[1] + 4), text, font=font, fill=(0, 0, 0, 150), anchor=anchor)
    layer = layer.filter(ImageFilter.GaussianBlur(5))
    if glow:
        g = Image.new("RGBA", draw_img.size, (0, 0, 0, 0))
        ImageDraw.Draw(g).text(xy, text, font=font, fill=glow + (255,), anchor=anchor)
        layer.alpha_composite(g.filter(ImageFilter.GaussianBlur(12)))
    draw_img.alpha_composite(layer)
    ImageDraw.Draw(draw_img).text(xy, text, font=font, fill=fill, anchor=anchor, stroke_width=stroke,
                                  stroke_fill=stroke_fill)


def compose(key: str, texts: dict | None = None, color: str | None = None):
    """The frame `key` as a PIL image with these texts and colour."""
    from PIL import Image, ImageDraw
    spec = EDITABLE.get(key)
    bare = FRAMES / "bare" / f"{key}.png"
    img = Image.open(bare if bare.exists() else FRAMES / f"{key}.png").convert("RGBA")
    if not spec:
        return img
    t = clean_texts(key, texts)
    col = clean_color(key, color)
    if spec.tint and col:
        img = _tint(img, col, spec.solid)
    d = ImageDraw.Draw(img)
    white = (255, 255, 255, 255)
    if key == "noticias":
        lf = _font("Montserrat-Black.ttf", 52)
        x = 40
        if t["label"]:
            w = int(lf.getlength(t["label"]))
            d.rounded_rectangle((x, 85, x + w + 36, 165), 10, fill=white)
            d.text((x + 18, 125), t["label"], font=lf, fill=_rgb(col) + (255,), anchor="lm")
            x += w + 36 + 24
        if t["text"]:
            d.text((x, 127), t["text"], font=_fit(t["text"], "BebasNeue-Bold.otf", 78, W - x - 30), fill=white, anchor="lm")
    elif key == "historia":
        f = _font("Montserrat-Black.ttf", 44)
        _shadow_text(img, (148, 123), t["user"], f, white, anchor="lm")
        if t["time"]:
            x = 148 + int(f.getlength(t["user"])) + 16
            _shadow_text(img, (x, 125), f"· {t['time']}", _font("Montserrat-Black.ttf", 36), (255, 255, 255, 180), anchor="lm")
    elif key == "sigueme":
        f = _fit(t["button"] or " ", "Montserrat-Black.ttf", 54, 700)
        w = int(f.getlength(t["button"]))
        x1, y1 = W - 60, H - 90
        if t["button"]:
            d2 = ImageDraw.Draw(img)
            d2.rounded_rectangle((x1 - w - 90 - 60, y1 - 112, x1, y1), 56, fill=_rgb(col) + (255,))
            bx, by = x1 - w - 90 - 18, y1 - 56          # a small bell
            d2.ellipse((bx - 22, by - 24, bx + 22, by + 20), fill=white)
            d2.rectangle((bx - 26, by + 10, bx + 26, by + 18), fill=white)
            d2.ellipse((bx - 7, by + 18, bx + 7, by + 30), fill=white)
            d2.text((x1 - 45, y1 - 56), t["button"], font=f, fill=white, anchor="rm")
        if t["handle"]:
            _shadow_text(img, (x1, y1 - 140), t["handle"], _fit(t["handle"], "Montserrat-Black.ttf", 46, 900), white, anchor="rs")
    elif key == "podcast":
        f = _fit(t["name"] or " ", "Montserrat-Black.ttf", 46, 780)
        w = int(f.getlength(t["name"]))
        layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
        ImageDraw.Draw(layer).rounded_rectangle((60, 70, 60 + 20 + 64 + 18 + w + 34, 70 + 96), 48, fill=(0, 0, 0, 166))
        img.alpha_composite(layer)
        d = ImageDraw.Draw(img)
        d.ellipse((80, 86, 144, 150), fill=_rgb(col) + (255,))
        d.rounded_rectangle((103, 98, 121, 128), 9, fill=white)                 # a small microphone
        d.arc((96, 108, 128, 136), 0, 180, fill=white, width=4)
        d.line((112, 136, 112, 142), fill=white, width=4)
        d.text((162, 118), t["name"], font=f, fill=white, anchor="lm")
    elif key == "envivo":
        f = _font("BebasNeue-Bold.otf", 64)
        if t["label"]:
            w = int(f.getlength(t["label"]))
            d.rounded_rectangle((60, 70, 60 + 30 + 34 + w + 30, 70 + 92), 18, fill=_rgb(col) + (255,))
            d.ellipse((90, 103, 116, 129), fill=white)
            d.text((60 + 30 + 40, 118), t["label"], font=f, fill=white, anchor="lm")
        if t["extra"]:
            f2 = _font("BebasNeue-Bold.otf", 50)
            w2 = int(f2.getlength(t["extra"]))
            layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
            ImageDraw.Draw(layer).rounded_rectangle((W - 60 - w2 - 44, 78, W - 60, 78 + 76), 16, fill=(0, 0, 0, 153))
            img.alpha_composite(layer)
            ImageDraw.Draw(img).text((W - 60 - 22, 117), t["extra"], font=f2, fill=white, anchor="rm")
    elif key == "polaroid" and t["text"]:
        f = _fit(t["text"], "PermanentMarker-Regular.ttf", 110, 900)
        layer = Image.new("RGBA", (W, 260), (0, 0, 0, 0))
        ImageDraw.Draw(layer).text((W // 2, 130), t["text"], font=f, fill=_rgb(col) + (255,), anchor="mm")
        img.alpha_composite(layer.rotate(2, resample=Image.BICUBIC), (0, 1650))
    elif key == "gamer" and t["tag"]:
        f = _font("BebasNeue-Bold.otf", 56)
        c = _rgb(col) + (255,)
        d.polygon([(80, 128), (96, 98), (112, 128)], fill=c)
        _shadow_text(img, (126, 114), t["tag"], f, c, anchor="lm", glow=_rgb(col))
    elif key == "redes" and t["handle"]:
        f = _fit(t["handle"], "Montserrat-Black.ttf", 48, 700)
        w = int(f.getlength(t["handle"]))
        layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
        ImageDraw.Draw(layer).rounded_rectangle((W // 2 - w // 2 - 60, H - 190, W // 2 + w // 2 + 60, H - 80), 55,
                                                fill=_rgb(col) + (165,))
        img.alpha_composite(layer)
        ImageDraw.Draw(img).text((W // 2, H - 135), t["handle"], font=f, fill=white, anchor="mm")
    elif key == "parte" and t["label"]:
        f = _fit(t["label"], "BebasNeue-Bold.otf", 70, 700)
        w = int(f.getlength(t["label"]))
        layer = Image.new("RGBA", (w + 80, 120), (0, 0, 0, 0))
        dl = ImageDraw.Draw(layer)
        dl.rounded_rectangle((0, 0, w + 72, 110), 20, fill=_rgb(col) + (255,))
        light = sum(_rgb(col)) > 380
        dl.text((36, 57), t["label"], font=f, fill=(17, 17, 17) if light else white, anchor="lm")
        img.alpha_composite(layer.rotate(3, resample=Image.BICUBIC, expand=True), (56, 62))
    elif key == "comic" and t["burst"]:
        f = _fit(t["burst"], "Bangers-Regular.ttf", 92, 240)
        d.text((875, 186), t["burst"], font=f, fill=_rgb(col) + (255,), anchor="mm", stroke_width=5, stroke_fill=(17, 17, 17))
    return img


def render_png(key: str, texts: dict | None, color: str | None, dest: Path) -> Path:
    compose(key, texts, color).save(dest, optimize=False, compress_level=3)
    return dest


@lru_cache(maxsize=64)
def preview_png(key: str, texts_items: tuple, color: str | None, thumb: bool) -> bytes:
    import io
    img = compose(key, dict(texts_items), color)
    if thumb:
        img = img.resize((270, 480))
    buf = io.BytesIO()
    img.save(buf, "PNG")
    return buf.getvalue()
