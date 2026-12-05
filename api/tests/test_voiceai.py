"""Voz IA (ElevenLabs: voz limpia + narrador) and the emojis that pop up with
what's being said. ElevenLabs is never called: its two endpoints are faked."""
import json
import subprocess
from pathlib import Path

import numpy as np
import pytest

from app import voiceai
from app.db import SessionLocal
from app.media import emojis
from app.media.ffmpeg import probe
from app.media.render import _audio_filter
from app.models import Job, User, VoiceUsage
from app.worker import tasks
from tests.conftest import login, make_user


@pytest.fixture
def ready(monkeypatch):
    monkeypatch.setattr(voiceai, "configured", lambda: True)
    monkeypatch.setattr(voiceai, "voices", lambda: [{"id": "tony1", "name": "Tony", "description": "", "preview_url": ""}])


def _video(path: Path, seconds: int = 4, sound: bool = True) -> Path:
    cmd = ["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"testsrc2=s=320x240:r=15:d={seconds}"]
    if sound:
        cmd += ["-f", "lavfi", "-i", f"sine=frequency=300:sample_rate=44100:d={seconds}", "-c:a", "aac", "-shortest"]
    subprocess.run([*cmd, "-c:v", "libx264", "-preset", "ultrafast", str(path)], check=True)
    return path


def _post(client, options):
    return client.post("/jobs/auto", files=[("files", ("a.mp4", b"x" * 100, "video/mp4"))],
                       data={"options": json.dumps(options)})


def test_voice_ai_is_for_pro_and_unlimited_only(client, ready):
    make_user("free@example.com", plan="free")
    login(client, "free@example.com")
    st = client.get("/billing/voice-ai").json()
    assert st["included"] is False and st["voices"] == []
    assert _post(client, {"clean_voice": True}).json()["detail"] == "voice_ai_not_in_plan"
    assert _post(client, {"narrator": True}).status_code == 402
    plans = {p["id"]: p for p in client.get("/billing/plans").json()["plans"]}
    assert plans["pro"]["voice_ai"] is True and plans["free"]["voice_ai"] is False

    client.cookies.clear()
    make_user("pro@example.com")
    login(client, "pro@example.com")
    st = client.get("/billing/voice-ai").json()
    assert st["included"] and st["ready"] and st["left"] == voiceai.DEFAULT_MONTHLY_CREDITS
    assert st["voices"][0]["name"] == "Tony"
    r = _post(client, {"clean_voice": True, "narrator": True, "narrator_voice": "tony1"})
    assert r.status_code == 201, r.text
    assert r.json()["auto_edit"]["options"]["narrator_voice"] == "tony1"
    assert r.json()["render"]["emojis"] is True            # emojis are on by default in the auto editor
    assert _post(client, {"narrator": True, "narrator_voice": "../../x"}).status_code == 422


def test_monthly_credits_run_out(client, ready):
    u = make_user("pro@example.com")
    login(client, "pro@example.com")
    db = SessionLocal()
    voiceai.record(db, u.id, "clean", voiceai.DEFAULT_MONTHLY_CREDITS - 100, "test")
    db.commit()
    user = db.get(User, u.id)
    assert not voiceai.can_use(db, user, 1000) and voiceai.can_use(db, user, 100)
    db.close()
    assert _post(client, {"clean_voice": True}).json()["detail"] == "voice_ai_used_up"
    assert _post(client, {}).status_code == 201                    # without Voz IA it still works


def test_not_configured_says_so(client, monkeypatch):
    monkeypatch.setattr(voiceai, "configured", lambda: False)
    make_user("pro@example.com")
    login(client, "pro@example.com")
    assert client.get("/billing/voice-ai").json()["ready"] is False
    assert _post(client, {"narrator": True}).json()["detail"] == "voice_ai_off"


def test_owner_sets_credits_per_person(client, ready):
    from app.models import Role
    owner = make_user("owner@example.com", Role.owner, totp=True)
    login(client, owner.email, owner.totp_secret)
    s = client.get("/admin/settings").json()["voice_ai"]
    assert s == {"ready": True, "credits_per_user": voiceai.DEFAULT_MONTHLY_CREDITS, "used_month": 0}
    r = client.put("/admin/settings", json={"voice_ai_credits": 5000})
    assert r.status_code == 200 and r.json()["voice_ai"]["credits_per_user"] == 5000


def test_clean_voice_swaps_the_sound_and_counts_credits(tmp_path, ready, monkeypatch):
    u = make_user("pro@example.com")
    video = _video(tmp_path / "montage.mp4")
    calls = []

    def isolate(src, dest):
        calls.append(src)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=mono", "-t", "3",
                        str(dest)], check=True)                     # a bit shorter: padded back to full length
    monkeypatch.setattr(voiceai, "isolate", isolate)
    db = SessionLocal()
    job = Job(user_id=u.id, source="upload", original_filename="a.mp4", auto_edit={"options": {"clean_voice": True}})
    db.add(job)
    db.commit()
    tasks._clean_voice(db, job, video, tmp_path)
    assert calls and job.auto_edit["voice_clean"] == "done"
    assert abs(float(probe(video)["duration"]) - 4) < 0.3
    assert db.query(VoiceUsage).one().credits == voiceai.CLEAN_CREDITS_PER_MIN

    silent = _video(tmp_path / "mute.mp4", sound=False)
    tasks._clean_voice(db, job, silent, tmp_path)
    assert job.auto_edit["voice_clean"] == "no_audio" and len(calls) == 1
    monkeypatch.setattr(voiceai, "isolate", lambda *a: (_ for _ in ()).throw(voiceai.VoiceAIError("down")))
    tasks._clean_voice(db, job, video, tmp_path)                    # a failure keeps the original sound
    assert job.auto_edit["voice_clean"] == "failed" and video.exists()
    db.close()


def test_narrator_reads_the_hook_once(tmp_path, ready, monkeypatch):
    u = make_user("pro@example.com")
    said = []

    def speak(text, voice, dest):
        said.append((text, voice))
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=500:d=2", str(dest)],
                       check=True)
    monkeypatch.setattr(voiceai, "speak", speak)
    db = SessionLocal()
    job = Job(user_id=u.id, source="upload", original_filename="a.mp4",
              auto_edit={"options": {"narrator": True, "narrator_voice": "tony1"}})
    db.add(job)
    db.commit()

    def doc():
        return {"cuts": [[0.0, 1.0], [2.0, 3.5]], "sounds": [],
                "texts": [{"id": "hook", "start": 1.0, "end": 2.6, "text": "ASÍ EDITO"}]}
    d = doc()
    tasks._narrate(db, job, d, "ASÍ EDITO MIS VIDEOS…")
    assert said == [("Así edito mis videos!", "tony1")]
    (snd,) = d["sounds"]
    assert snd["voiceover"] and snd["t"] == 1.0 and abs(snd["duration"] - 2) < 0.1
    hook = d["texts"][0]
    assert hook["end"] >= tasks._source_time_after(d, 1.0, 2.0)     # stays on screen while it's said
    d2 = doc()
    tasks._narrate(db, job, d2, "ASÍ EDITO MIS VIDEOS…")            # «redo»: same text, no new recording
    assert len(said) == 1 and d2["sounds"][0]["storage_key"] == snd["storage_key"]
    assert db.query(VoiceUsage).count() == 1
    d3 = {"cuts": [], "sounds": [], "texts": []}
    job.auto_edit = {"options": {"narrator": False}}
    tasks._narrate(db, job, d3, "HOLA")
    assert d3["sounds"] == []
    db.close()


def test_source_time_skips_cuts():
    doc = {"cuts": [[1.0, 2.0], [3.0, 5.0]]}
    assert tasks._source_time_after(doc, 0.0, 0.5) == 0.5
    assert tasks._source_time_after(doc, 0.0, 1.5) == 2.5
    assert tasks._source_time_after(doc, 0.0, 2.5) == 5.5


def test_narrator_ducks_the_video_sound():
    f = _audio_filter(True, 0.2, 10, dips=[(1.0, 3.0)])
    assert "between(t,1.000,3.150)" in f and "0.14" in f
    assert "between" not in _audio_filter(True, 0.2, 10)


def test_emojis_follow_the_words():
    assert emojis.emoji_for("Dinero") == emojis.emoji_for("dinero") is not None
    assert emojis.emoji_for("fuego") is not None and emojis.emoji_for("hoy") is None
    words = [{"word": w, "start": t, "end": t + 0.3} for t, w in
             [(0.2, "gané"), (0.6, "dinero"), (3.0, "dinero"), (5.5, "fuego"), (9.0, "mesa")]]
    picked = emojis.pick(words)
    assert [t for t, _ in picked] == [0.2, 3.0, 5.5]      # 0.6 s is too close to the first one
    assert all(b - a >= emojis.MIN_GAP for (a, _), (b, _) in zip(picked, picked[1:]))
    root = Path(emojis.__file__).resolve().parents[1] / "assets" / "emoji"
    for word in ["dinero", "fuego", "amor", "gane", "jugar", "comida"]:
        e = emojis.emoji_for(word)
        if e:
            assert (root / emojis.file_name(e)).exists(), word


def test_emoji_track_draws_and_fades():
    e = emojis.emoji_for("fuego")
    track = emojis.EmojiTrack([(0.5, e)], (360, 640), 0.47)
    frame = np.zeros((640, 360, 3), np.uint8)
    track.draw(frame, 0.2)
    assert frame.sum() == 0
    track.draw(frame, 0.9)
    assert frame.sum() > 0
    late = np.zeros_like(frame)
    track.draw(late, 0.5 + emojis.SHOW + 0.1)
    assert late.sum() == 0


def test_app_only_uses_the_http_client_installed_in_production():
    """The servers install requirements.txt, where the HTTP client is `httpx2`; plain
    `httpx` only exists in the dev tools, so importing it in app code breaks the API."""
    import re
    root = Path(__file__).resolve().parents[1]
    bad = [str(p.relative_to(root)) for p in (root / "app").rglob("*.py")
           if re.search(r"^\s*(import httpx\b(?!2)|from httpx\b(?!2))", p.read_text(), re.M)]
    assert bad == []
    assert "httpx2" in (root / "requirements.txt").read_text()


def test_clipeo_voices_offered_first(monkeypatch):
    """The owner's own voices (cloned) come first; any other cloned voice is never offered."""
    from app import voiceai

    class R:
        def raise_for_status(self): pass
        def json(self):
            return {"voices": [
                {"voice_id": "t", "name": "Tony (Clipeo)", "category": "professional", "preview_url": "p"},
                {"voice_id": "x", "name": "Mi primo", "category": "cloned"},
                {"voice_id": "a", "name": "ANDREA MESA", "category": "cloned", "preview_url": "pa"},
                {"voice_id": "c1", "name": "CLIPEO 1", "category": "cloned"},
                {"voice_id": "c2", "name": "Clipeo 2", "category": "cloned"}]}

    class C:
        def __enter__(self): return self
        def __exit__(self, *a): pass
        def get(self, *a, **k): return R()

    monkeypatch.setattr(voiceai, "configured", lambda: True)
    monkeypatch.setattr(voiceai, "_client", lambda t=120: C())
    monkeypatch.setattr(voiceai, "_voices_cache", (0.0, []))
    vs = voiceai.voices()
    assert [v["id"] for v in vs] == ["c1", "c2", "a", "t"]
    assert [v["name"] for v in vs[:3]] == ["Clipeo 1", "Clipeo 2", "Andrea Mesa"]
    assert voiceai.default_voice() == "c1"
