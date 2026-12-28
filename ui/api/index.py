"""
Vercel Python Function entrypoint for the RedShrew API.

Next.js rewrites every /api/* request here in production (see next.config.ts),
and Flask routes on the original path, so /api/status, /api/phantomkey/start,
/api/v1/verify, etc. all resolve to the blueprints in _lib/backend.

Folders that start with "_" are not turned into separate functions by Vercel,
so the backend package lives in api/_lib.
"""
import os
import sys

_LIB = os.path.join(os.path.dirname(os.path.abspath(__file__)), "_lib")
if _LIB not in sys.path:
    sys.path.insert(0, _LIB)

from app import app  # noqa: E402  (WSGI app picked up by Vercel)
