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
    assert job["render"]["framing"] == "zoom"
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
    from app.builtin_assets import MUSIC
    assert gamer["template"] == "gamer"
    assert set(MUSIC[gamer["render"]["music_id"].split("/")[1]][1]) & {"gamer", "urbana", "epica"}
    assert gamer["options"]["pace"] == "fast" and gamer["reasons"]
    laughs = dict(quiet, laugh=[0.9 if 10 <= s < 16 or 25 <= s < 30 else 0.0 for s in range(n)])
    funny = autoedit.decide(_tr("y entonces le dije que no".split()), laughs, 40.0, [0.0, 20.0])
    assert funny["template"] == "divertido" and "risas" in " ".join(funny["reasons"])
    assert funny["options"]["whoosh"] is True and funny["options"]["moment_sfx"]["laugh"] == "boing"
    assert "divertida" in MUSIC[funny["render"]["music_id"].split("/")[1]][1] or "alegre" in MUSIC[funny["render"]["music_id"].split("/")[1]][1]
    # effects land on the laughs that stay in the edit, not too close together
    sfx = autoedit.moment_sounds(laughs, [[0.0, 40.0]], [20.0], {"laugh": "boing"})
    assert [s["t"] for s in sfx] == [10.0, 25.0] and sfx[0]["library_id"] == "builtin:sound/boing"
    sad = autoedit.decide(_tr("te extraño mucho desde que te fuiste estoy triste".split()), quiet, 40.0, [0.0])
    assert sad["template"] == "emotivo" and "triste" in MUSIC[sad["render"]["music_id"].split("/")[1]][1]
    party = autoedit.decide(_tr("vamos pa la fiesta a bailar dembow toda la noche".split()), quiet, 40.0, [0.0])
    assert party["template"] == "fiesta" and "latina" in MUSIC[party["render"]["music_id"].split("/")[1]][1]
    # «Otra música» skips the songs already tried
    again = autoedit.decide(_tr("vamos pa la fiesta a bailar dembow toda la noche".split()), quiet, 40.0, [0.0],
                            avoid_music=(party["render"]["music_id"],))
    assert again["render"]["music_id"] != party["render"]["music_id"]
    # the AI's reading wins when there is one
    ai = autoedit.decide(_tr("hola a todos".split()), quiet, 40.0, [0.0], hint={"template": "noticias", "reason": "es una noticia"})
    assert ai["template"] == "noticias" and ai["reasons"][0] == "es una noticia"
    love = autoedit.decide(_tr("te amo mi amor eres mi corazón".split()), quiet, 40.0, [0.0])
    assert love["template"] == "romantico" and love["render"]["style_id"] == "preset:flow"   # automatic look
    assert love["render"]["music_duck"] == "flow" and love["options"]["hook_style"] == "flow"
    picked = autoedit.decide(_tr("te amo".split()), quiet, 40.0, [0.0], hint={"force": "romantico"})
    assert picked["render"]["frame_id"] == "builtin:frame/corazones" and picked["render"]["style_id"] == "preset:elegante"
    # a music video without talk keeps its own music
    song = dict(quiet, loudness_db=[-12.0] * n, volume=[0.4] * n)
    mv = autoedit.decide({"segments": []}, song, 40.0, [0.0])
    assert mv["render"]["music_id"] is None and mv["options"]["remove_silences"] is False
    from app import builtin_assets
    for t in autoedit.TEMPLATES.values():                     # every template points at real files
        for kind, key in ((("frame", t[2]),) if t[2] else ()) + (("sound", t[3]), *(("sound", v) for v in t[4].values())):
            assert builtin_assets.parse(f"builtin:{kind}/{key}"), (kind, key)
        assert all(m in builtin_assets.MOODS for m in t[5])
    for kind in ("music", "sound", "frame"):
        for key in builtin_assets.BUILTIN[kind]:
            assert builtin_assets.path(kind, key).is_file(), (kind, key)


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
    # automatic look: «Flow» captions, clean picture, music that plays with the voice
    assert job["render"]["style_id"] == "preset:flow" and job["render"]["frame_id"] is None
    assert job["render"]["music_duck"] == "flow" and job["render"]["framing"] == "zoom"
    assert ch["music_options"] and job["render"]["music_id"] == ch["music_options"][0]["id"]
    clip = client.get(f"/jobs/{job['id']}/clips").json()[0]
    assert clip["render_status"] == "ready" and clip["render"]["music_id"] == job["render"]["music_id"]
    # «Probar otro estilo» and «Otra música» redo the edit without a new upload
    sent = []
    monkeypatch.setattr("app.worker.enqueue_auto_redo", lambda jid, o: sent.append(o))
    r = client.post(f"/jobs/{job['id']}/auto/redo", json={"template": "noticias", "frame_texts": {"label": "HOY"}})
    assert r.status_code == 200, r.text
    assert client.post(f"/jobs/{job['id']}/auto/redo", json={"template": "x"}).status_code == 409   # still rendering
    tasks.auto_redo.run(job["id"], sent[0])
    job2 = client.get(f"/jobs/{job['id']}").json()
    clip2 = client.get(f"/jobs/{job['id']}/clips").json()[0]
    assert job2["auto_edit"]["choices"]["template"] == "noticias" and job2["render"]["frame_texts"] == {"label": "HOY"}
    assert clip2["render_status"] == "ready" and clip2["version"] == clip["version"] + 1
    client.post(f"/jobs/{job['id']}/auto/redo", json={"other_music": True})
    tasks.auto_redo.run(job["id"], sent[1])
    assert client.get(f"/jobs/{job['id']}").json()["render"]["music_id"] != job2["render"]["music_id"]


def test_montage_fills_vertical(parts, tmp_path):
    a, b = parts
    starts = autoedit.montage([a, b], tmp_path / "m.mp4", tmp_path, ["-c:v", "libx264", "-preset", "ultrafast"])
    meta = probe(tmp_path / "m.mp4")
    assert (meta["width"], meta["height"]) == (1080, 1920) and len(starts) == 2
    land = autoedit.Part(a, 20, 640, 360, True)
    assert "crop=1080:1920:" in autoedit.fit_vertical(land, 0.3)          # follows the person
    assert "boxblur" in autoedit.fit_vertical(land, None)                  # no faces: whole, over a blurred copy
    assert "increase" in autoedit.fit_vertical(autoedit.Part(b, 15, 360, 640, False), None)


def test_broll_inserted_when_its_word_is_said(client, parts, monkeypatch):
    import json

    from app.models import Role
    a, b = parts
    owner = make_user("stock@x.com", Role.owner, totp=True)
    login(client, owner.email, owner.totp_secret)
    r = client.post("/library", data={"kind": "broll", "name": "Pesas", "shared": "true", "tags": "partida, gimnasio"},
                    files={"file": ("pesas.mp4", b.read_bytes(), "video/mp4")})
    assert r.status_code == 201, r.text
    bid = r.json()["id"]
    assert client.post("/library", data={"kind": "broll", "shared": "true", "tags": " "},
                       files={"file": ("x.mp4", b.read_bytes(), "video/mp4")}).json()["detail"] == "broll_needs_words"
    # the picker: never over the hook, only on kept speech, once per clip
    tr = _tr("gg esa partida la gané con un headshot".split(), 40)
    picks = autoedit.pick_brolls(tr, [[0.0, 40.0]], [{"id": bid, "tags": ["partida"]}], hook_end=3.0)
    assert len(picks) == 1 and picks[0]["t"] >= 3.0 and picks[0]["library_id"] == bid
    client.cookies.clear()
    make_user("user5@x.com")
    login(client, "user5@x.com")
    assert client.post("/library", data={"kind": "broll", "tags": "x"},
                       files={"file": ("x.mp4", b.read_bytes(), "video/mp4")}).status_code == 403
    monkeypatch.setattr(tasks, "transcribe", lambda a_, d, on_progress=None, language=None:
                        _tr("gg esa partida la gané con un headshot".split(), d))
    monkeypatch.setattr(tasks, "analyze_video", lambda *a_, **k: {"fps": 4, "size": [1080, 1920], "samples": [],
                                                                   "track_person": {}, "people": []})
    job = client.post("/jobs/auto", files=[("files", ("a.mp4", a.read_bytes(), "video/mp4"))],
                      data={"options": json.dumps({"auto": True})}).json()
    tasks.process_job.run(job["id"])
    assert client.get(f"/jobs/{job['id']}").json()["status"] == "done"
    clip = client.get(f"/jobs/{job['id']}/clips").json()[0]
    edit = client.get(f"/clips/{clip['id']}/editor").json()["edit"]
    assert edit["brolls"] and edit["brolls"][0]["library_id"] == bid and clip["render_status"] == "ready"


def test_failure_reason_reaches_the_panel(client, parts, monkeypatch):
    """A project that crashes shows the customer a friendly message, and the owner sees the
    real reason (without keys) in the Panel's activity."""
    import json

    from app.models import Role

    def boom(*a, **k):
        raise RuntimeError("disk exploded api_key=sk-abcdefghijklmnop123")
    monkeypatch.setattr("app.media.autoedit.montage", boom)
    boss = make_user("boss-fail@x.com", role=Role.owner, totp=True)
    login(client, "boss-fail@x.com", boss.totp_secret)
    a, _ = parts
    job = client.post("/jobs/auto", files=[("files", ("a.mp4", a.read_bytes(), "video/mp4"))],
                      data={"options": json.dumps({"auto": True, "emojis": True})}).json()
    tasks.process_job.run(job["id"])
    assert client.get(f"/jobs/{job['id']}").json()["error"] == "processing_failed"
    row = next(x for x in client.get("/admin/activity").json() if x["action"] == "job_failed")
    assert row["detail"]["job"] == job["id"] and row["detail"]["kind"] == "auto" and row["detail"]["stage"] == "joining"
    assert "disk exploded" in row["detail"]["error"] and "sk-abc" not in row["detail"]["error"]


def test_montage_in_the_chosen_format(parts, tmp_path):
    a, b = parts
    for fmt, size in (("16:9", (1920, 1080)), ("1:1", (1080, 1080)), ("4:5", (1080, 1350))):
        autoedit.montage([a, b], tmp_path / "m.mp4", tmp_path, ["-c:v", "libx264", "-preset", "ultrafast"], fmt)
        meta = probe(tmp_path / "m.mp4")
        assert (meta["width"], meta["height"]) == size, fmt
    land, vert = autoedit.Part(a, 20, 640, 360, True), autoedit.Part(b, 15, 360, 640, False)
    assert "increase" in autoedit.fit_frame(land, None, 1920, 1080)          # same shape: fills the screen
    assert "scale=-2:1080" in autoedit.fit_frame(vert, None, 1920, 1080)     # vertical in 16:9: whole, blurred sides
    assert "crop=1080:1080:" in autoedit.fit_frame(land, 0.3, 1080, 1080)    # wide in a square: follows the person


def test_auto_editor_horizontal_end_to_end(client, parts, monkeypatch):
    import json
    monkeypatch.setattr(tasks, "transcribe", lambda a, d, on_progress=None, language=None:
                        _tr("hoy les cuento cómo gané la partida".split(), d))
    monkeypatch.setattr(tasks, "analyze_video", lambda *a, **k: {"fps": 4, "size": [1920, 1080], "samples": [],
                                                                  "track_person": {}, "people": []})
    make_user("auto-169@x.com")
    login(client, "auto-169@x.com")
    a, b = parts
    files = [("files", ("a.mp4", a.read_bytes(), "video/mp4")), ("files", ("b.mp4", b.read_bytes(), "video/mp4"))]
    r = client.post("/jobs/auto", files=files, data={"options": json.dumps({"auto": True}),
                                                       "render": json.dumps({"format": "16:9"})})
    assert r.status_code == 201, r.text
    tasks.process_job.run(r.json()["id"])
    job = client.get(f"/jobs/{r.json()['id']}").json()
    assert job["status"] == "done" and job["render"]["format"] == "16:9", job
    c = client.get(f"/jobs/{job['id']}/clips").json()[0]
    out = tasks.Path("/tmp") / f"auto169-{c['id']}.mp4"
    out.write_bytes(client.get(f"/clips/{c['id']}/video").content)
    meta = probe(out)
    out.unlink()
    assert (meta["width"], meta["height"]) == (1920, 1080)
