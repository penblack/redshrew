"""
Shared alert history for PhantomKey, kept in Supabase.

The tables live in a private `redshrew` schema that the Supabase API does not
expose. This server reaches them only through the public.redshrew_* functions,
which check REDSHREW_DB_TOKEN (its SHA-256 is stored in redshrew.api_tokens).

Everything here is best effort: if the database is unset or unreachable the
API keeps working from memory, and decoys and webhooks never depend on it.
"""
from __future__ import annotations

import os

import requests

URL = os.environ.get("REDSHREW_SUPABASE_URL", "").rstrip("/")
KEY = os.environ.get("REDSHREW_SUPABASE_KEY", "")
TOKEN = os.environ.get("REDSHREW_DB_TOKEN", "")
TIMEOUT = 2.5

_session = requests.Session()


def enabled() -> bool:
    return bool(URL and KEY and TOKEN)


def _rpc(name: str, args: dict):
    if not enabled():
        return None
    try:
        r = _session.post(
            f"{URL}/rest/v1/rpc/{name}",
            json={"token": TOKEN, **args},
            headers={"apikey": KEY, "Authorization": f"Bearer {KEY}", "Content-Type": "application/json"},
            timeout=TIMEOUT,
        )
        if r.status_code >= 300:
            print(f"[pk_db] {name} failed: HTTP {r.status_code}")
            return None
        return r.json() if r.content else True
    except Exception as e:  # network, JSON
        print(f"[pk_db] {name} failed: {type(e).__name__}")
        return None


def save_key(owner: str, tracking_id: str, decoy_url: str, created_at: int, expires_at: int) -> bool:
    return _rpc("redshrew_save_key", {"owner": owner, "tracking_id": tracking_id, "decoy_url": decoy_url,
                                      "created_at": int(created_at), "expires_at": int(expires_at)}) is not None


def owner_keys(owner: str) -> list[dict] | None:
    out = _rpc("redshrew_owner_keys", {"owner": owner})
    return out if isinstance(out, list) else None


def delete_key(owner: str, tracking_id: str) -> bool:
    return _rpc("redshrew_delete_key", {"owner": owner, "tracking_id": tracking_id}) is not None


def add_event(owner: str, evt: dict) -> bool:
    return _rpc("redshrew_add_event", {"owner": owner, "evt": evt}) is not None


def owner_events(owner: str, limit: int = 100) -> list[dict] | None:
    out = _rpc("redshrew_owner_events", {"owner": owner, "lim": int(limit)})
    return out if isinstance(out, list) else None
