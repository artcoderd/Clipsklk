"""Word-by-word ("karaoke") subtitles as an ASS file, burned in by libass.

Words are grouped into short lines (2-4 words is the norm on Shorts/Reels);
while a line is on screen, the word being spoken is highlighted, optionally
with a quick "pop". Positions keep clear of each app's interface: TikTok and
Reels cover roughly the bottom fifth and the right edge of a 9:16 video.
"""
import re
from pathlib import Path

FONTS = {
    "montserrat-black": "Montserrat Black",
    "montserrat-extrabold": "Montserrat ExtraBold",
    "montserrat-bold": "Montserrat",
    "bebas": "Bebas Neue Bold",
    "anton": "Anton",
    "bangers": "Bangers",
    "luckiest": "Luckiest Guy",
    "poppins-black": "Poppins Black",
    "archivo-black": "Archivo Black",
    "marker": "Permanent Marker",
    "bowlby": "Bowlby One SC",
    "rubik-mono": "Rubik Mono One",
    "playfair": "Playfair Display",
}

# Word animations. "highlight" only recolours the spoken word; the others also
# move it; "typewriter" reveals words as they are said; "fade"/"zoom"/"rise"
# animate the whole line in and highlight like "highlight".
ANIMATIONS = ("none", "highlight", "pop", "bounce", "shake", "glow", "box", "typewriter", "fade", "zoom", "rise",
              "flow")

PRESETS: dict[str, dict] = {
    "clasico": {"name": "Clásico", "font": "montserrat-black", "size": 78, "text_color": "#FFFFFF",
                "highlight_color": "#FFE600", "outline_color": "#000000", "outline": 6, "shadow": 2,
                "uppercase": True, "words_per_line": 3, "animation": "pop", "position": "bottom"},
    "neon": {"name": "Neón", "font": "montserrat-extrabold", "size": 74, "text_color": "#FFFFFF",
             "highlight_color": "#FF3DF2", "outline_color": "#1A0026", "outline": 7, "shadow": 0,
             "uppercase": False, "words_per_line": 2, "animation": "pop", "position": "bottom"},
    "bebas": {"name": "Bebas", "font": "bebas", "size": 100, "text_color": "#FFFFFF",
              "highlight_color": "#3DFF8B", "outline_color": "#000000", "outline": 5, "shadow": 3,
              "uppercase": True, "words_per_line": 3, "animation": "highlight", "position": "middle"},
    "minimal": {"name": "Minimal", "font": "montserrat-bold", "size": 58, "text_color": "#FFFFFF",
                "highlight_color": "#FFFFFF", "outline_color": "#000000", "outline": 3, "shadow": 1,
                "uppercase": False, "words_per_line": 5, "animation": "none", "position": "bottom"},
    "gamer": {"name": "Gamer", "font": "bangers", "size": 96, "text_color": "#FFFFFF",
              "highlight_color": "#00F0FF", "outline_color": "#120030", "outline": 7, "shadow": 3,
              "uppercase": True, "words_per_line": 3, "animation": "bounce", "position": "bottom"},
    "podcast": {"name": "Podcast", "font": "poppins-black", "size": 70, "text_color": "#FFFFFF",
                "highlight_color": "#7C3AED", "outline_color": "#000000", "outline": 4, "shadow": 0,
                "uppercase": False, "words_per_line": 3, "animation": "box", "position": "bottom"},
    "impacto": {"name": "Impacto", "font": "anton", "size": 104, "text_color": "#FFFFFF",
                "highlight_color": "#FF2D2D", "outline_color": "#000000", "outline": 6, "shadow": 2,
                "uppercase": True, "words_per_line": 2, "animation": "shake", "position": "middle"},
    "comic": {"name": "Cómic", "font": "luckiest", "size": 88, "text_color": "#FFFFFF",
              "highlight_color": "#FFD400", "outline_color": "#1B1B1B", "outline": 8, "shadow": 4,
              "uppercase": True, "words_per_line": 3, "animation": "glow", "position": "bottom"},
    "marcador": {"name": "Marcador", "font": "marker", "size": 80, "text_color": "#FFFFFF",
                 "highlight_color": "#FFB703", "outline_color": "#000000", "outline": 5, "shadow": 2,
                 "uppercase": False, "words_per_line": 4, "animation": "typewriter", "position": "bottom"},
    "pro": {"name": "Pro", "font": "archivo-black", "size": 76, "text_color": "#FFFFFF",
            "highlight_color": "#22D3EE", "outline_color": "#000000", "outline": 5, "shadow": 1,
            "uppercase": True, "words_per_line": 3, "animation": "zoom", "position": "bottom"},
    "titular": {"name": "Titular", "font": "bowlby", "size": 74, "text_color": "#FFF7E6",
                "highlight_color": "#FF6B00", "outline_color": "#000000", "outline": 6, "shadow": 3,
                "uppercase": True, "words_per_line": 2, "animation": "rise", "position": "middle"},
    "retro": {"name": "Retro", "font": "rubik-mono", "size": 62, "text_color": "#E9FFFA",
              "highlight_color": "#FF4FD8", "outline_color": "#18002B", "outline": 6, "shadow": 2,
              "uppercase": True, "words_per_line": 3, "animation": "fade", "position": "bottom"},
}
# «Flow»: the «revuelo de letras» look — each line mixes sizes, the key word is
# big and coloured (sometimes in an elegant italic), and words fade in as said.
PRESETS["flow"] = {"name": "Flow", "font": "montserrat-extrabold", "size": 76, "text_color": "#FFFFFF",
                   "highlight_color": "#7EF0D5", "outline_color": "#000000", "outline": 0, "shadow": 3,
                   "uppercase": True, "words_per_line": 4, "animation": "flow", "position": "middle"}
DEFAULT_STYLE = PRESETS["clasico"]

STOPWORDS = set("""a al algo ante bajo cabe con contra de del desde durante e el en entre era es esa ese eso esta este
esto fue ha hacia hasta la las le les lo los me mi mis muy nos o para pero por que qué se si sin so sobre su sus te ti
tu tus un una uno unos unas y ya yo él ella ellos ellas usted ustedes nosotros vos les nada todo toda the and of to
in is it you i that this was for on are with as be at""".split())


def _bare(word: str) -> str:
    return re.sub(r"[^\wáéíóúüñ]", "", word.lower())


def _key_index(ch: list[dict]) -> int:
    """The word that carries the line: the longest meaningful one (a loud/long
    word wins ties); a first word ending a sentence («VEN,», «ESO.») counts too."""
    best, score = -1, -1.0
    for i, w in enumerate(ch):
        b = _bare(w["word"])
        if not b or b in STOPWORDS:
            continue
        s = len(b) + (w["end"] - w["start"]) * 2 + (2 if re.search(r"[!?¡¿.,]$", w["word"]) and i == 0 else 0)
        if s > score:
            best, score = i, s
    return best


def flow_events(words: list[dict], st: dict, out_size: tuple[int, int], max_words: int = 4) -> list[str]:
    """Dialogue lines for the «Flow» style (see PRESETS["flow"])."""
    ow, oh = out_size
    scale = min(ow, oh) / 1080
    base = int(max(30, min(140, int(st["size"]))) * scale)
    big, small = int(base * 1.95), int(base * 0.72)
    hl = _ass_color(st["highlight_color"])
    white = _ass_color(st["text_color"])
    sans, serif = FONTS.get(st["font"], FONTS["montserrat-extrabold"]), FONTS["playfair"]
    y = int(oh * (0.62 if st.get("position") != "top" else 0.22))
    out = []
    # Phrases end at punctuation or a pause, like people read them («VEN,» / «vamos a SACARTE»).
    chunks, cur = [], []
    for i, w in enumerate(words):
        if cur and (len(cur) >= max_words or w["start"] - cur[-1]["end"] > 0.45):
            chunks.append(cur)
            cur = []
        cur.append(w)
        if re.search(r"[,.;:!?…]$", w["word"].strip()):
            chunks.append(cur)
            cur = []
    if cur:
        chunks.append(cur)
    for ci, ch in enumerate(chunks):
        nxt = chunks[ci + 1][0]["start"] if ci + 1 < len(chunks) else None
        t0, t1 = ch[0]["start"], ch[-1]["end"] + 0.3
        if nxt is not None:
            t1 = min(t1, nxt)
        if t1 <= t0:
            continue
        k = _key_index(ch)
        if k < 0 and len(ch) > 2:      # nothing stands out: one even line
            k = None
        elegant = k is not None and ci % 3 == 2 and len(_bare(ch[k]["word"])) >= 4   # every third key word in italic serif
        k = 0 if (k is None and len(ch) <= 2) or (k == -1) else k
        lines: list[list[int]] = [list(range(len(ch)))] if (len(ch) <= 2 or k is None) else \
            ([[k], [i for i in range(len(ch)) if i != k]] if k == 0 else
             [list(range(0, k)), list(range(k, len(ch)))])
        parts = []
        for li, idx in enumerate(lines):
            spans = []
            for i in idx:
                w = ch[i]
                d = int(max(0.0, w["start"] - t0) * 1000)
                fade = f"\\alpha&HFF&\\fscx88\\fscy88\\t({d},{d + 140},\\alpha&H00&\\fscx100\\fscy100)"
                raw = _clean(w["word"], False)
                if i == k and len(ch) > 1:
                    if elegant:
                        tags = f"\\fn{serif}\\b1\\i1\\fs{int(big * 1.05)}\\c{hl}"
                        text = raw.lower()
                    else:
                        tags = f"\\fn{sans}\\fs{big}\\c{hl}"
                        text = raw.upper()
                elif len(ch) <= 2:
                    tags = f"\\fn{sans}\\fs{big}\\c{white}"
                    text = raw.upper()
                elif k is None:
                    tags = f"\\fn{sans}\\fs{base}\\c{white}"
                    text = raw.upper()
                else:
                    tags = f"\\fn{sans}\\fs{small}\\c{white}"
                    text = raw.upper() if st.get("uppercase") else raw
                spans.append(f"{{{tags}{fade}}}{text}")
            parts.append(" ".join(spans))
        text = "\\N".join(parts)
        out.append(f"Dialogue: 0,{_ts(t0)},{_ts(t1)},Default,,0,0,0,,{{\\an5\\pos({ow // 2},{y})\\bord0"
                   f"\\shad{max(2, int(st.get('shadow', 3)) * scale):.0f}\\4a&H70&\\blur0.6}}{text}")
    return out

# Distance from the bottom edge (fraction of height) that stays clear of app UI.
SAFE_BOTTOM = {"9:16": 0.27, "4:5": 0.14, "1:1": 0.10, "16:9": 0.08}
SAFE_TOP = {"9:16": 0.14, "4:5": 0.07, "1:1": 0.06, "16:9": 0.06}


def _ass_color(hex_color: str, alpha: int = 0) -> str:
    h = hex_color.lstrip("#")
    if not re.fullmatch(r"[0-9a-fA-F]{6}", h):
        h = "FFFFFF"
    r, g, b = h[0:2], h[2:4], h[4:6]
    return f"&H{alpha:02X}{b}{g}{r}".upper()


def _ts(t: float) -> str:
    t = max(0.0, t)
    cs = int(round(t * 100))
    h, cs = divmod(cs, 360000)
    m, cs = divmod(cs, 6000)
    s, cs = divmod(cs, 100)
    return f"{h}:{m:02d}:{s:02d}.{cs:02d}"


def _clean(word: str, upper: bool) -> str:
    w = word.strip().replace("\\", "").replace("{", "(").replace("}", ")")
    return w.upper() if upper else w


def chunk_words(words: list[dict], max_words: int) -> list[list[dict]]:
    chunks: list[list[dict]] = []
    cur: list[dict] = []
    for w in words:
        if cur and (len(cur) >= max_words or w["start"] - cur[-1]["end"] > 0.6
                    or cur[-1]["word"].rstrip().endswith((".", "?", "!", "…"))
                    or w["end"] - cur[0]["start"] > 2.6):
            chunks.append(cur)
            cur = []
        cur.append(w)
    if cur:
        chunks.append(cur)
    return chunks


def clip_words(transcript: dict, start: float, end: float) -> list[dict]:
    """Words inside [start, end], with times relative to the clip start."""
    out = []
    for seg in transcript.get("segments", []):
        if seg["end"] < start or seg["start"] > end:
            continue
        for w in seg.get("words") or []:
            if w["start"] >= start - 0.05 and w["end"] <= end + 0.3 and w["word"].strip():
                out.append({"start": max(0.0, w["start"] - start), "end": min(end - start, w["end"] - start),
                            "word": w["word"]})
    return out


def build_ass(words: list[dict], style: dict | None, out_size: tuple[int, int], fmt: str, path: Path) -> Path:
    st = {**DEFAULT_STYLE, **(style or {})}
    ow, oh = out_size
    scale = min(ow, oh) / 1080
    size = int(max(20, min(160, int(st["size"]))) * scale)
    font = FONTS.get(st["font"], FONTS["montserrat-black"])
    outline = max(0, min(14, int(st["outline"]))) * scale
    shadow = max(0, min(10, int(st["shadow"]))) * scale
    pos = st.get("position", "bottom")
    align, margin_v = {"bottom": (2, int(oh * SAFE_BOTTOM.get(fmt, 0.1))),
                       "middle": (5, 0),
                       "top": (8, int(oh * SAFE_TOP.get(fmt, 0.06)))}.get(pos, (2, int(oh * 0.1)))
    if pos == "top" and st.get("margin_top") is not None:
        margin_v = int(st["margin_top"])
    margin_lr = int(ow * 0.08)
    hl = _ass_color(st["highlight_color"])
    upper = bool(st.get("uppercase"))
    anim = st.get("animation", "pop")

    lines = [
        "[Script Info]", "ScriptType: v4.00+", f"PlayResX: {ow}", f"PlayResY: {oh}",
        "WrapStyle: 0", "ScaledBorderAndShadow: yes", "",
        "[V4+ Styles]",
        "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, "
        "Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, "
        "MarginL, MarginR, MarginV, Encoding",
        f"Style: Default,{font},{size},{_ass_color(st['text_color'])},{hl},{_ass_color(st['outline_color'])},"
        f"{_ass_color('#000000', 0x60)},0,0,0,0,100,100,0,0,1,{outline:.1f},{shadow:.1f},{align},"
        f"{margin_lr},{margin_lr},{margin_v},1",
        "", "[Events]", "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ]
    if anim == "flow":
        lines += flow_events(words, st, out_size, max(2, min(6, int(st.get("words_per_line", 4)))))
        path.write_text("\n".join(lines) + "\n", encoding="utf-8")
        return path
    chunks = chunk_words(words, max(1, min(8, int(st.get("words_per_line", 3)))))
    for ci, ch in enumerate(chunks):
        next_start = chunks[ci + 1][0]["start"] if ci + 1 < len(chunks) else None
        line_end = ch[-1]["end"] + 0.25
        if next_start is not None:
            line_end = min(line_end, next_start)
        texts = [_clean(w["word"], upper) for w in ch]
        line_in = {"fade": "\\fad(160,0)",
                   "zoom": "\\fscx60\\fscy60\\t(0,140,\\fscx100\\fscy100)",
                   "rise": "\\fscy10\\alpha&HFF&\\t(0,160,\\fscy100\\alpha&H00&)"}.get(anim, "")
        if anim == "none":
            lines.append(f"Dialogue: 0,{_ts(ch[0]['start'])},{_ts(line_end)},Default,,0,0,0,,{' '.join(texts)}")
            continue
        for k, w in enumerate(ch):
            a = ch[0]["start"] if k == 0 else w["start"]
            b = ch[k + 1]["start"] if k + 1 < len(ch) else line_end
            if b <= a:
                continue
            fx = f"\\c{hl}"
            if anim == "pop":
                fx += "\\t(0,80,\\fscx115\\fscy115)\\t(80,170,\\fscx100\\fscy100)"
            elif anim == "bounce":
                fx += ("\\fscx80\\fscy80\\t(0,90,\\fscx125\\fscy125)\\t(90,170,\\fscx94\\fscy94)"
                       "\\t(170,240,\\fscx100\\fscy100)")
            elif anim == "shake":
                fx += "\\t(0,50,\\frz-7)\\t(50,110,\\frz6)\\t(110,170,\\frz0)\\fscx110\\fscy110"
            elif anim == "glow":
                # White word with a blurred halo in the highlight colour.
                fx = (f"\\c{_ass_color(st['text_color'])}\\3c{hl}\\blur6\\bord{max(4.0, outline * 1.6):.1f}"
                      "\\t(0,120,\\fscx108\\fscy108)")
            elif anim == "box":
                # A thick outline in the highlight colour reads as a box behind the word.
                fx = f"\\3c{hl}\\bord{max(8.0, size * 0.22):.1f}\\shad0\\c{_ass_color(st['text_color'])}"
            elif anim == "typewriter":
                fx = ""
            # The line's entrance plays on its first word's event; each span gets the
            # tags because {\\r} after the highlighted word resets everything.
            enter = line_in if (k == 0 and line_in and anim != "fade") else ""
            parts = []
            for j, t in enumerate(texts):
                if j == k:
                    tags = enter + fx
                elif anim == "typewriter" and j > k:
                    tags = "\\alpha&HFF&"     # not said yet: invisible, keeps the layout
                else:
                    tags = enter
                parts.append(f"{{{tags}}}{t}{{\\r}}" if tags else t)
            head = f"{{{line_in}}}" if (k == 0 and anim == "fade") else ""
            lines.append(f"Dialogue: 0,{_ts(a)},{_ts(b)},Default,,0,0,0,,{head}{' '.join(parts)}")
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return path
