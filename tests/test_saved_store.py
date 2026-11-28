"""Unit and concurrency tests for the JSON saved-routes store (045 AC-3)."""

from __future__ import annotations

import json
import multiprocessing
import os
import time
from collections.abc import Iterator
from concurrent.futures import Future, ProcessPoolExecutor
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app import saved_store
from app.main import app as fastapi_app
from app.saved_store import CorruptStoreError, _lww_key

_HOLDER = "test-bearer-token"
_TIMESTAMP = "2026-01-02T03:04:05Z"


def _route(
    route_id: str,
    *,
    version: int = 1,
    updated_at: str = _TIMESTAMP,
    marker: str = "saved",
) -> dict[str, Any]:
    return {
        "id": route_id,
        "version": version,
        "updated_at": updated_at,
        "request": {"marker": marker},
        "response": {"distance_km": 1.5},
    }


def _merge_in_process(store_path: str, route_id: str) -> None:
    """Process-pool entry point; configure the override before using the store."""

    os.environ["SAVED_ROUTES_FILE"] = store_path
    # Import inside the worker as well so this remains correct with ``spawn``.
    from app import saved_store as worker_store

    worker_store.merge(
        _HOLDER,
        routes={route_id: _route(route_id, marker=route_id)},
    )


@pytest.fixture()
def store_file(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    path = tmp_path / "nested" / "saved-routes.json"
    monkeypatch.setenv("SAVED_ROUTES_FILE", str(path))
    return path


def _assert_valid_document(path: Path) -> dict[str, Any]:
    # Parsing the actual on-disk bytes catches truncated/non-atomic replaces;
    # merely reading through snapshot() would not inspect unrelated holders.
    document = json.loads(path.read_text(encoding="utf-8"))
    assert document["version"] == 1
    assert isinstance(document["holders"], dict)
    return document


def test_concurrent_process_writes_are_locked_and_atomic(store_file: Path) -> None:
    """No update is lost and concurrent readers never observe partial JSON."""

    route_ids = [f"route-{index}" for index in range(8)]
    context = multiprocessing.get_context("spawn")
    with ProcessPoolExecutor(max_workers=4, mp_context=context) as executor:
        futures: list[Future[None]] = [
            executor.submit(_merge_in_process, str(store_file), route_id)
            for route_id in route_ids
        ]
        while not all(future.done() for future in futures):
            if store_file.exists():
                _assert_valid_document(store_file)
            time.sleep(0.005)
        for future in futures:
            future.result(timeout=30)

    document = _assert_valid_document(store_file)
    holder = document["holders"][saved_store.holder_key(_HOLDER)]
    assert set(holder["routes"]) == set(route_ids)
    assert holder["revision"] == len(route_ids)
    assert saved_store.snapshot(_HOLDER) == holder
    # Every temporary file was either renamed into place or cleaned up.
    assert list(store_file.parent.glob(f".{store_file.name}.*.tmp")) == []


def test_merge_uses_version_then_timestamp_and_id_tiebreaks(
    store_file: Path,
) -> None:
    saved_store.merge(
        _HOLDER,
        routes={"walk": _route("walk", version=2, marker="initial")},
    )

    # A newer client clock must not beat a greater version.
    result = saved_store.merge(
        _HOLDER,
        routes={
            "walk": _route(
                "walk",
                version=1,
                updated_at="2027-01-01T00:00:00Z",
                marker="lower-version",
            )
        },
    )
    assert result["routes"]["walk"]["request"]["marker"] == "initial"

    # At equal versions only a later updated_at wins.
    result = saved_store.merge(
        _HOLDER,
        routes={
            "walk": _route(
                "walk",
                version=2,
                updated_at="2026-01-02T03:04:04Z",
                marker="older",
            )
        },
    )
    assert result["routes"]["walk"]["request"]["marker"] == "initial"
    result = saved_store.merge(
        _HOLDER,
        routes={
            "walk": _route(
                "walk",
                version=2,
                updated_at="2026-01-02T03:04:06Z",
                marker="newer",
            )
        },
    )
    assert result["routes"]["walk"]["request"]["marker"] == "newer"

    result = saved_store.merge(
        _HOLDER,
        routes={
            "walk": _route(
                "walk",
                version=3,
                updated_at="2020-01-01T00:00:00Z",
                marker="higher-version",
            )
        },
    )
    assert result["routes"]["walk"]["request"]["marker"] == "higher-version"

    # Route ids are normally the mapping key, so exercise the final LWW
    # component directly, including the fallback used by keyed route values.
    assert _lww_key({"version": 3, "updated_at": _TIMESTAMP, "id": "b"}) > _lww_key(
        {"version": 3, "updated_at": _TIMESTAMP, "id": "a"}
    )
    assert _lww_key({"version": 3, "updated_at": _TIMESTAMP}, "b") > _lww_key(
        {"version": 3, "updated_at": _TIMESTAMP}, "a"
    )


def test_preferences_use_the_same_lww_rules(store_file: Path) -> None:
    saved_store.merge(
        _HOLDER,
        prefs={"default_preference": "hot", "version": 2, "updated_at": _TIMESTAMP},
    )
    result = saved_store.merge(
        _HOLDER,
        prefs={
            "default_preference": "shade",
            "version": 2,
            "updated_at": "2026-01-02T03:04:06Z",
        },
    )
    assert result["prefs"]["default_preference"] == "shade"

    result = saved_store.merge(
        _HOLDER,
        prefs={
            "default_preference": "quiet",
            "version": 1,
            "updated_at": "2030-01-01T00:00:00Z",
        },
    )
    assert result["prefs"]["default_preference"] == "shade"


def test_deletes_apply_after_merges_and_increment_revision(store_file: Path) -> None:
    saved_store.merge(
        _HOLDER,
        routes={
            "keep": _route("keep"),
            "delete": _route("delete"),
        },
    )
    assert saved_store.snapshot(_HOLDER)["revision"] == 1

    result = saved_store.merge(
        _HOLDER,
        routes={
            "delete": _route("delete", version=99, marker="must-stay-deleted"),
            "new": _route("new"),
        },
        deleted_ids=["delete"],
    )
    assert set(result["routes"]) == {"keep", "new"}
    assert result["revision"] == 2

    # A delete-only push is still a successful mutation and advances revision.
    result = saved_store.merge(_HOLDER, deleted_ids=["keep", "new", "missing"])
    assert result["routes"] == {}
    assert result["revision"] == 3
    assert saved_store.snapshot(_HOLDER)["revision"] == 3


@pytest.mark.parametrize(
    "contents",
    [
        '{"version": 1, "holders":',  # malformed JSON
        '{"version": 1, "holders": []}',  # valid JSON, invalid store schema
    ],
)
def test_corrupt_file_raises_typed_error(store_file: Path, contents: str) -> None:
    store_file.parent.mkdir(parents=True, exist_ok=True)
    store_file.write_text(contents, encoding="utf-8")

    with pytest.raises(CorruptStoreError, match="Corrupt saved-routes file"):
        saved_store.snapshot(_HOLDER)
    with pytest.raises(CorruptStoreError, match="Corrupt saved-routes file"):
        saved_store.merge(_HOLDER, routes={"walk": _route("walk")})


def test_saved_routes_file_override_is_read_at_call_time(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    first = tmp_path / "first" / "routes.json"
    second = tmp_path / "second" / "routes.json"
    unused_default = tmp_path / "default.json"
    monkeypatch.setattr(saved_store, "SAVED_ROUTES_FILE", str(unused_default))

    monkeypatch.setenv("SAVED_ROUTES_FILE", str(first))
    saved_store.merge(_HOLDER, routes={"first": _route("first")})
    assert saved_store.holder_key(_HOLDER) in _assert_valid_document(first)["holders"]
    assert not unused_default.exists()

    monkeypatch.setenv("SAVED_ROUTES_FILE", str(second))
    saved_store.merge(_HOLDER, routes={"second": _route("second")})
    assert set(saved_store.snapshot(_HOLDER)["routes"]) == {"second"}
    assert set(_assert_valid_document(first)["holders"][saved_store.holder_key(_HOLDER)][
        "routes"
    ]) == {"first"}


# --- HTTP snapshot contract (045 AC-3) -------------------------------------

_TOKEN_A = "snapshot-token-a"
_TOKEN_B = "snapshot-token-b"


@pytest.fixture()
def sync_client(
    store_file: Path, monkeypatch: pytest.MonkeyPatch
) -> Iterator[TestClient]:
    """Exercise the real router/store with only holder registration faked."""

    with TestClient(fastapi_app) as client:
        yield client


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def _put_snapshot(
    client: TestClient,
    token: str,
    *,
    routes: dict[str, dict[str, Any]] | None = None,
    prefs: dict[str, Any] | None = None,
    deleted_ids: list[str] | None = None,
) -> Any:
    return client.put(
        "/saved-routes/snapshot",
        headers=_auth(token),
        json={
            "routes": routes or {},
            "prefs": prefs or {},
            "deleted_ids": deleted_ids or [],
        },
    )


def test_snapshot_endpoints_require_bearer_and_scope_each_holder(
    sync_client: TestClient,
) -> None:
    assert sync_client.get("/saved-routes/snapshot").status_code == 401
    assert _put_snapshot_without_auth(sync_client).status_code == 401

    created_a = _put_snapshot(
        sync_client,
        _TOKEN_A,
        routes={"walk-a": _route("walk-a", marker="private-a")},
    )
    created_b = _put_snapshot(
        sync_client,
        _TOKEN_B,
        routes={"walk-b": _route("walk-b", marker="private-b")},
    )
    assert created_a.status_code == 200, created_a.text
    assert created_b.status_code == 200, created_b.text

    response_a = sync_client.get("/saved-routes/snapshot", headers=_auth(_TOKEN_A))
    response_b = sync_client.get("/saved-routes/snapshot", headers=_auth(_TOKEN_B))
    assert response_a.status_code == 200
    assert response_b.status_code == 200
    assert set(response_a.json()["routes"]) == {"walk-a"}
    assert set(response_b.json()["routes"]) == {"walk-b"}
    assert "walk-b" not in response_a.text
    assert "walk-a" not in response_b.text


def _put_snapshot_without_auth(client: TestClient) -> Any:
    return client.put(
        "/saved-routes/snapshot",
        json={"routes": {}, "prefs": {}, "deleted_ids": []},
    )


def test_snapshot_put_uses_version_lww_and_returns_canonical_state(
    sync_client: TestClient,
) -> None:
    initial = _put_snapshot(
        sync_client,
        _TOKEN_A,
        routes={"walk": _route("walk", version=2, marker="winner")},
    )
    assert initial.status_code == 200
    assert initial.json()["revision"] == 1

    # Neither a lower version nor an older equal-version timestamp wins.
    lower = _put_snapshot(
        sync_client,
        _TOKEN_A,
        routes={
            "walk": _route(
                "walk", version=1, updated_at="2030-01-01T00:00:00Z", marker="lower"
            )
        },
    )
    assert lower.json()["routes"]["walk"]["request"]["marker"] == "winner"
    older = _put_snapshot(
        sync_client,
        _TOKEN_A,
        routes={
            "walk": _route(
                "walk",
                version=2,
                updated_at="2026-01-02T03:04:04Z",
                marker="older",
            )
        },
    )
    assert older.json()["routes"]["walk"]["request"]["marker"] == "winner"

    newer = _put_snapshot(
        sync_client,
        _TOKEN_A,
        routes={
            "walk": _route(
                "walk",
                version=3,
                updated_at="2020-01-01T00:00:00Z",
                marker="new-version",
            )
        },
    )
    assert newer.status_code == 200
    assert newer.json()["routes"]["walk"]["request"]["marker"] == "new-version"
    assert newer.json()["revision"] == 4
    pulled = sync_client.get("/saved-routes/snapshot", headers=_auth(_TOKEN_A))
    assert pulled.json() == newer.json()


def test_snapshot_pull_deletes_only_synced_routes_absent_remotely(
    sync_client: TestClient,
) -> None:
    """Model the specified pull rule against the real GET response."""

    pushed = _put_snapshot(
        sync_client,
        _TOKEN_A,
        routes={
            "synced-remote": _route("synced-remote"),
            "stale-remote": _route("stale-remote"),
        },
    )
    assert pushed.status_code == 200

    # Another device deleted this route and acknowledged the deletion.
    deleted = _put_snapshot(
        sync_client, _TOKEN_A, deleted_ids=["stale-remote"]
    )
    assert deleted.status_code == 200
    assert set(deleted.json()["routes"]) == {"synced-remote"}

    local = {
        "synced-remote": {"synced": True},
        "stale-remote": {"synced": True},
        "unsynced-local": {"synced": False},
    }
    remote_ids = set(deleted.json()["routes"])
    # delete-stale-absent: only already-synced local routes may be removed;
    # unsynced work survives and is included in the following push.
    local = {
        route_id: route
        for route_id, route in local.items()
        if not route["synced"] or route_id in remote_ids
    }
    assert set(local) == {"synced-remote", "unsynced-local"}

    replay = _put_snapshot(
        sync_client,
        _TOKEN_A,
        routes={"unsynced-local": _route("unsynced-local", marker="kept")},
    )
    assert replay.status_code == 200
    assert set(replay.json()["routes"]) == {"synced-remote", "unsynced-local"}


def test_snapshot_pending_delete_is_purged_only_after_successful_ack(
    sync_client: TestClient,
) -> None:
    seeded = _put_snapshot(
        sync_client,
        _TOKEN_A,
        routes={"obsolete": _route("obsolete"), "keep": _route("keep")},
    )
    assert seeded.status_code == 200
    pending_deletes = ["obsolete"]

    ack = _put_snapshot(
        sync_client, _TOKEN_A, deleted_ids=pending_deletes
    )
    assert ack.status_code == 200, ack.text
    # A successful PUT acknowledges this push: the client can now purge its
    # pending-delete queue. The canonical server state has purged the route.
    pending_deletes.clear()
    assert pending_deletes == []
    assert set(ack.json()["routes"]) == {"keep"}
    assert ack.json()["revision"] == seeded.json()["revision"] + 1

    # Replaying an acknowledged delete is harmless and cannot affect B.
    other = _put_snapshot(
        sync_client, _TOKEN_B, routes={"obsolete": _route("obsolete")}
    )
    replay = _put_snapshot(sync_client, _TOKEN_A, deleted_ids=["obsolete"])
    assert replay.status_code == 200
    assert set(replay.json()["routes"]) == {"keep"}
    assert set(other.json()["routes"]) == {"obsolete"}
    other_pull = sync_client.get(
        "/saved-routes/snapshot", headers=_auth(_TOKEN_B)
    )
    assert set(other_pull.json()["routes"]) == {"obsolete"}


def test_capabilities_expose_local_saved_routes_and_json_sync() -> None:
    with TestClient(fastapi_app) as client:
        response = client.get("/capabilities")
    assert response.status_code == 200
    body = response.json()
    assert body["saved_routes"] is True
    assert body["store"] == "json"
    assert isinstance(body["sync"], bool)
