"""只在本机运行的模拟账户与 Alpaca IEX 行情代理。"""
from market_data import public_data, valid
from daily import daily
import json
import os
import sqlite3
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DB = ROOT / "journal.sqlite3"
SYMBOLS = {"NVDA", "AAPL", "MSFT"}


def market(symbol):
    key, secret = (os.getenv(k) for k in ("APCA_API_KEY_ID", "APCA_API_SECRET_KEY"))
    if not key or not secret:
        raise ValueError("本机尚未配置 Alpaca 行情密钥。")
    start = datetime.fromtimestamp(time.time() - 3 * 3600, timezone.utc).isoformat()
    def read(path, params):
        url = "https://data.alpaca.markets/v2/stocks/" + symbol + "/" + path
        req = urllib.request.Request(url + "?" + urllib.parse.urlencode(params),
            headers={"APCA-API-KEY-ID": key, "APCA-API-SECRET-KEY": secret})
        with urllib.request.urlopen(req, timeout=8) as response:
            return json.load(response)
    bars = read("bars", {"feed": "iex", "timeframe": "1Min", "start": start, "limit": 200})
    quote = read("quotes/latest", {"feed": "iex"})["quote"]
    return {"bars": bars.get("bars") or [], "quote": quote}


class Handler(BaseHTTPRequestHandler):
    def send(self, data, status=200, mime="application/json"):
        body = data if isinstance(data, bytes) else json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", mime + "; charset=utf-8")
        if self.path.startswith(("/api/history?", "/api/quotes?", "/api/directory","/api/brief","/api/picks")):
            self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = urllib.parse.urlsplit(self.path)
        if path.path in ("/api/picks","/api/brief"):
            watch=tuple(dict.fromkeys(urllib.parse.parse_qs(path.query).get("watch",["NVDA,AAPL"])[0].split(",")))
            if len(watch)>3 or not all(valid(s) for s in watch):
                return self.send({"error":"无效观察名单"},400)
            try:
                return self.send(daily(path.path,watch,int(time.time()//900)))
            except (OSError,ValueError,sqlite3.Error):
                return self.send({"error":"暂时无法生成，请稍后重试。"},503)
        if path.path in ("/catalog.js","/research.js"):
            return self.send((ROOT / path.path[1:]).read_bytes(), mime="text/javascript")
        if path.path in ("/api/history","/api/quotes","/api/directory"):
            try:
                result = public_data(path.path, urllib.parse.parse_qs(path.query))
                return self.send(result)
            except (ValueError, KeyError, IndexError, TypeError, OSError):
                return self.send({"error":"数据源暂不可用或该证券无此区间行情。"},503)
        if path.path in ("/", "/index.html"):
            return self.send((ROOT / "index.html").read_bytes(), mime="text/html")
        if path.path == "/api/journal":
            with sqlite3.connect(DB) as db:
                rows = db.execute("SELECT payload FROM journal ORDER BY seq").fetchall()
            return self.send([json.loads(row[0]) for row in rows])
        if path.path == "/api/market":
            symbol = urllib.parse.parse_qs(path.query).get("symbol", [""])[0]
            if valid(symbol):
                try:
                    return self.send(market(symbol))
                except ValueError as exc:
                    return self.send({"error": str(exc)}, 400)
                except (OSError, KeyError):
                    return self.send({"error": "行情服务未响应，请检查连接和数据权限。"}, 503)
        self.send({}, 404)

    def do_POST(self):
        if self.path != "/api/journal" or self.headers.get("Origin") != "http://" + self.headers.get("Host", "") or self.headers.get("Host") not in ("127.0.0.1:8766","localhost:8766"):
            return self.send({}, 403)
        try:
            size = int(self.headers.get("Content-Length", 0))
            if not 0 < size <= 16000:
                raise ValueError()
            packet = json.loads(self.rfile.read(size))
            entry = packet["entry"]
            if not valid(entry["symbol"]) or entry["action"] not in ("买入","卖出","观察"):
                raise ValueError()
            with sqlite3.connect(DB) as db:
                db.execute("BEGIN IMMEDIATE")
                if db.execute("SELECT COUNT(*) FROM journal").fetchone()[0] != packet["version"]:
                    return self.send({"error": "账户已更新，请重新检查订单。"}, 409)
                db.execute("INSERT INTO journal(payload) VALUES (?)", (json.dumps(entry),))
            self.send({"ok": True})
        except (ValueError, TypeError, KeyError):
            self.send({"error": "记录格式不正确"}, 400)


if __name__ == "__main__":
    with sqlite3.connect(DB) as db:
        db.execute("CREATE TABLE IF NOT EXISTS journal(seq INTEGER PRIMARY KEY, payload TEXT NOT NULL)")
    print("Open http://127.0.0.1:8766", flush=True)
    ThreadingHTTPServer(("127.0.0.1", 8766), Handler).serve_forever()
