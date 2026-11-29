"""Telegram: the user's own bot sends the clip to a chat/channel/group."""
import re
from pathlib import Path

from app.config import get_settings
from app.social.http import PlatformError, check, client
TOKEN_RE = re.compile(r"^\d{5,12}:[A-Za-z0-9_-]{30,}$")
MAX_BYTES = 50 * 1024 * 1024     # bot upload limit on api.telegram.org


def _api() -> str:
    return get_settings().telegram_api_base.rstrip("/")


def connect(bot_token: str, chat_id: str) -> dict:
    if not TOKEN_RE.match(bot_token.strip()):
        raise PlatformError("telegram_bad_token")
    with client() as c:
        bot = check(c.get(f"{_api()}/bot{bot_token}/getMe"), "telegram_bot")["result"]
        chat = check(c.get(f"{_api()}/bot{bot_token}/getChat", params={"chat_id": chat_id}), "telegram_chat")["result"]
    name = chat.get("title") or chat.get("username") or " ".join(
        x for x in (chat.get("first_name"), chat.get("last_name")) if x) or str(chat_id)
    return {"platform": "telegram", "external_id": f"{bot['id']}:{chat['id']}", "name": f"{name} · @{bot['username']}",
            "token": bot_token.strip(), "meta": {"chat_id": str(chat["id"])}, "picture": None}


def bot_info(bot_token: str) -> dict:
    """The bot behind a token (id, username). Raises telegram_bad_token/telegram_bot."""
    if not TOKEN_RE.match(bot_token.strip()):
        raise PlatformError("telegram_bad_token")
    with client() as c:
        return check(c.get(f"{_api()}/bot{bot_token.strip()}/getMe"), "telegram_bot")["result"]


def find_start(bot_token: str, code: str, since: int) -> dict | None:
    """The private chat that sent "/start <code>" (or any message, after `since`)."""
    with client() as c:
        ups = check(c.get(f"{_api()}/bot{bot_token}/getUpdates",
                          params={"timeout": 0, "allowed_updates": '["message"]'}), "telegram_bot")["result"]
    best = None
    for u in ups:
        m = u.get("message") or {}
        chat = m.get("chat") or {}
        if chat.get("type") != "private" or int(m.get("date", 0)) < since:
            continue
        text = (m.get("text") or "").strip()
        if text == f"/start {code}":
            return chat
        best = best or chat
    return best


def say(bot_token: str, chat_id: str, text: str) -> None:
    with client() as c:
        c.post(f"{_api()}/bot{bot_token}/sendMessage", data={"chat_id": chat_id, "text": text})


def lighter_copy(video: Path, out: Path) -> Path:
    """Re-encodes a clip under the 50 MB bot limit (720p, lower bitrate)."""
    import subprocess

    from app.media.ffmpeg import probe

    dur = max(1.0, float(probe(video).get("duration") or 60))
    kbps = max(400, int(MAX_BYTES * 0.9 * 8 / dur / 1000) - 128)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(video), "-vf", "scale='min(720,iw)':-2",
                    "-c:v", "libx264", "-preset", "veryfast", "-b:v", f"{kbps}k", "-maxrate", f"{kbps}k",
                    "-bufsize", f"{kbps * 2}k", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", str(out)],
                   check=True, timeout=900)
    return out


def publish(token: str, chat_id: str, video: Path, caption: str) -> dict:
    if video.stat().st_size > MAX_BYTES and "api.telegram.org" in _api():
        # Bots can only send up to 50 MB: send a lighter copy (looks the same on a phone).
        video = lighter_copy(video, video.with_name(video.stem + "-tg.mp4"))
        if video.stat().st_size > MAX_BYTES:
            raise PlatformError("telegram_too_large")
    with client(timeout=600) as c, open(video, "rb") as f:
        msg = check(c.post(f"{_api()}/bot{token}/sendVideo",
                           data={"chat_id": chat_id, "caption": caption[:1024], "supports_streaming": "true"},
                           files={"video": (video.name, f, "video/mp4")}), "telegram_send")["result"]
    chat = msg.get("chat", {})
    url = f"https://t.me/{chat['username']}/{msg['message_id']}" if chat.get("username") else None
    return {"id": str(msg["message_id"]), "url": url}
