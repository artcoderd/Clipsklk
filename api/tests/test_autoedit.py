"""Automatic editor end to end: two real clips (one landscape with sound, one
vertical without) are joined, edited (pauses out, target length, hook, whoosh at
the join, template music/frame) and rendered into one vertical video."""
import subprocess

import pytest

from app.media import autoedit
from app.media.ffmpeg import probe
from app.worker import tasks
from tests.conftest import login, make_user
from tests.media_fixtures import fake_transcript


@pytest.fixture(scope="module")
def parts(tmp_path_factory):
    d = tmp_path_factory.mktemp("auto")
    a = d / "a.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=640x360:r=15:d=20",
                    "-f", "lavfi", "-i", "sine=frequency=220:sample_rate=16000:d=20",
                    "-c:v", "libx264", "-preset", "ultrafast", "-c:a", "aac", "-shortest", str(a)], check=True)
    b = d / "b.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=360x640:r=24:d=15",
                    "-c:v", "libx264", "-preset", "ultrafast", str(b)], check=True)
    return a, b


def test_plan_cuts_pauses_and_fits_the_target():
    tr = fake_transcript(30)
    doc = autoedit.plan(tr, None, 30.0, [0.0, 15.0], {"pace": "fast", "target_seconds": 12, "hook": "auto"})
    keeps, t = [], 0.0
    for a, b in doc["cuts"]:
        if a > t:
            keeps.append((t, a))
        t = b
    if t < 30:
        keeps.append((t, 30.0))
    total = sum(b - a for a, b in keeps)
    assert 10 <= total <= 13.5
    assert any(a < 15 for a, _ in keeps) and any(a >= 15 for a, _ in keeps)    # both parts are in it
    assert doc["texts"][0]["text"].startswith("ESTO ES UNA FRASE")
    assert doc["sounds"] and doc["sounds"][0]["library_id"] == "builtin:sound/whoosh" and doc["sounds"][0]["t"] >= 15
    # calm pace keeps the pauses between sentences; no silence removal keeps all
    calm = autoedit.plan(tr, None, 30.0, [0.0], {"pace": "calm", "target_seconds": None})
    assert len(calm["cuts"]) < len(autoedit.plan(tr, None, 30.0, [0.0], {"pace": "fast", "target_seconds": None})["cuts"])
    raw = autoedit.plan(tr, None, 30.0, [0.0], {"remove_silences": False, "target_seconds": None, "hook": "none"})
    assert raw["cuts"] == [] and raw["texts"] == []


def test_auto_editor_end_to_end(client, parts, monkeypatch):
    monkeypatch.setattr(tasks, "transcribe", lambda a, d, on_progress=None, language=None: fake_transcript(d))
    monkeypatch.setattr(tasks, "analyze_video", lambda *a, **k: {"fps": 4, "size": [1920, 1080], "samples": [],
                                                                  "track_person": {}, "people": []})
    make_user("auto@x.com")
    login(client, "auto@x.com")
    a, b = parts
    files = [("files", ("charla.mp4", a.read_bytes(), "video/mp4")), ("files", ("vertical.mp4", b.read_bytes(), "video/mp4"))]
    render = {"style_id": "preset:gamer", "frame_id": "builtin:frame/gamer", "music_id": "builtin:music/gaming",
              "intro_sound_id": "builtin:sound/impacto"}
    import json
    r = client.post("/jobs/auto", files=files, data={"options": json.dumps({"pace": "fast", "target_seconds": 15}),
                                                       "render": json.dumps(render)})
    assert r.status_code == 201, r.text
    job = r.json()
    assert job["auto_edit"]["options"]["pace"] == "fast" and job["render"]["framing"] == "zoom"
    tasks.process_job.run(job["id"])
    job = client.get(f"/jobs/{job['id']}").json()
    assert job["status"] == "done", job
    assert len(job["auto_edit"]["starts"]) == 2 and job["auto_edit"]["starts"][1] > 19
    clips = client.get(f"/jobs/{job['id']}/clips").json()
    assert len(clips) == 1 and clips[0]["render_status"] == "ready"
    c = clips[0]
    assert c["title"].lower().startswith("esto es una frase")
    video = client.get(f"/clips/{c['id']}/video")
    assert video.status_code == 200
    out = tasks.Path("/tmp") / f"auto-{c['id']}.mp4"
    out.write_bytes(video.content)
    meta = probe(out)
    import os
    import shutil
    if os.environ.get("KEEP_AUTO"):
        shutil.copy(out, os.environ["KEEP_AUTO"])
    out.unlink()
    assert (meta["width"], meta["height"]) == (1080, 1920)
    assert 12 <= meta["duration"] <= 18                       # ~15 s target, pauses removed
    # the edit can be opened in the clip editor and saved back (builtin whoosh included)
    edit = client.get(f"/clips/{c['id']}/editor").json()["edit"]
    assert edit["sounds"][0]["library_id"] == "builtin:sound/whoosh"
    assert client.put(f"/clips/{c['id']}/edit", json=edit).status_code == 200


def test_auto_editor_rejects_bad_input(client):
    make_user("auto2@x.com")
    login(client, "auto2@x.com")
    r = client.post("/jobs/auto", files=[("files", ("notas.txt", b"hola", "text/plain"))])
    assert r.json()["detail"] == "unsupported_file_type"
    many = [("files", (f"v{i}.mp4", b"x", "video/mp4")) for i in range(11)]
    assert client.post("/jobs/auto", files=many).json()["detail"] == "auto_parts"
