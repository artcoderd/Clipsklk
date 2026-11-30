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


def _tr(text_words, seconds=40.0):
    segs, t = [], 0.0
    while t < seconds - 4:
        words = [{"start": t + i * 0.4, "end": t + i * 0.4 + 0.3, "word": w} for i, w in enumerate(text_words)]
        segs.append({"start": t, "end": words[-1]["end"], "text": " ".join(text_words), "words": words})
        t += 4.0
    return {"language": "es", "segments": segs}


def test_automatic_mode_reads_the_video():
    n = 40
    quiet = {"volume": [0.1] * n, "laugh": [0.0] * n, "scream": [0.0] * n, "loudness_db": [-25.0] * n, "silence": [False] * n}
    gamer = autoedit.decide(_tr("gg esa partida la gané con un headshot".split()), quiet, 40.0, [0.0])
    assert gamer["template"] == "gamer" and gamer["render"]["music_id"] == "builtin:music/gaming"
    assert gamer["options"]["pace"] == "fast" and gamer["reasons"]
    laughs = dict(quiet, laugh=[0.9 if 10 <= s < 16 or 25 <= s < 30 else 0.0 for s in range(n)])
    funny = autoedit.decide(_tr("y entonces le dije que no".split()), laughs, 40.0, [0.0, 20.0])
    assert funny["template"] == "divertido" and "risas" in " ".join(funny["reasons"])
    assert funny["options"]["whoosh"] is True and funny["options"]["moment_sfx"]["laugh"] == "boing"
    # effects land on the laughs that stay in the edit, not too close together
    sfx = autoedit.moment_sounds(laughs, [[0.0, 40.0]], [20.0], {"laugh": "boing"})
    assert [s["t"] for s in sfx] == [10.0, 25.0] and sfx[0]["library_id"] == "builtin:sound/boing"
    love = autoedit.decide(_tr("te amo mi amor eres mi corazón".split()), quiet, 40.0, [0.0])
    assert love["template"] == "romantico" and love["render"]["frame_id"] == "builtin:frame/corazones"
    # a music video without talk keeps its own music
    song = dict(quiet, loudness_db=[-12.0] * n, volume=[0.4] * n)
    mv = autoedit.decide({"segments": []}, song, 40.0, [0.0])
    assert mv["render"]["music_id"] is None and mv["options"]["remove_silences"] is False
    for t in autoedit.TEMPLATES.values():                     # every template points at real files
        from app import builtin_assets
        for kind, key in (("frame", t[2]), ("music", t[3]), ("sound", t[4]), *(("sound", v) for v in t[5].values())):
            assert builtin_assets.parse(f"builtin:{kind}/{key}"), (kind, key)


def test_auto_editor_automatic_mode_end_to_end(client, parts, monkeypatch):
    import json
    monkeypatch.setattr(tasks, "transcribe", lambda a, d, on_progress=None, language=None:
                        _tr("gg esa partida la gané con un headshot".split(), d))
    monkeypatch.setattr(tasks, "analyze_video", lambda *a, **k: {"fps": 4, "size": [1920, 1080], "samples": [],
                                                                  "track_person": {}, "people": []})
    make_user("auto3@x.com")
    login(client, "auto3@x.com")
    a, b = parts
    files = [("files", ("a.mp4", a.read_bytes(), "video/mp4")), ("files", ("b.mp4", b.read_bytes(), "video/mp4"))]
    job = client.post("/jobs/auto", files=files, data={"options": json.dumps({"auto": True})}).json()
    tasks.process_job.run(job["id"])
    job = client.get(f"/jobs/{job['id']}").json()
    assert job["status"] == "done", job
    ch = job["auto_edit"]["choices"]
    assert ch["template"] == "gamer" and ch["reasons"] and "speech" in ch["stats"]
    assert job["render"]["frame_id"] == "builtin:frame/gamer" and job["render"]["framing"] == "zoom"
    clip = client.get(f"/jobs/{job['id']}/clips").json()[0]
    assert clip["render_status"] == "ready" and clip["render"]["music_id"] == "builtin:music/gaming"
