"""PhantomKey API tests. Run: python -m pytest tests (deps: ui/requirements.txt + pytest)."""
import base64
import os
import sys
from urllib.parse import urlparse

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "ui", "api", "_lib"))
os.environ.setdefault("VERCEL", "1")
os.environ.setdefault("PHANTOMKEY_SECRET", "test-secret-for-pytest")

import pytest  # noqa: E402
from app import app  # noqa: E402
from backend.services import notify, pk_store  # noqa: E402
from backend.routes import phantomkey as routes  # noqa: E402

ALL_TYPES = ["openai", "anthropic", "aws", "github", "stripe", "internal"]


@pytest.fixture
def client():
    app.config["TESTING"] = True
    routes._create_hits.clear()
    return app.test_client()


def fresh_copy():
    """Simulate a request landing on another copy of the API: empty memory."""
    new = pk_store.MemoryStore()
    routes.store = new
    return new


def make(client, types, **extra):
    r = client.post("/api/phantomkey/start", json={"types": types, **extra})
    assert r.status_code == 201, r.get_json()
    return r.get_json()


def path_of(k, tail=""):
    return urlparse(k["bait"]["decoy_url"]).path + tail


def owner(data):
    return {"X-RedShrew-Owner": data["owner_key"]}


def test_create_returns_bait_files_and_owner_key(client):
    data = make(client, ALL_TYPES, label="test box")
    assert data["owner_key"].startswith("rsow_")
    assert len(data["keys"]) == 6
    for k in data["keys"]:
        bait = k["bait"]
        joined = "".join(f["content"] for f in bait["files"])
        assert k["token"] in joined
        assert bait["decoy_url"] in joined
        assert bait["decoy_url"].startswith("https://www.redshrew.com/api/")
        assert bait["plant"] and bait["test_command"]


def test_key_formats_match_real_services(client):
    keys = {k["type"]: k["token"] for k in make(client, ALL_TYPES)["keys"]}
    assert keys["openai"].startswith("sk-proj-") and "T3BlbkFJ" in keys["openai"]
    assert keys["anthropic"].startswith("sk-ant-api03-") and keys["anthropic"].endswith("AA")
    assert keys["aws"].startswith("AKIA") and len(keys["aws"]) == 20
    assert keys["github"].startswith("ghp_") and len(keys["github"]) == 40
    assert keys["stripe"].startswith("sk_live_51")


def test_bait_is_stable_across_reads(client):
    data = make(client, ["openai"])
    a = client.get("/api/phantomkey/keys?bait=1", headers=owner(data)).get_json()["keys"][0]["bait"]
    b = client.get("/api/phantomkey/keys?bait=1", headers=owner(data)).get_json()["keys"][0]["bait"]
    assert a == b == data["keys"][0]["bait"]


def test_ssh_alias_and_legacy_field(client):
    r = client.post("/api/phantomkey/start", json={"fake_skeletons": ["ssh"]})
    body = r.get_json()
    assert r.status_code == 201
    assert body["keys"][0]["type"] == "internal"
    assert body["generated"][0]["token"] == body["keys"][0]["token"]


def test_rejects_bad_types_and_private_webhooks(client):
    assert client.post("/api/phantomkey/start", json={"types": ["nope"]}).status_code == 400
    for bad in ["http://example.com/hook", "https://127.0.0.1/hook", "https://localhost/x",
                "https://169.254.169.254/latest"]:
        r = client.post("/api/phantomkey/start", json={"types": ["openai"], "webhook_url": bad})
        assert r.status_code == 400, bad


def test_logs_require_owner_and_are_scoped(client):
    assert client.get("/api/phantomkey/logs").status_code == 401
    a, b = make(client, ["openai"]), make(client, ["openai"])
    client.get(path_of(a["keys"][0], "/models"), headers={"Authorization": f"Bearer {a['keys'][0]['token']}"})
    assert client.get("/api/phantomkey/logs", headers=owner(a)).get_json()["count"] == 1
    assert client.get("/api/phantomkey/logs", headers=owner(b)).get_json()["count"] == 0


def test_hit_on_a_fresh_copy_still_alerts(client, monkeypatch):
    sent = []
    monkeypatch.setattr(routes, "send_alert", lambda url, evt: sent.append((url, evt)) or "sent")
    monkeypatch.setattr(routes, "validate_webhook_url", lambda u: u)
    data = make(client, ["openai"], webhook_url="https://hooks.example.com/x", label="db box")
    k = data["keys"][0]
    fresh_copy()  # memory is gone, as after a restart or on another server copy
    r = client.get(path_of(k, "/models"), headers={"Authorization": f"Bearer {k['token']}",
                                                     "X-Vercel-IP-Country": "NL"})
    assert r.status_code == 401
    assert r.get_json()["error"]["code"] == "invalid_api_key"
    assert len(sent) == 1
    url, evt = sent[0]
    assert url == "https://hooks.example.com/x"
    assert evt["label"] == "db box" and evt["country"] == "NL" and evt["test"] is False
    assert k["bait"]["decoy_url"].split("/api/openai/")[1].split("/")[0] not in evt["path"]
    assert client.get("/api/phantomkey/logs", headers=owner(data)).get_json()["count"] == 1


def test_wrong_key_or_wrong_tag_does_not_alert(client):
    data = make(client, ["openai", "github"])
    oa, gh = data["keys"]
    client.get(path_of(oa, "/models"), headers={"Authorization": "Bearer sk-proj-nope"})
    client.get(path_of(oa, "/models"), headers={"Authorization": f"Bearer {gh['token']}"})
    fresh_copy()
    tampered = path_of(oa).replace("/api/openai/", "/api/openai/x")
    client.get(tampered + "/models", headers={"Authorization": f"Bearer {oa['token']}"})
    client.get(path_of(gh, "/user"), headers={"Authorization": f"token {oa['token']}"})
    assert client.get("/api/phantomkey/logs", headers=owner(data)).get_json()["count"] == 0


@pytest.mark.parametrize("kind,how", [
    ("openai", "bearer"), ("anthropic", "x-api-key"), ("aws", "sigv4"),
    ("github", "token"), ("stripe", "basic"), ("internal", "query"),
])
def test_each_decoy_recognises_its_client(client, kind, how):
    data = make(client, [kind])
    k = data["keys"][0]
    tok = k["token"]
    fresh_copy()
    headers, path = {}, path_of(k, "/x")
    if how == "bearer":
        headers["Authorization"] = f"Bearer {tok}"
    elif how == "x-api-key":
        headers["X-Api-Key"] = tok
    elif how == "sigv4":
        headers["Authorization"] = (f"AWS4-HMAC-SHA256 Credential={tok}/20261228/us-east-1/sts/aws4_request, "
                                    "SignedHeaders=host;x-amz-date, Signature=abc")
    elif how == "token":
        headers["Authorization"] = f"token {tok}"
    elif how == "basic":
        headers["Authorization"] = "Basic " + base64.b64encode(f"{tok}:".encode()).decode()
    else:
        path += f"?api_key={tok}"
    r = client.post(path, headers=headers, data="Action=GetCallerIdentity")
    assert r.status_code in (401, 403)
    events = client.get("/api/phantomkey/logs", headers=owner(data)).get_json()["events"]
    assert len(events) == 1 and events[0]["type"] == kind


def test_aws_decoy_answers_like_aws(client):
    k = make(client, ["aws"])["keys"][0]
    r = client.post(path_of(k, "/"), data="Action=GetCallerIdentity")
    assert r.status_code == 403
    assert b"InvalidClientTokenId" in r.data and r.headers.get("x-amzn-RequestId")


def test_expired_tag_does_not_alert(client, monkeypatch):
    data = make(client, ["openai"], ttl_seconds=3600)
    k = data["keys"][0]
    fresh_copy()
    monkeypatch.setattr(routes, "_now", lambda: 2_000_000_000 + 10**8)
    client.get(path_of(k, "/models"), headers={"Authorization": f"Bearer {k['token']}"})
    assert client.get("/api/phantomkey/logs", headers=owner(data)).get_json()["count"] == 0


def test_stateless_test_alert_needs_the_right_owner(client):
    a, b = make(client, ["stripe"]), make(client, ["stripe"])
    fresh_copy()
    url = a["keys"][0]["bait"]["decoy_url"]
    assert client.post("/api/phantomkey/test", json={"decoy_url": url}).status_code == 401
    assert client.post("/api/phantomkey/test", json={"decoy_url": url}, headers=owner(b)).status_code == 404
    r = client.post("/api/phantomkey/test", json={"decoy_url": url}, headers=owner(a))
    assert r.status_code == 200 and r.get_json()["event"]["test"] is True


def test_logs_never_public(client):
    make(client, ["openai"])
    assert client.get("/api/phantomkey/logs").status_code == 401
    assert client.get("/api/phantomkey/logs?owner_key=rsow_short").status_code == 401


def test_custom_decoy_base_url(client):
    k = make(client, ["internal"], decoy_base_url="https://billing-gw.example.com")["keys"][0]
    assert k["bait"]["decoy_url"].startswith("https://billing-gw.example.com/api/svc/")
    assert client.post("/api/phantomkey/start", json={"types": ["internal"],
                       "decoy_base_url": "http://x.example.com"}).status_code == 400


def test_shared_history_survives_a_fresh_copy(client, monkeypatch):
    """With shared storage set up, keys and alerts outlive any one copy of the API."""
    from backend.services import pk_db
    db = {"keys": {}, "events": {}}
    monkeypatch.setattr(pk_db, "enabled", lambda: True)
    monkeypatch.setattr(pk_db, "save_key", lambda o, t, u, c, e: db["keys"].setdefault(o, {}).update(
        {t: {"tracking_id": t, "decoy_url": u, "created_at": c, "expires_at": e}}) or True)
    monkeypatch.setattr(pk_db, "owner_keys", lambda o: list(db["keys"].get(o, {}).values()))
    monkeypatch.setattr(pk_db, "delete_key", lambda o, t: db["keys"].get(o, {}).pop(t, None) or True)
    monkeypatch.setattr(pk_db, "add_event", lambda o, e: db["events"].setdefault(o, []).insert(0, e) or True)
    monkeypatch.setattr(pk_db, "owner_events", lambda o, n=100: db["events"].get(o, [])[:n])

    data = make(client, ["github"])
    k = data["keys"][0]
    assert "survive restarts" in data["note"]
    fresh_copy()
    client.get(path_of(k, "/user"), headers={"Authorization": f"token {k['token']}"})
    fresh_copy()  # the alert landed on a copy that is now gone
    logs = client.get("/api/phantomkey/logs", headers=owner(data)).get_json()
    assert logs["count"] == 1 and logs["shared_history"] is True
    keys = client.get("/api/phantomkey/keys?bait=1", headers=owner(data)).get_json()["keys"]
    assert [x["tracking_id"] for x in keys] == [k["tracking_id"]]
    assert keys[0]["bait"] == k["bait"]
    client.delete(f"/api/phantomkey/keys/{k['tracking_id']}", headers=owner(data))
    assert client.get("/api/phantomkey/keys", headers=owner(data)).get_json()["keys"] == []


def test_database_down_falls_back_to_memory(client, monkeypatch):
    from backend.services import pk_db
    monkeypatch.setattr(pk_db, "URL", "https://127.0.0.1:9")
    monkeypatch.setattr(pk_db, "KEY", "x")
    monkeypatch.setattr(pk_db, "TOKEN", "y")
    monkeypatch.setattr(pk_db, "TIMEOUT", 0.5)
    data = make(client, ["openai"])
    k = data["keys"][0]
    client.get(path_of(k, "/models"), headers={"Authorization": f"Bearer {k['token']}"})
    logs = client.get("/api/phantomkey/logs", headers=owner(data)).get_json()
    assert logs["count"] == 1 and logs["shared_history"] is False
