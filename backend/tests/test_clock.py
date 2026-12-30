"""The times at which daytime updates start each other."""

from datetime import datetime
from zoneinfo import ZoneInfo

from pipeline.clock import next_update

NY = ZoneInfo("America/New_York")


def at(h, m, day=29):  # 29 December 2026 is a Tuesday
    return datetime(2026, 12, day, h, m, tzinfo=NY)


def test_waits_for_the_open_but_not_all_night():
    assert next_update(at(8, 35)) == (3600, "day")
    assert next_update(at(4, 35)) == (5 * 3600, "day")
    assert next_update(at(4, 0)) is None


def test_every_half_hour_then_one_full_update():
    assert next_update(at(9, 35)) == (1800, "day")
    assert next_update(at(10, 6), ran=True) == (29 * 60, "day")
    assert next_update(at(15, 10)) == (25 * 60, "day")
    assert next_update(at(15, 58), ran=True) == (37 * 60, "full")


def test_stops_after_the_close_and_at_weekends():
    assert next_update(at(16, 50), ran=True) == (0, "full")
    assert next_update(at(18, 7)) is None
    assert next_update(at(11, 0, day=27)) is None
