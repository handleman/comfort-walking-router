"""Saved routes sync API (spec 045): bearer-scoped snapshot GET/PUT.

Every endpoint resolves ``holder_id`` from the ``Authorization: Bearer`` token
via ``saved_store.holder_key`` (the token hash *is* the anonymous holder key),
so a holder can only ever read and merge their own snapshot (AC-3).
"""

from __future__ import annotations

import uuid
from typing import Any

from fastapi import APIRouter, Depends, Header, HTTPException, status
from pydantic import BaseModel, Field

from . import saved_store
from .auth import hash_token
from .repositories import routes as routes_repo

router = APIRouter(prefix="/saved-routes", tags=["saved-routes"])

_UNAUTHORIZED = HTTPException(
    status_code=status.HTTP_401_UNAUTHORIZED,
    detail="Missing or invalid bearer token",
    headers={"WWW-Authenticate": "Bearer"},
)

# Candidate resolver names on the prefs repository, tried in order.
_TOKEN_RESOLVERS: tuple[str, ...] = (
    "get_holder_id_by_token_hash",
    "holder_id_for_token_hash",
    "resolve_holder_id",
    "get_holder_id",
)

def _lookup_holder_id(token_hash: str) -> str | None:
    """Resolve the holder for a token hash, registering it on first use.

    ADR-007 has no accounts: a bearer token's hash *is* the holder id, and the
    `holders` row is what the route/prefs foreign keys point at. A lookup-only
    path (and a `tokens` table that no migration creates) meant every first
    request 401'd against a live database (2026-11-15).
    """
    from .repositories import holders

    return holders.ensure_holder(token_hash)


def _prefs_repo() -> Any:
    from .repositories import prefs

    return prefs


def bearer_holder(
    authorization: str | None = Header(default=None),
) -> str:
    """FastAPI dependency: bearer token -> holder_id (401 when invalid).

    Without a database the saved-routes feature is off: a clean 503, not a 500
    stack trace (035 deployed with no DATABASE_URL on 2026-11-21).
    """
    from . import db as app_db

    if not app_db.DATABASE_URL:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Saved routes are unavailable: DATABASE_URL is not configured",
        )
    if not authorization or not authorization.lower().startswith("bearer "):
        raise _UNAUTHORIZED
    token = authorization.split(" ", 1)[1].strip()
    if not token:
        raise _UNAUTHORIZED
    holder_id = _lookup_holder_id(hash_token(token))
    if not holder_id:
        raise _UNAUTHORIZED
    return holder_id


class SavedRoutePayload(BaseModel):
    request: dict[str, Any]
    response: dict[str, Any]


@router.post("", status_code=status.HTTP_201_CREATED)
def save_route(
    payload: SavedRoutePayload,
    holder_id: str = Depends(bearer_holder),
) -> dict[str, Any]:
    """Save (upsert) a route for the authenticated holder."""
    route_id = str(uuid.uuid4())
    return routes_repo.save_route(
        holder_id, route_id, payload.request, payload.response
    )


@router.get("")
def list_saved_routes(
    holder_id: str = Depends(bearer_holder),
) -> list[dict[str, Any]]:
    """List the authenticated holder's saved routes only."""
    return routes_repo.list_routes(holder_id)


class PrefsPayload(BaseModel):
    # 005 AC-2 / 004 AC-3: the stored value is opaque to this API. The weather
    # preference is a string ("hot"/"cloudy"); older clients sent a mapping.
    default_preference: dict[str, Any] | str | None = None


@router.get("/prefs")
def get_saved_route_prefs(
    holder_id: str = Depends(bearer_holder),
) -> dict[str, Any]:
    """Return the authenticated holder's saved preferences (AC-6)."""
    prefs = _prefs_repo().get_prefs(holder_id)
    if prefs is None:
        return {"holder_id": holder_id, "default_preference": None}
    return prefs


@router.put("/prefs")
def update_saved_route_prefs(
    payload: PrefsPayload,
    holder_id: str = Depends(bearer_holder),
) -> dict[str, Any]:
    """Upsert the authenticated holder's saved preferences (AC-6)."""
    return _prefs_repo().update_prefs(holder_id, payload.model_dump())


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


@router.get("/{route_id}")
def recall_saved_route(
    route_id: str,
    holder_id: str = Depends(bearer_holder),
) -> dict[str, Any]:
    """Recall one saved route; 404 when missing or owned by another holder."""
    route = routes_repo.recall_route(holder_id, route_id)
    if route is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Saved route not found"
        )
    return route


@router.delete("/{route_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_saved_route(
    route_id: str,
    holder_id: str = Depends(bearer_holder),
) -> None:
    """Delete one saved route; 404 when missing or owned by another holder."""
    if not routes_repo.delete_route(holder_id, route_id):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Saved route not found"
        )
