"""JSON-file backed sync store for saved routes and preferences.

The browser remains the durable store; this module is only its bearer-scoped
backup/transfer cache.  All public functions are synchronous: FastAPI should
call them from sync endpoints so filesystem work runs in its threadpool.
"""

from __future__ import annotations

import copy
import fcntl
import hashlib
import json
import os
import tempfile
import threading
from collections.abc import Callable, Iterable, Iterator, Mapping
from contextlib import contextmanager
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

SAVED_ROUTES_FILE = os.environ.get(
    "SAVED_ROUTES_FILE", "data/saved_routes.json"
)
_STORE_VERSION = 1

# flock coordinates processes; this lock also coordinates threads using
# separate lock-file descriptors inside the single uvicorn worker.
_THREAD_LOCK = threading.RLock()


class CorruptStoreError(RuntimeError):
    """The saved-routes file exists but is not a valid store document."""


# Descriptive compatibility aliases for callers that prefer a longer name.
CorruptSavedStoreError = CorruptStoreError
SavedStoreCorruptError = CorruptStoreError


def _mutate_holder(
    holder: str, mutate: Callable[[dict[str, Any]], Any]
) -> Any:
    """Apply one locked update; all public store operations stay synchronous."""
    """Apply one synchronous, locked update to a holder's JSON record."""
    path = _store_path()
    with _locked(path):
        document = _read_unlocked(path)
        holders = document["holders"]
        key = holder_key(holder)
        record = holders.get(key)
        if record is None:
            record = _empty_holder()
            holders[key] = record
        result = mutate(record)
        record["revision"] = _version(record) + 1
        _write_unlocked(path, document)
        return copy.deepcopy(result)


def _legacy_route(holder_id: str, route: Mapping[str, Any]) -> dict[str, Any]:
    result = copy.deepcopy(dict(route))
    result["holder_id"] = holder_id
    return result


def save_route(
    holder_id: str,
    route_id: str,
    request: dict[str, Any],
    response: dict[str, Any],
) -> dict[str, Any]:
    """Insert or update a route using the same document as snapshot sync."""
    timestamp = datetime.now(UTC).isoformat()

    def update(record: dict[str, Any]) -> dict[str, Any]:
        routes = record["routes"]
        previous = routes.get(route_id)
        version = _version(previous) + 1 if previous is not None else 1
        route = dict(previous) if previous is not None else {}
        route.update(
            {
                "id": route_id,
                "version": version,
                "updated_at": timestamp,
                "last_accessed_at": timestamp,
                "request": copy.deepcopy(request),
                "response": copy.deepcopy(response),
            }
        )
        route.setdefault("created_at", timestamp)
        routes[route_id] = route
        return _legacy_route(holder_id, route)

    result = _mutate_holder(holder_id, update)
    assert isinstance(result, dict)
    return result


def list_routes(holder_id: str) -> list[dict[str, Any]]:
    """List only the holder's routes, newest first."""
    routes = snapshot(holder_id)["routes"].values()
    ordered = sorted(
        routes,
        key=lambda route: _timestamp_key(
            route.get("created_at") or route.get("updated_at")
        ),
        reverse=True,
    )
    return [_legacy_route(holder_id, route) for route in ordered]


def recall_route(holder_id: str, route_id: str) -> dict[str, Any] | None:
    """Return a holder's route and refresh its retention timestamp."""
    timestamp = datetime.now(UTC).isoformat()

    def update(record: dict[str, Any]) -> dict[str, Any] | None:
        route = record["routes"].get(route_id)
        if route is None:
            return None
        route["last_accessed_at"] = timestamp
        return _legacy_route(holder_id, route)

    result = _mutate_holder(holder_id, update)
    return result if isinstance(result, dict) else None


def delete_route(holder_id: str, route_id: str) -> bool:
    """Delete a holder's route without affecting any other holder."""
    def update(record: dict[str, Any]) -> bool:
        return record["routes"].pop(route_id, None) is not None

    return bool(_mutate_holder(holder_id, update))


def get_prefs(holder_id: str) -> dict[str, Any] | None:
    """Return local preferences, or ``None`` when none have been saved."""
    prefs = snapshot(holder_id)["prefs"]
    if not prefs:
        return None
    result = copy.deepcopy(prefs)
    result["holder_id"] = holder_id
    return result


def update_prefs(holder_id: str, prefs: dict[str, Any]) -> dict[str, Any]:
    """Replace a holder's local preferences and return the saved value."""
    def update(record: dict[str, Any]) -> dict[str, Any]:
        record["prefs"] = copy.deepcopy(prefs)
        result = copy.deepcopy(prefs)
        result["holder_id"] = holder_id
        return result

    result = _mutate_holder(holder_id, update)
    assert isinstance(result, dict)
    return result


def _accessed_at(route: Mapping[str, Any]) -> datetime | None:
    for field in ("last_accessed_at", "updated_at", "created_at"):
        value = route.get(field)
        if not isinstance(value, str):
            continue
        try:
            parsed = datetime.fromisoformat(value)
        except ValueError:
            continue
        return parsed.replace(tzinfo=UTC) if parsed.tzinfo is None else parsed
    return None


def sweep_expired_routes() -> int:
    """Delete routes older than 90 days across all local holders."""
    cutoff = datetime.now(UTC).timestamp() - 90 * 24 * 60 * 60
    path = _store_path()
    with _locked(path):
        document = _read_unlocked(path)
        deleted = 0
        for record in document["holders"].values():
            routes = record["routes"]
            expired = [
                route_id
                for route_id, route in routes.items()
                if (accessed := _accessed_at(route)) is not None
                and accessed.timestamp() < cutoff
            ]
            for route_id in expired:
                del routes[route_id]
            deleted += len(expired)
        if deleted:
            _write_unlocked(path, document)
        return deleted


def holder_key(token_or_hash: str) -> str:
    """Return the anonymous holder key, never storing a bearer token itself.

    API dependencies normally pass ``auth.hash_token(token)`` here.  Accepting
    that hash directly avoids hashing it twice; raw tokens are hashed as a
    convenience for non-HTTP callers.
    """

    value = token_or_hash.strip()
    if not value:
        raise ValueError("holder must not be empty")
    if len(value) == 64:
        try:
            bytes.fromhex(value)
        except ValueError:
            pass
        else:
            return value.lower()
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def _store_path() -> Path:
    # Read the environment at call time so tests and process configuration can
    # select a file without re-importing this module.  The module constant is
    # also intentionally patchable.
    configured = os.environ.get("SAVED_ROUTES_FILE")
    return Path(configured or SAVED_ROUTES_FILE)


def _empty_holder() -> dict[str, Any]:
    return {"routes": {}, "prefs": {}, "revision": 0}


def _empty_document() -> dict[str, Any]:
    return {"version": _STORE_VERSION, "holders": {}}


def _version(record: Mapping[str, Any]) -> int:
    value = record.get("version", 0)
    if isinstance(value, bool) or not isinstance(value, int) or value < 0:
        raise ValueError("version must be a non-negative integer")
    return value


def _validate_document(document: Any) -> dict[str, Any]:
    if not isinstance(document, dict):
        raise TypeError("store root must be an object")
    if document.get("version") != _STORE_VERSION:
        raise ValueError("unsupported store version")
    holders = document.get("holders")
    if not isinstance(holders, dict):
        raise TypeError("holders must be an object")

    for key, record in holders.items():
        if not isinstance(key, str) or not key:
            raise ValueError("holder keys must be non-empty strings")
        if not isinstance(record, dict):
            raise TypeError("holder record must be an object")
        routes = record.get("routes", {})
        prefs = record.get("prefs", {})
        revision = record.get("revision", 0)
        if not isinstance(routes, dict) or not isinstance(prefs, dict):
            raise TypeError("routes and prefs must be objects")
        if (
            isinstance(revision, bool)
            or not isinstance(revision, int)
            or revision < 0
        ):
            raise ValueError("revision must be a non-negative integer")
        for route_id, route in routes.items():
            if not isinstance(route_id, str) or not isinstance(route, dict):
                raise TypeError("routes must map string ids to objects")
            _version(route)
        _version(prefs)
        # Fill defaults for old/minimal but otherwise valid holder records.
        record["routes"] = routes
        record["prefs"] = prefs
        record["revision"] = revision
    return document


def _read_unlocked(path: Path) -> dict[str, Any]:
    try:
        with path.open("r", encoding="utf-8") as stream:
            document = json.load(stream)
    except FileNotFoundError:
        return _empty_document()
    except (json.JSONDecodeError, UnicodeDecodeError) as exc:
        raise CorruptStoreError(f"Corrupt saved-routes file: {path}") from exc

    try:
        return _validate_document(document)
    except (TypeError, ValueError) as exc:
        raise CorruptStoreError(f"Corrupt saved-routes file: {path}") from exc


def _write_unlocked(path: Path, document: Mapping[str, Any]) -> None:
    """Atomically replace ``path`` using a temporary file in the same directory."""

    temporary_name: str | None = None
    try:
        with tempfile.NamedTemporaryFile(
            mode="w",
            encoding="utf-8",
            dir=path.parent,
            prefix=f".{path.name}.",
            suffix=".tmp",
            delete=False,
        ) as stream:
            temporary_name = stream.name
            json.dump(
                document,
                stream,
                ensure_ascii=False,
                sort_keys=True,
                separators=(",", ":"),
            )
            stream.write("\n")
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temporary_name, path)
        temporary_name = None
    finally:
        if temporary_name is not None:
            try:
                os.unlink(temporary_name)
            except FileNotFoundError:
                pass


@contextmanager
def _locked(path: Path) -> Iterator[None]:
    with _THREAD_LOCK:
        path.parent.mkdir(parents=True, exist_ok=True)
        lock_path = path.with_name(f"{path.name}.lock")
        with lock_path.open("a+b") as lock_file:
            fcntl.flock(lock_file.fileno(), fcntl.LOCK_EX)
            try:
                yield
            finally:
                fcntl.flock(lock_file.fileno(), fcntl.LOCK_UN)


def snapshot(holder: str) -> dict[str, Any]:
    """Return an isolated ``{routes, prefs, revision}`` holder snapshot."""

    key = holder_key(holder)
    path = _store_path()
    with _locked(path):
        document = _read_unlocked(path)
        record = document["holders"].get(key, _empty_holder())
        return copy.deepcopy(record)


def _timestamp_key(value: Any) -> tuple[int, float, str]:
    """Produce comparable ISO-8601 keys, with deterministic invalid fallbacks."""

    if not isinstance(value, str) or not value:
        return (0, 0.0, "")
    try:
        parsed = datetime.fromisoformat(value)
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=UTC)
        return (1, parsed.timestamp(), value)
    except (ValueError, OverflowError, OSError):
        # Client timestamps are only a tie-breaker, never a trusted clock.
        return (0, 0.0, value)


def _lww_key(
    record: Mapping[str, Any], fallback_id: str = ""
) -> tuple[int, tuple[int, float, str], str]:
    identifier = record.get("id", fallback_id)
    if not isinstance(identifier, str):
        identifier = str(identifier)
    return (
        _version(record),
        _timestamp_key(record.get("updated_at")),
        identifier,
    )


def _incoming_routes(
    routes: Mapping[str, Mapping[str, Any]]
    | Iterable[Mapping[str, Any]]
    | None,
) -> list[tuple[str, dict[str, Any]]]:
    """Normalize both the wire object and a convenient iterable of routes."""

    if routes is None:
        return []
    entries: Iterable[tuple[str | None, Mapping[str, Any]]]
    if isinstance(routes, Mapping):
        entries = routes.items()
    elif isinstance(routes, Iterable) and not isinstance(
        routes, (str, bytes, bytearray)
    ):
        entries = ((None, route) for route in routes)
    else:
        raise TypeError("routes must be an object or an iterable of objects")

    normalized: list[tuple[str, dict[str, Any]]] = []
    for key, value in entries:
        if not isinstance(value, Mapping):
            raise TypeError("each route must be an object")
        route = copy.deepcopy(dict(value))
        route_id = route.get("id", key)
        if not isinstance(route_id, str) or not route_id:
            raise ValueError("each route requires a non-empty string id")
        if key is not None and route.get("id", key) != key:
            raise ValueError("route id does not match its object key")
        # Keep the caller's route shape: the keyed server representation need
        # not duplicate ``id`` inside every route value.
        _version(route)
        normalized.append((route_id, route))
    return normalized


def merge(
    holder: str,
    routes: Mapping[str, Mapping[str, Any]]
    | Iterable[Mapping[str, Any]]
    | None = None,
    prefs: Mapping[str, Any] | None = None,
    deleted_ids: Iterable[str] | None = None,
) -> dict[str, Any]:
    """Merge one push and return the canonical holder snapshot.

    Routes and prefs use version-max last-writer-wins.  Equal versions compare
    ``updated_at`` and then id; deletes are applied last.  A successful push
    advances the holder revision exactly once, including a delete-only push.
    """

    key = holder_key(holder)
    incoming = _incoming_routes(routes)
    if prefs is not None and not isinstance(prefs, Mapping):
        raise TypeError("prefs must be an object")
    incoming_prefs = copy.deepcopy(dict(prefs)) if prefs is not None else {}
    _version(incoming_prefs)
    if deleted_ids is None:
        deletions: list[str] = []
    elif isinstance(deleted_ids, (str, bytes, bytearray)):
        raise TypeError("deleted_ids must be an iterable of route ids")
    else:
        deletions = list(deleted_ids)
    if any(not isinstance(route_id, str) or not route_id for route_id in deletions):
        raise ValueError("deleted_ids must contain non-empty string ids")

    path = _store_path()
    with _locked(path):
        document = _read_unlocked(path)
        holders = document["holders"]
        record = copy.deepcopy(holders.get(key, _empty_holder()))
        current_routes: dict[str, dict[str, Any]] = record["routes"]

        for route_id, candidate in incoming:
            current = current_routes.get(route_id)
            if current is None or _lww_key(candidate, route_id) > _lww_key(
                current, route_id
            ):
                current_routes[route_id] = candidate

        current_prefs: dict[str, Any] = record["prefs"]
        if incoming_prefs and (
            not current_prefs
            or _lww_key(incoming_prefs) > _lww_key(current_prefs)
        ):
            record["prefs"] = incoming_prefs

        for route_id in deletions:
            current_routes.pop(route_id, None)

        record["revision"] += 1
        holders[key] = record
        _write_unlocked(path, document)
        return copy.deepcopy(record)


__all__ = [
    "SAVED_ROUTES_FILE",
    "CorruptSavedStoreError",
    "CorruptStoreError",
    "SavedStoreCorruptError",
    "delete_route",
    "get_prefs",
    "holder_key",
    "list_routes",
    "merge",
    "recall_route",
    "save_route",
    "snapshot",
    "sweep_expired_routes",
    "update_prefs",
]
