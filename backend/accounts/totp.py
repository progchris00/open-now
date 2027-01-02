"""Time-based one-time codes for admin sign-in (RFC 6238, S2-01.1).

Six digits, 30-second steps, HMAC-SHA1: what every authenticator app
(Google Authenticator, Microsoft Authenticator, Aegis, 1Password ...) uses.
Written with the standard library only; no extra package.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import secrets
import struct
import time
from urllib.parse import quote

STEP_SECONDS = 30
DIGITS = 6
ISSUER = "Openow"


def new_secret() -> str:
    """A random 160-bit secret, base32 as authenticator apps expect."""
    return base64.b32encode(secrets.token_bytes(20)).decode().rstrip("=")


def _key(secret: str) -> bytes:
    padded = secret.upper() + "=" * (-len(secret) % 8)
    return base64.b32decode(padded)


def totp(secret: str, step: int) -> str:
    """The code for one 30-second step (RFC 4226 dynamic truncation)."""
    digest = hmac.new(_key(secret), struct.pack(">Q", step), hashlib.sha1).digest()
    offset = digest[-1] & 0x0F
    number = struct.unpack(">I", digest[offset : offset + 4])[0] & 0x7FFFFFFF
    return str(number % 10**DIGITS).zfill(DIGITS)


def current_step(now: float | None = None) -> int:
    return int(now if now is not None else time.time()) // STEP_SECONDS


def matching_step(
    secret: str, code: str, *, after: int, now: float | None = None
) -> int | None:
    """The step the code belongs to, allowing one step of clock drift either
    way, or None. Steps at or before `after` (already used) never match."""
    code = code.strip()
    if len(code) != DIGITS or not code.isdigit():
        return None
    here = current_step(now)
    for step in (here - 1, here, here + 1):
        if step > after and hmac.compare_digest(totp(secret, step), code):
            return step
    return None


def otpauth_url(secret: str, account: str) -> str:
    """The link (or QR code content) that adds the secret to an app."""
    label = quote(f"{ISSUER}:{account}", safe=":")
    return (
        f"otpauth://totp/{label}?secret={secret}&issuer={ISSUER}"
        f"&digits={DIGITS}&period={STEP_SECONDS}"
    )
