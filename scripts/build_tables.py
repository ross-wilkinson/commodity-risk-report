"""Build empirical tail-probability tables from daily futures closes.

Input : a folder of `<SYMBOL>_spot_daily.csv` files (columns: date, close), e.g. Yahoo Finance
        front-month continuous closes. Only market prices are read. Raw prices are NOT written out.
Output: web/tables.json — for each symbol, horizon (calendar days) and move size, the share of
        historical windows whose forward return reached that move (down for puts, up for calls).

Usage:
  python -I scripts/build_tables.py <price_folder> [--out web/tables.json]

Method (mirrors the private engine's ECDF approach, rebuilt from scratch):
  For each trading date t, the forward return over D calendar days is close(t') / close(t) - 1,
  where t' is the first trading date on or after t + D. The put tail at move x is the share of
  windows with return <= -x; the call tail is the share with return >= +x. Windows overlap, so the
  number of independent windows is roughly span_days / D, which is also reported.
"""
from __future__ import annotations

import argparse
import json
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd

SYMBOLS = ["CL", "NG", "GC", "ZC", "ZS", "ZW", "SB", "KC"]
HORIZONS = [14, 21, 30, 45, 60]
MOVE_GRID = [round(x, 4) for x in np.arange(0.0, 0.3001, 0.005)]


def forward_returns(closes: pd.Series, horizon_days: int) -> np.ndarray:
    closes = closes.sort_index()
    dates = closes.index.values.astype("datetime64[D]")
    values = closes.values.astype(float)
    targets = dates + np.timedelta64(horizon_days, "D")
    idx = np.searchsorted(dates, targets, side="left")
    ok = idx < len(dates)
    return values[idx[ok]] / values[ok] - 1.0


def tail_table(returns: np.ndarray) -> dict:
    put = [float(np.mean(returns <= -m)) for m in MOVE_GRID]
    call = [float(np.mean(returns >= m)) for m in MOVE_GRID]
    return {"put": [round(p, 5) for p in put], "call": [round(p, 5) for p in call]}


def build(price_dir: Path) -> dict:
    out: dict = {
        "generated": date.today().isoformat(),
        "move_grid": MOVE_GRID,
        "horizons": HORIZONS,
        "symbols": {},
    }
    for symbol in SYMBOLS:
        path = price_dir / f"{symbol}_spot_daily.csv"
        df = pd.read_csv(path, parse_dates=["date"]).dropna(subset=["close"])
        df = df[df["close"] > 0]
        closes = df.set_index("date")["close"]
        span_days = (closes.index.max() - closes.index.min()).days
        entry = {
            "history_start": closes.index.min().date().isoformat(),
            "history_end": closes.index.max().date().isoformat(),
            "trading_days": int(len(closes)),
            "horizons": {},
        }
        for horizon in HORIZONS:
            r = forward_returns(closes, horizon)
            entry["horizons"][str(horizon)] = {
                "windows": int(len(r)),
                "independent_windows": int(span_days // horizon),
                **tail_table(r),
            }
        out["symbols"][symbol] = entry
    return out


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("price_dir", type=Path)
    parser.add_argument("--out", type=Path, default=Path("web/tables.json"))
    args = parser.parse_args()
    tables = build(args.price_dir)
    args.out.write_text(json.dumps(tables, separators=(",", ":")), encoding="utf-8")
    for s, e in tables["symbols"].items():
        h30 = e["horizons"]["30"]
        i10 = MOVE_GRID.index(0.1)
        print(f"{s}: {e['history_start']}..{e['history_end']}  30d P(<=-10%)={h30['put'][i10]:.3f}  P(>=+10%)={h30['call'][i10]:.3f}")


if __name__ == "__main__":
    main()
