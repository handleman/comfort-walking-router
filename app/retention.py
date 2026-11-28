"""Purge locally saved routes that have not been accessed for 90 days."""

from __future__ import annotations

from . import saved_store


def sweep_expired_routes() -> int:
    """Delete expired routes from the JSON store; leave preferences intact."""
    return saved_store.sweep_expired_routes()
