"""PC/Mac app activation codes: the owner creates them, the app activates with one,
each code works on a limited number of computers and can be revoked."""
from app.models import Role
from app.routers.desktop import normalize
from tests.conftest import login, make_user


def _owner(client):
    owner = make_user("owner@x.com", Role.owner, totp=True)
    login(client, owner.email, owner.totp_secret)


def _activate(client, code, device="device-0001", name="iMac de Ana", platform="darwin"):
    return client.post("/desktop/activate", json={"code": code, "device_id": device, "device_name": name,
                                                  "platform": platform})


def test_codes_are_easy_to_type():
    assert normalize("clip abcd efgh 2345") == "CLIP-ABCD-EFGH-2345"
    assert normalize(" ABCD-EFGH-2345 ") == "CLIP-ABCD-EFGH-2345"
    assert normalize("CLIP-ABC") == ""


def test_owner_creates_codes_and_the_app_activates(client):
    _owner(client)
    r = client.post("/admin/desktop", json={"note": "Ana (WhatsApp)", "max_devices": 2})
    assert r.status_code == 201
    code = r.json()["codes"][0]["code"]
    assert code.startswith("CLIP-") and len(code) == 19
    client.cookies.clear()                                   # the app has no session

    a = _activate(client, code.lower().replace("-", " "))
    assert a.status_code == 200
    token = a.json()["token"]
    assert client.post("/desktop/verify", json={"token": token}).json() == {"ok": True}
    again = _activate(client, code)                          # same computer: still one slot
    assert again.status_code == 200 and again.json()["token"] != token
    assert client.post("/desktop/verify", json={"token": token}).status_code == 403   # old token replaced
    token = again.json()["token"]
    assert _activate(client, code, device="device-0002").status_code == 200
    assert _activate(client, code, device="device-0003").json()["detail"] == "code_used_up"

    # «Desactivar esta computadora» frees the slot
    assert client.post("/desktop/deactivate", json={"token": token}).status_code == 204
    assert client.post("/desktop/verify", json={"token": token}).status_code == 403
    assert _activate(client, code, device="device-0003").status_code == 200


def test_revoked_code_locks_every_computer(client):
    _owner(client)
    lic = client.post("/admin/desktop", json={}).json()["codes"][0]
    token = _activate(client, lic["code"]).json()["token"]
    listed = client.get("/admin/desktop").json()
    assert listed["codes"][0]["devices"][0]["name"] == "iMac de Ana"
    assert listed["offer"] == {"price_label": "US$39.99", "devices": 2}
    assert client.patch(f"/admin/desktop/{lic['id']}", json={"revoked": True}).json()["revoked"] is True
    assert client.post("/desktop/verify", json={"token": token}).json()["detail"] == "not_activated"
    assert _activate(client, lic["code"], device="device-0009").json()["detail"] == "invalid_code"
    client.patch(f"/admin/desktop/{lic['id']}", json={"revoked": False})
    dev = client.get("/admin/desktop").json()["codes"][0]["devices"][0]["id"]
    assert client.delete(f"/admin/desktop/{lic['id']}/devices/{dev}").status_code == 204
    assert client.post("/desktop/verify", json={"token": token}).status_code == 403


def test_guessing_codes_gets_blocked(client):
    for i in range(10):
        r = _activate(client, f"CLIP-AAAA-BBBB-{i:04d}")
    assert r.status_code == 429


def test_only_the_owner_manages_codes_and_the_offer_is_public(client):
    make_user("u@x.com")
    login(client, "u@x.com")
    assert client.get("/admin/desktop").status_code == 403
    assert client.post("/admin/desktop", json={}).status_code == 403
    assert client.get("/billing/plans").json()["desktop"] == {"price_label": "US$39.99", "devices": 2}
    client.cookies.clear()
    _owner(client)
    r = client.put("/admin/desktop/offer", json={"price_label": "US$29.99", "devices": 3})
    assert r.json() == {"price_label": "US$29.99", "devices": 3}
    assert client.post("/admin/desktop", json={}).json()["codes"][0]["max_devices"] == 3   # new codes follow the offer
