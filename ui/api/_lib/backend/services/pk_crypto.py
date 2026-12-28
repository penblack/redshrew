"""
Stateless PhantomKey keys.

Vercel can run several copies of the API at once and recycles them at will, so
nothing a decoy needs to fire an alert may live only in one copy's memory.

Each decoy therefore carries its own configuration:

- The decoy URL holds a sealed "tag" (AES-GCM with PHANTOMKEY_SECRET): tracking
  id, owner, bait type, expiry, label and webhook URL. Gateway-style URLs with
  an opaque segment are common (e.g. AI gateways), so it doesn't look odd.
- The key itself is derived from the tracking id with HMAC, in the exact format
  of the real service, so any copy of the API can check that the key someone
  presented belongs to that tag.

Any copy of the API, before or after a restart, can recognise a hit and send
the webhook. Only the dashboard's alert history is kept in memory.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import os
import string
import struct
import zlib

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

_SECRET_RAW = os.environ.get("PHANTOMKEY_SECRET", "")
if not _SECRET_RAW:
    print("[phantomkey] PHANTOMKEY_SECRET not set; using an insecure development secret")
    _SECRET_RAW = "redshrew-dev-only-secret-change-me"
_MASTER = hashlib.sha256(_SECRET_RAW.encode("utf-8")).digest()
_ENC_KEY = hmac.new(_MASTER, b"phantomkey/seal/v1", hashlib.sha256).digest()
_TOK_KEY = hmac.new(_MASTER, b"phantomkey/token/v1", hashlib.sha256).digest()
_AEAD = AESGCM(_ENC_KEY)

TYPE_CODES = {"openai": 1, "anthropic": 2, "aws": 3, "github": 4, "stripe": 5, "internal": 6}
CODE_TYPES = {v: k for k, v in TYPE_CODES.items()}
_VERSION = 1

_UPPER_ALNUM = string.ascii_uppercase + string.digits
_MIXED_ALNUM = string.ascii_letters + string.digits
_B64URL = string.ascii_letters + string.digits + "-_"


def _b64e(b: bytes) -> str:
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode("ascii")


def _b64d(s: str) -> bytes:
    return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))


def _stream(tid: bytes, purpose: str, n: int) -> bytes:
    out, i = b"", 0
    while len(out) < n:
        out += hmac.new(_TOK_KEY, tid + purpose.encode() + struct.pack(">I", i), hashlib.sha512).digest()
        i += 1
    return out[:n]


def _chars(tid: bytes, purpose: str, charset: str, n: int) -> str:
    return "".join(charset[b % len(charset)] for b in _stream(tid, purpose, n))


def derive_creds(tid: bytes, kind: str) -> dict:
    """The decoy credential(s) for a tracking id, in the real service's format."""
    if kind == "openai":
        return {
            "token": "sk-proj-" + _chars(tid, "a", _B64URL, 48) + "T3BlbkFJ" + _chars(tid, "b", _B64URL, 48),
            "org": "org-" + _chars(tid, "org", _MIXED_ALNUM, 24),
        }
    if kind == "anthropic":
        return {"token": "sk-ant-api03-" + _chars(tid, "a", _B64URL, 93) + "AA"}
    if kind == "aws":
        return {
            "token": "AKIA" + _chars(tid, "a", _UPPER_ALNUM, 16),
            "secret": _chars(tid, "s", _MIXED_ALNUM + "/+", 40),
        }
    if kind == "github":
        return {"token": "ghp_" + _chars(tid, "a", _MIXED_ALNUM, 36)}
    if kind == "stripe":
        return {"token": "sk_live_51" + _chars(tid, "a", _MIXED_ALNUM, 96)}
    return {"token": "api_live_" + _chars(tid, "a", _MIXED_ALNUM, 32)}


def token_matches(tid: bytes, kind: str, candidate: str) -> bool:
    c = derive_creds(tid, kind)
    return any(hmac.compare_digest(v, candidate) for k, v in c.items() if k in ("token",))


def seal(cfg: dict) -> str:
    """Pack and encrypt a decoy's configuration into a URL-safe tag."""
    label = (cfg.get("label") or "")[:60].encode("utf-8")[:120]
    webhook = (cfg.get("webhook_url") or "").encode("utf-8")
    raw = struct.pack(
        ">B16s16sBII",
        _VERSION,
        cfg["tid"],
        cfg["owner16"],
        TYPE_CODES[cfg["type"]],
        int(cfg["created_at"]),
        int(cfg["expires_at"]),
    ) + struct.pack(">B", len(label)) + label + webhook
    body = zlib.compress(raw, 9)
    nonce = os.urandom(12)
    return _b64e(nonce + _AEAD.encrypt(nonce, body, b"pk1"))


def open_tag(tag: str) -> dict | None:
    """Decrypt a tag; None if it isn't one of ours."""
    if not tag or len(tag) < 60 or len(tag) > 1200:
        return None
    try:
        blob = _b64d(tag)
        raw = zlib.decompress(_AEAD.decrypt(blob[:12], blob[12:], b"pk1"))
        ver, tid, owner16, code, created, expires = struct.unpack(">B16s16sBII", raw[:42])
        if ver != _VERSION or code not in CODE_TYPES:
            return None
        llen = raw[42]
        label = raw[43:43 + llen].decode("utf-8", "ignore")
        webhook = raw[43 + llen:].decode("utf-8", "ignore") or None
        return {
            "tid": tid,
            "tracking_id": tid.hex(),
            "owner16": owner16,
            "owner": owner16.hex(),
            "type": CODE_TYPES[code],
            "created_at": created,
            "expires_at": expires,
            "label": label,
            "webhook_url": webhook,
        }
    except Exception:
        return None


def owner16(owner_key: str) -> bytes:
    return hashlib.sha256(owner_key.encode("utf-8")).digest()[:16]
