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
