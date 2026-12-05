"""Daily research for paper trading. Only published articles and completed sessions."""
import functools
import html
import json
import re
import sqlite3
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from email.utils import parsedate_to_datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from market_data import download, history

EAST = ZoneInfo("America/New_York")
POOL = ("NVDA", "AAPL", "MSFT", "GOOG", "AMZN", "META", "COST", "PEP")
DB = Path(__file__).with_name("journal.sqlite3")

def candidate(symbol, now):
    result = history(symbol, "3m", int(now.timestamp() // 3600) * 60)
    points = []
    for stamp, value in result["points"]:
        day = datetime.fromtimestamp(stamp, EAST).date()
        if day < now.date() or now.hour >= 16:
            points.append((day, value))
    if len(points) < 21 or (now.date()-points[-1][0]).days > 5:
        return None
    prices = [p for _, p in points[-21:]]
    gain = prices[-1] / prices[0] - 1
    peak, loss = prices[0], 0
    for p in prices:
        peak = max(peak, p)
        loss = max(loss, 1 - p / peak)
    if gain <= 0 or prices[-1] <= sum(prices[-20:]) / 20:
        return None
    return dict(symbol=symbol, gain=gain, drawdown=loss, price=prices[-1],
                date=points[-1][0].isoformat(), score=gain-loss)

def select_candidates(now):
    def attempt(s):
        try:
            return True, candidate(s, now)
        except (OSError, ValueError, TypeError, IndexError, KeyError):
            return False, None
    with ThreadPoolExecutor(max_workers=4) as pool:
        rows=list(pool.map(attempt, POOL))
    ranked=sorted((row for _,row in rows if row),key=lambda r:r["score"],reverse=True)
    return {"picks":ranked[:3],"covered":sum(ok for ok,_ in rows),"pool":list(POOL)}

def feed(url, source, cutoff):
    rows=[]
    for item in ET.fromstring(download(url)).findall("./channel/item"):
        link=(item.findtext("link") or "").strip()
        title=html.unescape((item.findtext("title") or "").strip())
        try:
            t=parsedate_to_datetime(item.findtext("pubDate")).timestamp()
        except (TypeError, ValueError, AttributeError):
            continue
        if title and link.startswith("https://") and cutoff-86400 < t <= cutoff:
            publisher=item.findtext("source") or source
            rows.append(dict(title=title,url=link,source=publisher,time=t))
    return rows

def briefing(watch, cutoff):
    day=datetime.fromtimestamp(cutoff,EAST).date().isoformat()
    identity=day+"|"+",".join(watch)
    with sqlite3.connect(DB) as db:
        db.execute("CREATE TABLE IF NOT EXISTS morning_brief(id TEXT PRIMARY KEY, body TEXT NOT NULL)")
        saved=db.execute("SELECT body FROM morning_brief WHERE id=?",(identity,)).fetchone()
        if saved:
            return json.loads(saved[0])
    feeds=[("market","MarketWatch","https://feeds.content.dowjones.io/public/rss/mw_topstories"),
           ("market","CNBC","https://www.cnbc.com/id/100003114/device/rss/rss.html")]
    feeds += [(s,"Yahoo Finance","https://feeds.finance.yahoo.com/rss/2.0/headline?s="+s+"&region=US&lang=en-US") for s in watch]
    def attempt(spec):
        group,source,url=spec
        try:
            return group, feed(url,source,cutoff), None
        except (OSError,ValueError,ET.ParseError):
            return group, [], source+" / "+group
    with ThreadPoolExecutor(max_workers=5) as pool:
        data=list(pool.map(attempt,feeds))
    markets=[r for group,items,_ in data if group=="market" for r in items]
    broad=re.compile(r"federal reserve|\bfed\b|inflation|interest rate|jobs report|payroll|s&p 500|stock market|tariff|treasur",re.I)
    top=max(markets,key=lambda r:(bool(broad.search(r["title"])),r["time"]),default=None)
    seen={top["url"],top["title"].casefold()} if top else set()
    notes=[]
    for s in watch:
        items=next((items for group,items,_ in data if group==s),[])
        for r in sorted(items,key=lambda r:-r["time"]):
            if r["url"] not in seen and r["title"].casefold() not in seen:
                seen.update((r["url"],r["title"].casefold()))
                notes.append(dict(r,symbol=s))
                break
    failures=[err for _,_,err in data if err]
    result=dict(day=day,cutoff=cutoff,top=top,notes=notes,failures=failures,watch=watch)
    if not failures and (top or notes):
        with sqlite3.connect(DB) as db:
            db.execute("INSERT OR IGNORE INTO morning_brief VALUES (?,?)",(identity,json.dumps(result)))
    return result

@functools.lru_cache(maxsize=64)
def daily(path,watch,bucket):
    now=datetime.now(EAST)
    if path=="/api/picks":
        return dict(select_candidates(now),weekend=now.weekday()>=5,asof=now.isoformat())
    cutoff=now.replace(hour=8,minute=0,second=0,microsecond=0)
    if now<cutoff:
        cutoff-=timedelta(days=1)
    return briefing(watch,int(cutoff.timestamp()))
