/* Market data for the hosted site (GitHub Pages has no Python service).
   - Live quotes: Finnhub /quote, refreshed once a minute, shared by every view through one cache.
   - Intraday backfill and 10-year daily bars: the live-data branch, refreshed by .github/workflows/market-data.yml.
   - News: Finnhub market news and company news.
   window.Market.api(path) answers the same /api/* paths as server.py so research.js works unchanged. */
(()=>{
const KEY='dcgq5u9r01qjuu3nb1sgdcgq5u9r01qjuu3nb1t0';
const FH='https://finnhub.io/api/v1/';
const RAW='https://raw.githubusercontent.com/terryboxuanxu/personal_stock_trader/live-data/';
const UNIVERSE=['SPY','QQQ','DIA','IWM','NVDA','AAPL','MSFT','TSLA','META','AMZN','GOOGL','AMD','NFLX','JPM','KO','DIS','WMT','COST','PEP','INTC','BA','XOM','V','NKE'];
const hosted=typeof local!=='undefined'?local:true;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const nyDay=t=>new Date(t*1000).toLocaleDateString('en-CA',{timeZone:'America/New_York'});
const nyMinutes=t=>{const p=new Date(t*1000).toLocaleTimeString('en-GB',{timeZone:'America/New_York',hour12:false}).split(':');return +p[0]*60+ +p[1]};

/* ---- Finnhub with a client-side budget (free key: 60 calls/minute shared by all visitors) ---- */
let stamps=[],cooldown=0;
async function slot(){for(;;){const now=Date.now();stamps=stamps.filter(t=>now-t<60000);
 if(now>=cooldown&&stamps.length<45){stamps.push(now);return}
 await sleep(Math.max(cooldown-now,stamps.length?60000-(now-stamps[0]):0,250)+30)}}
async function fh(path){await slot();
 const r=await fetch(FH+path+(path.includes('?')?'&':'?')+'token='+KEY,{cache:'no-store'});
 if(r.status===429){cooldown=Date.now()+20000;throw Error('rate limited')}
 if(!r.ok)throw Error('HTTP '+r.status);return r.json()}

/* ---- Minute ticks collected while the page is open, so intraday charts keep growing between backfills ---- */
const TICKS='mg.ticks.v1';
let ticks={};try{ticks=JSON.parse(localStorage.getItem(TICKS)||'{}')}catch{}
function record(sym,q){const now=Date.now()/1000;if(!(q.t>0)||now-q.t>180)return; // market not trading
 const m=Math.floor(q.t/60)*60,day=nyDay(m),list=(ticks[sym]&&ticks[sym].day===day)?ticks[sym].pts:[];
 if(list.length&&list.at(-1)[0]===m)list.at(-1)[1]=q.c;else list.push([m,q.c]);
 ticks[sym]={day,pts:list.slice(-420)};try{localStorage.setItem(TICKS,JSON.stringify(ticks))}catch{}}

const qcache=new Map();let lastQuoteAt=0;
function quote(sym){const c=qcache.get(sym);if(c&&Date.now()-c.at<55000)return c.p;
 const p=fh('quote?symbol='+encodeURIComponent(sym)).then(q=>{if(!q||!(q.c>0))throw Error('no quote');record(sym,q);lastQuoteAt=Date.now();return q});
 qcache.set(sym,{at:Date.now(),p});p.catch(()=>{if(qcache.get(sym)?.p===p)qcache.delete(sym)});return p}

/* ---- live-data branch ---- */
const jcache=new Map();
function raw(path,maxAge){const c=jcache.get(path);if(c&&Date.now()-c.at<maxAge)return c.p;
 const p=fetch(RAW+path+'?v='+Math.floor(Date.now()/120000),{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.json()});
 jcache.set(path,{at:Date.now(),p});p.catch(()=>jcache.delete(path));return p}
const fallback=s=>(typeof HISTORICAL_BARS!=='undefined'&&HISTORICAL_BARS[s])||null;
async function daily(sym){if(!UNIVERSE.includes(sym))return fallback(sym);
 try{return await raw('daily/'+sym+'.json',6*3600e3)}catch{return fallback(sym)}}

async function intraday(sym){
 const [b,q]=await Promise.all([UNIVERSE.includes(sym)?raw('intraday/'+sym+'.json',60000).catch(()=>null):null,quote(sym).catch(()=>null)]);
 const day=q?nyDay(q.t):b?.pts?.length?nyDay(b.pts.at(-1)[0]):null;
 let pts=(b?.pts||[]).filter(p=>nyDay(p[0])===day);
 const from=pts.length?pts.at(-1)[0]:0;
 for(const p of (ticks[sym]?.day===day?ticks[sym].pts:[]))if(p[0]>from)pts.push(p);
 if(q&&(!pts.length||q.t>pts.at(-1)[0]+20))pts.push([q.t,q.c]);
 if(pts.length===1&&q&&q.o>0){const open=q.t-((nyMinutes(q.t)-570)*60);if(open<q.t)pts.unshift([open,q.o])}
 return {pts,prev:q?.pc||b?.prev||null,q,week:b?.week||[],backfill:b?.fetched||null}}

/* Minute candles for the stock desk: backfilled OHLCV bars, then one bar per minute from live quotes. */
async function desk(sym){
 const [b,q]=await Promise.all([UNIVERSE.includes(sym)?raw('intraday/'+sym+'.json',60000).catch(()=>null):null,quote(sym).catch(()=>null)]);
 const day=q?nyDay(q.t):b?.pts?.length?nyDay(b.pts.at(-1)[0]):null;
 const src=b?.bars||(b?.pts||[]).map((p,i,a)=>{const o=i?a[i-1][1]:p[1];return [p[0],o,Math.max(o,p[1]),Math.min(o,p[1]),p[1],0]});
 const bars=src.filter(r=>nyDay(r[0])===day).map(r=>({t:r[0]*1000,o:r[1],h:r[2],l:r[3],c:r[4],v:r[5]}));
 const add=(t,p)=>{const m=Math.floor(t/60)*60000,last=bars.at(-1);if(last&&m<=last.t){if(m===last.t){last.c=p;last.h=Math.max(last.h,p);last.l=Math.min(last.l,p)}return}
  const o=last?last.c:(q?.o||p);bars.push({t:m,o,h:Math.max(o,p),l:Math.min(o,p),c:p,v:0})};
 for(const [t,p] of (ticks[sym]?.day===day?ticks[sym].pts:[]))add(t,p);
 if(q)add(q.t,q.c);
 /* Quote API unreachable or rate-limited: fall back to the last price the data job saved, so the change is still vs prior close. */
 const fq=q||(b?.price&&b?.prev?{c:b.price,d:b.price-b.prev,dp:(b.price/b.prev-1)*100,pc:b.prev,o:bars[0]?.o,t:b.time||bars.at(-1)?.t/1000}:null);
 return {bars,quote:fq,closed:!fq||Date.now()/1000-fq.t>600,backfill:b?.fetched||null}}

const spans={'1m':31,'3m':92,'6m':183,'1y':366,'3y':1096,'5y':1827,'10y':3653};
async function history(sym,period){
 if(period==='1d'){const d=await intraday(sym);if(!d.pts.length)throw Error('no data');
  return {points:d.pts,base:d.prev||d.pts[0][1],previous:!!d.prev,interval:'1 分钟',live:true}}
 if(period==='1w'){const d=await intraday(sym);let pts=d.week.slice();
  if(!pts.length)pts=d.pts.slice();else{const last=pts.at(-1)[0];for(const p of d.pts)if(p[0]>last+600)pts.push(p)}
  if(d.q&&pts.length&&d.q.t>pts.at(-1)[0]+20)pts.push([d.q.t,d.q.c]);
  if(!pts.length)throw Error('no data');return {points:pts,base:pts[0][1],previous:false,interval:'15 分钟'}}
 const rows=await daily(sym);if(!rows?.length)throw Error('no data');
 const cut=rows.at(-1)[0]-spans[period]*86400;let pts=rows.filter(r=>r[0]>=cut).map(r=>[r[0],r[4]]);
 try{const q=await quote(sym);if(nyDay(q.t)>nyDay(pts.at(-1)[0]))pts.push([q.t,q.c])}catch{}
 return {points:pts,base:pts[0][1],previous:false,interval:'日线'}}

async function quotes(list){const out={};
 await Promise.all(list.map(async s=>{try{const q=await quote(s);out[s]=[q.t,q.c,q.dp,q.pc]}catch{}}));return out}

/* ---- News ---- */
const ncache=new Map();
function cached(key,ms,fn){const c=ncache.get(key);if(c&&Date.now()-c.at<ms)return c.p;const p=fn();ncache.set(key,{at:Date.now(),p});p.catch(()=>ncache.delete(key));return p}
const story=n=>({title:n.headline,url:n.url,source:n.source,time:n.datetime,summary:n.summary||''});
async function brief(watch){const failures=[],today=nyDay(Date.now()/1000),week=nyDay(Date.now()/1000-5*86400);
 let headlines=[];try{headlines=(await cached('general',240000,()=>fh('news?category=general'))).filter(n=>n.headline&&/^https:/.test(n.url)).slice(0,8).map(story)}catch{failures.push('市场新闻')}
 const notes=[];await Promise.all(watch.map(async s=>{try{const rows=await cached('co:'+s,240000,()=>fh('company-news?symbol='+encodeURIComponent(s)+'&from='+week+'&to='+today));
  const n=rows.find(x=>x.headline&&/^https:/.test(x.url));if(n)notes.push({symbol:s,...story(n)})}catch{failures.push(s)}}));
 return {day:today,top:headlines[0]||null,headlines,watch,notes,failures,live:true}}

/* ---- Simulated picks from completed daily bars (same rule as daily.py) ---- */
const POOL=['NVDA','AAPL','MSFT','GOOGL','AMZN','META','COST','PEP'];
async function picks(){let covered=0;const rows=[];
 await Promise.all(POOL.map(async s=>{const d=await daily(s).catch(()=>null);if(!d||d.length<21)return;covered++;
  const p=d.slice(-21).map(r=>r[4]),gain=p.at(-1)/p[0]-1;let peak=p[0],loss=0;for(const x of p){peak=Math.max(peak,x);loss=Math.max(loss,1-x/peak)}
  if(gain>0&&p.at(-1)>p.slice(-20).reduce((a,b)=>a+b)/20)rows.push({symbol:s,gain,drawdown:loss,price:p.at(-1),date:nyDay(d.at(-1)[0]),score:gain-loss})}));
 const wd=new Date(new Date().toLocaleString('en-US',{timeZone:'America/New_York'})).getDay();
 return {picks:rows.sort((a,b)=>b.score-a.score).slice(0,3),covered,pool:POOL,weekend:wd===0||wd===6,source:'live-data'}}

async function api(path){const u=new URL(path,'https://x'),p=u.searchParams;
 if(u.pathname==='/api/quotes')return quotes((p.get('symbols')||'').split(',').filter(Boolean));
 if(u.pathname==='/api/history')return history(p.get('symbol'),p.get('period')||'1d');
 if(u.pathname==='/api/brief')return brief((p.get('watch')||'NVDA').split(',').filter(Boolean).slice(0,3));
 if(u.pathname==='/api/picks')return picks();
 throw Error('not available')}

window.Market={hosted,api,quote,quotes,intraday,history,daily,brief,picks,desk,UNIVERSE,nyDay,get lastQuoteAt(){return lastQuoteAt}};
})();
