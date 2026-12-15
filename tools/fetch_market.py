"""Fetch public Yahoo Finance bars for the static site.

Run by .github/workflows/market-data.yml. Writes JSON into OUT (the live-data branch):
  daily/SYM.json     10 years of split-adjusted daily bars  [[t,o,h,l,c,v], ...]
  intraday/SYM.json  today's 1-minute closes and 5 days of 15-minute closes
  meta.json          update stamps
Daily files are refreshed when they are more than 6 hours old; intraday files every run.
"""
import json
import sys
import time
import urllib.request
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

EAST = ZoneInfo("America/New_York")
UNIVERSE = ["SPY", "QQQ", "DIA", "IWM", "NVDA", "AAPL", "MSFT", "TSLA", "META", "AMZN", "GOOGL", "AMD",
            "NFLX", "JPM", "KO", "DIS", "WMT", "COST", "PEP", "INTC", "BA", "XOM", "V", "NKE"]


def chart(symbol, rng, interval):
    url = ("https://query1.finance.yahoo.com/v8/finance/chart/" + symbol +
           "?range=" + rng + "&interval=" + interval + "&includePrePost=false&events=split")
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) Marketglass-data"})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=25) as r:
                body = json.load(r)
            return body["chart"]["result"][0]
        except Exception:  # noqa: BLE001 - retry on any network or format error
            if attempt == 2:
                raise
            time.sleep(2 + attempt * 3)


def rnd(x):
    return None if x is None else round(x, 4 if abs(x) < 20 else 2)


def daily(symbol):
    res = chart(symbol, "10y", "1d")
    q = res["indicators"]["quote"][0]
    rows = []
    now = datetime.now(EAST)
    for i, t in enumerate(res.get("timestamp") or []):
        o, h, l, c, v = (q[k][i] for k in ("open", "high", "low", "close", "volume"))
        if None in (o, h, l, c):
            continue
        day = datetime.fromtimestamp(t, EAST)
        if day.date() == now.date() and (now.hour, now.minute) < (16, 20):
            continue  # today's bar is still forming
        rows.append([int(t), rnd(o), rnd(h), rnd(l), rnd(c), int(v or 0)])
    return rows


def intraday(symbol):
    res = chart(symbol, "1d", "1m")
    meta = res.get("meta", {})
    q = res["indicators"]["quote"][0]
    closes = q["close"]
    pts = [[int(t), rnd(c)] for t, c in zip(res.get("timestamp") or [], closes) if c is not None]
    bars = [[int(t), rnd(o), rnd(h), rnd(l), rnd(c), int(v or 0)]
            for t, o, h, l, c, v in zip(res.get("timestamp") or [], q["open"], q["high"], q["low"], closes, q["volume"])
            if None not in (o, h, l, c)]
    week = chart(symbol, "5d", "15m")
    wc = week["indicators"]["quote"][0]["close"]
    wpts = [[int(t), rnd(c)] for t, c in zip(week.get("timestamp") or [], wc) if c is not None]
    return {"s": symbol, "prev": rnd(meta.get("chartPreviousClose") or meta.get("previousClose")),
            "price": rnd(meta.get("regularMarketPrice")), "time": meta.get("regularMarketTime"),
            "pts": pts, "bars": bars, "week": wpts, "fetched": int(time.time())}


def main():
    out = Path(sys.argv[1])
    force_daily = "--daily" in sys.argv
    (out / "daily").mkdir(parents=True, exist_ok=True)
    (out / "intraday").mkdir(parents=True, exist_ok=True)
    meta_path = out / "meta.json"
    meta = json.loads(meta_path.read_text()) if meta_path.exists() else {}
    stale = force_daily or time.time() - meta.get("daily", 0) > 6 * 3600
    failures = []
    for s in UNIVERSE:
        try:
            (out / "intraday" / (s + ".json")).write_text(json.dumps(intraday(s), separators=(",", ":")))
        except Exception as e:  # noqa: BLE001
            failures.append(s + " intraday: " + str(e)[:80])
        if stale:
            try:
                rows = daily(s)
                if len(rows) > 200:
                    (out / "daily" / (s + ".json")).write_text(json.dumps(rows, separators=(",", ":")))
            except Exception as e:  # noqa: BLE001
                failures.append(s + " daily: " + str(e)[:80])
        time.sleep(0.4)
    meta["intraday"] = int(time.time())
    if stale:
        meta["daily"] = int(time.time())
    meta["universe"] = UNIVERSE
    meta["failures"] = failures
    meta_path.write_text(json.dumps(meta, separators=(",", ":")))
    print("done", len(UNIVERSE), "symbols; failures:", failures)
    if len(failures) > len(UNIVERSE):
        sys.exit(1)


if __name__ == "__main__":
    main()
