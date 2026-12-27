"""Write daily candles as plain numbers for frontend/scripts/test-blocks.ts.

    python training/export_candles.py prices.parquet frontend/public/data/index.json out_dir

One file, <out_dir>/candles.f64: open, high, low, close and volume of every company, one after another, and
<out_dir>/candles.json with where each company starts. Prices are market data, so keep the folder out of git."""
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

prices, index, out = sys.argv[1], sys.argv[2], Path(sys.argv[3])
out.mkdir(parents=True, exist_ok=True)
names = {r["s"] for r in json.loads(Path(index).read_text(encoding="utf-8"))}
df = pd.read_parquet(prices)
df = df[df["symbol"].isin(names)].sort_values(["symbol", "date"], kind="stable")
bad = (df[["open", "high", "low", "close"]] <= 0).any(axis=1) | (df["high"] < df["low"])
df = df[~bad]
start = df.groupby("symbol", sort=False).size()
df[["open", "high", "low", "close", "volume"]].to_numpy(np.float64).tofile(out / "candles.f64")
days = sorted(df["date"].unique())
pos = {d: i for i, d in enumerate(days)}
df["date"].map(pos).to_numpy(np.int32).tofile(out / "days.i32")
(out / "candles.json").write_text(json.dumps({"days": days, "symbols": start.index.tolist(), "rows": start.tolist()}))
print(f"{len(start):,} companies, {len(df):,} candles, {days[0]} to {days[-1]}, {int(bad.sum())} bad rows left out")
