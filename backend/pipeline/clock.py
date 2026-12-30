"""When the next price update should start, in New York time.

    python pipeline/clock.py --ran     # prints "<seconds to wait> <day|full>", or "stop"

GitHub starts scheduled jobs late or not at all, so every daytime update asks this and starts the next one itself.
Only the standard library is used, so it runs without installing anything. Exchange holidays are not known here: an
update on a holiday finds no new prices.
"""

from __future__ import annotations

import sys
from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

FIRST, LAST, STEP = time(9, 35), time(15, 35), timedelta(minutes=30)
FULL = time(16, 35)                  # every company, once Yahoo has the closing prices
EARLY = timedelta(hours=5)           # the longest wait before the open: a GitHub job may run for six hours


def next_update(now: datetime, ran: bool = False) -> tuple[int, str] | None:
    """Seconds to wait and which update to start, or None. `ran`: a daytime update has just finished."""
    if now.weekday() > 4:
        return None
    at = lambda t: datetime.combine(now.date(), t, now.tzinfo)  # noqa: E731
    wait = lambda t: int((t - now).total_seconds())  # noqa: E731
    if now < at(FIRST):
        return (wait(at(FIRST)), "day") if at(FIRST) - now <= EARLY else None
    mark = at(FIRST)
    while mark <= now:
        mark += STEP
    if mark <= at(LAST):
        return wait(mark), "day"
    if now < at(FULL):
        return wait(at(FULL)), "full"
    return (0, "full") if ran else None  # the last daytime update ended late


if __name__ == "__main__":
    n = next_update(datetime.now(ZoneInfo("America/New_York")), "--ran" in sys.argv)
    print(*n if n else ("stop",))
