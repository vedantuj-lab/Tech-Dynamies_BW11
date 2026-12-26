"""Server-side security utilities for password hashing, PII blind indexing, AEAD encryption, and Evidence Vault hashing."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import secrets
from typing import Any


def _get_env_key(env_var: str) -> bytes:
    raw = os.getenv(env_var, "").strip()
    if raw:
        return hashlib.sha256(raw.encode("utf-8")).digest()
    # Ephemeral process-local key when env var is unset in non-production dev/tests
    return _EPHEMERAL_KEYS.setdefault(env_var, secrets.token_bytes(32))


_EPHEMERAL_KEYS: dict[str, bytes] = {}


def hash_password(password: str) -> str:
    """Hash passwords using scrypt with a per-user 16-byte random salt."""
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt,
        n=2**14,
        r=8,
        p=1,
        dklen=32,
    )
    return f"scrypt${base64.b64encode(salt).decode()}${base64.b64encode(digest).decode()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        scheme, salt_b64, digest_b64 = stored_hash.split("$", 2)
        if scheme != "scrypt":
            return False
        salt = base64.b64decode(salt_b64)
        expected = base64.b64decode(digest_b64)
        actual = hashlib.scrypt(
            password.encode("utf-8"),
            salt=salt,
            n=2**14,
            r=8,
            p=1,
            dklen=32,
        )
        return hmac.compare_digest(actual, expected)
    except Exception:
        return False


def compute_blind_index(value: str, purpose: str = "pii") -> str:
    """Compute a non-reversible HMAC-SHA256 blind index for sensitive attributes."""
    key = _get_env_key("NIYAMSETU_BLIND_INDEX_KEY")
    normalized = f"{purpose}:{value.strip().lower()}".encode("utf-8")
    return hmac.new(key, normalized, hashlib.sha256).hexdigest()


def encrypt_pii_envelope(payload: dict[str, Any], key_bytes: bytes | None = None) -> bytes:
    """Encrypt minimized PII payloads using AES-256-GCM (requires `cryptography`)."""
    raw_json = json.dumps(payload, sort_keys=True, separators=(",", ":")).encode("utf-8")
    key = key_bytes or _get_env_key("NIYAMSETU_PII_ENCRYPTION_KEY")
    try:
        from cryptography.hazmat.primitives.ciphers.aead import AESGCM  # type: ignore

        nonce = secrets.token_bytes(12)
        ciphertext = AESGCM(key).encrypt(nonce, raw_json, b"niyamsetu-pii-v1")
        return b"AESGCM1:" + nonce + ciphertext
    except ImportError as exc:
        raise RuntimeError(
            "cryptography package is required for AES-256-GCM PII envelope encryption."
        ) from exc


def sha256_canonical(payload: Any) -> str:
    encoded = json.dumps(payload, sort_keys=True, separators=(",", ":"), default=str).encode(
        "utf-8"
    )
    return hashlib.sha256(encoded).hexdigest()


def compute_evidence_hmac(record_hash: str, version_num: int) -> str:
    secret = _get_env_key("EVIDENCE_VAULT_HMAC_SECRET")
    msg = f"{record_hash}:{version_num}".encode("utf-8")
    return hmac.new(secret, msg, hashlib.sha256).hexdigest()
