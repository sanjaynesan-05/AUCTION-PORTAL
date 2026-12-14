"""Safety guard for the backend tests.

These tests DELETE all teams, players and bids in whatever database DATABASE_URL
points at. They only run when you opt in explicitly, so `pytest` can never wipe
your real auction data by accident:

    $env:DATABASE_URL = "postgresql+asyncpg://...throwaway test db..."
    $env:ALLOW_DESTRUCTIVE_DB_TESTS = "1"
    python -m pytest
"""
import os

import pytest


def pytest_collection_modifyitems(config, items):
    if os.getenv("ALLOW_DESTRUCTIVE_DB_TESTS") == "1":
        return
    skip = pytest.mark.skip(
        reason="Destructive DB tests: set ALLOW_DESTRUCTIVE_DB_TESTS=1 and point DATABASE_URL at a throwaway database"
    )
    for item in items:
        item.add_marker(skip)
