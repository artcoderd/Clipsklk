# PyInstaller recipe for the Clipeo engine of the PC/Mac app (desktop/).
#   pip install -r requirements-desktop.txt && pyinstaller clipeo-engine.spec
# Result: dist/clipeo-engine/ (a folder with the clipeo-engine executable), copied into
# the app as resources/engine. A console program on purpose: the app starts it hidden,
# and the ffmpeg runs it starts stay hidden too (no flashing windows on Windows).
from PyInstaller.utils.hooks import collect_all, collect_data_files, collect_dynamic_libs, collect_submodules

hidden, datas, binaries = [], [], []
hidden += collect_submodules("app")
datas += collect_data_files("app", includes=["assets/**/*"])
for pkg in ("faster_whisper", "ctranslate2", "fakeredis", "lupa", "streamlink", "yt_dlp", "chat_downloader",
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
pyz = PYZ(a.pure)
exe = EXE(pyz, a.scripts, [], exclude_binaries=True, name="clipeo-engine", console=True,
          upx=False, codesign_identity=None, entitlements_file=None)
coll = COLLECT(exe, a.binaries, a.datas, strip=False, upx=False, name="clipeo-engine")
