"""Clip deletion, Telegram guided setup + automatic sending, contact settings,
frames and start sound, and the new subtitle styles."""
import io
import time
from pathlib import Path

import cv2
import numpy as np
import pytest

from app.db import SessionLocal
from app.media.subtitles import ANIMATIONS, FONTS, PRESETS, build_ass
from app.models import Clip, Publication, Role, SocialAccount
from app.worker import tasks
from tests.conftest import login, make_user
from tests.test_editor_api import png, wav
from tests.test_social import TG_TOKEN, clip, fake, video  # noqa: F401  (fixtures)


def test_delete_clips(client, clip):  # noqa: F811
    c, _ = clip
    job_id = c["job_id"]
    # Someone else can't delete it
    client.cookies.clear()
    make_user("other@x.com")
    login(client, "other@x.com")
    assert client.delete(f"/clips/{c['id']}").status_code == 404
    assert client.post("/clips/delete", json={"ids": [c["id"]]}).json()["deleted"] == 0
    client.cookies.clear()
    login(client, "u@x.com")
    assert client.delete(f"/clips/{c['id']}").status_code == 204
    assert client.get(f"/clips/{c['id']}").status_code == 404
    assert client.get(f"/jobs/{job_id}/clips").json() == []


def test_bulk_delete_skips_rendering(client, clip):  # noqa: F811
    c, _ = clip
    db = SessionLocal()
    row = db.get(Clip, __import__("uuid").UUID(c["id"]))
    row.render_status = "rendering"
    db.commit()
    db.close()
    r = client.post("/clips/delete", json={"ids": [c["id"]]}).json()
    assert r == {"deleted": 0, "busy": 1}


def test_telegram_guided_setup_and_auto_send(client, clip, fake):  # noqa: F811
    c, queued = clip
    assert client.post("/social/telegram/bot", json={"bot_token": "not-a-bot-token"}).json()["detail"] == "telegram_bad_token"
    r = client.post("/social/telegram/bot", json={"bot_token": TG_TOKEN}).json()
    assert r["username"] == "clipeo_bot" and r["link"].startswith("https://t.me/clipeo_bot?start=")
    code = r["link"].split("start=")[1]
    assert client.post("/social/telegram/bot/check").json() == {"connected": False}   # not pressed yet
    fake.tg_updates = [{"update_id": 1, "message": {"date": int(time.time()), "text": f"/start {code}",
                                                    "chat": {"id": 555, "type": "private", "first_name": "Ana"}}}]
    r = client.post("/social/telegram/bot/check").json()
    assert r["connected"] is True and r["account"]["meta"] == {"auto": True, "lives": True, "videos": True,
                                                               "delete_after": False, "bot": "clipeo_bot"}
    assert fake.find("/sendMessage")      # welcome message
    acc_id = r["account"]["id"]
    # A new clip goes out by itself
    tasks.rerender_clip.run(c["id"])      # version 2: re-renders don't resend
    db = SessionLocal()
    assert db.query(Publication).count() == 0
    db.close()
    job = client.post("/jobs", json={"url": "https://youtu.be/pub2", "clip_count": 1, "clip_duration": 20}).json()
    tasks.process_job.run(job["id"])
    db = SessionLocal()
    pubs = db.query(Publication).all()
    assert len(pubs) == 1 and pubs[0].status == "publishing" and str(pubs[0].account_id) == acc_id
    db.close()
    # "Solo cuando yo lo pida"
    assert client.patch(f"/social/accounts/{acc_id}/telegram", json={"auto": False}).json()["meta"]["auto"] is False
    job = client.post("/jobs", json={"url": "https://youtu.be/pub3", "clip_count": 1, "clip_duration": 20}).json()
    tasks.process_job.run(job["id"])
    db = SessionLocal()
    assert db.query(Publication).count() == 1
    acc = db.get(SocialAccount, __import__("uuid").UUID(acc_id))
    assert acc.meta["chat_id"] == "-100123" or acc.meta["chat_id"]      # ids stay server-side
    db.close()
    assert "chat_id" not in client.get("/social/accounts").json()[0]["meta"]


def test_contact_settings_and_site_info(client, monkeypatch):
    from app.config import get_settings
    monkeypatch.setattr(get_settings(), "whatsapp_number", "+1 862-318-3144")
    owner = make_user("owner@x.com", Role.owner, totp=True)
    login(client, owner.email, owner.totp_secret)
    bad = client.put("/admin/settings", json={"contact": {"instagram": "javascript:alert(1)"}})
    assert bad.json()["detail"] == "bad_link"
    r = client.put("/admin/settings", json={"contact": {"instagram": "https://instagram.com/clipeo",
                                                         "email": "hola@clipeo.us", "nope": "x"}})
    assert r.json()["contact"]["instagram"] == "https://instagram.com/clipeo"
    client.cookies.clear()
    info = client.get("/site/info").json()
    assert info["whatsapp"] == "18623183144" and info["email"] == "hola@clipeo.us" and info["tiktok"] == ""
    assert "nope" not in info


def test_frame_and_intro_sound_in_render(client, monkeypatch, video, tmp_path):  # noqa: F811
    from tests.media_fixtures import fake_transcript
    import shutil

    def fake_download(url, dest, on_progress=None, max_bytes=None):
        dest.mkdir(parents=True, exist_ok=True)
        shutil.copy(video, dest / "source.mp4")
        return dest / "source.mp4", {"title": "Charla", "duration": 60}

    monkeypatch.setattr(tasks, "download", fake_download)
    monkeypatch.setattr(tasks, "transcribe", lambda a, d, on_progress=None, language=None: fake_transcript(d))
    monkeypatch.setattr(tasks, "analyze_video", lambda *a, **k: {"fps": 4, "size": [640, 360], "samples": [],
                                                                  "track_person": {}, "people": []})
    make_user("f@x.com")
    login(client, "f@x.com")
    frame = np.zeros((1920, 1080, 4), np.uint8)
    frame[:60, :, :3] = (0, 0, 255)       # red bar on top (BGR)
    frame[:60, :, 3] = 255
    fr = client.post("/library", data={"kind": "frame"},
                     files={"file": ("frame.png", io.BytesIO(cv2.imencode(".png", frame)[1].tobytes()), "image/png")}).json()
    snd = client.post("/library", data={"kind": "sound"}, files={"file": ("w.wav", io.BytesIO(wav(880)), "audio/wav")}).json()
    # A frame must be an image of kind "frame"
    bad = client.post("/jobs", json={"url": "https://youtu.be/f1", "clip_count": 1, "clip_duration": 20,
                                     "render": {"frame_id": snd["id"]}})
    assert bad.json()["detail"] == "invalid_frame"
    job = client.post("/jobs", json={"url": "https://youtu.be/f1", "clip_count": 1, "clip_duration": 20,
                                     "render": {"frame_id": fr["id"], "intro_sound_id": snd["id"],
                                                "subtitles": False}}).json()
    tasks.process_job.run(job["id"])
    c = client.get(f"/jobs/{job['id']}/clips").json()[0]
    data = client.get(f"/clips/{c['id']}/video").content
    p = tmp_path / "out.mp4"
    p.write_bytes(data)
    img = cv2.VideoCapture(str(p)).read()[1]
    top = img[5:25, 100:900].reshape(-1, 3).mean(axis=0)
    assert top[2] > 180 and top[0] < 80, top          # the frame's red bar is burned in


@pytest.mark.parametrize("name", list(PRESETS))
def test_presets_build(tmp_path, name):
    st = PRESETS[name]
    assert st["font"] in FONTS and st["animation"] in ANIMATIONS
    words = [{"start": i * 0.3, "end": i * 0.3 + 0.3, "word": w} for i, w in enumerate("uno dos tres cuatro".split())]
    out = build_ass(words, st, (1080, 1920), "9:16", tmp_path / "s.ass").read_text()
    assert out.count("Dialogue:") >= 1 and FONTS[st["font"]] in out


def test_fonts_bundled():
    from app.media.render import FONTS_DIR
    for f in ("Anton-Regular.ttf", "Bangers-Regular.ttf", "Poppins-Black.ttf", "LuckiestGuy-Regular.ttf"):
        assert (FONTS_DIR / f).exists()


@pytest.mark.parametrize("framing", ["fixed", "smooth", "dynamic", "zoom", "snap", "tight", "push", "pull", "handheld"])
def test_camera_modes(framing):
    from app.media.render import Face, crop_rect, plan_follow
    samples, who = [], []
    for i in range(40):                       # two people taking turns every 2 s
        t = i * 0.25
        p = 0 if (t // 2) % 2 == 0 else 1
        samples.append((t, [Face(0, 0.3, 0.4, 0.1, 0.15, 1.0), Face(1, 0.7, 0.45, 0.1, 0.15, 1.0)]))
        who.append(p)
    path = plan_follow(samples, who, 0.0, 10.0, 30.0, framing)
    assert len(path.cx) == 300 and np.all(np.isfinite(path.cx)) and np.all(path.zoom >= 1.0)
    for k in (0, 150, 299):
        x, y, w, h = crop_rect(1920, 1080, 9 / 16, path.cx[k], path.cy[k], path.zoom[k])
        assert 0 <= x and 0 <= y and x + w <= 1920 and y + h <= 1080
    if framing == "tight":
        assert path.zoom.min() > 1.3
    if framing == "pull":
        assert path.zoom[0] > path.zoom[-1]
    if framing == "snap":                     # holds still within a turn
        assert path.cx[10] == path.cx[40]


def test_delete_project_frees_files(client, monkeypatch, video):  # noqa: F811
    import shutil
    from app.models import Job, MediaAsset
    from app.storage import get_storage
    from tests.media_fixtures import fake_transcript

    def fake_download(url, dest, on_progress=None, max_bytes=None):
        dest.mkdir(parents=True, exist_ok=True)
        shutil.copy(video, dest / "source.mp4")
        return dest / "source.mp4", {"title": "Charla", "duration": 60}

    monkeypatch.setattr(tasks, "download", fake_download)
    monkeypatch.setattr(tasks, "transcribe", lambda a, d, on_progress=None, language=None: fake_transcript(d))
    monkeypatch.setattr(tasks, "analyze_video", lambda *a, **k: {"fps": 4, "size": [640, 360], "samples": [],
                                                                  "track_person": {}, "people": []})
    make_user("d@x.com")
    login(client, "d@x.com")
    a = client.post("/jobs", json={"url": "https://youtu.be/same", "clip_count": 1, "clip_duration": 20}).json()
    tasks.process_job.run(a["id"])
    b = client.post("/jobs", json={"url": "https://youtu.be/same", "clip_count": 1, "clip_duration": 20}).json()
    tasks.process_job.run(b["id"])
    db = SessionLocal()
    asset = db.get(MediaAsset, db.get(Job, __import__("uuid").UUID(a["id"])).asset_id)
    src = get_storage().local_path(asset.storage_key)
    db.close()
    assert src.exists()
    # Busy projects can't be deleted
    db = SessionLocal()
    db.get(Job, __import__("uuid").UUID(b["id"])).status = __import__("app.models", fromlist=["JobStatus"]).JobStatus.running
    db.commit()
    db.close()
    assert client.delete(f"/jobs/{b['id']}").json()["detail"] == "job_busy"
    db = SessionLocal()
    db.get(Job, __import__("uuid").UUID(b["id"])).status = __import__("app.models", fromlist=["JobStatus"]).JobStatus.done
    db.commit()
    db.close()
    assert client.delete(f"/jobs/{a['id']}").status_code == 204
    assert src.exists()                        # still used by the other project
    assert client.get(f"/jobs/{a['id']}").status_code == 404
    assert client.delete(f"/jobs/{b['id']}").status_code == 204
    assert not src.exists()                    # last project gone: the source video is deleted too
    assert client.get("/jobs").json() == []


def test_delete_live_project(client):
    from app.models import Job, LiveSession
    make_user("l@x.com")
    login(client, "l@x.com")
    live = client.post("/lives", json={"url": "https://www.twitch.tv/someone"}).json()
    assert client.delete(f"/lives/{live['id']}").json()["detail"] == "live_active"
    db = SessionLocal()
    row = db.get(LiveSession, __import__("uuid").UUID(live["id"]))
    row.status = "ended"
    db.commit()
    db.close()
    assert client.delete(f"/lives/{live['id']}").status_code == 204
    db = SessionLocal()
    assert db.query(LiveSession).count() == 0 and db.query(Job).count() == 0
    db.close()


def test_telegram_delete_after_sending(client, clip, fake):  # noqa: F811
    c, queued = clip
    code = client.post("/social/telegram/bot", json={"bot_token": TG_TOKEN}).json()["link"].split("start=")[1]
    fake.tg_updates = [{"update_id": 1, "message": {"date": int(time.time()), "text": f"/start {code}",
                                                    "chat": {"id": 555, "type": "private"}}}]
    acc = client.post("/social/telegram/bot/check").json()["account"]
    r = client.patch(f"/social/accounts/{acc['id']}/telegram", json={"delete_after": True}).json()
    assert r["meta"]["delete_after"] is True
    job = client.post("/jobs", json={"url": "https://youtu.be/del1", "clip_count": 1, "clip_duration": 20}).json()
    tasks.process_job.run(job["id"])
    assert len(client.get(f"/jobs/{job['id']}/clips").json()) == 1
    db = SessionLocal()
    pub = db.query(Publication).one()
    db.close()
    tasks.publish_post.run(str(pub.id))          # Telegram confirms -> the clip is removed
    assert client.get(f"/jobs/{job['id']}/clips").json() == []


def test_live_hls_playlist_and_segments(client):
    import json as _json
    from app.config import get_settings
    from app.models import LiveSession
    make_user("h@x.com")
    login(client, "h@x.com")
    live = client.post("/lives", json={"url": "https://www.twitch.tv/someone"}).json()
    assert client.get(f"/lives/{live['id']}/stream.m3u8").status_code == 404     # nothing recorded yet
    rec = Path(get_settings().live_dir) / live["id"] / "rec"
    rec.mkdir(parents=True, exist_ok=True)
    (rec / "s0_000000.ts").write_bytes(b"\x47" * 188 * 4)
    (rec / "s0_000001.ts").write_bytes(b"\x47" * 188 * 4)
    (rec / "manifest.json").write_text(_json.dumps([
        {"index": 0, "file": "s0_000000.ts", "duration": 10.0, "start": 0.0, "wall_start": 1.0},
        {"index": 1, "file": "s0_000001.ts", "duration": 9.6, "start": 10.0, "wall_start": 11.0}]))
    pl = client.get(f"/lives/{live['id']}/stream.m3u8").text
    assert "#EXT-X-PLAYLIST-TYPE:EVENT" in pl and "segment/1.ts" in pl and "#EXT-X-DISCONTINUITY" in pl
    assert "#EXT-X-ENDLIST" not in pl                               # still recording
    r = client.get(f"/lives/{live['id']}/segment/1.ts")
    assert r.status_code == 200 and r.headers["content-type"] == "video/mp2t"
    assert client.get(f"/lives/{live['id']}/segment/7.ts").status_code == 404
    db = SessionLocal()
    db.get(LiveSession, __import__("uuid").UUID(live["id"])).status = "ended"
    db.commit()
    db.close()
    assert "#EXT-X-ENDLIST" in client.get(f"/lives/{live['id']}/stream.m3u8").text
    # Someone else can't watch it
    client.cookies.clear()
    make_user("o@x.com")
    login(client, "o@x.com")
    assert client.get(f"/lives/{live['id']}/stream.m3u8").status_code == 404


def test_detector_best_moments_avoid_existing():
    from app.live.detector import AutoClipper, LiveDetector
    det = LiveDetector(lambda s: (0, 0, False), AutoClipper(clip_seconds=10))
    rng = np.random.default_rng(0)
    sr = 16000
    audio = []
    for sec in range(120):                       # quiet talk with two loud bursts
        amp = 0.6 if sec in (30, 31, 32, 80, 81) else 0.03
        audio.append(rng.normal(0, amp, sr).astype(np.float32))
    det.feed(np.concatenate(audio))
    got = det.best(3, 10, avoid=[(75.0, 90.0)])
    assert len(got) == 3
    assert any(a <= 31 <= b for a, b, _, _ in got)          # the first burst is picked
    assert not any(a < 90 and b > 75 for a, b, _, _ in got)  # the clipped part is avoided
    spans = sorted((a, b) for a, b, _, _ in got)
    assert all(a2 >= b1 for (a1, b1), (a2, b2) in zip(spans, spans[1:]))


def test_resume_lost_lives(client, monkeypatch):
    from datetime import datetime, timedelta, timezone
    from app.models import LiveSession
    started = []
    monkeypatch.setattr(tasks.run_live, "delay", lambda sid: started.append(sid))
    make_user("r@x.com")
    login(client, "r@x.com")
    a = client.post("/lives", json={"url": "https://www.twitch.tv/uno"}).json()
    db = SessionLocal()
    row = db.get(LiveSession, __import__("uuid").UUID(a["id"]))
    row.status, row.heartbeat_at = "recording", datetime.now(timezone.utc) - timedelta(minutes=3)
    db.commit()
    db.close()
    assert tasks.resume_lost_lives() == [a["id"]] and started == [a["id"]]
    assert client.get(f"/lives/{a['id']}").json()["status"] == "reconnecting"
    # A live whose controller is still beating is left alone
    db = SessionLocal()
    db.get(LiveSession, __import__("uuid").UUID(a["id"])).heartbeat_at = datetime.now(timezone.utc)
    db.commit()
    db.close()
    assert tasks.resume_lost_lives() == []


def test_spain_entry_ip_and_invitation_link(client, monkeypatch):
    from starlette.requests import Request
    from app.activity import client_ip
    from app.config import get_settings
    s = get_settings()
    monkeypatch.setattr(s, "edge_secret", "sekret")
    monkeypatch.setattr(s, "web_url_es", "https://es.clipeo.us")

    def req(headers):
        return Request({"type": "http", "headers": [(k.lower().encode(), v.encode()) for k, v in headers.items()],
                        "client": ("9.9.9.9", 1)})
    assert client_ip(req({"x-real-client-ip": "1.2.3.4", "x-edge-secret": "sekret", "cf-connecting-ip": "5.5.5.5"})) == "1.2.3.4"
    assert client_ip(req({"x-real-client-ip": "1.2.3.4", "x-edge-secret": "nope", "cf-connecting-ip": "5.5.5.5"})) == "5.5.5.5"
    owner = make_user("owner@x.com", Role.owner, totp=True)
    login(client, owner.email, owner.totp_secret)
    es = client.post("/admin/invitations", json={"email": "es@x.com", "region": "es", "send_email": False}).json()
    assert es["link"].startswith("https://es.clipeo.us/register?token=")
    main = client.post("/admin/invitations", json={"email": "mx@x.com", "send_email": False}).json()
    assert not main["link"].startswith("https://es.")
    assert client.get("/admin/settings").json()["web_url_es"] == "https://es.clipeo.us"


def test_several_lives_at_once(client):
    make_user("multi@x.com")
    login(client, "multi@x.com")
    urls = [f"https://www.twitch.tv/canal{i}" for i in range(5)]
    for u in urls[:3]:                                  # default: 3 at the same time
        assert client.post("/lives", json={"url": u}).status_code == 201
    assert client.post("/lives", json={"url": urls[3]}).json()["detail"] == "too_many_lives"
    # The owner raises the limit from the panel
    client.cookies.clear()
    owner = make_user("boss@x.com", Role.owner, totp=True)
    login(client, owner.email, owner.totp_secret)
    assert client.get("/admin/settings").json()["max_lives"] == 3
    assert client.put("/admin/settings", json={"max_lives": 99}).json()["max_lives"] == 10   # capped by worker slots
    assert client.put("/admin/settings", json={"max_lives": 5}).json()["max_lives"] == 5
    client.cookies.clear()
    login(client, "multi@x.com")
    assert client.post("/lives", json={"url": urls[3]}).status_code == 201
    assert client.post("/lives", json={"url": urls[4]}).status_code == 201
    assert len(client.get("/lives").json()) == 5
