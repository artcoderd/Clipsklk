"""Clipeo para PC y Mac: the local-only doors stay shut on the server."""
from tests.conftest import login, make_user


def test_local_doors_are_closed_on_the_server(client):
    assert client.get("/auth/config").json()["local"] is False
    assert client.post("/auth/local-session", headers={"x-clipeo-local": ""}).status_code == 404
    assert client.post("/auth/local-session", headers={"x-clipeo-local": "anything"}).status_code == 404
    make_user("u@x.com")
    login(client, "u@x.com")
    assert client.get("/auth/me").json()["local"] is False
    assert client.put("/billing/voice-ai/key", json={"key": "k" * 30}).status_code == 404


def test_local_queue_routes_tasks(monkeypatch):
    from app.worker import local_queue
    seen = []
    monkeypatch.setattr(local_queue, "_POOLS", {k: type("P", (), {"submit": lambda self, fn, n, a, k=k: seen.append((k, n))})()
                                                for k in ("video", "live", "light")})
    local_queue.submit("app.worker.tasks.process_job", ["x"])
    local_queue.submit("app.worker.tasks.run_live", ["y"])
    local_queue.submit("app.worker.tasks.refresh_cover", ["z"])
    assert seen == [("video", "app.worker.tasks.process_job"), ("live", "app.worker.tasks.run_live"),
                    ("light", "app.worker.tasks.refresh_cover")]


def test_live_tools_run_from_the_engine_in_the_desktop_app(monkeypatch):
    """In the PC/Mac app streamlink and yt-dlp are not installed programs: the engine
    runs them itself (clipeo-engine --tool <name>)."""
    import sys
    from app.live import recorder
    monkeypatch.setattr(sys, "frozen", True, raising=False)
    monkeypatch.setattr(sys, "executable", "/Applications/Clipeo.app/engine/clipeo-engine")
    cmd = recorder.source_command("https://www.twitch.tv/x")
    assert cmd[:3] == ["/Applications/Clipeo.app/engine/clipeo-engine", "--tool", "streamlink"]
    assert recorder.source_command("https://x.tv/y", use_ytdlp=True)[:3][2] == "yt-dlp"


def test_live_tools_fall_back_to_python_modules(monkeypatch):
    import sys
    from app.live import recorder
    monkeypatch.delattr(sys, "frozen", raising=False)
    monkeypatch.setattr(recorder.shutil, "which", lambda name: None)
    assert recorder.tool("streamlink") == [sys.executable, "-m", "streamlink_cli"]
    assert recorder.tool("yt-dlp") == [sys.executable, "-m", "yt_dlp"]


def test_recorder_switches_reader_until_video_arrives(monkeypatch, tmp_path):
    """If one reader gets nothing (blocked, wrong site), the next try uses the other."""
    import threading
    from app.live import recorder
    used = []
    monkeypatch.setattr(recorder, "streamlink_can_handle", lambda url: True)
    stop = threading.Event()
    rec = recorder.Recorder("https://www.youtube.com/watch?v=jfKfPfyJRdk", tmp_path, recorder.Timeline(tmp_path), stop,
                            offline_grace=3600)

    def session(use_ytdlp):
        used.append(use_ytdlp)
        if len(used) == 4:
            stop.set()
        return False
    monkeypatch.setattr(rec, "_session", session)
    monkeypatch.setattr(stop, "wait", lambda s=None: stop.is_set())
    assert rec.run() == "stopped"
    assert used == [False, True, False, True]


def test_engine_runs_tools(tmp_path):
    import subprocess, sys
    from pathlib import Path
    main = Path(__file__).resolve().parents[1] / "local_main.py"
    r = subprocess.run([sys.executable, str(main), "--tool", "yt-dlp", "--version"], capture_output=True, text=True, timeout=60)
    assert r.returncode == 0 and r.stdout.strip()
    r = subprocess.run([sys.executable, str(main), "--tool", "streamlink", "--can-handle-url", "https://www.twitch.tv/clipeo"],
                       capture_output=True, timeout=60)
    assert r.returncode == 0


def test_list_my_clips(client):
    from tests.conftest import make_user
    from app.db import SessionLocal
    from app.models import Clip, Job, JobSource, User
    make_user("a@x.com"); make_user("b@x.com")
    db = SessionLocal()
    a = db.query(User).filter_by(email="a@x.com").one(); b = db.query(User).filter_by(email="b@x.com").one()
    for u, title in ((a, "Mi directo"), (b, "Otro")):
        job = Job(user_id=u.id, title=title, source=JobSource.url)
        db.add(job); db.flush()
        db.add(Clip(job_id=job.id, user_id=u.id, index=1, start=0, end=20, score=1, storage_key="k.mp4",
                    render_status="ready", title="Gol"))
        db.add(Clip(job_id=job.id, user_id=u.id, index=2, start=0, end=20, score=1, storage_key=None,
                    render_status="rendering"))
    db.commit(); db.close()
    login(client, "a@x.com")
    rows = client.get("/clips").json()
    assert [(r["project"], r["title"], r["duration"]) for r in rows] == [("Mi directo", "Gol", 20.0)]


def test_desktop_requirements_match_the_worker():
    """The app's engine uses the same libraries as the server worker, except OpenCV (macOS 12+)."""
    from pathlib import Path

    here = Path(__file__).resolve().parents[1]

    def pins(name):
        lines = [l.split("#")[0].strip() for l in (here / name).read_text().splitlines()]
        return {l.split("==")[0].lower(): l for l in lines if l and not l.startswith("-r")}

    worker, desktop = pins("requirements-worker.txt"), pins("requirements-desktop.txt")
    for name, line in worker.items():
        if name != "opencv-python-headless":
            assert desktop.get(name) == line, f"requirements-desktop.txt: {line}"
    assert desktop["opencv-python-headless"].startswith("opencv-python-headless==4.10")
