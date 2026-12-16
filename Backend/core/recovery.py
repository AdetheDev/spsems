"""Two-step recovery codes: generated here, shown once, stored only as keyed hashes."""

import hashlib
import hmac
import re
import secrets

from django.conf import settings

# No 0/O or 1/I, so codes survive being read aloud or copied by hand.
ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
LENGTH = 12
COUNT = 10


def normalize(raw: str) -> str:
    """Strips spaces and dashes and upper-cases: "k7qm-2xpa-91rt" -> "K7QM2XPA91RT"."""
    return re.sub(r"[\s-]", "", raw).upper()


def looks_valid(clean: str) -> bool:
    return re.fullmatch(r"[A-Z0-9]{12}", clean) is not None


def generate(count: int = COUNT) -> list[str]:
    """Codes like K7QM-2XPA-91RT: about 60 bits of randomness each."""
    codes = []
    for _ in range(count):
        code = "".join(secrets.choice(ALPHABET) for _ in range(LENGTH))
        codes.append(f"{code[:4]}-{code[4:8]}-{code[8:]}")
    return codes


def hash_code(code: str) -> str:
    """
    Keyed hash. The codes are random enough that a slow hash adds nothing; the pepper means a
    leaked table alone can't be checked against guesses.
    """
    return hmac.new(
        settings.RECOVERY_CODE_PEPPER.encode(), normalize(code).encode(), hashlib.sha256
    ).hexdigest()
