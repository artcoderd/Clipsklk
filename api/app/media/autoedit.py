"""The automatic editor: several clips in -> one finished vertical video.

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


def montage(paths: list[Path], dest: Path, work: Path, encoder_args: list[str]) -> list[float]:
    """Joins the parts into `dest`; returns where each part starts (seconds)."""
    parts = [probe_part(p) for p in paths]
    portrait = sum(p.height > p.width for p in parts) * 2 >= len(parts)
    W, H = (1080, 1920) if portrait else (1920, 1080)
    # Vertical result: fill the screen (crop the sides). Landscape canvas: keep
    # everything (bars); the renderer reframes to vertical around the faces.
    fit = (f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H}" if portrait else
           f"scale={W}:{H}:force_original_aspect_ratio=decrease,pad={W}:{H}:(ow-iw)/2:(oh-ih)/2:black")
    norm, starts, t = [], [], 0.0
    for i, p in enumerate(parts):
        out = work / f"norm{i}.mp4"
        cmd = ["ffmpeg", "-hide_banner", "-nostdin", "-y", "-v", "error", "-i", str(p.path)]
        if not p.has_audio:
            cmd += ["-f", "lavfi", "-t", f"{p.duration:.3f}", "-i", "anullsrc=r=48000:cl=stereo"]
        cmd += ["-map", "0:v:0", "-map", "0:a:0" if p.has_audio else "1:a:0",
                "-vf", f"{fit},fps={FPS},setsar=1,format=yuv420p", "-af", "aresample=48000",
                "-ac", "2", "-ar", "48000", *encoder_args, "-c:a", "aac", "-b:a", "160k", "-shortest", str(out)]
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
        texts.append({"id": "hook", "text": hook[:120], "start": a, "end": round(end, 3), "x": 0.5, "y": 0.2,
                      "size": 80, "color": "#FFFFFF", "style": "label", "box_color": "#DB2777"})
    if opts.get("whoosh", True):
        for i in range(1, len(starts)):
            first = next((k[0] for k in keeps if k[0] >= bounds[i] - 0.01), None)
            if first is not None and first < bounds[i + 1]:
                sounds.append({"id": f"join{i}", "library_id": "builtin:sound/whoosh", "t": first, "volume": 0.7})
    return {"trim": [0.0, round(duration, 3)], "cuts": cuts, "texts": texts, "images": [], "sounds": sounds,
            "markers": [{"id": f"part{i}", "t": s, "label": f"Clip {i + 1}"} for i, s in enumerate(starts)],
            "music": None, "_hook": hook}
