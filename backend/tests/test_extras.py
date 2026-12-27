"""The volume ratio and index moves written for the website."""

import pandas as pd

from pipeline.fetch import last_moves
from scripts.export_static import volume_ratio


def test_volume_ratio_compares_with_the_days_before():
    assert volume_ratio([100] * 20 + [250]) == 2.5
    assert volume_ratio([9999] + [100] * 20 + [50]) == 0.5  # only the last 20 days count
    assert volume_ratio([100] * 5) is None
    assert volume_ratio([0] * 21) is None


def test_last_moves_uses_the_two_newest_closes():
    p = pd.DataFrame({"symbol": ["^VIX", "^GSPC", "^GSPC", "^GSPC"], "date": ["2026-01-02", "2026-01-05", "2026-01-02", "2026-01-01"], "close": [15.0, 110.0, 100.0, 1.0]})
    assert last_moves(p) == [{"s": "^GSPC", "n": "S&P 500", "last": 110.0, "chg": 0.1, "date": "2026-01-05"}]
