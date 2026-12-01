"""Key words in a live stream: when someone says one (or the chat keeps
repeating it), Clipeo makes a clip right away.

Speech is read with a small Whisper model, one recorded segment at a time,
in its own thread (so it never slows the recording); the chat is checked as
messages arrive."""
import logging
import queue
import re
import threading
import time
import unicodedata
from collections import deque
from collections.abc import Callable

from app.config import get_settings

log = logging.getLogger(__name__)
SPEECH_COOLDOWN = 20.0      # seconds between keyword clips (a word said many times in a row = one clip)
CHAT_HITS = 3               # chat messages with the word within CHAT_WINDOW seconds
CHAT_WINDOW = 10.0


def norm(text: str) -> str:
    t = unicodedata.normalize("NFD", text.lower())
    t = "".join(c for c in t if unicodedata.category(c) != "Mn")
    return re.sub(r"[^\w\s]", " ", t)


def clean_keywords(words) -> list[str]:
    out = []
    for w in words or []:
        w = re.sub(r"\s+", " ", str(w)).strip()[:30]
        if len(norm(w).strip()) >= 2 and w.lower() not in (x.lower() for x in out):
            out.append(w)
    return out[:20]


class Spotter:
    def __init__(self, keywords: list[str]):
        self.set(keywords)

    def set(self, keywords: list[str]) -> None:
        self.keywords = clean_keywords(keywords)
        self._rx = [(k, re.compile(r"\b" + re.escape(norm(k).strip()) + r"\b")) for k in self.keywords]

    def find(self, text: str) -> str | None:
        t = " " + norm(text) + " "
        for k, rx in self._rx:
            if rx.search(t):
                return k
        return None


_model = None
_model_lock = threading.Lock()


def _model_get():
    """A small Whisper model just for listening to live streams (kept loaded)."""
    global _model
    with _model_lock:
        if _model is None:
            from faster_whisper import WhisperModel
            s = get_settings()
            _model = WhisperModel(s.live_keyword_model, device="cpu", compute_type="int8")
        return _model


def transcribe_words(samples) -> list[tuple[float, float, str]]:
    segments, _ = _model_get().transcribe(samples, word_timestamps=True, vad_filter=True, beam_size=1,
                                          condition_on_previous_text=False)
    return [(w.start, w.end, w.word) for seg in segments for w in (seg.words or [])]


class KeywordListener:
    """Hears the recorded segments and reports (recording second, keyword)."""

    def __init__(self, spotter: Spotter, on_hit: Callable[[float, str, str], None],
                 read_samples: Callable[[str], object], stop: threading.Event, transcriber=transcribe_words):
        self.spotter, self.on_hit, self.read, self.stop = spotter, on_hit, read_samples, stop
        self.q: queue.Queue = queue.Queue(maxsize=30)
        self.transcriber = transcriber
        self.last_hit = -1e9
        self.chat_hits: dict[str, deque] = {}

    def start(self) -> None:
        threading.Thread(target=self._run, name="keywords", daemon=True).start()

    def add_segment(self, file: str, start: float) -> None:
        if not self.spotter.keywords:
            return
        try:
            self.q.put_nowait((file, start))
        except queue.Full:            # falling behind: skip the oldest, keep up with the live
            try:
                self.q.get_nowait()
                self.q.put_nowait((file, start))
            except queue.Empty:
                pass

    def _run(self) -> None:
        while not self.stop.is_set():
            try:
                file, start = self.q.get(timeout=1)
            except queue.Empty:
                continue
            try:
                self.scan(self.transcriber(self.read(file)), start)
            except Exception:
                log.warning("keyword listening failed", exc_info=True)

    def scan(self, words: list[tuple[float, float, str]], offset: float) -> None:
        """Words heard in a segment that starts at recording second `offset`."""
        for a, _, w in words:
            k = self.spotter.find(w)
            if k and offset + a - self.last_hit >= SPEECH_COOLDOWN:
                self.last_hit = offset + a
                self.on_hit(offset + a, k, "voz")
        # several-word key words («qué golazo»): the phrase anywhere in the segment
        text = " " + norm(" ".join(w for _, _, w in words)) + " "
        for k, rx in self.spotter._rx:
            if " " in k and rx.search(text) and words and offset + words[0][0] - self.last_hit >= SPEECH_COOLDOWN:
                self.last_hit = offset + words[0][0]
                self.on_hit(self.last_hit, k, "voz")

    def chat(self, text: str, t: float | None) -> None:
        """A chat message at recording second t."""
        k = self.spotter.find(text)
        if not k or t is None:
            return
        hits = self.chat_hits.setdefault(k, deque())
        hits.append(t)
        while hits and hits[0] < t - CHAT_WINDOW:
            hits.popleft()
        if len(hits) >= CHAT_HITS and t - self.last_hit >= SPEECH_COOLDOWN:
            self.last_hit = t
            hits.clear()
            self.on_hit(t, k, "chat")

