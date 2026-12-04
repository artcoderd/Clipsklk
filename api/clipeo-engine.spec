# PyInstaller recipe for the Clipeo engine of the PC/Mac app (desktop/).
#   pip install -r requirements-desktop.txt && pyinstaller clipeo-engine.spec
# Result: dist/clipeo-engine/ (a folder with the clipeo-engine executable), copied into
# the app as resources/engine. A console program on purpose: the app starts it hidden,
# and the ffmpeg runs it starts stay hidden too (no flashing windows on Windows).
import os
import sys
from pathlib import Path

from PyInstaller.utils.hooks import collect_all, collect_submodules

# The `app` package lives next to this file: make it importable for collect_submodules
# (pyinstaller does not put the current folder on the path), and copy its assets (fonts,
# frames, music, sounds, emoji) by listing the folder.
sys.path.insert(0, SPECPATH)
hidden, datas, binaries = [], [], []
hidden += collect_submodules("app")
assert len(hidden) > 50, f"app modules not found ({len(hidden)})"
ASSETS = Path(SPECPATH) / "app" / "assets"
datas += [(str(f), str(f.parent.relative_to(SPECPATH))) for f in ASSETS.rglob("*") if f.is_file() and "__pycache__" not in f.parts]
assert any(d[0].endswith("envivo.png") for d in datas), "frame assets not found"
for pkg in ("faster_whisper", "ctranslate2", "fakeredis", "lupa", "streamlink", "streamlink_cli", "yt_dlp", "chat_downloader",
            "onnxruntime", "tokenizers", "av", "certifi", "pwdlib", "argon2", "segno"):
    try:
        d, b, h = collect_all(pkg)
    except Exception:          # not installed on this system
        continue
    datas += d; binaries += b; hidden += h
hidden += collect_submodules("uvicorn") + collect_submodules("celery") + collect_submodules("kombu")
hidden += ["app.worker.tasks", "app.worker.local_queue", "email_validator"]

a = Analysis(
    ["local_main.py"],
    pathex=["."],
    binaries=binaries,
    datas=datas,
    hiddenimports=hidden,
    excludes=["tkinter", "matplotlib", "IPython", "pytest", "psycopg", "psycopg_binary", "boto3", "botocore",
               "torch", "tensorflow"],
    noarchive=False,
)
# Mac Intel: cryptography has no ready-made wheel there, so it is built against Homebrew's
# OpenSSL; another package brings an older libssl with the same name. Ship Homebrew's.
if sys.platform == "darwin":
    brew = next((d for d in ("/usr/local/opt/openssl@3/lib", "/opt/homebrew/opt/openssl@3/lib") if os.path.isdir(d)), None)
    if brew:
        ssl = {"libssl.3.dylib", "libcrypto.3.dylib"}
        a.binaries = [b for b in a.binaries if os.path.basename(b[0]) not in ssl]
        a.binaries += [(n, os.path.join(brew, n), "BINARY") for n in sorted(ssl)]

pyz = PYZ(a.pure)
exe = EXE(pyz, a.scripts, [], exclude_binaries=True, name="clipeo-engine", console=True,
          upx=False, codesign_identity=None, entitlements_file=None)
coll = COLLECT(exe, a.binaries, a.datas, strip=False, upx=False, name="clipeo-engine")
