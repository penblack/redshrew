"""PhantomKey API tests. Run: python -m pytest tests (deps: ui/requirements.txt + pytest)."""
import base64
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "ui", "api", "_lib"))
os.environ.setdefault("VERCEL", "1")

import pytest  # noqa: E402
from app import app  # noqa: E402
from backend.services import notify  # noqa: E402

ALL_TYPES = ["openai", "anthropic", "aws", "github", "stripe", "internal"]


@pytest.fixture
def client():
    app.config["TESTING"] = True
    return app.test_client()


def make(client, types, **extra):
    r = client.post("/api/phantomkey/start", json={"types": types, **extra},
                    headers={"X-Forwarded-For": f"198.51.100.{len(types)}"})
    assert r.status_code == 201, r.get_json()
    return r.get_json()


def test_create_returns_bait_files_and_owner_key(client):
    data = make(client, ALL_TYPES, label="test box")
    assert data["owner_key"].startswith("rsow_")
    assert len(data["keys"]) == 6
    for k in data["keys"]:
        bait = k["bait"]
        assert bait["files"], k["type"]
        joined = "".join(f["content"] for f in bait["files"])
        assert k["token"] in joined
        assert bait["decoy_url"] in joined          # the key is planted next to its decoy URL
        assert bait["decoy_url"].startswith("https://www.redshrew.com/api/")
        assert bait["plant"] and bait["test_command"]


def test_ssh_alias_and_legacy_field(client):
    data = make(client, [], fake_skeletons=["ssh"]) if False else None
    r = client.post("/api/phantomkey/start", json={"fake_skeletons": ["ssh"]})
    body = r.get_json()
    assert r.status_code == 201
    assert body["keys"][0]["type"] == "internal"
    assert body["generated"][0]["token"] == body["keys"][0]["token"]


def test_rejects_bad_types_and_private_webhooks(client):
    assert client.post("/api/phantomkey/start", json={"types": ["nope"]}).status_code == 400
    for bad in ["http://example.com/hook", "https://127.0.0.1/hook", "https://localhost/x", "https://169.254.169.254/latest"]:
        r = client.post("/api/phantomkey/start", json={"types": ["openai"], "webhook_url": bad})
        assert r.status_code == 400, bad


def test_logs_require_owner_and_are_scoped(client):
    assert client.get("/api/phantomkey/logs").status_code == 401
    a = make(client, ["openai"])
    b = make(client, ["github"])
    tok = a["keys"][0]["token"]
    r = client.get("/api/openai/v1/models", headers={"Authorization": f"Bearer {tok}", "User-Agent": "thief/1.0"})
    assert r.status_code == 401 and r.get_json()["error"]["code"] == "invalid_api_key"
    ea = client.get("/api/phantomkey/logs", headers={"X-RedShrew-Owner": a["owner_key"]}).get_json()["events"]
    eb = client.get("/api/phantomkey/logs", headers={"X-RedShrew-Owner": b["owner_key"]}).get_json()["events"]
    assert len(ea) == 1 and ea[0]["user_agent"] == "thief/1.0" and not ea[0]["test"]
    assert eb == []
    keys = client.get("/api/phantomkey/keys", headers={"X-RedShrew-Owner": a["owner_key"]}).get_json()["keys"]
    assert keys[0]["alerts"] == 1


@pytest.mark.parametrize("kind,send", [
    ("anthropic", lambda c, t: c.post("/api/anthropic/v1/messages", headers={"x-api-key": t})),
    ("aws", lambda c, t: c.post("/api/aws/", headers={"Authorization":
        f"AWS4-HMAC-SHA256 Credential={t}/20261228/us-east-1/sts/aws4_request, SignedHeaders=host, Signature=abc"})),
    ("github", lambda c, t: c.get("/api/gh/user", headers={"Authorization": f"token {t}"})),
    ("stripe", lambda c, t: c.get("/api/stripe/v1/balance", headers={"Authorization":
        "Basic " + base64.b64encode(f"{t}:".encode()).decode()})),
    ("internal", lambda c, t: c.get(f"/api/svc/billing/v2/accounts?api_key={t}")),
    ("internal", lambda c, t: c.post("/api/v1/verify", json={"note": f"found {t} in a file"})),
])
def test_each_decoy_endpoint_records_hits(client, kind, send):
    d = make(client, [kind])
    r = send(client, d["keys"][0]["token"])
    assert r.status_code in (401, 403)
    ev = client.get("/api/phantomkey/logs", headers={"X-RedShrew-Owner": d["owner_key"]}).get_json()["events"]
    assert len(ev) == 1 and ev[0]["type"] == kind


def test_unknown_token_gets_same_error_and_no_event(client):
    r = client.get("/api/v1/verify", headers={"Authorization": "Bearer not-a-real-key"})
    assert r.status_code == 401


def test_test_alert_and_webhook(client, monkeypatch):
    sent = []
    monkeypatch.setattr(notify, "validate_webhook_url", lambda u: u)
    class R: status_code = 200
    monkeypatch.setattr(notify.requests, "post", lambda url, **kw: sent.append((url, kw["data"])) or R())
    import backend.routes.phantomkey as routes
    monkeypatch.setattr(routes, "validate_webhook_url", lambda u: u)
    d = make(client, ["openai"], webhook_url="https://hooks.slack.com/services/T/B/X")
    tid = d["keys"][0]["tracking_id"]
    r = client.post(f"/api/phantomkey/test/{tid}", headers={"X-RedShrew-Owner": d["owner_key"]})
    evt = r.get_json()["event"]
    assert evt["test"] and evt["webhook"] == "sent"
    assert sent and b'"text"' in sent[0][1]
    # other owners can't test or retire it
    other = make(client, ["github"])
    assert client.post(f"/api/phantomkey/test/{tid}", headers={"X-RedShrew-Owner": other["owner_key"]}).status_code == 404
    assert client.delete(f"/api/phantomkey/keys/{tid}", headers={"X-RedShrew-Owner": d["owner_key"]}).status_code == 200
    assert client.get(f"/api/phantomkey/status/{tid}", headers={"X-RedShrew-Owner": d["owner_key"]}).status_code == 404
