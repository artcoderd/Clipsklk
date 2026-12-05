"""The automatic editor: several clips in -> one finished video (vertical by default).

1. `montage()` normalises every uploaded part (same size, 30 fps, stereo
   48 kHz, silent track when a part has none) and joins them in order.
2. The usual pipeline transcribes and analyses the joined video.
3. `plan()` turns transcript + audio analysis into an edit (schemas.EditDoc):
   pauses removed (how tightly depends on the pace), trimmed to the target
   length keeping the strongest moments of every part, a hook title at the
   start and a whoosh at each join. Subtitles, music (ducked under voices),
   frame, start sound and camera moves come from the render options, so the
   normal renderer produces the final video.
"""
import json
import re
import subprocess
from dataclasses import dataclass
from pathlib import Path

from app.media import PipelineError

PACES = {
    # max pause kept inside a stretch of talk, padding around speech
    "calm": (1.2, 0.25),
    "normal": (0.6, 0.15),
    "fast": (0.32, 0.08),
}
FRAMING = {"calm": "smooth", "normal": "dynamic", "fast": "zoom"}
MIN_PIECE = 0.6          # shorter kept pieces look like glitches
FPS = 30


@dataclass
class Part:
    path: Path
    duration: float
    width: int
    height: int
    has_audio: bool


def probe_part(path: Path) -> Part:
    r = subprocess.run(["ffprobe", "-v", "error", "-print_format", "json", "-show_format", "-show_streams", str(path)],
                       capture_output=True, text=True, timeout=120)
    if r.returncode != 0:
        raise PipelineError("invalid_media", r.stderr[-300:])
    data = json.loads(r.stdout or "{}")
    streams = data.get("streams", [])
    video = next((s for s in streams if s.get("codec_type") == "video"
                  and not s.get("disposition", {}).get("attached_pic")), None)
    audio = any(s.get("codec_type") == "audio" for s in streams)
    duration = float(data.get("format", {}).get("duration") or 0)
    if video is None or duration <= 0:
        raise PipelineError("auto_needs_video")
    w, h = int(video["width"]), int(video["height"])
    rot = str((video.get("tags") or {}).get("rotate", "0"))
    for side in video.get("side_data_list") or []:
        if "rotation" in side:
            rot = str(side["rotation"])
    if rot.lstrip("-") in ("90", "270"):
        w, h = h, w
    return Part(path, duration, w, h, audio)


def subject_x(path: Path, part: Part, samples: int = 24) -> float | None:
    """Where the people are in a landscape clip (0..1 across), from faces found
    in a few frames; None when there are no faces (gameplay, screens, scenery)."""
    try:
        from app.media.vision import _models, iter_frames, work_size
        det, _ = _models()
        size = work_size(part.width, part.height)
        det.setInputSize(size)
        fps = max(0.2, min(2.0, samples / max(1.0, part.duration)))
        xs, ws = [], []
        for _, frame in iter_frames(path, fps, size):
            _, faces = det.detect(frame)
            for f in (faces if faces is not None else []):
                x, y, w, h = f[:4]
                xs.append((x + w / 2) / size[0])
                ws.append(w * h)
        if not xs:
            return None
        order = sorted(range(len(xs)), key=lambda i: xs[i])       # weighted median: big faces count more
        half, acc = sum(ws) / 2, 0.0
        for i in order:
            acc += ws[i]
            if acc >= half:
                return float(xs[i])
    except Exception:
        return None
    return None


SIZES = {"9:16": (1080, 1920), "4:5": (1080, 1350), "1:1": (1080, 1080), "16:9": (1920, 1080)}


def fit_frame(part: Part, fx: float | None, W: int = 1080, H: int = 1920) -> str:
    """ffmpeg filter that fills a W x H frame (the chosen format) with this clip.

    - clips of (nearly) that shape: scaled to cover the screen;
    - wider clips with people: cropped around them;
    - anything else (wider without people, or taller, like a vertical clip in a 16:9
      video): shown whole over a blurred copy of itself."""
    ar, target = part.width / part.height, W / H
    if target * 0.8 <= ar <= target / 0.8:
        return f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H}"
    if ar > target and fx is not None:
        sw = int(round(part.width * H / part.height / 2) * 2)
        x = max(0, min(sw - W, int(fx * sw - W / 2)))
        return f"scale={sw}:{H},crop={W}:{H}:{x}:0"
    fg = f"scale={W}:-2" if ar > target else f"scale=-2:{H}"
    return (f"split[bg][fg];[bg]scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},boxblur=30:2,"
            f"eq=brightness=-0.08[bgb];[fg]{fg}[fgs];[bgb][fgs]overlay=(W-w)/2:(H-h)/2")


def fit_vertical(part: Part, fx: float | None) -> str:
    return fit_frame(part, fx)


def montage(paths: list[Path], dest: Path, work: Path, encoder_args: list[str], fmt: str = "9:16") -> list[float]:
    """Joins the parts into one video `dest` in the chosen format (9:16 by default);
    returns where each part starts."""
    W, H = SIZES.get(fmt, SIZES["9:16"])
    parts = [probe_part(p) for p in paths]
    norm, starts, t = [], [], 0.0
    for i, p in enumerate(parts):
        out = work / f"norm{i}.mp4"
        fx = subject_x(p.path, p) if p.width * H > p.height * W else None
        cmd = ["ffmpeg", "-hide_banner", "-nostdin", "-y", "-v", "error", "-i", str(p.path)]
        if not p.has_audio:
            cmd += ["-f", "lavfi", "-t", f"{p.duration:.3f}", "-i", "anullsrc=r=48000:cl=stereo"]
        vf = f"[0:v:0]{fit_frame(p, fx, W, H)},fps={FPS},setsar=1,format=yuv420p[v]"
        cmd += ["-filter_complex", vf, "-map", "[v]", "-map", "0:a:0" if p.has_audio else "1:a:0",
                "-af", "aresample=48000", "-ac", "2", "-ar", "48000", *encoder_args,
                "-c:a", "aac", "-b:a", "160k", "-shortest", str(out)]
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=3600)
        if r.returncode != 0:
            raise PipelineError("ffmpeg_failed", r.stderr[-300:])
        starts.append(round(t, 3))
        t += probe_part(out).duration
        norm.append(out)
    lst = work / "parts.txt"
    lst.write_text("".join(f"file '{p.as_posix()}'\n" for p in norm))
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostdin", "-y", "-v", "error", "-f", "concat", "-safe", "0",
                        "-i", str(lst), "-c", "copy", "-movflags", "+faststart", str(dest)],
                       capture_output=True, text=True, timeout=3600)
    for p in norm:
        p.unlink(missing_ok=True)
    if r.returncode != 0:
        raise PipelineError("ffmpeg_failed", r.stderr[-300:])
    return starts


# ---------------------------------------------------------------- the edit
def _words(transcript: dict | None) -> list[tuple[float, float, str]]:
    out = []
    for seg in (transcript or {}).get("segments", []):
        words = seg.get("words") or []
        if words:
            out += [(w["start"], w["end"], w["word"]) for w in words if w["end"] > w["start"]]
        elif seg.get("text"):
            out.append((seg["start"], seg["end"], seg["text"]))
    return sorted(out)


def _speech_pieces(words, max_gap: float, pad: float, lo: float, hi: float) -> list[list[float]]:
    pieces: list[list[float]] = []
    for a, b, _ in words:
        if b <= lo or a >= hi:
            continue
        a, b = max(lo, a - pad), min(hi, b + pad)
        if pieces and a - pieces[-1][1] <= max_gap:
            pieces[-1][1] = max(pieces[-1][1], b)
        else:
            pieces.append([a, b])
    return [p for p in pieces if p[1] - p[0] >= MIN_PIECE]


def _quiet_trim(analysis: dict | None, lo: float, hi: float) -> list[list[float]]:
    """No speech in this part (music, b-roll): drop only long dead air."""
    silence = (analysis or {}).get("silence") or []
    keep, cur = [], None
    for s in range(int(lo), int(hi) + 1):
        quiet = s < len(silence) and silence[s]
        if not quiet and cur is None:
            cur = [max(lo, float(s)), None]
        if quiet and cur is not None:
            cur[1] = float(s)
            keep.append(cur)
            cur = None
    if cur is not None:
        cur[1] = hi
        keep.append(cur)
    keep = [k for k in keep if k[1] - k[0] >= MIN_PIECE]
    return keep or [[lo, hi]]


def _score(analysis: dict | None, a: float, b: float) -> float:
    if not analysis:
        return 0.0
    sig = [analysis.get(k) or [] for k in ("volume", "laugh", "scream")]
    vals = [max((s[i] if i < len(s) else 0) for s in sig) for i in range(int(a), max(int(a) + 1, int(b)))]
    return sum(vals) / max(1, len(vals))


def _hook(transcript: dict | None, keeps: list[list[float]], analysis: dict | None) -> str | None:
    """The punchiest sentence that stays in the edit, cut to a few words."""
    best, best_score = None, -1.0
    for seg in (transcript or {}).get("segments", []):
        text = re.sub(r"\s+", " ", seg.get("text", "")).strip()
        if len(text.split()) < 3 or not any(a <= seg["start"] < b for a, b in keeps):
            continue
        sc = _score(analysis, seg["start"], seg["end"]) + (0.3 if "?" in text or "!" in text else 0)
        if sc > best_score:
            best, best_score = text, sc
    if not best:
        return None
    words = best.strip(" .,;:").split()
    return (" ".join(words[:7]) + ("…" if len(words) > 7 else "")).upper()[:110]


def plan(transcript: dict | None, analysis: dict | None, duration: float, starts: list[float], opts: dict) -> dict:
    """The EditDoc for the joined video (all times in its seconds)."""
    max_gap, pad = PACES.get(opts.get("pace", "normal"), PACES["normal"])
    bounds = list(starts) + [duration]
    words = _words(transcript)
    # 1) what each part keeps
    per_part: list[list[list[float]]] = []
    for i in range(len(starts)):
        lo, hi = bounds[i], bounds[i + 1]
        if not opts.get("remove_silences", True):
            keep = [[lo, hi]]
        else:
            talk = _speech_pieces(words, max_gap, pad, lo, hi)
            spoken = sum(b - a for a, b in talk)
            keep = talk if spoken >= 0.25 * (hi - lo) else _quiet_trim(analysis, lo, hi)
        per_part.append(keep)
    # 2) fit the target length, keeping the strongest pieces (each part keeps its best one)
    target = opts.get("target_seconds")
    pieces = [(a, b, i) for i, keep in enumerate(per_part) for a, b in keep]
    total = sum(b - a for a, b, _ in pieces)
    if target and total > target:
        ranked = sorted(pieces, key=lambda p: -_score(analysis, p[0], p[1]))
        chosen, used, parts_in = [], 0.0, set()
        for p in sorted(ranked, key=lambda p: (p[2] in parts_in, -_score(analysis, p[0], p[1]))):
            if p[2] in parts_in:
                continue
            parts_in.add(p[2])
            chosen.append(p)
            used += p[1] - p[0]
        for p in ranked:
            if used >= target:
                break
            if p not in chosen:
                chosen.append(p)
                used += p[1] - p[0]
        pieces = sorted(chosen)
        # the last piece may overshoot: shorten it to land on the target
        over = used - target
        if over > 1 and pieces:
            a, b, i = max(pieces, key=lambda p: p[1] - p[0])
            if b - a - over >= MIN_PIECE * 3:
                pieces[pieces.index((a, b, i))] = (a, b - over, i)
    keeps = [[round(a, 3), round(b, 3)] for a, b, _ in sorted(pieces)]
    # 3) everything else is cut
    cuts, t = [], 0.0
    for a, b in keeps:
        if a - t > 0.01:
            cuts.append([round(t, 3), a])
        t = b
    if duration - t > 0.01:
        cuts.append([round(t, 3), round(duration, 3)])
    # 4) hook title + whoosh at each join
    texts, sounds = [], []
    hook = opts.get("hook_text") if opts.get("hook") == "custom" else (_hook(transcript, keeps, analysis)
                                                                        if opts.get("hook", "auto") == "auto" else None)
    if hook and keeps:
        a, acc, end = keeps[0][0], 0.0, keeps[0][0]
        for ka, kb in keeps:                                # 2.8 s of *output* time
            take = min(kb - ka, 2.8 - acc)
            end, acc = ka + take, acc + take
            if acc >= 2.8:
                break
        if opts.get("hook_style") == "flow":
            # «Flow»: the hook's key word huge and see-through behind, the hook itself clean on top
            key = max(re.findall(r"[\wáéíóúüñÁÉÍÓÚÜÑ]+", hook) or [hook], key=len)
            texts.append({"id": "ghost", "text": f"{key}  {key}"[:120], "start": a, "end": round(end, 3), "x": 0.5,
                          "y": 0.13, "size": 210, "color": "#FFFFFF", "style": "ghost", "box_color": "#000000"})
            texts.append({"id": "hook", "text": hook[:120], "start": a, "end": round(end, 3), "x": 0.5, "y": 0.21,
                          "size": 72, "color": "#FFFFFF", "style": "title", "box_color": "#000000"})
        else:
            texts.append({"id": "hook", "text": hook[:120], "start": a, "end": round(end, 3), "x": 0.5, "y": 0.2,
                          "size": 80, "color": "#FFFFFF", "style": "label", "box_color": "#DB2777"})
    if opts.get("whoosh", True):
        for i in range(1, len(starts)):
            first = next((k[0] for k in keeps if k[0] >= bounds[i] - 0.01), None)
            if first is not None and first < bounds[i + 1]:
                sounds.append({"id": f"join{i}", "library_id": "builtin:sound/whoosh", "t": first, "volume": 0.7})
    if opts.get("moment_sfx"):
        sounds += moment_sounds(analysis, keeps, starts[1:], opts["moment_sfx"])
    brolls = pick_brolls(transcript, keeps, opts.get("brolls") or [], hook_end=texts[0]["end"] if texts else None)
    return {"trim": [0.0, round(duration, 3)], "cuts": cuts, "texts": texts, "images": [], "sounds": sounds,
            "brolls": brolls,
            "markers": [{"id": f"part{i}", "t": s, "label": f"Clip {i + 1}"} for i, s in enumerate(starts)],
            "music": None, "_hook": hook}


# ---------------------------------------------------------------- automatic mode
# Templates (same keys as the web's Templates.tsx): subtitle style, frame, start
# sound, the effects put on big moments, and the moods its music should have.
TEMPLATES = {
    "flow": ("Flow", "preset:flow", None, "whoosh", {"laugh": "pop", "scream": "golpe"}, ("urbana", "latina", "alegre")),
    "gamer": ("Gamer", "preset:gamer", "gamer", "glitch", {"scream": "boom", "laugh": "pop"}, ("gamer", "urbana", "epica")),
    "podcast": ("Podcast", "preset:podcast", "podcast", "whoosh", {"laugh": "pop"}, ("relajada",)),
    "noticias": ("Noticias", "preset:caja", "noticias", "impacto", {"scream": "dramatico"}, ("tension",)),
    "epico": ("Épico", "preset:impacto", "fuego", "boom", {"scream": "boom", "laugh": "pop"}, ("epica", "motivacion")),
    "divertido": ("Divertido", "preset:comic", "comic", "ding", {"laugh": "boing", "scream": "bocina"}, ("divertida", "alegre")),
    "fiesta": ("Fiesta", "preset:cromatico", "glitch", "bocina", {"scream": "bocina", "laugh": "pop"}, ("fiesta", "latina")),
    "motivacion": ("Motivación", "preset:impacto", "dorado", "riser", {"scream": "impacto"}, ("motivacion", "epica")),
    "romantico": ("Romántico", "preset:elegante", "corazones", "campana", {}, ("romantica",)),
    "emotivo": ("Emotivo", "preset:elegante", "polaroid", "campana", {}, ("triste", "romantica")),
    "retro": ("Retro", "preset:tuboneon", "retrotv", "scratch", {"laugh": "boing"}, ("retro",)),
    "hiphop": ("Hip hop", "preset:inclinado", "glitch", "scratch", {"scream": "golpe"}, ("urbana",)),
    "historia": ("Historia", "preset:clasico", "historia", "pop", {"laugh": "pop"}, ("alegre", "relajada")),
}
KEYWORDS = {
    "gamer": r"\b(juego|jugar|jugando|partida|gg|kill|nivel|boss|minecraft|fortnite|valorant|free ?fire|gta|"
             r"stream|gané|perdí la partida|ranked|clutch|headshot|lag|skin|server|game|mando|consola)\b",
    "noticias": r"\b(noticia|noticias|gobierno|presidente|última hora|según|informó|país|ciudad|policía|"
                r"elecciones|economía|precio|ley|reportan|news|hoy en)\b",
    "motivacion": r"\b(sueño|sueños|éxito|lograr|logré|disciplina|metas?|nunca te rindas|trabajo duro|"
                  r"mentalidad|millonario|negocio|emprender|dinero|ganar|motivación|enfócate|constancia)\b",
    "romantico": r"\b(amor|te quiero|te amo|corazón|novia|novio|pareja|beso|enamorad\w*|cita|boda|mi vida)\b",
    "emotivo": r"\b(triste|llor\w*|te extraño|extraño|perdí|murió|falleci\w*|dolor|duele|soledad|adiós|"
               r"recuerdo|despedida|depresi\w*)\b",
    "divertido": r"\b(ja(ja)+|jeje|chiste|broma|risa|xd|lol|qué risa|me muero|cómico)\b",
    "fiesta": r"\b(fiesta|baile|bailar|bailando|perreo|discoteca|party|dj|tragos|reggaet[oó]n|dembow|bachata|"
              r"merengue|salsa|cumbia|janguear|vacil[oó]n)\b",
    "podcast": r"\b(podcast|entrevista|episodio|invitado|pregunta|opinión|cuéntame|tema de hoy)\b",
}
TENSION = r"\b(miedo|misterio|peligro|cuidado|increíble|no vas a creer|secreto|crimen|terror|qué pasó|nadie sabe)\b"
TEMPLATE_KEYS = tuple(TEMPLATES)


def _mean(xs) -> float:
    xs = list(xs)
    return sum(xs) / len(xs) if xs else 0.0


@dataclass
class Song:
    id: str
    name: str
    moods: tuple[str, ...]
    energy: float


def builtin_songs() -> list[Song]:
    from app.builtin_assets import MUSIC
    return [Song(f"builtin:music/{k}", v[0], v[1], v[2]) for k, v in MUSIC.items()]


def features(transcript: dict | None, analysis: dict | None, duration: float) -> dict:
    words = _words(transcript)
    spoken = sum(b - a for a, b, _ in words)
    a = analysis or {}
    loud = [v for v in a.get("loudness_db", []) if v > -70]
    return {
        "speech": spoken / max(1.0, duration), "spoken": spoken,
        "wps": len(words) / max(1.0, spoken),
        "laugh": _mean(v > 0.5 for v in a.get("laugh", [])),
        "scream": _mean(v > 0.5 for v in a.get("scream", [])),
        "energy": _mean(a.get("volume", [])),
        "level": _mean(loud) if loud else -40.0,
        "silence": _mean(a.get("silence", [])),
        "text": " ".join(seg.get("text", "") for seg in (transcript or {}).get("segments", [])).lower(),
        "language": (transcript or {}).get("language") or "es",
    }


def pick_music(f: dict, template: str, songs: list[Song], avoid: tuple[str, ...] = ()) -> list[Song]:
    """Songs ranked for this video: the template's moods, the video's own mood
    (sad words, tension, party…) and an energy level that matches."""
    want = {m: 1.0 for m in TEMPLATES[template][5]}
    if re.search(KEYWORDS["emotivo"], f["text"]):
        want["triste"] = want.get("triste", 0) + 0.8
    if re.search(TENSION, f["text"]):
        want["tension"] = want.get("tension", 0) + 0.6
    if re.search(KEYWORDS["fiesta"], f["text"]) or (template == "fiesta" and f["language"] == "es"):
        want["latina"] = want.get("latina", 0) + 0.6
    if f["laugh"] > 0.04:
        want["divertida"] = want.get("divertida", 0) + 0.5
    target = min(1.0, 0.25 + f["energy"] * 1.3 + f["scream"] * 4 + (0.15 if f["wps"] > 3.2 else 0))
    if template in ("romantico", "emotivo", "podcast"):
        target = min(target, 0.45)

    def score(s: Song) -> float:
        return sum(want.get(m, 0) for m in s.moods) + 0.8 * (1 - abs(s.energy - target))
    ranked = sorted((s for s in songs if s.id not in avoid), key=score, reverse=True)
    return ranked or songs


def decide(transcript: dict | None, analysis: dict | None, duration: float, starts: list[float],
           songs: list[Song] | None = None, hint: dict | None = None, avoid_music: tuple[str, ...] = ()) -> dict:
    """Looks at the video (speech, laughs, screams, energy, topic; and the AI's
    reading when there is one) and picks the template, music, pace and length.
    Returns render + option overrides and the reasons, in words, for the user."""
    f = features(transcript, analysis, duration)
    score = {k: 0.0 for k in TEMPLATES}
    why: dict[str, list[str]] = {k: [] for k in TEMPLATES}
    for key, rx in KEYWORDS.items():
        hits = len(re.findall(rx, f["text"]))
        if hits:
            score[key] += min(3.0, hits * 0.6)
            why[key].append(f"se habla de temas de {TEMPLATES[key][0].lower()}")
    if f["laugh"] > 0.04:
        score["divertido"] += 2 + f["laugh"] * 20
        why["divertido"].append("hay muchas risas")
    if f["scream"] > 0.03 or f["energy"] > 0.35:
        for k in ("gamer", "epico"):
            score[k] += 1.5 + f["scream"] * 15
            why[k].append("hay gritos y mucha energía")
    if f["speech"] > 0.6 and f["energy"] < 0.2 and f["scream"] < 0.02:
        score["podcast"] += 2
        why["podcast"].append("es sobre todo conversación tranquila")
    if f["speech"] < 0.15:
        k = "fiesta" if f["energy"] > 0.25 else "historia"
        score[k] += 2
        why[k].append("casi no se habla: lo montamos con ritmo")
    score["epico"] += 0.5            # a good default for anything
    if hint and hint.get("template") in TEMPLATES:
        score[hint["template"]] += 4
        if hint.get("reason"):
            why[hint["template"]].insert(0, hint["reason"])
    forced = bool(hint and hint.get("force") in TEMPLATES)
    key = hint["force"] if forced else max(score, key=score.get)
    name, style, frame, sound, moment, _ = TEMPLATES[key]
    if not forced:
        # The automatic look: «Flow» captions (mixed sizes, key words in colour, words
        # fading in as said), a clean picture (no frame) and music that plays with the voice.
        style, frame = "preset:flow", None
    reasons = why[key] or ["es el estilo que mejor encaja con tu video"]

    # Music: none when the video already has music and no talk (we'd clash with it)
    has_music = f["speech"] < 0.15 and f["level"] > -24 and f["silence"] < 0.05
    ranked = pick_music(f, key, songs or builtin_songs(), avoid_music)
    music = None if has_music else ranked[0]
    if has_music:
        reasons.append("tu video ya tiene música: la dejamos")
    elif music:
        reasons.append(f"música «{music.name}»: encaja con el ánimo del video")
    pace = "fast" if (f["wps"] > 3.2 or key in ("gamer", "fiesta", "divertido", "hiphop")) else \
        "calm" if key in ("romantico", "emotivo") else "normal"
    keep_est = f["spoken"] * 1.15 if f["speech"] >= 0.15 else duration
    target = None if keep_est <= 70 else (45 if pace == "fast" else 60)
    return {
        "template": key, "name": name, "reasons": reasons,
        "render": {"style_id": style, "frame_id": f"builtin:frame/{frame}" if frame else None, "frame_texts": {},
                   "frame_color": None, "music_id": music.id if music else None, "intro_sound_id": f"builtin:sound/{sound}",
                   "subtitles": f["speech"] >= 0.05, "framing": FRAMING[pace],
                   "music_volume": 0.4 if f["speech"] > 0.3 else 0.5, "music_duck": "flow"},
        "options": {"pace": pace, "target_seconds": target, "remove_silences": not has_music, "hook": "auto",
                    "whoosh": len(starts) > 1, "zoom": True, "moment_sfx": moment,
                    "hook_style": "flow" if (not forced or key == "flow") else "label"},
        "music_options": [{"id": s.id, "name": s.name} for s in ranked[:6]],
        "stats": {"speech": round(f["speech"], 2), "laughs": round(f["laugh"], 3), "screams": round(f["scream"], 3),
                  "energy": round(f["energy"], 2), "words_per_second": round(f["wps"], 2)},
    }


def moment_sounds(analysis: dict | None, keeps: list[list[float]], joins: list[float], effects: dict,
                  limit: int = 3) -> list[dict]:
    """A few sound effects on the clearest laughs/screams that stay in the edit
    (never in the first seconds, never close to each other or to a join)."""
    if not analysis or not effects:
        return []
    start = keeps[0][0] if keeps else 0.0
    found = []
    for kind in ("laugh", "scream"):
        if kind not in effects:
            continue
        sig = analysis.get(kind) or []
        for s, v in enumerate(sig):
            if v < 0.7 or (s > 0 and sig[s - 1] >= 0.7):      # first second of each event
                continue
            t = float(s)
            if t < start + 2 or not any(a <= t < b - 0.3 for a, b in keeps) or any(abs(t - j) < 2 for j in joins):
                continue
            found.append((v, t, effects[kind]))
    out, used = [], []
    for v, t, fx in sorted(found, reverse=True):
        if len(out) >= limit or any(abs(t - u) < 10 for u in used):
            continue
        used.append(t)
        out.append({"id": f"fx{len(out)}", "library_id": f"builtin:sound/{fx}", "t": t, "volume": 0.7})
    return sorted(out, key=lambda x: x["t"])


def pick_brolls(transcript: dict | None, keeps: list[list[float]], library: list[dict], hook_end: float | None = None,
                limit: int = 4, dur: float = 2.2) -> list[dict]:
    """Stock clips shown when their words are said: [{"id", "library_id", "t", "dur"}].
    `library`: [{"id", "tags": [...]}]. Never over the hook, at most one every 8 s,
    each clip used once, and only inside what stays in the edit."""
    if not library:
        return []
    from app.live.keywords import norm
    tags = [(b["id"], norm(t).strip()) for b in library for t in (b.get("tags") or []) if norm(t).strip()]
    out, used, last = [], set(), -1e9
    for a, b, w in _words(transcript):
        word = norm(w).strip()
        if not word:
            continue
        for bid, tag in tags:
            if bid in used or not (word == tag or (len(tag) >= 4 and word.startswith(tag))):
                continue
            piece = next((k for k in keeps if k[0] <= a < k[1]), None)
            if piece is None or (hook_end is not None and a < hook_end) or a - last < 8:
                continue
            d = round(min(dur, piece[1] - a), 2)
            if d < 0.8:
                continue
            out.append({"id": f"broll{len(out)}", "library_id": bid, "t": round(a, 3), "dur": d})
            used.add(bid)
            last = a
            break
        if len(out) >= limit:
            break
    return out
