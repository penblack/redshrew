"""
PhantomKey: decoy credentials and the bait files that carry them.

A decoy key on its own is just a string. It only produces an alert when
someone sends it to a RedShrew decoy endpoint, so every key is handed out as
*bait*: a ready-to-plant file in which the key sits next to a base URL that
resolves to one of RedShrew's decoy endpoints, dressed up as the real service.

Each bait type is wired so that the tool an attacker would naturally reach for
sends the key back to RedShrew:

  openai     OPENAI_BASE_URL is honoured by the official OpenAI SDKs
  anthropic  ANTHROPIC_BASE_URL is honoured by the official Anthropic SDKs
  aws        endpoint_url / AWS_ENDPOINT_URL is honoured by AWS CLI v2 and SDKs
  github     GITHUB_API_URL style config for scripts and automation
  stripe     an explicit STRIPE_API_BASE, as many internal wrappers use
  internal   a made-up internal service URL plus its key

Limits (stated in the UI too): if an attacker copies only the key and uses it
against the real provider (for example api.openai.com or AWS itself), the real
provider rejects it and RedShrew never sees the attempt.
"""
from __future__ import annotations

import secrets
import string

_UPPER_ALNUM = string.ascii_uppercase + string.digits
_MIXED_ALNUM = string.ascii_letters + string.digits
_B64URL = string.ascii_letters + string.digits + "-_"


def _rand(charset: str, n: int) -> str:
    return "".join(secrets.choice(charset) for _ in range(n))


BAIT_TYPES: dict[str, dict] = {
    "openai": {
        "label": "OpenAI API key",
        "path": "/api/openai/v1",
        "summary": "An AI key in a .env file. Stolen AI keys are resold and abused within hours.",
    },
    "anthropic": {
        "label": "Anthropic API key",
        "path": "/api/anthropic",
        "summary": "An AI key for agent and app configs, a favourite target for key thieves.",
    },
    "aws": {
        "label": "AWS access key",
        "path": "/api/aws",
        "summary": "A credentials profile whose endpoint points at RedShrew.",
    },
    "github": {
        "label": "GitHub token",
        "path": "/api/gh",
        "summary": "A personal access token for an enterprise-style GitHub API URL.",
    },
    "stripe": {
        "label": "Stripe secret key",
        "path": "/api/stripe/v1",
        "summary": "A live-looking payments key with its API base set in config.",
    },
    "internal": {
        "label": "Internal API key",
        "path": "/api/svc/billing/v2",
        "summary": "A key for a made-up internal service. Fits anywhere.",
    },
}

# Older clients sent "ssh" for the generic key.
TYPE_ALIASES = {"ssh": "internal", "generic": "internal"}


def normalize_type(t) -> str | None:
    if not isinstance(t, str):
        return None
    t = t.strip().lower()
    t = TYPE_ALIASES.get(t, t)
    return t if t in BAIT_TYPES else None


def generate_token(kind: str) -> dict:
    """Return the decoy credential(s) for a bait type."""
    if kind == "openai":
        return {"token": "sk-proj-" + _rand(_B64URL, 48) + "T3BlbkFJ" + _rand(_B64URL, 48)}
    if kind == "anthropic":
        return {"token": "sk-ant-api03-" + _rand(_B64URL, 93) + "AA"}
    if kind == "aws":
        return {
            "token": "AKIA" + _rand(_UPPER_ALNUM, 16),
            "secret": _rand(_MIXED_ALNUM + "/+", 40),
        }
    if kind == "github":
        return {"token": "ghp_" + _rand(_MIXED_ALNUM, 36)}
    if kind == "stripe":
        return {"token": "sk_live_51" + _rand(_MIXED_ALNUM, 96)}
    return {"token": "api_live_" + _rand(_MIXED_ALNUM, 32)}


def build_bait(kind: str, creds: dict, base_url: str, label: str = "") -> dict:
    """Ready-to-plant files plus where-to-plant steps for one decoy key."""
    base = base_url.rstrip("/")
    url = base + BAIT_TYPES[kind]["path"]
    tok = creds["token"]
    note = f"# {label}\n" if label else ""

    files: list[dict] = []
    plant: list[str] = []
    test_cmd = ""

    if kind == "openai":
        files.append({
            "name": ".env",
            "language": "dotenv",
            "content": (
                f"{note}# LLM gateway (prod)\n"
                f"OPENAI_API_KEY={tok}\n"
                f"OPENAI_BASE_URL={url}\n"
                f"OPENAI_ORG_ID=org-{_rand(_MIXED_ALNUM, 24)}\n"
                "LLM_MODEL=gpt-4.1\n"
            ),
        })
        files.append({
            "name": "config/llm.json",
            "language": "json",
            "content": (
                "{\n"
                '  "provider": "openai",\n'
                f'  "api_key": "{tok}",\n'
                f'  "base_url": "{url}",\n'
                '  "model": "gpt-4.1",\n'
                '  "timeout_seconds": 60\n'
                "}\n"
            ),
        })
        plant = [
            "Add the .env lines to a project or server where an intruder would look, such as an old service or a shared dev box.",
            "Keep OPENAI_BASE_URL next to the key: the OpenAI SDKs read it automatically, so anyone who runs code with this .env reaches RedShrew.",
            "Good spots: repos, CI variables, agent configs, backup folders, wiki pages about your AI setup.",
        ]
        test_cmd = f'curl -s {url}/models -H "Authorization: Bearer {tok}"'

    elif kind == "anthropic":
        files.append({
            "name": ".env",
            "language": "dotenv",
            "content": (
                f"{note}# Claude for the support agent\n"
                f"ANTHROPIC_API_KEY={tok}\n"
                f"ANTHROPIC_BASE_URL={url}\n"
                "AGENT_MODEL=claude-sonnet\n"
            ),
        })
        files.append({
            "name": "agent.config.yaml",
            "language": "yaml",
            "content": (
                "llm:\n"
                "  provider: anthropic\n"
                f"  api_key: {tok}\n"
                f"  base_url: {url}\n"
                "  max_tokens: 4096\n"
            ),
        })
        plant = [
            "Add the .env lines to an agent, bot or app repo, or a server that runs one.",
            "Keep ANTHROPIC_BASE_URL next to the key: the Anthropic SDKs read it automatically, so code run with this .env reaches RedShrew.",
            "AI agent and MCP configs are a good fit: a hijacked or curious agent that reaches for the key reveals itself.",
        ]
        test_cmd = f'curl -s {url}/v1/messages -H "x-api-key: {tok}" -H "anthropic-version: 2023-06-01"'

    elif kind == "aws":
        secret = creds.get("secret", "")
        files.append({
            "name": "~/.aws/credentials",
            "language": "ini",
            "content": (
                "[billing-legacy]\n"
                f"aws_access_key_id = {tok}\n"
                f"aws_secret_access_key = {secret}\n"
            ),
        })
        files.append({
            "name": "~/.aws/config",
            "language": "ini",
            "content": (
                "[profile billing-legacy]\n"
                "region = us-east-1\n"
                f"endpoint_url = {url}\n"
            ),
        })
        files.append({
            "name": ".env",
            "language": "dotenv",
            "content": (
                f"{note}AWS_ACCESS_KEY_ID={tok}\n"
                f"AWS_SECRET_ACCESS_KEY={secret}\n"
                f"AWS_ENDPOINT_URL={url}\n"
                "AWS_DEFAULT_REGION=us-east-1\n"
            ),
        })
        plant = [
            "Add both profile files to a home directory on a server or laptop, or append them to existing ones.",
            "Keep endpoint_url (or AWS_ENDPOINT_URL) with the key: AWS CLI v2 and current SDKs use it, so `aws --profile billing-legacy ...` reaches RedShrew.",
            "Limit: if someone copies only the key pair into their own tools, AWS rejects it and RedShrew never sees it. For that case, also plant a real, powerless AWS canary such as one from Canarytokens.org.",
        ]
        test_cmd = (
            f"AWS_ACCESS_KEY_ID={tok} AWS_SECRET_ACCESS_KEY={secret} "
            f"aws sts get-caller-identity --endpoint-url {url}"
        )

    elif kind == "github":
        files.append({
            "name": ".env",
            "language": "dotenv",
            "content": (
                f"{note}# GitHub Enterprise automation\n"
                f"GITHUB_TOKEN={tok}\n"
                f"GITHUB_API_URL={url}\n"
            ),
        })
        files.append({
            "name": "scripts/sync_repos.py",
            "language": "python",
            "content": (
                "import os, requests\n\n"
                f'API = os.getenv("GITHUB_API_URL", "{url}")\n'
                f'TOKEN = os.getenv("GITHUB_TOKEN", "{tok}")\n\n'
                "def list_repos(org):\n"
                '    r = requests.get(f"{API}/orgs/{org}/repos",\n'
                '                     headers={"Authorization": f"token {TOKEN}"})\n'
                "    r.raise_for_status()\n"
                "    return r.json()\n"
            ),
        })
        plant = [
            "Put the .env or the script in a repo, CI job or ops folder.",
            "Scripts that use GITHUB_API_URL send the token to RedShrew.",
            "Limit: a token pasted straight into github.com tools goes to GitHub, not RedShrew, and won't alert.",
        ]
        test_cmd = f'curl -s {url}/user -H "Authorization: token {tok}"'

    elif kind == "stripe":
        files.append({
            "name": ".env",
            "language": "dotenv",
            "content": (
                f"{note}# Payments (live)\n"
                f"STRIPE_SECRET_KEY={tok}\n"
                f"STRIPE_API_BASE={url}\n"
            ),
        })
        files.append({
            "name": "billing/client.py",
            "language": "python",
            "content": (
                "import os, requests\n\n"
                f'BASE = os.getenv("STRIPE_API_BASE", "{url}")\n'
                f'KEY = os.getenv("STRIPE_SECRET_KEY", "{tok}")\n\n'
                "def balance():\n"
                '    return requests.get(f"{BASE}/balance", auth=(KEY, "")).json()\n'
            ),
        })
        plant = [
            "Put the .env or the billing client in a backend repo or on an app server.",
            "Code that uses STRIPE_API_BASE sends the key to RedShrew.",
            "Limit: a key pasted straight into Stripe's own tools goes to Stripe, not RedShrew, and won't alert.",
        ]
        test_cmd = f"curl -s {url}/balance -u {tok}:"

    else:  # internal
        files.append({
            "name": ".env",
            "language": "dotenv",
            "content": (
                f"{note}# billing-core service account\n"
                f"BILLING_API_URL={url}\n"
                f"BILLING_API_KEY={tok}\n"
            ),
        })
        files.append({
            "name": "config/services.json",
            "language": "json",
            "content": (
                "{\n"
                '  "billing": {\n'
                f'    "url": "{url}",\n'
                f'    "api_key": "{tok}"\n'
                "  }\n"
                "}\n"
            ),
        })
        plant = [
            "Put the .env or config anywhere an intruder would look: repos, servers, shared drives, wiki pages.",
            "Anyone who calls the URL with the key reaches RedShrew.",
        ]
        test_cmd = f'curl -s {url}/accounts -H "Authorization: Bearer {tok}"'

    return {"decoy_url": url, "files": files, "plant": plant, "test_command": test_cmd}


def mask(token: str) -> str:
    """Prefix only, for logs and alerts."""
    if not token:
        return "***"
    keep = 12 if token.startswith(("sk-proj-", "sk-ant-")) else 8
    return token[:keep] + "…"
