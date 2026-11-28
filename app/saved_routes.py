"""Saved routes sync API (spec 045): bearer-scoped snapshot GET/PUT.

The browser is the durable store; this router only exposes the JSON-file sync
cache. ``store_holder`` hashes the anonymous bearer token and needs no
database, so the endpoint works on the free deployment.
"""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, Header, HTTPException, status
from pydantic import BaseModel, Field

from . import saved_store
from .auth import hash_token

router = APIRouter(prefix="/saved-routes", tags=["saved-routes"])

_UNAUTHORIZED = HTTPException(
    status_code=status.HTTP_401_UNAUTHORIZED,
    detail="Missing or invalid bearer token",
    headers={"WWW-Authenticate": "Bearer"},
)


def store_holder(
    authorization: str | None = Header(default=None),
) -> str:
    """Bearer token -> holder key for the JSON store (no database needed)."""
    if not authorization or not authorization.lower().startswith("bearer "):
        raise _UNAUTHORIZED
    token = authorization.split(" ", 1)[1].strip()
    if not token:
        raise _UNAUTHORIZED
    return saved_store.holder_key(hash_token(token))


class SnapshotPayload(BaseModel):
    """One bearer-scoped push of the browser's saved-routes state."""

    routes: dict[str, dict[str, Any]] = Field(default_factory=dict)
    prefs: dict[str, Any] = Field(default_factory=dict)
    deleted_ids: list[str] = Field(default_factory=list)


@router.get("/snapshot")
def get_saved_routes_snapshot(
    holder_id: str = Depends(store_holder),
) -> dict[str, Any]:
    """Return the authenticated holder's canonical JSON-store snapshot."""
    return saved_store.snapshot(holder_id)


@router.put("/snapshot")
def merge_saved_routes_snapshot(
    payload: SnapshotPayload,
    holder_id: str = Depends(store_holder),
) -> dict[str, Any]:
    """Apply LWW updates and acknowledged deletes for the bearer holder."""
    return saved_store.merge(
        holder_id,
        routes=payload.routes,
        prefs=payload.prefs,
        deleted_ids=payload.deleted_ids,
    )
