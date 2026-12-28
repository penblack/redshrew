"""
Alert delivery for PhantomKey webhooks.

- Slack incoming webhooks and Discord webhooks get a readable message.
- Any other https URL gets a JSON payload, signed with X-RedShrew-Signature
  when PHANTOMKEY_WEBHOOK_SECRET is set.
- Only public https endpoints are allowed, so a webhook URL can't be used to
  reach internal or metadata addresses.
"""
from __future__ import annotations

import hashlib
import hmac
import ipaddress
import json
import os
import socket
from urllib.parse import urlparse

import requests

WEBHOOK_SECRET = os.environ.get("PHANTOMKEY_WEBHOOK_SECRET", "")
TIMEOUT_SECONDS = 3


class WebhookError(ValueError):
    pass


def validate_webhook_url(url: str) -> str:
    """Return the URL if it is a public https endpoint; raise WebhookError otherwise."""
    if not isinstance(url, str) or not url.strip():
        raise WebhookError("Webhook URL is empty.")
    url = url.strip()
    if len(url) > 2048:
        raise WebhookError("Webhook URL is too long.")
    p = urlparse(url)
    if p.scheme != "https" or not p.hostname:
        raise WebhookError("Webhook URL must start with https://")
    if p.username or p.password:
        raise WebhookError("Webhook URL must not contain a username or password.")
    if p.port not in (None, 443):
        raise WebhookError("Webhook URL must use the standard https port.")
    try:
        infos = socket.getaddrinfo(p.hostname, 443, proto=socket.IPPROTO_TCP)
    except socket.gaierror:
        raise WebhookError("Webhook host could not be found.")
    for info in infos:
        ip = ipaddress.ip_address(info[4][0])
        if not ip.is_global:
            raise WebhookError("Webhook URL must point to a public address.")
    return url


def _kind(url: str) -> str:
    host = (urlparse(url).hostname or "").lower()
    if host == "hooks.slack.com":
        return "slack"
    if host in ("discord.com", "discordapp.com", "ptb.discord.com", "canary.discord.com") and "/api/webhooks/" in url:
        return "discord"
    return "json"


def _summary(evt: dict) -> str:
    where = ", ".join(x for x in (evt.get("city"), evt.get("country")) if x)
    lines = [
        ("[TEST] " if evt.get("test") else "") + f"PhantomKey tripped: {evt.get('label') or evt.get('type_label')}",
        f"Key: {evt.get('token_prefix')} ({evt.get('type_label')})",
        f"From: {evt.get('ip') or 'unknown IP'}" + (f" ({where})" if where else ""),
        f"Tool: {evt.get('user_agent') or 'unknown'}",
        f"Request: {evt.get('method')} {evt.get('path')}",
    ]
    return "\n".join(lines)


def send_alert(url: str, evt: dict) -> str:
    """Deliver one alert. Returns a short status string for the dashboard."""
    try:
        url = validate_webhook_url(url)
    except WebhookError as e:
        return f"skipped: {e}"

    kind = _kind(url)
    headers = {"Content-Type": "application/json", "User-Agent": "RedShrew-PhantomKey/1.0"}
    if kind == "slack":
        body = json.dumps({"text": _summary(evt)}).encode()
    elif kind == "discord":
        body = json.dumps({"content": _summary(evt)[:1900]}).encode()
    else:
        payload = {
            "event": "phantomkey.tripped",
            "test": bool(evt.get("test")),
            "tracking_id": evt.get("tracking_id"),
            "label": evt.get("label"),
            "type": evt.get("type"),
            "token_prefix": evt.get("token_prefix"),
            "ts": evt.get("ts"),
            "ip": evt.get("ip"),
            "country": evt.get("country"),
            "city": evt.get("city"),
            "user_agent": evt.get("user_agent"),
            "method": evt.get("method"),
            "path": evt.get("path"),
        }
        body = json.dumps(payload).encode()
        if WEBHOOK_SECRET:
            mac = hmac.new(WEBHOOK_SECRET.encode(), body, hashlib.sha256).hexdigest()
            headers["X-RedShrew-Signature"] = f"sha256={mac}"

    try:
        r = requests.post(url, data=body, headers=headers, timeout=TIMEOUT_SECONDS, allow_redirects=False)
        return "sent" if 200 <= r.status_code < 300 else f"failed: HTTP {r.status_code}"
    except requests.RequestException as e:
        return f"failed: {type(e).__name__}"
