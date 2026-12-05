"""046 AC-3: extra walking time selects the most comfortable candidate."""

from __future__ import annotations

from types import SimpleNamespace
from typing import Any

import pytest

from app import fixtures, main


def _feature(x: float, duration: float, distance: float = 1500.0) -> dict[str, Any]:
    return {
        "type": "Feature",
        "geometry": {"type": "LineString", "coordinates": [[x, 48.13], [11.58, 48.14]]},
        "properties": {"distance": distance, "duration": duration},
    }


def _route(*features: dict[str, Any]) -> dict[str, Any]:
    return {"type": "FeatureCollection", "features": list(features)}


@pytest.fixture()
def scored(monkeypatch: pytest.MonkeyPatch):
    """Make candidate comfort deterministic by its first longitude."""

    def profile(geometry, *_args, **_kwargs):
        score = 80 if geometry["coordinates"][0][0] == 11.60 else 50
        return [SimpleNamespace(score=score)]

    monkeypatch.setattr(main.comfort, "profile", profile)
    monkeypatch.setattr(main.comfort, "weighted_score", lambda items: items[0].score)


def test_a_comfortable_detour_within_budget_wins(scored) -> None:
    direct = _feature(11.57, 1200.0)
    detour = _feature(11.60, 1440.0, 1800.0)
    body = main.RouteRequest(start="A", end="B", max_extra_minutes=5)

    chosen, fastest, note = main._choose_route(body, _route(direct, detour), "hot")

    assert chosen["duration_s"] == 1440.0
    assert chosen["comfort_score"] == 80
    assert fastest["duration_s"] == 1200.0
    assert fastest["distance_m"] == 1500.0
    assert "4 min longer" in note


def test_a_detour_over_budget_falls_back_to_the_fastest(scored) -> None:
    direct = _feature(11.57, 1200.0)
    detour = _feature(11.60, 1920.0, 2200.0)  # +12 min
    body = main.RouteRequest(start="A", end="B", max_extra_minutes=5)

    chosen, fastest, note = main._choose_route(body, _route(direct, detour), "hot")

    assert chosen is fastest
    assert fastest["duration_s"] == 1200.0
    assert "No comfort detour fit" in note


def test_zero_extra_minutes_keeps_the_direct_route(scored) -> None:
    direct = _feature(11.57, 1200.0)
    detour = _feature(11.60, 1440.0, 1800.0)
    body = main.RouteRequest(start="A", end="B", max_extra_minutes=0)

    chosen, fastest, note = main._choose_route(body, _route(direct, detour), "hot")

    assert chosen["duration_s"] == 1200.0
    assert fastest["duration_s"] == 1200.0
    assert note == ""


def test_the_request_accepts_only_the_designed_stops() -> None:
    for value in (0, 5, 10, 15):
        assert main.RouteRequest(start="A", end="B", max_extra_minutes=value).max_extra_minutes == value
    with pytest.raises(ValueError):
        main.RouteRequest(start="A", end="B", max_extra_minutes=3)  # type: ignore[arg-type]


def test_fixtures_add_a_detour_only_when_asked() -> None:
    assert len(fixtures.recorded_route((48.13, 11.57), (48.14, 11.58))["features"]) == 1
    assert len(
        fixtures.recorded_route(
            (48.13, 11.57), (48.14, 11.58), max_extra_minutes=5
        )["features"]
    ) == 2


def test_the_cache_key_includes_the_preferences(tmp_path) -> None:
    from app.cache import Cache

    cache = Cache(str(tmp_path / "cache.db"))
    base = (11.57, 48.13)
    calm = cache._make_key("A", "B", "hot", base, base, (False, False, 5))
    busy = cache._make_key("A", "B", "hot", base, base, (True, False, 5))
    slower = cache._make_key("A", "B", "hot", base, base, (False, False, 10))

    assert calm != busy
    assert calm != slower
