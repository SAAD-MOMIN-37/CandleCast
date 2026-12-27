"""Add up what frontend/scripts/test-blocks.ts found.

    python training/score_blocks.py <folder> [frontend/src/lib/blocks-test.json]

Stocks move together, so thousands of touches in one month are far from thousands of separate facts. The ranges below
come from redrawing whole months 2,000 times, not single touches."""
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

here = Path(sys.argv[1])
meta = json.loads((here / "candles.json").read_text())
cols = ["symbol", "day", "kind", "up", "set", "result", "gain"]
t = pd.concat([pd.read_csv(f, names=cols, keep_default_na=False) for f in sorted(here.glob("touches-*.csv"))])
t["month"] = pd.Series(meta["days"]).str[:7].to_numpy()[t["day"]]
t["win"], t["fail"], t["gain"] = t["result"] == 1, t["result"] == -1, t["gain"].clip(-0.5, 0.5)
months = sorted(t["month"].unique())
rng = np.random.default_rng(1)
picks = rng.integers(0, len(months), (2000, len(months)))


def by_month(d, col):
    g = d.groupby("month")[col].agg(["sum", "size"]).reindex(months, fill_value=0)
    return g["sum"].to_numpy(float), g["size"].to_numpy(float)


def gap(a, b, col):
    (s1, n1), (s2, n2) = by_month(a, col), by_month(b, col)
    real = s1.sum() / n1.sum() - s2.sum() / n2.sum()
    draws = s1[picks].sum(1) / n1[picks].sum(1) - s2[picks].sum(1) / n2[picks].sum(1)
    lo, hi = np.percentile(draws, [2.5, 97.5])
    return [round(v * 100, 2) for v in (real, lo, hi)]


result = {"from": months[0], "to": months[-1], "companies": int(t["symbol"].nunique()), "groups": []}
groups = [(k, u) for k in ("order", "breaker") for u in (None, 1, 0)]
for kind, up in groups:
    d = t[(t["kind"] == kind) & ((t["up"] == up) if up is not None else True)]
    real, price, day = (d[d["set"] == s] for s in ("real", "price", "day"))
    row = {"kind": kind, "side": {None: "all", 1: "bullish", 0: "bearish"}[up], "touches": len(real)}
    for name, q in (("real", real), ("price", price), ("day", day)):
        row[name] = {"bounce": round(q["win"].mean() * 100, 1), "fail": round(q["fail"].mean() * 100, 1), "gain": round(q["gain"].mean() * 100, 2)}
    row["vs_price"] = {"bounce": gap(real, price, "win"), "gain": gap(real, price, "gain")}
    row["vs_day"] = {"bounce": gap(real, day, "win"), "gain": gap(real, day, "gain")}
    year = real["month"].str[:4]
    row["years_ahead"] = int(sum(real[year == y]["win"].mean() > price[price["month"].str[:4] == y]["win"].mean() for y in sorted(year.unique())))
    row["years"] = int(year.nunique())
    result["groups"].append(row)
    print(json.dumps(row))
print({k: v for k, v in result.items() if k != "groups"})
if len(sys.argv) > 2:
    Path(sys.argv[2]).write_text(json.dumps(result, indent=1) + "\n", encoding="utf-8")
