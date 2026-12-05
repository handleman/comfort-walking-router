import json
import os
import sqlite3
from datetime import datetime
from pathlib import Path
from typing import Any

# Bump when the cached response shape changes; old rows stay in SQLite but are
# never read again (the 2026-11-08 contract change made old geometries invalid).
# v3/v4 (2026-11-15): the explanation gained the OSM comfort line and then the
# weather/auto-preference lines — an older row would hide them (and did, twice).
CACHE_VERSION = "v7"


def cache_file(name: str) -> str:
    """Resolve a cache DB path under CACHE_DIR (default `cache/`), creating it.

    Cache DBs live in a gitignored `cache/` dir instead of the repo root (035
    housekeeping); CACHE_DIR overrides it for a deployed app.
    """
    cache_dir = Path(os.environ.get("CACHE_DIR", "cache"))
    cache_dir.mkdir(parents=True, exist_ok=True)
    return str(cache_dir / name)


class Cache:
    def __init__(self, db_path: str | None = None):
        self.db_path = db_path or cache_file("route-cache.db")
        self._init_db()

    def _init_db(self):
        with sqlite3.connect(self.db_path) as conn:
            conn.execute("""
                CREATE TABLE IF NOT EXISTS route_cache (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            """)
            conn.commit()

    def _make_key(
        self,
        start: str,
        end: str,
        preference: str | None,
        start_coords: tuple[float, float] | None = None,
        end_coords: tuple[float, float] | None = None,
        variant: tuple[object, ...] = (),
    ) -> str:
        key = f"{CACHE_VERSION}|{start}|{end}|{preference or ''}"
        if variant:
            key = f"{key}|{':'.join(str(part) for part in variant)}"
        if start_coords is not None and end_coords is not None:
            # Rounded coords keep float noise from fragmenting the cache (AC-5).
            rounded_start = (round(start_coords[0], 5), round(start_coords[1], 5))
            rounded_end = (round(end_coords[0], 5), round(end_coords[1], 5))
            key = f"{key}|{rounded_start}|{rounded_end}"
        return key

    def get(
        self,
        key: tuple[Any, ...],
    ) -> dict | None:
        # Legacy callers pass 3-tuple keys without coords; tolerate both shapes.
        start, end, preference = key[0], key[1], key[2]
        start_coords = key[3] if len(key) > 3 else None
        end_coords = key[4] if len(key) > 4 else None
        variant = tuple(key[5:]) if len(key) > 5 else ()
        db_key = self._make_key(start, end, preference, start_coords, end_coords, variant)
        with sqlite3.connect(self.db_path) as conn:
            cursor = conn.execute("SELECT value FROM route_cache WHERE key = ?", (db_key,))
            row = cursor.fetchone()
            if row:
                return json.loads(row[0])
        return None

    def set(
        self,
        key: tuple[Any, ...],
        value: dict,
    ) -> None:
        # Legacy callers pass 3-tuple keys without coords; tolerate both shapes.
        start, end, preference = key[0], key[1], key[2]
        start_coords = key[3] if len(key) > 3 else None
        end_coords = key[4] if len(key) > 4 else None
        variant = tuple(key[5:]) if len(key) > 5 else ()
        db_key = self._make_key(start, end, preference, start_coords, end_coords, variant)
        with sqlite3.connect(self.db_path) as conn:
            conn.execute(
                "INSERT OR REPLACE INTO route_cache (key, value) VALUES (?, ?)",
                (db_key, json.dumps(value))
            )
            conn.commit()


GEOCODE_TTL_SECONDS = 300  # 5 minutes


class GeocodeCache:
    def __init__(self, db_path: str = "cache.db"):
        self.db_path = db_path
        self._init_db()

    def _init_db(self):
        with sqlite3.connect(self.db_path) as conn:
            conn.execute("""
                CREATE TABLE IF NOT EXISTS geocode_cache (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL,
                    created_at TIMESTAMP
                )
            """)
            conn.commit()

    def get(self, key: str) -> dict | None:
        with sqlite3.connect(self.db_path) as conn:
            cursor = conn.execute(
                "SELECT value, created_at FROM geocode_cache WHERE key = ?", (key,)
            )
            row = cursor.fetchone()
            if row:
                created_at = datetime.fromisoformat(row[1])
                if (datetime.now() - created_at).total_seconds() <= GEOCODE_TTL_SECONDS:
                    return json.loads(row[0])
        return None

    def set(self, key: str, value: dict) -> None:
        with sqlite3.connect(self.db_path) as conn:
            conn.execute(
                "INSERT OR REPLACE INTO geocode_cache (key, value, created_at) VALUES (?, ?, ?)",
                (key, json.dumps(value), datetime.now())
            )
            conn.commit()