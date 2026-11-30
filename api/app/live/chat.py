"""Live chat readers. Each one calls on_message(wall_time, text) and keeps
reconnecting (with back-off) until `stop` is set.

- Twitch: anonymous IRC (irc.chat.twitch.tv), the official read-only way.
- YouTube: the public live-chat page polled like the web player does
           (chat-downloader as a fallback).
- Kick:    its public Pusher websocket (the chatroom id is read with a
           browser-like client because kick.com sits behind Cloudflare).
- TikTok:  not supported (its chat needs a third-party signing service);
           live clips there rely on audio only.
"""
import json
import logging
import re
import socket
import ssl
import threading
import time
from collections import deque
from collections.abc import Callable
from urllib.parse import urlparse

from app.config import get_settings

log = logging.getLogger(__name__)

OnMessage = Callable[..., None]   # (wall_time, text, author="")
OnStatus = Callable[[str], None]

# Reactions that mean "something just happened" in Spanish/English chats.
HYPE_RE = re.compile(
    r"\b(?:ja(?:ja)+|je(?:je)+|xd+|lol|lmao|kekw|lul|omegalul|pog(?:gers|champ)?|"
    r"no+ ma+m+e+s|qu[eé]+ (?:fue|pas[oó])|w+o+w+|clip+|o+m+g+)\b|😂|🤣|😱|🔥|💀",
    re.I,
)

# Chat noticing a fight, an argument or drama.
FIGHT_RE = re.compile(
    r"\b(?:pelea+|peleando|se pelearon|se van a pelear|pel[eé]enla|golpe|pu[ñn]etazo|le peg[oó]|se agarraron|"
    r"se arm[oó]|se calent[oó]|se enoj[oó]|enojad[oa]|discusi[oó]n|discuten|drama|beef|tiraera|salseo|"
    r"funa+|ban(?:eado|ned)?|expuls|fight+|fighting|argument|beef|heated|mad|rage|tilt(?:ed)?)\b|😡|🤬|👊|🥊|💢|⚔️",
    re.I,
)


class ChatMeter:
    """Messages per wall-clock second (and how many are reactions)."""

    def __init__(self, keep_seconds: int = 4 * 3600):
        self.counts: dict[int, list[int]] = {}
        self.order: deque[int] = deque()
        self.keep = keep_seconds
        self.lock = threading.Lock()
        self.total = 0

    def add(self, wall: float, text: str, author: str = "") -> None:
        sec = int(wall)
        hype = 1 if HYPE_RE.search(text) else 0
        fight = 1 if FIGHT_RE.search(text) else 0
        with self.lock:
            if sec not in self.counts:
                self.counts[sec] = [0, 0, 0]
                self.order.append(sec)
                while self.order and self.order[0] < sec - self.keep:
                    self.counts.pop(self.order.popleft(), None)
            self.counts[sec][0] += 1
            self.counts[sec][1] += hype
            self.counts[sec][2] += fight
            self.total += 1

    def get(self, sec: int) -> tuple[int, int, int]:
        """(messages, reactions, fight/drama messages) in that second."""
        with self.lock:
            return tuple(self.counts.get(sec, (0, 0, 0)))


GIVE_UP_AFTER = 4          # failed tries in a row without ever connecting -> "unavailable"
RETRY_UNAVAILABLE = 300.0  # then keep trying quietly every 5 minutes


def _backoff_loop(name: str, stop: threading.Event, on_status: OnStatus, connect_once: Callable[[], None]):
    delay, fails, state = 2.0, 0, {"ok": False}

    def status(st: str) -> None:
        if st == "connected":
            state["ok"] = True
        on_status(st)

    while not stop.is_set():
        state["ok"] = False
        try:
            connect_once(status)
        except Exception as e:   # network errors, platform changes...
            log.info("%s chat disconnected: %s", name, e)
        if stop.is_set():
            break
        if state["ok"]:
            delay, fails = 2.0, 0
        else:
            fails += 1
        if fails >= GIVE_UP_AFTER:
            on_status("unavailable")
            stop.wait(RETRY_UNAVAILABLE)
            continue
        on_status("reconnecting")
        stop.wait(delay)
        delay = min(60.0, delay * 2)


def http_get(url: str, headers: dict | None = None, timeout: float = 15, data: bytes | None = None) -> bytes:
    """GET/POST with a browser fingerprint when curl_cffi is installed (kick.com and
    YouTube block plain scripts more often), plain urllib otherwise."""
    h = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) "
                       "Chrome/131.0 Safari/537.36", "Accept-Language": "es-ES,es;q=0.9,en;q=0.8", **(headers or {})}
    try:
        from curl_cffi import requests as cr
        r = (cr.post(url, data=data, headers=h, timeout=timeout, impersonate="chrome") if data is not None
             else cr.get(url, headers=h, timeout=timeout, impersonate="chrome"))
        if r.status_code >= 400:
            raise ConnectionError(f"HTTP {r.status_code}")
        return r.content
    except ImportError:
        import urllib.request
        req = urllib.request.Request(url, data=data, headers=h)
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.read()


class TwitchChat:
    def __init__(self, channel: str, on_message: OnMessage, on_status: OnStatus, stop: threading.Event):
        self.channel = channel.lower().lstrip("#")
        self.on_message, self.on_status, self.stop = on_message, on_status, stop
        s = get_settings()
        self.host, self.port, self.tls = s.twitch_irc_host, s.twitch_irc_port, s.twitch_irc_tls

    def run(self) -> None:
        _backoff_loop("twitch", self.stop, self.on_status, self._once)

    def _once(self, status: OnStatus) -> None:
        self._status = status
        raw = socket.create_connection((self.host, self.port), timeout=10)
        sock = ssl.create_default_context().wrap_socket(raw, server_hostname=self.host) if self.tls else raw
        sock.settimeout(1.0)
        try:
            nick = f"justinfan{int(time.time()) % 100000}"
            sock.sendall(f"PASS SCHMOOPIIE\r\nNICK {nick}\r\nJOIN #{self.channel}\r\n".encode())
            buf, last_rx = b"", time.time()
            while not self.stop.is_set():
                try:
                    data = sock.recv(8192)
                except TimeoutError:
                    if time.time() - last_rx > 330:   # Twitch pings every ~5 min
                        raise ConnectionError("chat silent for too long")
                    continue
                if not data:
                    raise ConnectionError("closed by server")
                last_rx = time.time()
                buf += data
                while b"\r\n" in buf:
                    line, buf = buf.split(b"\r\n", 1)
                    self._handle(sock, line.decode("utf-8", "replace"))
        finally:
            sock.close()

    def _handle(self, sock, line: str) -> None:
        if line.startswith("PING"):
            sock.sendall(("PONG" + line[4:] + "\r\n").encode())
        elif " 001 " in line or " JOIN " in line:
            self._status("connected")
        elif " PRIVMSG " in line:
            text = line.split(" PRIVMSG ", 1)[1].split(" :", 1)[-1]
            author = line[1:].split("!", 1)[0] if line.startswith(":") else ""
            self.on_message(time.time(), text, author)


class YouTubeChat:
    """Reads a YouTube live chat the way the web player does: the live_chat page
    gives an API key and a continuation token, then get_live_chat is polled."""
    BASE = "https://www.youtube.com"

    def __init__(self, url: str, on_message: OnMessage, on_status: OnStatus, stop: threading.Event):
        self.url, self.on_message, self.on_status, self.stop = url, on_message, on_status, stop

    def run(self) -> None:
        _backoff_loop("youtube", self.stop, self.on_status, self._once)

    def _once(self, status: OnStatus) -> None:
        try:
            self._innertube(status)
        except _NoChat:
            raise
        except Exception as e:
            log.info("youtube innertube chat failed (%s); trying chat-downloader", e)
            self._chat_downloader(status)

    # -- the page's own polling -------------------------------------------------
    def video_id(self) -> str:
        m = re.search(r"(?:v=|youtu\.be/|/live/|/shorts/|/embed/)([\w-]{11})", self.url)
        if m:
            return m.group(1)
        page = http_get(self.url, {"Cookie": "CONSENT=YES+1"}).decode("utf-8", "replace")   # /@channel/live
        m = re.search(r'rel="canonical" href="https://www\.youtube\.com/watch\?v=([\w-]{11})"', page) or \
            re.search(r'"videoId":"([\w-]{11})"', page)
        if not m:
            raise _NoChat("no live video on this channel yet")
        return m.group(1)

    def _innertube(self, status: OnStatus) -> None:
        vid = self.video_id()
        page = http_get(f"{self.BASE}/live_chat?is_popout=1&v={vid}", {"Cookie": "CONSENT=YES+1"}).decode("utf-8", "replace")
        key = re.search(r'"INNERTUBE_API_KEY":"([^"]+)"', page)
        ver = re.search(r'"INNERTUBE_CLIENT_VERSION":"([^"]+)"', page) or re.search(r'"clientVersion":"([^"]+)"', page)
        cont = re.search(r'"continuation":"([^"]+)"', page)
        if not (key and cont):
            raise ConnectionError("live chat page without a chat (disabled or not live)")
        key, ver, cont = key.group(1), ver.group(1) if ver else "2.20250101.00.00", cont.group(1)
        status("connected")
        while not self.stop.is_set():
            body = json.dumps({"context": {"client": {"clientName": "WEB", "clientVersion": ver}},
                               "continuation": cont}).encode()
            data = json.loads(http_get(f"{self.BASE}/youtubei/v1/live_chat/get_live_chat?key={key}&prettyPrint=false",
                                       {"Content-Type": "application/json"}, data=body))
            msgs, cont, wait = parse_youtube_chat(data)
            for author, text in msgs:
                self.on_message(time.time(), text, author)
            if not cont:
                raise ConnectionError("chat ended")
            self.stop.wait(min(5.0, max(1.0, wait)))

    def _chat_downloader(self, status: OnStatus) -> None:
        from chat_downloader import ChatDownloader

        chat = ChatDownloader().get_chat(self.url, message_groups=["messages"])
        status("connected")
        for msg in chat:
            if self.stop.is_set():
                break
            self.on_message(time.time(), msg.get("message") or "", (msg.get("author") or {}).get("name", ""))


class _NoChat(Exception):
    pass


def parse_youtube_chat(data: dict) -> tuple[list[tuple[str, str]], str | None, float]:
    """get_live_chat response -> ([(author, text)], next continuation, seconds to wait)."""
    lc = (data.get("continuationContents") or {}).get("liveChatContinuation") or {}
    out = []
    for action in lc.get("actions") or []:
        item = ((action.get("addChatItemAction") or {}).get("item") or {})
        r = item.get("liveChatTextMessageRenderer") or item.get("liveChatPaidMessageRenderer")
        if not r:
            continue
        parts = []
        for run in (r.get("message") or {}).get("runs") or []:
            if "text" in run:
                parts.append(run["text"])
            elif "emoji" in run:
                e = run["emoji"]
                parts.append(e.get("emojiId") if len(e.get("emojiId", "")) <= 2 else (e.get("shortcuts") or [""])[0])
        text = "".join(parts).strip()
        if text:
            out.append(((r.get("authorName") or {}).get("simpleText", ""), text))
    cont, wait = None, 2.0
    for c in lc.get("continuations") or []:
        for kind in ("invalidationContinuationData", "timedContinuationData", "reloadContinuationData"):
            if kind in c:
                cont = c[kind].get("continuation")
                wait = c[kind].get("timeoutMs", 2000) / 1000
                break
        if cont:
            break
    return out, cont, wait


class KickChat:
    PUSHER = "wss://ws-us2.pusher.com/app/32cbd69e4b950bf97679?protocol=7&client=js&version=8.4.0&flash=false"

    def __init__(self, slug: str, on_message: OnMessage, on_status: OnStatus, stop: threading.Event):
        self.slug, self.on_message, self.on_status, self.stop = slug, on_message, on_status, stop

    def run(self) -> None:
        _backoff_loop("kick", self.stop, self.on_status, self._once)

    def _chatroom_id(self) -> int:
        last: Exception | None = None
        for url in (f"https://kick.com/api/v2/channels/{self.slug}", f"https://kick.com/api/v1/channels/{self.slug}"):
            try:
                data = json.loads(http_get(url, {"Accept": "application/json"}))
                return int((data.get("chatroom") or {})["id"])
            except Exception as e:
                last = e
        raise ConnectionError(f"kick chatroom not found: {last}")

    def _once(self, status: OnStatus) -> None:
        from websockets.sync.client import connect

        room = self._chatroom_id()
        with connect(self.PUSHER, open_timeout=15) as ws:
            ws.send(json.dumps({"event": "pusher:subscribe",
                                "data": {"auth": "", "channel": f"chatrooms.{room}.v2"}}))
            status("connected")
            while not self.stop.is_set():
                try:
                    raw = ws.recv(timeout=1.0)
                except TimeoutError:
                    continue
                msg = json.loads(raw)
                if msg.get("event") == "pusher:ping":
                    ws.send(json.dumps({"event": "pusher:pong", "data": {}}))
                elif msg.get("event") == "App\\Events\\ChatMessageEvent":
                    d = json.loads(msg["data"])
                    self.on_message(time.time(), d.get("content", ""), (d.get("sender") or {}).get("username", ""))


def make_chat(platform: str | None, url: str, on_message: OnMessage, on_status: OnStatus,
              stop: threading.Event):
    """The chat reader for a live URL, or None when the platform has none we can read."""
    parts = [p for p in urlparse(url).path.split("/") if p]
    if platform == "twitch" and parts:
        return TwitchChat(parts[0], on_message, on_status, stop)
    if platform == "youtube":
        return YouTubeChat(url, on_message, on_status, stop)
    if platform == "kick" and parts:
        return KickChat(parts[0], on_message, on_status, stop)
    return None
