"""Clipeo para PC y Mac: the engine started by the desktop app (bundled with PyInstaller).

Everything stays on the customer's computer: the database (SQLite), the videos and the
clips. Environment (set by desktop/main.js):
  CLIPEO_DATA          folder for the database, keys and work files
  CLIPEO_VIDEOS        folder where the videos and clips are kept
  CLIPEO_PORT          port on 127.0.0.1
  CLIPEO_LOCAL_SECRET  shared with the app so only it can sign in
"""
import multiprocessing
import os
import secrets
import sys
from pathlib import Path


def _prepare_env() -> int:
    data = Path(os.environ.get("CLIPEO_DATA") or Path.home() / ".clipeo")
    videos = Path(os.environ.get("CLIPEO_VIDEOS") or data / "videos")
    for d in (data, videos, data / "work", data / "live", data / "models"):
        d.mkdir(parents=True, exist_ok=True)
    key_file = data / "secret.key"
    if not key_file.exists():
        key_file.write_text(secrets.token_urlsafe(48))
        try:
            key_file.chmod(0o600)
        except OSError:
            pass
    port = int(os.environ.get("CLIPEO_PORT") or 8765)
    env = {
        "LOCAL_MODE": "1",
        "LOCAL_SECRET": os.environ.get("CLIPEO_LOCAL_SECRET", ""),
        "ENVIRONMENT": "local",
        "DATABASE_URL": f"sqlite:///{(data / 'clipeo.db').as_posix()}",
        "SECRET_KEY": key_file.read_text().strip(),
        "STORAGE_BACKEND": "local",
        "STORAGE_DIR": str(videos),
        "WORK_DIR": str(data / "work"),
        "LIVE_DIR": str(data / "live"),
        "WEB_URL": f"http://127.0.0.1:{port}",
        "PUBLIC_SIGNUP": "false",
        "MAX_LIVES_PER_USER": "4",
        "HF_HOME": str(data / "models"),               # speech recognition models (downloaded once)
    }
    for k, v in env.items():
        os.environ[k] = v
    # The AI and ElevenLabs keys of the server never reach a customer's computer.
    for k in ("ANTHROPIC_API_KEY", "OPENAI_API_KEY", "GEMINI_API_KEY", "ELEVENLABS_API_KEY"):
        os.environ.pop(k, None)
    return port


def run_tool(name: str, args: list[str]) -> None:
    """streamlink and yt-dlp, bundled inside the engine, run as their own programs
    (the live recorder pipes their output into ffmpeg)."""
    if name == "streamlink":
        from streamlink_cli.main import main as streamlink_main
        sys.argv = ["streamlink", *args]
        streamlink_main()
    elif name == "yt-dlp":
        import yt_dlp
        yt_dlp.main(args)
    else:
        sys.exit(f"unknown tool {name}")


def self_check() -> None:
    """clipeo-engine --check: everything a clip needs loads on this computer (used by CI and
    useful in support). Exits non-zero naming what failed."""
    if getattr(sys, "frozen", False):
        os.chdir(getattr(sys, "_MEIPASS", os.path.dirname(sys.executable)))
    failed = []
    for mod in ("cv2", "av", "numpy", "ctranslate2", "onnxruntime", "faster_whisper", "PIL", "streamlink", "yt_dlp"):
        try:
            __import__(mod)
            print(f"ok   {mod}")
        except Exception as e:          # noqa: BLE001 - report every failure
            failed.append(mod)
            print(f"FAIL {mod}: {e}")
    from app.media import frames
    for rel in ("builtin/frames/envivo.png", "builtin/frames/bare/envivo.png", "fonts"):
        path = frames.ROOT / rel
        print(f"{'ok  ' if path.exists() else 'FAIL'} assets/{rel}")
        if not path.exists():
            failed.append(rel)
    try:
        frames.compose("envivo").size
        print("ok   frame preview")
    except Exception as e:              # noqa: BLE001
        failed.append("frame preview")
        print(f"FAIL frame preview: {e}")
    if failed:
        sys.exit(f"engine check failed: {', '.join(failed)}")
    print("engine check ok")


def main() -> None:
    port = _prepare_env()
    if getattr(sys, "frozen", False):
        os.chdir(getattr(sys, "_MEIPASS", os.path.dirname(sys.executable)))
    from app.local import setup
    setup()
    import uvicorn
    from app.main import app
    uvicorn.run(app, host="127.0.0.1", port=port, log_level="warning", timeout_keep_alive=30)


if __name__ == "__main__":
    multiprocessing.freeze_support()
    if len(sys.argv) > 2 and sys.argv[1] == "--tool":
        run_tool(sys.argv[2], sys.argv[3:])
    elif len(sys.argv) > 1 and sys.argv[1] == "--check":
        self_check()
    else:
        main()
