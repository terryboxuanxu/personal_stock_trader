"""Public, read-only Nasdaq directory and historical prices; no brokerage credentials."""
import csv
import functools
import json
import re
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone, timedelta
from calendar import monthrange

PERIODS = {"1d":("1m",0),"1w":("5m",0),"1m":("1d",1),"3m":("1d",3),"6m":("1d",6),"1y":("1d",12),"3y":("1d",36),"5y":("1d",60),"10y":("1d",120)}
def valid(symbol):
    return bool(re.fullmatch(r"[A-Z0-9][A-Z0-9.\-]{0,14}",symbol))

def download(url):
    req=urllib.request.Request(url,headers={"User-Agent":"Mozilla/5.0"})
    with urllib.request.urlopen(req,timeout=12) as response:
        return response.read().decode("utf-8-sig")

@functools.lru_cache(maxsize=2)
def directory(hour):
    lines=download("https://www.nasdaqtrader.com/dynamic/SymDir/nasdaqlisted.txt").splitlines()
    rows=[[r["Symbol"],r["Security Name"]] for r in csv.DictReader(lines,delimiter="|") if r.get("Test Issue")=="N"]
    other=download("https://www.nasdaqtrader.com/dynamic/SymDir/otherlisted.txt").splitlines()
    for row in csv.DictReader(other,delimiter="|"):
        if row.get("Test Issue")=="N":
            symbol=row["ACT Symbol"].replace(".","-")
            if valid(symbol):
                rows.append([symbol,row["Security Name"]])
    rows.sort(key=lambda r:r[0])
    if not rows:
        raise ValueError("目录不可用")
    return {"items":rows,"stamp":lines[-1].split("|")[0]}

@functools.lru_cache(maxsize=100)
def history(symbol,period,minute):
    interval,months=PERIODS[period]
    now=datetime.now(timezone.utc)
    params={"interval":interval}
    if period=="1d":
        params["range"]="1d"
    else:
        index=now.year*12+now.month-1-months
        start=now.replace(year=index//12,month=index%12+1,day=min(now.day,monthrange(index//12,index%12+1)[1])) if months else now-timedelta(days=7)
        params.update(period1=int(start.replace(hour=0,minute=0,second=0).timestamp()),period2=int(now.timestamp()))
    url="https://query1.finance.yahoo.com/v8/finance/chart/"+urllib.parse.quote(symbol)+"?"+urllib.parse.urlencode(params)
    data=json.loads(download(url))["chart"]["result"][0]
    q=data["indicators"]["quote"][0]
    points=[[t,p] for t,p in zip(data.get("timestamp",[]),q.get("close",[])) if p is not None]
    if not points:
        raise ValueError("该区间无行情")
    previous=data["meta"].get("previousClose") or data["meta"].get("chartPreviousClose")
    return {"points":points,"base":previous if period=="1d" and previous else points[0][1],"previous":bool(period=="1d" and previous),"interval":interval}

@functools.lru_cache(maxsize=128)
def quotes(symbols,minute):
    url="https://query1.finance.yahoo.com/v8/finance/spark?"+urllib.parse.urlencode({"symbols":symbols,"interval":"1m","range":"1d"})
    data=json.loads(download(url))
    result={}
    for s,item in data.items():
        if not isinstance(item,dict):
            continue
        points=[(t,p) for t,p in zip(item.get("timestamp") or [],item.get("close") or []) if p is not None]
        if points:
            result[s]=points[-1]
    return result

def public_data(path,query):
    bucket=int(time.time()//60)
    if path=="/api/directory":
        return directory(bucket//60)
    if path=="/api/history":
        s=query.get("symbol",[""])[0]
        p=query.get("period",[""])[0]
        if (valid(s) or s in ("^GSPC","^DJI","^IXIC")) and p in PERIODS:
            return history(s,p,bucket)
    if path=="/api/quotes":
        symbols=query.get("symbols",[""])[0]
        parts=symbols.split(",")
        if 1<=len(parts)<=16 and all(valid(s) for s in parts):
            return quotes(symbols,bucket)
    raise ValueError("无效的行情请求")
