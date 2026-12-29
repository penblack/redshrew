"""
PhantomKey HTTP API.

Decoys are stateless (see services/pk_crypto.py): the decoy URL carries a
sealed tag with the decoy's settings, and the key is derived from it, so any
copy of the API recognises a hit and sends the webhook, even after a restart.
The alert history shown on the dashboard is kept in memory per copy.

Owner endpoints (owner key from key creation, as X-RedShrew-Owner or ?owner_key=):
  POST   /api/phantomkey/start           create decoy keys + bait (owner key optional)
  GET    /api/phantomkey/keys            keys this copy of the API remembers (best effort)
  GET    /api/phantomkey/logs            your recent alerts (best effort)
  POST   /api/phantomkey/test            send yourself a test alert: {"decoy_url", "token"}
  DELETE /api/phantomkey/keys/<id>       forget a key in the dashboard list

Decoy endpoints (what planted bait points at; each answers like the real service):
  /api/openai/<tag>/...  /api/anthropic/<tag>/...  /api/aws/<tag>/...
  /api/gh/<tag>/...      /api/stripe/<tag>/...     /api/svc/<tag>/...
  /api/v1/verify, /api/phantomkey/track   generic 401 (older keys)
"""
from __future__ import annotations

import base64
import os
import re
import secrets
import time
import uuid
from collections import defaultdict, deque
from datetime import datetime, timezone
from urllib.parse import unquote, urlparse

from flask import Blueprint, Response, jsonify, request

from backend.services import pk_db
from backend.services.notify import WebhookError, send_alert, validate_webhook_url
from backend.services.phantomkey import BAIT_TYPES, build_bait, decoy_url, mask, normalize_type
from backend.services.pk_crypto import derive_creds, open_tag, owner16, seal, token_matches
from backend.services.pk_store import MAX_KEYS_PER_OWNER, owner_hash, store

phantomkey_bp = Blueprint("phantomkey", __name__)

PUBLIC_BASE_URL = os.environ.get("PUBLIC_BASE_URL", "https://www.redshrew.com").rstrip("/")
DEFAULT_TTL = 90 * 24 * 3600
MAX_TTL = 365 * 24 * 3600
MAX_PER_REQUEST = 6

def _history_note() -> str:
    if pk_db.enabled():
        return "Decoys, webhooks and your alert history all survive restarts."
    return ("Decoys keep working across restarts and send webhooks reliably. The alert history on the "
            "dashboard is kept in memory and may miss alerts, so set a webhook.")


def _now() -> int:
    return int(time.time())


def _iso(ts: int | None) -> str | None:
    return datetime.fromtimestamp(ts, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ") if ts else None


# --------------------------------------------------------------------------------------
# Rate limit for key creation (per copy, best effort)
# --------------------------------------------------------------------------------------
_create_hits: dict[str, deque] = defaultdict(lambda: deque(maxlen=60))
CREATE_LIMIT = 30
CREATE_WINDOW = 600


def _client_ip() -> str | None:
    fwd = request.headers.get("X-Forwarded-For", "")
    if fwd:
        return fwd.split(",")[0].strip()
    return request.headers.get("X-Real-Ip") or request.remote_addr


def _rate_limited(n: int) -> bool:
    q = _create_hits[_client_ip() or "?"]
    now = time.time()
    while q and now - q[0] > CREATE_WINDOW:
        q.popleft()
    if len(q) + n > CREATE_LIMIT:
        return True
    q.extend([now] * n)
    return False


# --------------------------------------------------------------------------------------
# Owner auth
# --------------------------------------------------------------------------------------
_OWNER_RE = re.compile(r"^rsow_[A-Za-z0-9_-]{24,64}$")


def _owner_key_from_request() -> str | None:
    key = request.headers.get("X-RedShrew-Owner") or request.args.get("owner_key")
    if not key:
        body = request.get_json(silent=True)
        key = body.get("owner_key") if isinstance(body, dict) else None
    if isinstance(key, str) and _OWNER_RE.match(key.strip()):
        return key.strip()
    return None


def _require_owner():
    key = _owner_key_from_request()
    if not key:
        return None, None, (jsonify({"error": "owner_key required",
                                     "message": "Send the owner key from key creation as the X-RedShrew-Owner header."}), 401)
    return key, owner_hash(key), None


# --------------------------------------------------------------------------------------
# Key records
# --------------------------------------------------------------------------------------
def _record_from_cfg(cfg: dict, url: str | None = None) -> dict:
    creds = derive_creds(cfg["tid"], cfg["type"])
    return {
        "tracking_id": cfg["tracking_id"],
        "owner": cfg["owner"],
        "type": cfg["type"],
        "token": creds["token"],
        "creds": creds,
        "label": cfg.get("label") or "",
        "webhook_url": cfg.get("webhook_url"),
        "decoy_url": url,
        "created_at": cfg["created_at"],
        "expires_at": cfg["expires_at"],
    }


def _public_key(rec: dict, include_bait: bool = False) -> dict:
    out = {
        "tracking_id": rec["tracking_id"],
        "type": rec["type"],
        "type_label": BAIT_TYPES[rec["type"]]["label"],
        "label": rec.get("label") or "",
        "token": rec["token"],
        "token_prefix": mask(rec["token"]),
        "created_at": _iso(rec.get("created_at")),
        "expires_at": rec.get("expires_at"),
        "has_webhook": bool(rec.get("webhook_url")),
        "decoy_url": rec.get("decoy_url"),
    }
    if include_bait and rec.get("decoy_url"):
        out["bait"] = build_bait(rec["type"], rec["creds"], rec["decoy_url"], rec.get("label") or "")
    return out


def _clean_base_url(raw) -> str | None:
    if not raw:
        return PUBLIC_BASE_URL
    if not isinstance(raw, str) or len(raw) > 200:
        return None
    p = urlparse(raw.strip())
    if p.scheme != "https" or not p.hostname or p.username or p.password or p.query or p.fragment:
        return None
    return f"https://{p.netloc}{p.path.rstrip('/')}"


# --------------------------------------------------------------------------------------
# Create
# --------------------------------------------------------------------------------------
@phantomkey_bp.route("/phantomkey/start", methods=["POST"])
@phantomkey_bp.route("/phantomkey/keys", methods=["POST"])
def create_keys():
    cfg_in = request.get_json(silent=True) or {}
    if not isinstance(cfg_in, dict):
        cfg_in = {}

    raw_types = cfg_in.get("types", cfg_in.get("fake_skeletons", ["openai"]))
    if isinstance(raw_types, str):
        raw_types = [t for t in raw_types.split(",") if t.strip()]
    types = []
    for t in raw_types if isinstance(raw_types, list) else []:
        nt = normalize_type(t.get("type") if isinstance(t, dict) else t)
        if nt:
            types.append(nt)
    if not types:
        return jsonify({"error": "no valid types",
                        "valid_types": sorted(BAIT_TYPES) + ["ssh (alias of internal)"]}), 400
    if len(types) > MAX_PER_REQUEST:
        return jsonify({"error": f"at most {MAX_PER_REQUEST} keys per request"}), 400

    label = re.sub(r"[\r\n]+", " ", str(cfg_in.get("label") or "").strip())[:60]

    webhook_url = cfg_in.get("webhook_url") or None
    if webhook_url:
        try:
            webhook_url = validate_webhook_url(webhook_url)
        except WebhookError as e:
            return jsonify({"error": "invalid webhook_url", "message": str(e)}), 400
        if len(webhook_url) > 600:
            return jsonify({"error": "invalid webhook_url", "message": "Webhook URL is too long."}), 400

    try:
        ttl = int(cfg_in.get("ttl_seconds") or DEFAULT_TTL)
    except (TypeError, ValueError):
        ttl = DEFAULT_TTL
    ttl = max(3600, min(ttl, MAX_TTL))

    base_url = _clean_base_url(cfg_in.get("decoy_base_url"))
    if not base_url:
        return jsonify({"error": "invalid decoy_base_url", "message": "Use an https URL with no query string."}), 400

    owner_key = _owner_key_from_request() or ("rsow_" + secrets.token_urlsafe(24))
    oh = owner_hash(owner_key)
    if len(_owner_records(oh)) + len(types) > MAX_KEYS_PER_OWNER:
        return jsonify({"error": f"limit of {MAX_KEYS_PER_OWNER} active keys per owner key"}), 400
    if _rate_limited(len(types)):
        return jsonify({"error": "too many keys created from this address; try again in a few minutes"}), 429

    now = _now()
    keys = []
    for kind in types:
        cfg = {
            "tid": uuid.uuid4().bytes,
            "owner16": owner16(owner_key),
            "type": kind,
            "created_at": now,
            "expires_at": now + ttl,
            "label": label,
            "webhook_url": webhook_url,
        }
        tag = seal(cfg)
        url = decoy_url(kind, base_url, tag)
        cfg = open_tag(tag)
        rec = _record_from_cfg(cfg, url)
        store.save_key(rec)
        pk_db.save_key(oh, rec["tracking_id"], url, rec["created_at"], rec["expires_at"])
        keys.append(_public_key(rec, include_bait=True))

    return jsonify({
        "status": "ok",
        "owner_key": owner_key,
        "keys": keys,
        "generated": [  # older response shape
            {"type": k["type"], "token": k["token"], "tracking_id": k["tracking_id"],
             "created_at": k["created_at"], "expires_at": k["expires_at"], "used": 0}
            for k in keys
        ],
        "note": _history_note(),
    }), 201


# --------------------------------------------------------------------------------------
# Owner views
# --------------------------------------------------------------------------------------
@phantomkey_bp.route("/phantomkey/keys", methods=["GET"])
def list_keys():
    _, oh, err = _require_owner()
    if err:
        return err
    keys = sorted(_owner_records(oh), key=lambda r: r.get("created_at", 0), reverse=True)
    return jsonify({"keys": [_public_key(r, request.args.get("bait") == "1") for r in keys], "note": _history_note()})


@phantomkey_bp.route("/phantomkey/keys/<tracking_id>", methods=["DELETE"])
def forget_key(tracking_id):
    _, oh, err = _require_owner()
    if err:
        return err
    rec = store.get_key(tracking_id)
    if rec and rec.get("owner") == oh:
        store.delete_key(tracking_id)
    pk_db.delete_key(oh, tracking_id)
    return jsonify({"status": "forgotten", "tracking_id": tracking_id,
                    "message": "Removed from your list. To stop alerts for good, delete the planted bait."})


@phantomkey_bp.route("/phantomkey/logs", methods=["GET"])
def owner_logs():
    _, oh, err = _require_owner()
    if err:
        return err
    try:
        limit = max(1, min(int(request.args.get("limit", 100)), 300))
    except ValueError:
        limit = 100
    by_id = {e["id"]: e for e in store.owner_events(oh, limit)}
    shared = pk_db.owner_events(oh, limit)
    for e in shared or []:
        if isinstance(e, dict) and e.get("id"):
            by_id[e["id"]] = e
    events = sorted(by_id.values(), key=lambda e: e.get("ts", 0), reverse=True)[:limit]
    return jsonify({"events": events, "count": len(events), "shared_history": shared is not None})


@phantomkey_bp.route("/phantomkey/test", methods=["POST"])
@phantomkey_bp.route("/phantomkey/test/<tracking_id>", methods=["POST"])
def test_alert(tracking_id=None):
    _, oh, err = _require_owner()
    if err:
        return err
    body = request.get_json(silent=True) or {}
    rec = None
    url = body.get("decoy_url") if isinstance(body, dict) else None
    if isinstance(url, str):
        cfg = _cfg_from_url(url)
        if cfg and cfg["owner"] == oh:
            rec = _record_from_cfg(cfg, url)
    if rec is None and tracking_id:
        r = store.get_key(tracking_id)
        if r and r.get("owner") == oh:
            rec = r
    if rec is None:
        return jsonify({"error": "not found", "message": "Send the key's decoy_url with your owner key."}), 404
    return jsonify({"status": "ok", "event": _record_hit(rec, test=True)})


def _owner_records(oh: str) -> list[dict]:
    """Keys this copy remembers, plus the owner's keys in shared storage."""
    recs = {r["tracking_id"]: r for r in store.owner_keys(oh)}
    for row in pk_db.owner_keys(oh) or []:
        if not isinstance(row, dict) or row.get("tracking_id") in recs:
            continue
        cfg = _cfg_from_url(row.get("decoy_url") or "")
        if cfg and cfg["owner"] == oh and cfg["expires_at"] > _now():
            recs[cfg["tracking_id"]] = _record_from_cfg(cfg, row["decoy_url"])
    return list(recs.values())


def _cfg_from_url(url: str) -> dict | None:
    path = urlparse(url).path
    for kind, t in BAIT_TYPES.items():
        pre = t["prefix"] + "/"
        if pre in path:
            cfg = open_tag(path.split(pre, 1)[1].split("/", 1)[0])
            if cfg and cfg["type"] == kind:
                return cfg
    return None


# --------------------------------------------------------------------------------------
# Hit recording
# --------------------------------------------------------------------------------------
_CAPTURE_HEADERS = ("Referer", "Origin", "Accept-Language", "CF-Connecting-IP", "X-Real-Ip")


def _record_hit(rec: dict, test: bool = False) -> dict:
    now = _now()
    country = request.headers.get("X-Vercel-IP-Country")
    city = request.headers.get("X-Vercel-IP-City")
    evt = {
        "id": uuid.uuid4().hex[:12],
        "ts": now,
        "time": _iso(now),
        "test": test,
        "tracking_id": rec["tracking_id"],
        "type": rec["type"],
        "type_label": BAIT_TYPES[rec["type"]]["label"],
        "label": rec.get("label") or "",
        "token_prefix": mask(rec["token"]),
        "ip": _client_ip(),
        "country": country,
        "city": unquote(city) if city else None,
        "user_agent": (request.headers.get("User-Agent") or "")[:300],
        "method": "TEST" if test else request.method,
        "path": _display_path(rec) if test else _display_path(rec, request.path),
        "headers": {h: request.headers[h][:200] for h in _CAPTURE_HEADERS if h in request.headers},
        "webhook": None,
    }
    if rec.get("webhook_url"):
        evt["webhook"] = send_alert(rec["webhook_url"], evt)
    store.add_event(rec["owner"], evt)
    pk_db.add_event(rec["owner"], evt)
    print(f"[PHANTOMKEY] {'test ' if test else ''}hit on {evt['token_prefix']} "
          f"(tracking_id={rec['tracking_id']}, ip={evt['ip']}, webhook={evt['webhook']})")
    return evt


def _display_path(rec: dict, path: str | None = None) -> str:
    """Shorten the sealed tag so alerts stay readable."""
    if path is None:
        path = urlparse(rec.get("decoy_url") or "").path or BAIT_TYPES[rec["type"]]["prefix"]
    return re.sub(r"/[A-Za-z0-9_-]{60,}(?=/|$)", "/…", path)


# --------------------------------------------------------------------------------------
# Credential extraction
# --------------------------------------------------------------------------------------
_TOKEN_PATTERNS = [
    re.compile(r"sk-proj-[A-Za-z0-9_-]{100,}"),
    re.compile(r"sk-ant-api03-[A-Za-z0-9_-]{90,}"),
    re.compile(r"AKIA[A-Z0-9]{16}"),
    re.compile(r"ghp_[A-Za-z0-9]{36}"),
    re.compile(r"sk_live_51[A-Za-z0-9]{96}"),
    re.compile(r"api_live_[A-Za-z0-9]{32}"),
]
_SIGV4 = re.compile(r"Credential=([A-Z0-9]{16,128})/")
_PARAM_NAMES = ("api_key", "apikey", "key", "token", "access_token", "auth", "X-Amz-Credential")


def _candidates() -> list[str]:
    out: list[str] = []
    auth = request.headers.get("Authorization", "")
    low = auth.lower()
    if low.startswith(("bearer ", "token ")):
        out.append(auth.split(" ", 1)[1].strip())
    elif low.startswith("basic "):
        try:
            user, _, pw = base64.b64decode(auth[6:].strip()).decode("utf-8", "ignore").partition(":")
            out += [user, pw]
        except Exception:
            pass
    m = _SIGV4.search(auth)
    if m:
        out.append(m.group(1))
    for h in ("X-Api-Key", "Api-Key", "X-Auth-Token", "X-Access-Token"):
        if request.headers.get(h):
            out.append(request.headers[h].strip())
    for name in _PARAM_NAMES:
        v = request.args.get(name)
        if v:
            out.append(v.split("/")[0])
    body = request.get_json(silent=True)
    if isinstance(body, dict):
        for name in _PARAM_NAMES:
            v = body.get(name)
            if isinstance(v, str):
                out.append(v)
    blob = " ".join([auth, request.query_string.decode("utf-8", "ignore"),
                     (request.get_data(cache=True, as_text=True) or "")[:8192]])
    for pat in _TOKEN_PATTERNS:
        out += pat.findall(blob)
    seen, uniq = set(), []
    for c in out:
        c = (c or "").strip()
        if c and len(c) <= 256 and c not in seen:
            seen.add(c)
            uniq.append(c)
    return uniq


def _check_hit(kind: str | None = None, tag: str | None = None) -> dict | None:
    """Record an alert if the request carries one of our decoy keys."""
    cands = _candidates()
    if not cands:
        return None
    if tag:
        cfg = open_tag(tag)
        if cfg and (kind is None or cfg["type"] == kind) and cfg["expires_at"] > _now():
            for c in cands:
                if token_matches(cfg["tid"], cfg["type"], c):
                    url = PUBLIC_BASE_URL + request.path
                    return _record_hit(_record_from_cfg(cfg, url))
    for c in cands:  # keys this copy remembers (older keys, or bare keys sent elsewhere)
        rec = store.find_token(c)
        if rec:
            return _record_hit(rec)
    return None


def _split(rest: str | None) -> tuple[str | None, str]:
    if not rest:
        return None, ""
    first, _, tail = rest.partition("/")
    return first, tail


# --------------------------------------------------------------------------------------
# Decoy endpoints
# --------------------------------------------------------------------------------------
_ALL = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"]


@phantomkey_bp.route("/v1/verify", methods=_ALL)
@phantomkey_bp.route("/phantomkey/track", methods=_ALL)
@phantomkey_bp.route("/phantomkey/track/<path:_rest>", methods=_ALL)
def decoy_generic(_rest=None):
    _check_hit()
    return jsonify({"error": "Unauthorized", "message": "Invalid or expired API key.",
                    "request_id": str(uuid.uuid4())}), 401


@phantomkey_bp.route("/svc", methods=_ALL)
@phantomkey_bp.route("/svc/<path:rest>", methods=_ALL)
def decoy_internal(rest=None):
    _check_hit("internal", _split(rest)[0])
    return jsonify({"status": 401, "error": "invalid_credentials",
                    "message": "API key is invalid or has been revoked.", "trace_id": uuid.uuid4().hex}), 401


@phantomkey_bp.route("/openai", methods=_ALL)
@phantomkey_bp.route("/openai/<path:rest>", methods=_ALL)
def decoy_openai(rest=None):
    _check_hit("openai", _split(rest)[0])
    auth = request.headers.get("Authorization", "")
    shown = auth.split(" ", 1)[1][-4:] if " " in auth else ""
    return jsonify({"error": {
        "message": f"Incorrect API key provided: sk-proj-****{shown}. You can find your API key at https://platform.openai.com/account/api-keys.",
        "type": "invalid_request_error", "param": None, "code": "invalid_api_key"}}), 401


@phantomkey_bp.route("/anthropic", methods=_ALL)
@phantomkey_bp.route("/anthropic/<path:rest>", methods=_ALL)
def decoy_anthropic(rest=None):
    _check_hit("anthropic", _split(rest)[0])
    return jsonify({"type": "error", "error": {"type": "authentication_error", "message": "invalid x-api-key"},
                    "request_id": "req_" + uuid.uuid4().hex[:24]}), 401


@phantomkey_bp.route("/aws", methods=_ALL)
@phantomkey_bp.route("/aws/<path:rest>", methods=_ALL)
def decoy_aws(rest=None):
    _check_hit("aws", _split(rest)[0])
    rid = str(uuid.uuid4())
    xml = (
        '<ErrorResponse xmlns="https://sts.amazonaws.com/doc/2011-06-15/">\n'
        "  <Error>\n    <Type>Sender</Type>\n    <Code>InvalidClientTokenId</Code>\n"
        "    <Message>The security token included in the request is invalid.</Message>\n"
        f"  </Error>\n  <RequestId>{rid}</RequestId>\n</ErrorResponse>\n"
    )
    return Response(xml, status=403, mimetype="text/xml", headers={"x-amzn-RequestId": rid})


@phantomkey_bp.route("/gh", methods=_ALL)
@phantomkey_bp.route("/gh/<path:rest>", methods=_ALL)
def decoy_github(rest=None):
    _check_hit("github", _split(rest)[0])
    return jsonify({"message": "Bad credentials", "documentation_url": "https://docs.github.com/rest",
                    "status": "401"}), 401


@phantomkey_bp.route("/stripe", methods=_ALL)
@phantomkey_bp.route("/stripe/<path:rest>", methods=_ALL)
def decoy_stripe(rest=None):
    _check_hit("stripe", _split(rest)[0])
    return jsonify({"error": {"message": "Invalid API Key provided: sk_live_*********************",
                              "type": "invalid_request_error"}}), 401
