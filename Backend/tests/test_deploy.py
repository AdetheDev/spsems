"""Things that only go wrong once deployed."""

import json
import os
import subprocess
import sys
import tomllib
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from django.db import connection

from core import ratelimit
from core.http import ApiError
from core.models import RateLimit

ROOT = Path(__file__).resolve().parent.parent


def test_pyproject_and_requirements_list_the_same_packages():
    pyproject = tomllib.loads((ROOT / "pyproject.toml").read_text(encoding="utf-8"))
    requirements = (ROOT / "requirements.txt").read_text(encoding="utf-8").split()
    assert sorted(pyproject["project"]["dependencies"]) == sorted(requirements)


@pytest.mark.django_db
def test_rate_limit_blocks_after_the_limit_and_counts_keys_separately():
    for _ in range(3):
        ratelimit.hit("test", "a@example.com", limit=3, window_seconds=86400)
    with pytest.raises(ApiError) as blocked:
        ratelimit.hit("test", "a@example.com", limit=3, window_seconds=86400)
    assert blocked.value.status == 429
    ratelimit.hit("test", "b@example.com", limit=3, window_seconds=86400)
    assert not RateLimit.objects.filter(key_hash__contains="example.com").exists()


@pytest.mark.django_db
def test_rate_limit_clears_finished_windows():
    RateLimit.objects.create(key_hash="old", count=9, expires_at=datetime.now(UTC) - timedelta(minutes=1))
    ratelimit.hit("test", "c", limit=3, window_seconds=86400)
    assert not RateLimit.objects.filter(key_hash="old").exists()


@pytest.mark.django_db
def test_rate_limit_holds_under_simultaneous_attempts():
    # Each thread has its own connection, so these commit for real; the last step cleans up.
    # (A transaction=True test can't be used: its cleanup truncates the append-only audit logs.)
    def attempt(_) -> bool:
        try:
            ratelimit.hit("test", "race", limit=5, window_seconds=86400)
            return True
        except ApiError:
            return False
        finally:
            connection.close()

    def clean_up() -> None:
        RateLimit.objects.all().delete()
        connection.close()

    with ThreadPoolExecutor(8) as pool:
        try:
            assert sum(pool.map(attempt, range(20))) == 5
        finally:
            pool.submit(clean_up).result()


def test_allowed_hosts_take_pasted_urls_and_vercels_own_addresses():
    def hosts(**env: str) -> list[str]:
        code = "import json; from tests.settings import ALLOWED_HOSTS; print(json.dumps(ALLOWED_HOSTS))"
        out = subprocess.run(  # noqa: S603
            [sys.executable, "-c", code], cwd=ROOT, env={**os.environ, **env}, capture_output=True, check=True
        )
        return json.loads(out.stdout)

    pasted = " https://API.example.com/ , other.example.com,"
    assert hosts(ALLOWED_HOSTS=pasted, VERCEL="") == ["api.example.com", "other.example.com"]
    on_vercel = hosts(
        ALLOWED_HOSTS="wrong.example", VERCEL="1", VERCEL_PROJECT_PRODUCTION_URL="api.vercel.app"
    )
    assert "api.vercel.app" in on_vercel
    assert "api.vercel.app" not in hosts(ALLOWED_HOSTS="a.example", VERCEL="", VERCEL_URL="api.vercel.app")
