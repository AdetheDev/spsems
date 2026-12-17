"""
Encrypts secrets that must be read back later (a hosting platform's signing secret or access key).
The key comes from DJANGO_SECRET_KEY, so nothing new needs setting up; changing that key makes the
stored secrets unreadable, and they then have to be entered again.
"""

import os

from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from django.conf import settings

_INFO = b"spsems stored secrets v1"


def _key() -> bytes:
    return HKDF(algorithm=hashes.SHA256(), length=32, salt=None, info=_INFO).derive(
        settings.SECRET_KEY.encode()
    )


def seal(plain: str) -> bytes:
    nonce = os.urandom(12)
    return nonce + AESGCM(_key()).encrypt(nonce, plain.encode(), _INFO)


def unseal(sealed: bytes | memoryview | None) -> str | None:
    """None when there's nothing stored, or when it can't be read (the key changed)."""
    if not sealed:
        return None
    data = bytes(sealed)
    try:
        return AESGCM(_key()).decrypt(data[:12], data[12:], _INFO).decode()
    except Exception:
        return None
