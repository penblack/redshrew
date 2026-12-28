"""
Storage for PhantomKey keys and alert events.

Default: process memory, per copy of the API. Decoys themselves don't depend
on it (see pk_crypto); it only holds the dashboard's alert history and a key
list, which are best effort until a shared store is configured. If REDIS_URL is set, the same data is kept in Redis
(JSON values) and survives restarts; nothing else needs to change.
"""
from __future__ import annotations

import hashlib
import json
import os
import threading
import time
from collections import OrderedDict, deque

MAX_KEYS = 10_000          # oldest keys are evicted past this
MAX_EVENTS_PER_OWNER = 300
MAX_KEYS_PER_OWNER = 100


def owner_hash(owner_key: str) -> str:
    """Matches the owner id sealed into decoy tags (first 16 bytes of SHA-256)."""
    return hashlib.sha256(owner_key.encode("utf-8")).digest()[:16].hex()


class MemoryStore:
    persistent = False

    def __init__(self):
        self._lock = threading.Lock()
        self.keys: "OrderedDict[str, dict]" = OrderedDict()   # tracking_id -> record
        self.tokens: dict[str, str] = {}                        # token -> tracking_id
        self.events: dict[str, deque] = {}                      # owner_hash -> events

    def save_key(self, rec: dict) -> None:
        with self._lock:
            self.keys[rec["tracking_id"]] = rec
            self.tokens[rec["token"]] = rec["tracking_id"]
            while len(self.keys) > MAX_KEYS:
                _, old = self.keys.popitem(last=False)
                self.tokens.pop(old.get("token"), None)

    def get_key(self, tracking_id: str) -> dict | None:
        rec = self.keys.get(tracking_id)
        if rec and rec.get("expires_at") and time.time() > rec["expires_at"]:
            return None
        return rec

    def find_token(self, token: str) -> dict | None:
        tid = self.tokens.get(token)
        return self.get_key(tid) if tid else None

    def update_key(self, rec: dict) -> None:
        with self._lock:
            if rec["tracking_id"] in self.keys:
                self.keys[rec["tracking_id"]] = rec

    def delete_key(self, tracking_id: str) -> None:
        with self._lock:
            rec = self.keys.pop(tracking_id, None)
            if rec:
                self.tokens.pop(rec.get("token"), None)

    def owner_keys(self, oh: str) -> list[dict]:
        now = time.time()
        return [
            r for r in self.keys.values()
            if r.get("owner") == oh and not (r.get("expires_at") and now > r["expires_at"])
        ]

    def add_event(self, oh: str, evt: dict) -> None:
        with self._lock:
            self.events.setdefault(oh, deque(maxlen=MAX_EVENTS_PER_OWNER)).appendleft(evt)

    def owner_events(self, oh: str, limit: int = 100) -> list[dict]:
        return list(self.events.get(oh, ()))[:limit]


class RedisStore:
    persistent = True

    def __init__(self, client):
        self.r = client

    def save_key(self, rec: dict) -> None:
        ttl = int(rec["expires_at"] - time.time()) if rec.get("expires_at") else None
        p = self.r.pipeline()
        p.set(f"pk:key:{rec['tracking_id']}", json.dumps(rec), ex=ttl)
        p.set(f"pk:tok:{rec['token']}", rec["tracking_id"], ex=ttl)
        p.sadd(f"pk:owner:{rec['owner']}", rec["tracking_id"])
        p.execute()

    def get_key(self, tracking_id: str) -> dict | None:
        raw = self.r.get(f"pk:key:{tracking_id}")
        return json.loads(raw) if raw else None

    def find_token(self, token: str) -> dict | None:
        tid = self.r.get(f"pk:tok:{token}")
        return self.get_key(tid) if tid else None

    def update_key(self, rec: dict) -> None:
        ttl = self.r.ttl(f"pk:key:{rec['tracking_id']}")
        self.r.set(f"pk:key:{rec['tracking_id']}", json.dumps(rec), ex=ttl if ttl and ttl > 0 else None)

    def delete_key(self, tracking_id: str) -> None:
        rec = self.get_key(tracking_id)
        if rec:
            self.r.delete(f"pk:key:{tracking_id}", f"pk:tok:{rec['token']}")
            self.r.srem(f"pk:owner:{rec['owner']}", tracking_id)

    def owner_keys(self, oh: str) -> list[dict]:
        out = []
        for tid in self.r.smembers(f"pk:owner:{oh}"):
            rec = self.get_key(tid)
            if rec:
                out.append(rec)
            else:
                self.r.srem(f"pk:owner:{oh}", tid)
        return out

    def add_event(self, oh: str, evt: dict) -> None:
        k = f"pk:events:{oh}"
        self.r.lpush(k, json.dumps(evt))
        self.r.ltrim(k, 0, MAX_EVENTS_PER_OWNER - 1)

    def owner_events(self, oh: str, limit: int = 100) -> list[dict]:
        return [json.loads(x) for x in self.r.lrange(f"pk:events:{oh}", 0, limit - 1)]


def make_store():
    url = os.environ.get("REDIS_URL")
    if url:
        try:
            import redis  # noqa: WPS433

            client = redis.Redis.from_url(url, decode_responses=True, socket_timeout=2)
            client.ping()
            print("[phantomkey] using Redis store")
            return RedisStore(client)
        except Exception as e:  # fall back rather than fail requests
            print(f"[phantomkey] Redis unavailable, using memory: {e!r}")
    return MemoryStore()


store = make_store()
