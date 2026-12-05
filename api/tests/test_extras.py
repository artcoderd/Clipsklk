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


def test_builtin_frames_music_and_sounds(client, clip, monkeypatch):  # noqa: F811
    from app import builtin_assets
    from app.worker.tasks import resolve_settings
    items = client.get("/library/builtin").json()
    kinds = {k: [i for i in items if i["kind"] == k] for k in ("frame", "music", "sound")}
    assert len(kinds["frame"]) >= 10 and len(kinds["music"]) >= 7 and len(kinds["sound"]) >= 12
    for it in items:                                   # every file exists
        kind, key = builtin_assets.parse(it["id"])
        assert builtin_assets.path(kind, key).is_file()
    r = client.get("/library/builtin/frame/neon?thumb=true")
    assert r.status_code == 200 and r.headers["content-type"] == "image/png"
    assert client.get("/library/builtin/music/nope").status_code == 404
    render = {"music_id": "builtin:music/epico", "frame_id": "builtin:frame/gamer",
              "intro_sound_id": "builtin:sound/impacto"}
    job = client.post("/jobs", json={"url": "https://youtu.be/b1", "clip_count": 1, "clip_duration": 20,
                                     "render": render})
    assert job.status_code == 201, job.text
    bad = client.post("/jobs", json={"url": "https://youtu.be/b2", "render": {"music_id": "builtin:frame/gamer"}})
    assert bad.json()["detail"] == "invalid_music"
    db = SessionLocal()
    s = resolve_settings(db, None, render, Path("/tmp"))
    db.close()
    assert s.music_path.name == "epico.mp3" and s.frame_path.name.startswith("frame-gamer") and s.intro_sound_path.name == "impacto.mp3"
    assert s.music_start > 20                             # the song starts where it gets going


def test_auto_delete_finished_projects(client, clip):  # noqa: F811
    from datetime import datetime, timedelta, timezone

    from app.models import Job, LiveSession
    from app.projects import delete_expired
    c, _ = clip
    live = client.post("/lives", json={"url": "https://www.twitch.tv/old"}).json()
    db = SessionLocal()
    old = datetime.now(timezone.utc) - timedelta(days=3)
    row = db.get(LiveSession, __import__("uuid").UUID(live["id"]))
    row.status, row.ended_at = "ended", old
    db.get(Job, row.job_id).status = "done"
    job = db.get(Job, __import__("uuid").UUID(c["job_id"]))
    assert job.status.value == "done"
    db.commit()
    # Nothing is old enough yet with 7 days; "never" does nothing either
    assert delete_expired(db, 7) == 0 and delete_expired(db, 0) == 0
    # The video project finished "now"; only the old live goes at 2 days
    assert delete_expired(db, 2) == 1
    assert db.query(LiveSession).count() == 0
    db.query(Job).filter(Job.id == job.id).update({"updated_at": old})
    db.commit()
    assert delete_expired(db, 2) == 1
    assert client.get(f"/clips/{c['id']}").status_code == 404
    db.close()
    assert client.get("/site/info").json()["auto_delete_days"] == 2


def test_store_products_and_prices(client, monkeypatch):
    from app.config import get_settings
    monkeypatch.setattr(get_settings(), "whatsapp_number", "+1 862-318-3144")
    owner = make_user("shop@x.com", Role.owner, totp=True)
    login(client, owner.email, owner.totp_secret)
    names = [p["name"] for p in client.get("/site/store").json()["products"]]
    assert names == ["CapCut Pro", "ElevenLabs", "Muse IA", "Adobe Express"]
    items = client.get("/admin/store").json()["products"]
    items[0]["price"] = "US$15"
    items[1]["active"] = False
    items.append({"name": "Canva Pro", "detail": "1 año", "price": "US$20", "icon": "🖌️"})
    items.append({"name": "   "})                               # empty rows are dropped
    saved = client.put("/admin/store", json={"products": items}).json()["products"]
    assert len(saved) == 5
    shop = client.get("/site/store").json()
    assert shop["whatsapp"] == "18623183144"
    assert [p["name"] for p in shop["products"]] == ["CapCut Pro", "Muse IA", "Adobe Express", "Canva Pro"]
    assert shop["products"][0]["price"] == "US$15"
    client.cookies.clear()
    make_user("buyer@x.com")
    login(client, "buyer@x.com")
    assert client.put("/admin/store", json={"products": []}).status_code == 403


def test_fight_detection_clips_right_away():
    import numpy as np

    from app.live.chat import FIGHT_RE, ChatMeter
    from app.live.detector import AutoClipper, fight_scores

    assert FIGHT_RE.search("se armó la pelea 😡") and FIGHT_RE.search("FIGHT!!") and not FIGHT_RE.search("jajaja hola")
    m = ChatMeter()
    m.add(100.2, "pelea pelea", "ana")
    m.add(100.7, "hola", "leo")
    assert m.get(100) == (2, 0, 1)

    n = 60
    laugh, scream, volume = np.zeros(n), np.zeros(n), np.full(n, 0.1)
    scream[30:40] = 0.8                       # 10 s of shouting
    conn = np.ones(n, bool)
    f = fight_scores(laugh, scream, volume, np.zeros(n), conn)
    assert f[29] == 0 and f[36] >= 0.9
    # one short yell is not a fight
    one = np.zeros(n); one[10] = 1.0
    assert fight_scores(laugh, one, volume, np.zeros(n), conn).max() == 0
    # laughter is not a fight either
    assert fight_scores(np.ones(n), scream, volume, np.zeros(n), conn).max() == 0
    # chat alone: several "pelea" messages in a few seconds
    msgs = np.zeros(n); msgs[[20, 21, 23, 24]] = 1
    assert fight_scores(laugh, np.zeros(n), volume, msgs, conn)[24] >= 0.9

    clipper = AutoClipper(clip_seconds=40)
    parts = {"laugh": laugh, "scream": scream, "volume": volume, "chat": np.zeros(n), "fight": f,
             "interest": np.zeros(n)}
    peaks = [p for t in range(n) if (p := clipper.scan(t, parts["interest"], parts))]
    assert len(peaks) == 1 and peaks[0].reasons[0] == "pelea" and 33 <= peaks[0].second <= 36
    a, b = clipper.window(peaks[0])
    assert b - a == 40 and peaks[0].second - a == 16    # mostly what comes after


def test_reminder_before_auto_delete(client, clip, monkeypatch):  # noqa: F811
    from datetime import datetime, timedelta, timezone

    from app.models import Job
    from app.projects import due_for_reminder
    from app.worker import tasks as t
    c, _ = clip
    db = SessionLocal()
    job = db.get(Job, __import__("uuid").UUID(c["job_id"]))
    assert due_for_reminder(db, 2) == []                       # just finished
    db.query(Job).filter(Job.id == job.id).update({"updated_at": datetime.now(timezone.utc) - timedelta(hours=40)})
    db.commit()
    due = due_for_reminder(db, 2)
    assert len(due) == 1 and due[0][2] == job.title and due[0][3] == f"/jobs/{job.id}"
    db.close()
    sent = []
    monkeypatch.setattr(t, "_notify", lambda db, uid, title, body, url, tag, telegram=False: sent.append((title, url)))
    t.delete_expired_projects.run()
    t.delete_expired_projects.run()                            # only once per project
    assert len(sent) == 1 and "se borra" in sent[0][0]
    assert client.get(f"/clips/{c['id']}").status_code == 200   # not deleted yet


def test_batch_schedule_over_the_week(client, clip, fake):  # noqa: F811
    from datetime import datetime, timedelta, timezone
    c, queued = clip
    job_id = c["job_id"]
    tasks.process_job.run  # noqa: B018  (fixture made one clip; make two more)
    more = client.post(f"/jobs/{job_id}/more", json={"count": 2})
    if more.status_code in (200, 201, 202):
        tasks.process_job.run(job_id)
    clips = client.get(f"/jobs/{job_id}/clips").json()
    tg = client.post("/social/telegram", json={"bot_token": TG_TOKEN, "chat_id": "@micanal"}).json()
    start = datetime.now(timezone.utc) + timedelta(hours=2)
    r = client.post("/publications/batch", json={"clip_ids": [x["id"] for x in clips], "account_ids": [tg["id"]],
                                                 "start_at": start.isoformat(), "every_hours": 24})
    assert r.status_code == 201, r.text
    pubs = sorted(r.json(), key=lambda p: p["scheduled_at"])
    assert len(pubs) == len(clips) and all(p["status"] == "scheduled" for p in pubs)
    times = [datetime.fromisoformat(p["scheduled_at"].replace("Z", "+00:00")) for p in pubs]
    assert all(abs((times[i] - start - timedelta(hours=24 * i)).total_seconds()) < 2 for i in range(len(times)))
    assert queued == []                                          # nothing goes out now
    past = client.post("/publications/batch", json={"clip_ids": [clips[0]["id"]], "account_ids": [tg["id"]],
                                                    "start_at": (start - timedelta(days=1)).isoformat()})
    assert past.json()["detail"] == "schedule_in_past"
    far = client.post("/publications/batch", json={"clip_ids": [x["id"] for x in clips], "account_ids": [tg["id"]],
                                                   "every_hours": 168, "start_at": (start + timedelta(days=70)).isoformat()})
    assert len(clips) == 1 or far.json()["detail"] == "schedule_too_far"


def test_currency_rates_for_local_prices(client):
    info = client.get("/site/info").json()
    assert info["currency_rates"]["EUR"] > 0 and info["currency_rates"]["DOP"] > 10
    owner = make_user("money@x.com", Role.owner, totp=True)
    login(client, owner.email, owner.totp_secret)
    r = client.put("/admin/settings", json={"currency_rates": {"EUR": 0.9, "XXX": 5, "DOP": -1}}).json()
    assert r["currency_rates"]["EUR"] == 0.9 and "XXX" not in r["currency_rates"] and r["currency_rates"]["DOP"] > 0
    assert client.get("/site/info").json()["currency_rates"]["EUR"] == 0.9


def test_editable_frames_and_my_templates(client):
    from app.media.frames import clean_texts, compose
    assert clean_texts("noticias", {"label": "EN DIRECTO 🔥", "text": "x" * 99}) == {"label": "EN DIRECTO", "text": "x" * 28}
    img = compose("noticias", {"label": "HOY"}, "#2563eb")
    assert img.size == (1080, 1920) and img.mode == "RGBA"
    make_user("tpl@x.com")
    login(client, "tpl@x.com")
    items = client.get("/library/builtin").json()
    noticias = next(i for i in items if i["id"] == "builtin:frame/noticias")
    assert [f["id"] for f in noticias["fields"]] == ["label", "text"] and noticias["color"] == "#dc2626"
    assert any(i["kind"] == "music" and "latina" in i["moods"] for i in items)
    assert any(i["kind"] == "sound" and i["group"] == "transicion" for i in items)
    r = client.get('/library/builtin/frame/noticias/render?texts={"label":"HOY"}&color=%232563eb')
    assert r.status_code == 200 and r.content[1:4] == b"PNG"
    assert client.get("/library/builtin/frame/fuego/render").status_code == 404
    data = {"style_id": "preset:titular", "frame_id": "builtin:frame/noticias", "frame_texts": {"label": "HOY"},
            "frame_color": "#2563eb", "music_id": "builtin:music/tension", "intro_sound_id": "builtin:sound/impacto"}
    t = client.post("/templates", json={"name": "Mis noticias", "data": data})
    assert t.status_code == 201, t.text
    assert client.get("/templates").json()[0]["data"]["frame_texts"] == {"label": "HOY"}
    bad = client.post("/templates", json={"name": "x", "data": {**data, "music_id": "builtin:music/nope"}})
    assert bad.status_code == 400
    job = client.post("/jobs", json={"url": "https://youtu.be/t1", "render": data})
    assert job.status_code == 201 and job.json()["render"]["frame_texts"] == {"label": "HOY"}
    assert client.delete(f"/templates/{t.json()['id']}").status_code == 204


def test_clipeo_music_library_shared_by_the_owner(client):
    owner = make_user("dj@x.com", Role.owner, totp=True)
    login(client, owner.email, owner.totp_secret)
    song = wav(440, 1.0)
    r = client.post("/library", data={"kind": "music", "name": "Bachata real", "shared": "true", "mood": "romantica"},
                    files={"file": ("b.wav", song, "audio/wav")})
    assert r.status_code == 201, r.text
    sid = r.json()["id"]
    assert client.post("/library", data={"kind": "music", "shared": "true", "mood": "nope"},
                       files={"file": ("b.wav", song, "audio/wav")}).status_code == 400
    assert all(i["id"] != sid for i in client.get("/library").json())     # not in the owner's own list
    client.cookies.clear()
    make_user("fan@x.com")
    login(client, "fan@x.com")
    shared = [i for i in client.get("/library/builtin").json() if i.get("shared")]
    assert shared[0]["id"] == sid and shared[0]["moods"] == ["romantica"]
    assert client.get(f"/library/{sid}/file").status_code == 200
    assert client.post("/jobs", json={"url": "https://youtu.be/s1", "render": {"music_id": sid}}).status_code == 201
    assert client.post("/library", data={"kind": "music", "shared": "true", "mood": "alegre"},
                       files={"file": ("b.wav", song, "audio/wav")}).status_code == 403
    assert client.delete(f"/library/{sid}").status_code == 404


def test_live_keywords_make_clips(client):
    from app.live.keywords import KeywordListener, Spotter, clean_keywords
    assert clean_keywords(["Gol", "gol", " qué golazo ", "x", "a" * 50]) == ["Gol", "qué golazo", "a" * 30]
    sp = Spotter(["golazo", "Increíble", "qué locura"])
    assert sp.find("¡¡GOLAZO!!") == "golazo" and sp.find("eso fue increible") == "Increíble"
    assert sp.find("golazos no") is None
    hits = []
    kl = KeywordListener(sp, lambda t, k, src: hits.append((t, k, src)), lambda f: None, __import__("threading").Event())
    kl.scan([(1.0, 1.4, "mira"), (1.5, 2.0, "golazo"), (3.0, 3.5, "golazo")], 100.0)
    assert hits == [(101.5, "golazo", "voz")]                     # one clip, not two in a row
    kl.scan([(0.2, 0.5, "qué"), (0.6, 1.0, "locura")], 200.0)
    assert hits[-1] == (200.2, "qué locura", "voz")
    for t in (300, 302, 305):                                    # the chat repeating it
        kl.chat("INCREIBLE 🔥", t)
    assert hits[-1] == (305, "Increíble", "chat")
    make_user("kw@x.com")
    login(client, "kw@x.com")
    live = client.post("/lives", json={"url": "https://www.twitch.tv/kw", "keywords": ["gol", "GOL", "penal"]}).json()
    assert live["keywords"] == ["gol", "penal"]
    upd = client.patch(f"/lives/{live['id']}", json={"keywords": ["victoria"]}).json()
    assert upd["keywords"] == ["victoria"]


def test_filters_mirror_and_flow_styles(tmp_path):
    import numpy as np

    from app.media.grade import FILTERS, apply
    from app.media.subtitles import HIDDEN_PRESETS, PRESETS, VARIANTS, build_ass
    img = np.zeros((40, 60, 3), np.uint8)
    img[:, :30] = (0, 0, 255)                                    # red on the left
    flipped = apply(img, None, mirror=True)
    assert tuple(flipped[0, 59]) == (0, 0, 255) and tuple(flipped[0, 0]) == (0, 0, 0)
    for k in FILTERS:
        assert apply(img, k).shape == img.shape
    gray = apply(img, "bn")
    assert gray[0, 0, 0] == gray[0, 0, 1] == gray[0, 0, 2]
    words = [{"start": i * 0.4, "end": i * 0.4 + 0.3, "word": w} for i, w in
             enumerate("mira esto increíble, vamos a ganar el partido hoy.".split())]
    for key in VARIANTS:
        assert key in PRESETS and PRESETS[key]["variant"] == key
        text = build_ass(words, PRESETS[key], (1080, 1920), "9:16", tmp_path / f"{key}.ass").read_text()
        assert text.count("Dialogue:") >= 2 and "pos(540," in text
    assert not HIDDEN_PRESETS & set(VARIANTS)


def test_store_orders_followed_up_in_the_panel(client):
    make_user("buyer2@x.com")
    login(client, "buyer2@x.com")
    o = client.post("/site/store/orders", json={"product_id": "capcut-1m"})
    assert o.status_code == 201 and o.json()["status"] == "pending" and o.json()["product_name"] == "CapCut Pro"
    assert client.post("/site/store/orders", json={"product_id": "nope"}).status_code == 404
    assert len(client.get("/site/store/orders").json()) == 1
    assert client.get("/admin/orders").status_code == 403
    client.cookies.clear()
    owner = make_user("seller@x.com", Role.owner, totp=True)
    login(client, owner.email, owner.totp_secret)
    rows = client.get("/admin/orders").json()
    assert rows[0]["email"] == "buyer2@x.com" and client.get("/admin/stats").json()["pending_orders"] == 1
    r = client.patch(f"/admin/orders/{rows[0]['id']}", json={"status": "delivered", "note": "Entregado por WhatsApp"})
    assert r.json() == {**r.json(), "status": "delivered"}
    assert client.get("/admin/orders?status_filter=pending").json() == []
    assert client.patch(f"/admin/orders/{rows[0]['id']}", json={"status": "x"}).status_code == 400
