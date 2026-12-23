# backend/app/core/mfa_crypto.py
"""
Versioned symmetric encryption helper for TOTP MFA secrets at rest.
Uses Fernet (AES-128-CBC + HMAC-SHA256) keyed from MFA_ENCRYPTION_KEY (if set)
or deterministically derived via SHA-256 from settings.SECRET_KEY.
"""
from __future__ import annotations

import base64
import hashlib
import os

from cryptography.fernet import Fernet, InvalidToken

from app.core.config import settings

ENC_PREFIX = "enc:v1:"


def _get_fernet() -> Fernet:
    explicit_key = (os.getenv("MFA_ENCRYPTION_KEY") or "").strip()
    if explicit_key:
        raw = hashlib.sha256(explicit_key.encode("utf-8")).digest()
    else:
        raw = hashlib.sha256(f"mfa-at-rest:{settings.SECRET_KEY}".encode("utf-8")).digest()
    return Fernet(base64.urlsafe_b64encode(raw))


def encrypt_mfa_secret(plaintext: str) -> str:
    """Encrypts a TOTP secret for safe database storage. Idempotent for already-encrypted values."""
    clean = (plaintext or "").strip()
    if not clean:
        return ""
    if clean.startswith(ENC_PREFIX):
        return clean
    token = _get_fernet().encrypt(clean.encode("utf-8")).decode("ascii")
    return f"{ENC_PREFIX}{token}"


def decrypt_mfa_secret(stored: str) -> str:
    """
    Decrypts an enc:v1: TOTP secret.
    Safely passes through legacy unprefixed plaintext values during zero-downtime migration.
    """
    clean = (stored or "").strip()
    if not clean:
        return ""
    if not clean.startswith(ENC_PREFIX):
        return clean
    token = clean[len(ENC_PREFIX):].encode("ascii")
    try:
        return _get_fernet().decrypt(token).decode("utf-8")
    except InvalidToken as exc:
        raise ValueError("Unable to decrypt stored MFA secret (key mismatch or corrupted payload).") from exc


def is_encrypted_mfa_secret(stored: str) -> bool:
    return bool(stored and stored.startswith(ENC_PREFIX))
