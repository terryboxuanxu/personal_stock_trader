/* Training lab: historical replay on real daily bars, tiered question bank, live multi-chart monitor.
   Depends on market.js (window.Market), quiz.js (window.QuizBank) and globals from index.html ($, uiLanguage, uiLocale). */
;(()=>{
const en=uiLanguage==='en',L=(cn,eng)=>en?eng:cn,M=window.Market;
const read=(key,initial)=>{try{return JSON.parse(localStorage.getItem('lab.'+key)||'null')??initial}catch{return initial}},save=(k,v)=>{try{localStorage.setItem('lab.'+k,JSON.stringify(v))}catch{}};
const box=$('lab');let page='',generation=0,uid=0,keyHandler=null,timers=[];
const h=(tag,attrs={},...kids)=>{const n=document.createElement(tag);for(const [k,v] of Object.entries(attrs||{})){if(v==null||v===false)continue;if(k==='class')n.className=v;else if(k==='text')n.textContent=v;else if(k==='html')n.innerHTML=v;else if(k.startsWith('on'))n[k]=v;else n.setAttribute(k,v===true?'':v)}for(const c of kids.flat())if(c!=null&&c!==false)n.append(c.nodeType?c:document.createTextNode(c));return n};
const day=t=>M.nyDay(t),fmt=(n,d=2)=>Number(n).toFixed(d),px=n=>n<10?n.toFixed(3):n.toFixed(2);
const usd=n=>(n<0?'-$':'$')+Math.abs(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}),pct=n=>(n>=0?'+':'')+n.toFixed(2)+'%';
const dir=n=>n>0?'up':n<0?'down':'flat',arrow=n=>n>0?'▲':n<0?'▼':'■';
const et=t=>new Date(t*1000).toLocaleTimeString(uiLocale,{timeZone:'America/New_York',hour:'2-digit',minute:'2-digit',hour12:false})+' ET';
const vol=v=>v>=1e9?(v/1e9).toFixed(2)+'B':v>=1e6?(v/1e6).toFixed(1)+'M':v>=1e3?(v/1e3).toFixed(0)+'K':String(v);
function toast(text,kind=''){const t=h('div',{class:'toast '+kind,role:'status'},text);document.body.append(t);requestAnimationFrame(()=>t.classList.add('in'));setTimeout(()=>{t.classList.remove('in');setTimeout(()=>t.remove(),400)},2600)}
function keys(fn){if(keyHandler)document.removeEventListener('keydown',keyHandler);keyHandler=e=>{if(e.target.closest('input,textarea,select')||e.metaKey||e.ctrlKey||e.altKey)return;fn(e)};document.addEventListener('keydown',keyHandler)}
function segmented(items,current,onPick,cls=''){const s=h('div',{class:'seg '+cls,role:'tablist'});for(const [value,label,sub] of items){const b=h('button',{type:'button',role:'tab','aria-selected':String(value===current),class:value===current?'on':'',onclick:()=>onPick(value)},h('span',{text:label}),sub?h('small',{text:sub}):null);s.append(b)}return s}
const NAMES={NVDA:['英伟达','NVIDIA'],AAPL:['苹果','Apple'],MSFT:['微软','Microsoft'],TSLA:['特斯拉','Tesla'],META:['Meta','Meta'],AMZN:['亚马逊','Amazon'],GOOGL:['谷歌','Alphabet'],AMD:['超威','AMD'],NFLX:['奈飞','Netflix'],JPM:['摩根大通','JPMorgan'],KO:['可口可乐','Coca-Cola'],DIS:['迪士尼','Disney'],WMT:['沃尔玛','Walmart'],COST:['好市多','Costco'],PEP:['百事','PepsiCo'],INTC:['英特尔','Intel'],BA:['波音','Boeing'],XOM:['埃克森美孚','ExxonMobil'],V:['Visa','Visa'],NKE:['耐克','Nike'],SPY:['标普 500 ETF','S&P 500 ETF'],QQQ:['纳指 100 ETF','Nasdaq-100 ETF'],DIA:['道指 ETF','Dow ETF'],IWM:['罗素 2000 ETF','Russell 2000 ETF']};
const nm=s=>NAMES[s]?NAMES[s][en?1:0]:s;

/* ---------- Indicators ---------- */
const sma=(a,n)=>{const o=Array(a.length).fill(null);let s=0;for(let i=0;i<a.length;i++){s+=a[i];if(i>=n)s-=a[i-n];if(i>=n-1)o[i]=s/n}return o};
const rsiOf=(c,n=14)=>{const o=Array(c.length).fill(null);let g=0,l=0;for(let i=1;i<c.length;i++){const d=c[i]-c[i-1],u=Math.max(d,0),w=Math.max(-d,0);if(i<=n){g+=u;l+=w;if(i===n){g/=n;l/=n;o[i]=l?100-100/(1+g/l):100}}else{g=(g*(n-1)+u)/n;l=(l*(n-1)+w)/n;o[i]=l?100-100/(1+g/l):100}}return o};
const bbOf=(c,n=20,k=2)=>{const m=sma(c,n);return c.map((_,i)=>{if(m[i]==null)return null;let s=0;for(let j=i-n+1;j<=i;j++)s+=(c[j]-m[i])**2;const sd=Math.sqrt(s/n);return [m[i]+k*sd,m[i],m[i]-k*sd]})};
const atrOf=(r,n=14)=>{const o=Array(r.length).fill(null);let a=0;for(let i=1;i<r.length;i++){const tr=Math.max(r[i][2]-r[i][3],Math.abs(r[i][2]-r[i-1][4]),Math.abs(r[i][3]-r[i-1][4]));if(i<=n){a+=tr;if(i===n){a/=n;o[i]=a}}else{a=(a*(n-1)+tr)/n;o[i]=a}}return o};
const series=new Map();
function ind(sym,rows){let s=series.get(sym);if(s&&s.rows===rows)return s;const c=rows.map(r=>r[4]);
 s={rows,c,o:rows.map(r=>r[1]),hi:rows.map(r=>r[2]),lo:rows.map(r=>r[3]),v:rows.map(r=>r[5]),ma20:sma(c,20),ma50:sma(c,50),v20:sma(rows.map(r=>r[5]),20),rsi:rsiOf(c),bb:bbOf(c),atr:atrOf(rows),dates:rows.map(r=>day(r[0]))};series.set(sym,s);return s}

/* ---------- Candlestick chart (SVG) ----------
   all: full rows [[t,o,h,l,c,v]]; from..to inclusive window. opt: height, ma:[20,50], bb, rsi, vol, volAvg, levels:[{v,label}],
   marks:[{i(abs),label,side}], band:[i0,i1] (abs), dividers:[abs...], lines (compare mode): [{vals(abs-aligned),label,cls}] */
function kchart(sym,all,from,to,parent,opt={}){
 const S=ind(sym,all),n=to-from+1,W=720,Hp=opt.height||260,Hv=opt.vol===false?0:Math.round(Hp*.24),Hr=opt.rsi?84:0,G=10,H=Hp+(Hv?G+Hv:0)+(Hr?G+Hr:0);
 const idx=[...Array(n)].map((_,k)=>from+k),lineMode=!!opt.lines;let lo=Infinity,hi=-Infinity;
 const take=v=>{if(v!=null&&isFinite(v)){lo=Math.min(lo,v);hi=Math.max(hi,v)}};
 if(lineMode)for(const ln of opt.lines)for(const i of idx)take(ln.vals[i]);
 else for(const i of idx){take(S.lo[i]);take(S.hi[i]);for(const m of opt.ma||[])take(S['ma'+m][i]);if(opt.bb&&S.bb[i]){take(S.bb[i][0]);take(S.bb[i][2])}}
 for(const l of opt.levels||[])take(l.v);const pad=(hi-lo)*.06||1;lo-=pad;hi+=pad;
 const dx=W/n,X=k=>(k+.5)*dx,Y=v=>4+(Hp-8)*(1-(v-lo)/(hi-lo)),vTop=Hp+G,rTop=Hp+(Hv?G+Hv:0)+G;
 const vmax=Math.max(1,...idx.map(i=>S.v[i])),VY=v=>vTop+Hv*(1-v/vmax),RY=v=>rTop+Hr*(1-v/100);
 let g='';for(let k=1;k<4;k++)g+=`<line class="gl" x1="0" x2="${W}" y1="${(Hp*k/4).toFixed(1)}" y2="${(Hp*k/4).toFixed(1)}"/>`;
 if(opt.band){const a=Math.max(opt.band[0],from)-from,b=Math.min(opt.band[1],to)-from;if(b>=a)g+=`<rect class="band" x="${(a*dx).toFixed(1)}" y="0" width="${((b-a+1)*dx).toFixed(1)}" height="${H}"/>`}
 for(const d of opt.dividers||[])if(d>from&&d<=to)g+=`<line class="div" x1="${(d-from)*dx}" x2="${(d-from)*dx}" y1="0" y2="${Hp}"/>`;
 if(opt.bb){const up=[],dn=[];idx.forEach((i,k)=>{const b=S.bb[i];if(b){up.push(X(k).toFixed(1)+','+Y(b[0]).toFixed(1));dn.unshift(X(k).toFixed(1)+','+Y(b[2]).toFixed(1))}});
  if(up.length)g+=`<polygon class="bbf" points="${up.join(' ')} ${dn.join(' ')}"/><polyline class="bbl" points="${up.join(' ')}"/><polyline class="bbl" points="${dn.slice().reverse().join(' ')}"/>`}
 if(lineMode){for(const ln of opt.lines){const p=idx.map((i,k)=>ln.vals[i]==null?null:X(k).toFixed(1)+','+Y(ln.vals[i]).toFixed(1)).filter(Boolean).join(' ');g+=`<polyline class="cmp ${ln.cls||''}" points="${p}"/>`}}
 else{const bw=Math.max(1,dx*.62);idx.forEach((i,k)=>{const o=S.o[i],c=S.c[i],up=c>=o,cls=(up?'cu':'cd')+(opt.hl&&opt.hl.includes(i)?' hl':'');
  g+=`<line class="wk ${cls}" x1="${X(k).toFixed(1)}" x2="${X(k).toFixed(1)}" y1="${Y(S.hi[i]).toFixed(1)}" y2="${Y(S.lo[i]).toFixed(1)}"/><rect class="bd ${cls}" x="${(X(k)-bw/2).toFixed(1)}" y="${Y(Math.max(o,c)).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(.8,Math.abs(Y(o)-Y(c))).toFixed(1)}"/>`})}
 for(const m of opt.ma||[]){const p=idx.map((i,k)=>S['ma'+m][i]==null?null:X(k).toFixed(1)+','+Y(S['ma'+m][i]).toFixed(1)).filter(Boolean).join(' ');if(p)g+=`<polyline class="ma ma${m}" points="${p}"/>`}
 for(const l of opt.levels||[])g+=`<line class="lvl" x1="0" x2="${W}" y1="${Y(l.v).toFixed(1)}" y2="${Y(l.v).toFixed(1)}"/>`;
 if(Hv){const bw=Math.max(1,dx*.62);idx.forEach((i,k)=>{g+=`<rect class="vb ${S.c[i]>=S.o[i]?'cu':'cd'}${opt.hl&&opt.hl.includes(i)?' hl':''}" x="${(X(k)-bw/2).toFixed(1)}" y="${VY(S.v[i]).toFixed(1)}" width="${bw.toFixed(1)}" height="${(vTop+Hv-VY(S.v[i])).toFixed(1)}"/>`});
  if(opt.volAvg){const p=idx.map((i,k)=>S.v20[i]==null?null:X(k).toFixed(1)+','+VY(S.v20[i]).toFixed(1)).filter(Boolean).join(' ');g+=`<polyline class="vavg" points="${p}"/>`}}
 if(Hr){g+=`<rect class="rbg" x="0" y="${RY(70)}" width="${W}" height="${RY(30)-RY(70)}"/><line class="lvl soft" x1="0" x2="${W}" y1="${RY(70)}" y2="${RY(70)}"/><line class="lvl soft" x1="0" x2="${W}" y1="${RY(30)}" y2="${RY(30)}"/>`;
  const p=idx.map((i,k)=>S.rsi[i]==null?null:X(k).toFixed(1)+','+RY(S.rsi[i]).toFixed(1)).filter(Boolean).join(' ');g+=`<polyline class="rsi" points="${p}"/>`}
 const wrap=h('div',{class:'kchart',style:'--h:'+H+'px'});
 wrap.innerHTML=`<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${g}<line class="cx" y1="0" y2="${H}"/></svg>`;
 const pct=v=>(v/H*100).toFixed(2)+'%',scale=h('div',{class:'kscale'});
 for(let k=0;k<=4;k++){const v=hi-(hi-lo)*k/4;if(k===0||k===4)continue;scale.append(h('span',{style:'top:'+pct(Y(v)),text:lineMode?fmt(v,1):px(v)}))}
 if(Hv)scale.append(h('span',{class:'tag',style:'top:'+pct(vTop+8),text:L('成交量','Vol')}));
 if(Hr)for(const v of [70,30])scale.append(h('span',{style:'top:'+pct(RY(v)),text:String(v)}));
 if(Hr)scale.append(h('span',{class:'tag',style:'top:'+pct(rTop+8),text:'RSI 14'}));
 for(const l of opt.levels||[])scale.append(h('span',{class:'lvlTag',style:'top:'+pct(Y(l.v)),text:(l.label?l.label+' ':'')+px(l.v)}));
 const over=h('div',{class:'kover'});
 for(const m of opt.marks||[]){if(m.i<from||m.i>to)continue;const k=m.i-from,val=lineMode?null:(m.side<0?S.hi[m.i]:S.lo[m.i]);
  const top=m.panel==='rsi'?RY(S.rsi[m.i]):lineMode?Y(opt.lines[0].vals[m.i]):m.side<0?Y(val)-14:Y(val)+14;
  over.append(h('i',{class:'kmark '+(m.trade?(m.side>0?'buy':'sell'):'note'),style:`left:${(X(k)/W*100).toFixed(2)}%;top:${pct(top)}`,text:m.label||''}))}
 const dates=h('div',{class:'kdates'},h('span',{text:S.dates[from]}),h('span',{text:S.dates[from+Math.floor(n/2)]}),h('span',{text:S.dates[to]}));
 const tip=h('div',{class:'ctip'});wrap.append(scale,over,tip);
 const svg=wrap.firstChild,cx=svg.querySelector('.cx');
 const show=k=>{const i=from+k;cx.setAttribute('x1',X(k));cx.setAttribute('x2',X(k));wrap.classList.add('hover');
  const parts=[h('small',{text:S.dates[i]})];
  if(lineMode)for(const ln of opt.lines)parts.push(h('small',{text:ln.label+' '+fmt(ln.vals[i],1)}));
  else{parts.push(h('b',{text:'$'+px(S.c[i])}),h('small',{text:'O '+px(S.o[i])+' · H '+px(S.hi[i])+' · L '+px(S.lo[i])}),h('small',{text:L('量 ','Vol ')+vol(S.v[i])+(i>0?' · '+pct((S.c[i]/S.c[i-1]-1)*100):'')}));
   const extra=[];for(const m of opt.ma||[])if(S['ma'+m][i]!=null)extra.push('MA'+m+' '+px(S['ma'+m][i]));if(opt.rsi&&S.rsi[i]!=null)extra.push('RSI '+fmt(S.rsi[i],1));if(extra.length)parts.push(h('small',{text:extra.join(' · ')}))}
  tip.replaceChildren(...parts);const x=X(k)/W*svg.clientWidth;tip.style.left=Math.min(Math.max(x,80),wrap.clientWidth-80)+'px'};
 wrap.addEventListener('pointermove',e=>{const b=svg.getBoundingClientRect();show(Math.max(0,Math.min(n-1,Math.floor((e.clientX-b.left)/b.width*n))))});
 wrap.addEventListener('pointerleave',()=>wrap.classList.remove('hover'));
 wrap.tabIndex=0;wrap.setAttribute('role','img');wrap.setAttribute('aria-label',L('K 线图，左右方向键逐日查看','Candlestick chart; arrow keys step through days'));let kb=n-1;
 wrap.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();e.stopPropagation();kb=Math.min(n-1,Math.max(0,kb+(e.key==='ArrowRight'?1:-1)));show(kb)}});wrap.addEventListener('blur',()=>wrap.classList.remove('hover'));
 const legend=h('div',{class:'klegend'});
 for(const m of opt.ma||[])legend.append(h('span',{class:'lg ma'+m},'MA'+m));if(opt.bb)legend.append(h('span',{class:'lg bbk'},L('布林带 20,2','Bollinger 20,2')));
 if(opt.volAvg)legend.append(h('span',{class:'lg vavgk'},L('20 日均量','20-day avg volume')));for(const ln of opt.lines||[])legend.append(h('span',{class:'lg '+(ln.cls||'')},ln.label));
 for(const l of opt.levels||[])if(l.label)legend.append(h('span',{class:'lg lvlk'},l.label));
 const holder=h('div',{class:'kwrap'},legend.childNodes.length?legend:null,wrap,dates);parent.append(holder);return holder}

/* mini line for monitor tiles */
function spark(pts,base,parent){const W=300,H=70,vals=pts.map(p=>p[1]),lo=Math.min(...vals,base??Infinity),hi=Math.max(...vals,base??-Infinity),sp=hi-lo||1;
 const X=i=>i*W/Math.max(1,vals.length-1),Y=v=>4+(H-8)*(1-(v-lo)/sp),trend=dir(vals.at(-1)-(base??vals[0])),id='s'+(++uid);
 const el=h('div',{class:'lchart compact '+trend,style:'--h:'+H+'px'});
 el.innerHTML=`<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="s0"/><stop offset="1" class="s1"/></linearGradient></defs>${base!=null?`<line class="gl base" x1="0" x2="${W}" y1="${Y(base)}" y2="${Y(base)}"/>`:''}<polygon fill="url(#${id})" points="0,${H} ${vals.map((v,i)=>X(i).toFixed(1)+','+Y(v).toFixed(1)).join(' ')} ${W},${H}"/><polyline class="ln" points="${vals.map((v,i)=>X(i).toFixed(1)+','+Y(v).toFixed(1)).join(' ')}"/></svg>`;
 parent.append(el);return el}

/* ---------- Data loading for replay and quiz ---------- */
const TRADE=['NVDA','AAPL','MSFT','TSLA','META','AMZN','GOOGL','AMD','NFLX','JPM','KO','DIS','WMT','COST','PEP','INTC','BA','XOM','V','NKE','SPY','QQQ'];
const store=new Map();
async function rowsFor(sym){if(store.has(sym))return store.get(sym);const r=await M.daily(sym);if(r&&r.length)store.set(sym,r);return r||null}
function loading(text){box.replaceChildren(h('section',{class:'card'},h('div',{class:'skel',style:'height:280px'}),h('p',{class:'muted',style:'margin-top:12px',text}))) }

/* ---------- Historical replay ---------- */
const SCEN=[
 {id:'random',zh:'随机起点',en:'Random start',dzh:'从近十年里随机抽一天开局，练 120 个交易日。',den:'A random day from the last decade; 120 sessions.',len:120},
 {id:'2018q4',zh:'2018 年 9 月 · 加息周期',en:'Sep 2018 · Rate hikes',start:'2018-09-24',len:90,tick:'AAPL',dzh:'美联储连续加息，科技股处在高位。',den:'The Fed keeps hiking while tech trades near highs.'},
 {id:'covid',zh:'2020 年 2 月 · 疫情初期',en:'Feb 2020 · Early pandemic',start:'2020-02-03',len:80,tick:'SPY',dzh:'新冠疫情开始在中国以外扩散，指数仍在历史高位。',den:'COVID spreads beyond China while indexes sit at record highs.'},
 {id:'panic',zh:'2020 年 3 月 · 恐慌高峰',en:'Mar 2020 · Peak panic',start:'2020-03-16',len:120,tick:'TSLA',dzh:'熔断频发、波动率创纪录，各国推出救市政策。',den:'Circuit breakers, record volatility and emergency policy.'},
 {id:'2021top',zh:'2021 年 11 月 · 科技股高位',en:'Nov 2021 · Tech at highs',start:'2021-11-08',len:200,tick:'META',dzh:'通胀升温，市场开始讨论加息时点。',den:'Inflation is rising and markets debate when hikes start.'},
 {id:'ai23',zh:'2023 年 1 月 · 生成式 AI 起步',en:'Jan 2023 · Generative AI begins',start:'2023-01-03',len:180,tick:'NVDA',dzh:'ChatGPT 刚发布不久，芯片股经历了 2022 年的大跌。',den:'ChatGPT just launched; chip stocks are coming off a rough 2022.'},
 {id:'jul24',zh:'2024 年 7 月 · 半导体高位',en:'Jul 2024 · Chips at highs',start:'2024-07-01',len:60,tick:'QQQ',dzh:'大型科技股领涨，市场集中度很高。',den:'Mega-cap tech leads and market concentration is high.'},
 {id:'tariff25',zh:'2025 年 2 月 · 关税政策',en:'Feb 2025 · Tariff policy',start:'2025-02-18',len:90,tick:'SPY',dzh:'新一轮关税政策陆续公布，指数接近历史高点。',den:'New tariff plans are being announced with indexes near records.'}];
const START_CASH=1000;
let book=read('replay2',null),ticker=read('ticker','NVDA'),win=read('win',60),showMA=read('showMA',true),picking=false;
if(!TRADE.includes(ticker))ticker='NVDA';
async function calendar(){const spy=await rowsFor('SPY');if(spy)return {dates:spy.map(r=>day(r[0])),live:true};
 const nv=await rowsFor('NVDA');return {dates:nv?nv.map(r=>day(r[0])):[],live:false}}
function rowIndex(sym,d){const s=ind(sym,store.get(sym));let lo=0,hi=s.dates.length-1,ans=-1;while(lo<=hi){const m=(lo+hi)>>1;if(s.dates[m]<=d){ans=m;lo=m+1}else hi=m-1}return ans}
function closeOn(sym,d){const r=store.get(sym);if(!r)return null;const i=rowIndex(sym,d);return i<0?null:r[i][4]}
function newBook(sc,cal){const s=SCEN.find(x=>x.id===sc)||SCEN[0];let start;
 if(s.start&&cal.live){start=cal.dates.find(d=>d>=s.start)}else{const lo=Math.min(260,cal.dates.length-140),hi=Math.max(lo,cal.dates.length-1-s.len);start=cal.dates[lo+Math.floor(Math.random()*(hi-lo+1))]}
 const si=cal.dates.indexOf(start),end=cal.dates[Math.min(cal.dates.length-1,si+s.len)];
 return {v:2,scen:s.id,start,d:start,end,cash:START_CASH,pos:{},journal:[],eq:[[start,START_CASH]],tick:s.tick||null}}
function equity(d){return book.cash+Object.entries(book.pos).reduce((v,[s,q])=>v+(q>1e-9?q*(closeOn(s,d)||0):0),0)}
async function replay(){
 const g=generation;loading(L('正在载入真实历史日线…','Loading real daily bars…'));
 const cal=await calendar();if(g!==generation)return;
 if(!cal.dates.length){box.replaceChildren(h('section',{class:'card'},h('p',{class:'empty',text:L('历史数据暂时取不到，请稍后刷新。','Historical data is unavailable right now. Please refresh later.')})));return}
 if(!book||book.v!==2||!cal.dates.includes(book.d)){book=newBook(cal.live?'covid':'random',cal);if(book.tick)ticker=book.tick;save('replay2',book);save('ticker',ticker)}
 const need=[...new Set([ticker,'SPY',...Object.keys(book.pos).filter(s=>book.pos[s]>1e-9)])];
 await Promise.all(need.map(rowsFor));if(g!==generation)return;
 if(!store.get(ticker)){ticker=cal.live?'SPY':'NVDA'}
 box.replaceChildren();drawReplay(cal)}
function drawReplay(cal){
 const sc=SCEN.find(s=>s.id===book.scen)||SCEN[0],rows=store.get(ticker),S=ind(ticker,rows),di=rowIndex(ticker,book.d),r=rows[di],prev=rows[di-1]||r;
 const ci=cal.dates.indexOf(book.d),ei=cal.dates.indexOf(book.end),si=cal.dates.indexOf(book.start),done=ci>=ei||ci>=cal.dates.length-1;
 const nextD=done?null:cal.dates[ci+1],eqv=equity(book.d),pnl=eqv-START_CASH,held=book.pos[ticker]||0,chg=r[4]-prev[4];
 /* scenario bar */
 const scenBar=h('div',{class:'labTop scenBar'},
  h('div',{class:'scenInfo'},h('small',{class:'eyebrow',text:L('当前练习','Current drill')}),h('b',{text:sc[en?'en':'zh']}),h('small',{class:'muted',text:sc[en?'den':'dzh']})),
  h('div',{class:'dayProgress'},h('small',{text:L('第 ','Session ')+(ci-si+1)+' / '+(ei-si+1)+L(' 个交易日',''),}),h('div',{class:'bar'},h('i',{style:'width:'+((ci-si+1)/(ei-si+1)*100).toFixed(1)+'%'}))),
  h('button',{type:'button',class:'primary',onclick:()=>{picking=!picking;drawLab(page)}},picking?L('收起','Close'):L('新开局','New drill')));
 box.append(scenBar);
 if(picking){const grid=h('div',{class:'scenGrid'});for(const s of SCEN){if(s.start&&!cal.live)continue;grid.append(h('button',{type:'button',class:'scenCard'+(s.id===book.scen?' on':''),onclick:()=>{
   if(book.journal.length&&!confirm(L('开始新练习会清空当前练习的成交和持仓，继续？','Starting a new drill clears this drill’s fills and positions. Continue?')))return;
   book=newBook(s.id,cal);if(book.tick)ticker=book.tick;save('replay2',book);save('ticker',ticker);picking=false;drawLab(page);toast(L('已开始：','Started: ')+s[en?'en':'zh'])}},
  h('b',{text:s[en?'en':'zh']}),h('small',{text:s[en?'den':'dzh']}),h('span',{class:'muted',text:(s.start?s.start+' · ':'')+s.len+L(' 个交易日',' sessions')})))}box.append(grid)}
 /* ticker chips */
 const chips=h('div',{class:'seg tickers scroller',role:'tablist'});
 for(const s of TRADE){const on=s===ticker,q=book.pos[s]>1e-9;chips.append(h('button',{type:'button',role:'tab','aria-selected':String(on),class:(on?'on':'')+(q?' held':''),onclick:async()=>{ticker=s;save('ticker',s);await rowsFor(s);drawLab(page)}},h('span',{text:s}),h('small',{text:nm(s)})))}
 box.append(chips);
 /* chart card */
 const main=h('section',{class:'card chartCard'});
 main.append(h('div',{class:'quoteHead'},h('div',{},h('small',{class:'eyebrow',text:nm(ticker)+' · '+ticker+' · '+book.d}),
   h('div',{class:'bigQuote'},h('strong',{text:'$'+px(r[4])}),h('span',{class:'chip '+dir(chg),text:arrow(chg)+' '+px(Math.abs(chg))+' '+pct(chg/prev[4]*100)}))),
  h('div',{class:'chartTools'},segmented([[20,'1M'],[60,'3M'],[120,'6M'],[250,'1Y']],win,w=>{win=w;save('win',w);drawLab(page)},'small'),
   h('button',{type:'button',class:'ghost small'+(showMA?' on':''),'aria-pressed':String(showMA),onclick:()=>{showMA=!showMA;save('showMA',showMA);drawLab(page)}},L('均线','MAs')))));
 const from=Math.max(0,di-win+1),marks=book.journal.filter(j=>j.ticker===ticker).map(j=>({i:rowIndex(ticker,j.fill),side:j.side,trade:true,label:j.side>0?L('买','B'):L('卖','S')})).filter(m=>m.i>=from&&m.i<=di);
 kchart(ticker,rows,from,di,main,{height:270,ma:showMA?[20,50]:[],marks});
 main.append(h('div',{class:'ohlc'},...[['开','Open',r[1]],['高','High',r[2]],['低','Low',r[3]],['收','Close',r[4]]].map(([c,e,v])=>h('span',{},h('small',{text:L(c,e)}),h('b',{text:px(v)}))),
  h('span',{},h('small',{text:L('成交量','Volume')}),h('b',{text:vol(r[5])})),S.ma20[di]?h('span',{},h('small',{text:'MA20'}),h('b',{text:px(S.ma20[di])})):null,S.ma50[di]?h('span',{},h('small',{text:'MA50'}),h('b',{text:px(S.ma50[di])})):null));
 main.append(h('p',{class:'fine',text:L('真实日线（已按拆股调整）。你在当天收盘后做决定，成交在下一交易日开盘价完成；下一天的价格在提交后才揭晓。','Real split-adjusted daily bars. You decide after the close; fills happen at the next session’s open, revealed only after you commit.')}));
 /* ticket */
 const side=h('aside',{class:'card ticket'}),spy0=closeOn('SPY',book.start),spyNow=closeOn('SPY',book.d),bench=spy0&&spyNow?(spyNow/spy0-1)*100:null;
 side.append(h('div',{class:'stats'},
  h('div',{},h('small',{text:L('练习资产','Equity')}),h('b',{text:usd(eqv)}),h('span',{class:dir(pnl),text:(pnl>=0?'+':'')+usd(pnl)+' · '+pct(pnl/START_CASH*100)}),bench!=null?h('small',{class:'muted',text:L('同期标普 500 ETF ','S&P 500 ETF same period ')+pct(bench)}):null),
  h('div',{},h('small',{text:L('可用现金','Cash')}),h('b',{text:usd(book.cash)})),
  h('div',{},h('small',{text:ticker+L(' 持仓',' position')}),h('b',{text:held.toFixed(4)}),h('span',{class:'muted',text:usd(held*r[4])}))));
 const amount=h('input',{type:'number',min:'1',step:'1',value:read('amount',100),inputmode:'decimal','aria-label':L('金额（美元）','Amount (USD)')});
 let sellAll=false;amount.oninput=()=>{sellAll=false;save('amount',Number(amount.value)||100)};
 const status=h('p',{class:'status',role:'status'}),quick=h('div',{class:'quick'});
 for(const v of [50,100,250,500])quick.append(h('button',{type:'button',onclick:()=>{amount.value=v;sellAll=false;save('amount',v)}},'$'+v));
 quick.append(h('button',{type:'button',disabled:!(held>0),onclick:()=>{amount.value=(Math.floor(held*r[4]*100)/100).toFixed(2);sellAll=true;status.textContent=L('将按全部股数在下一开盘价卖出。','Sells every share at the next open.');status.className='status'}},L('全部持仓','All held')));
 async function step(s){if(done)return;const ni=rowIndex(ticker,nextD);if(s&&(ni<0||day(rows[ni][0])!==nextD)){status.textContent=L('该股票下一交易日没有数据。','No data for the next session.');status.className='status down';return}
  const p=s?rows[ni][1]:0,all=s===-1&&sellAll&&held>0,q=s?(all?held:Number(amount.value)/p):0,a=all?held*p:Number(amount.value);
  if(s&&(!(a>=1)||!Number.isFinite(a)||(s===1?a>book.cash+1e-9:q>held+1e-9))){status.textContent=s===1&&a>book.cash?L('现金不足。','Not enough cash.'):s===-1&&q>held?L('持仓不足，按下一开盘价可卖约 ','Position too small; at the next open you can sell about ')+usd(held*p):L('请输入至少 1 美元。','Enter at least $1.');status.className='status down';amount.focus();return}
  if(s){book.cash-=s*a;book.pos[ticker]=Math.max(0,held+s*q);if(all)book.pos[ticker]=0;book.journal.push({ticker,side:s,price:p,amount:a,qty:q,decision:book.d,fill:nextD})}
  book.d=nextD;
  await Promise.all(Object.keys(book.pos).filter(x=>book.pos[x]>1e-9).map(rowsFor));
  book.eq.push([book.d,equity(book.d)]);save('replay2',book);drawLab(page);
  toast(s?(L(s>0?'已买入 ':'已卖出 ',s>0?'Bought ':'Sold ')+q.toFixed(4)+' '+ticker+' @ $'+px(p)+' · '+nextD+L(' 开盘',' open')):L('推进到 ','Advanced to ')+nextD,s>0?'up':s<0?'down':'')}
 side.append(h('label',{class:'field'},h('span',{text:L('下单金额（美元）','Order amount (USD)')}),amount),quick,
  h('div',{class:'actions'},h('button',{type:'button',class:'buy',disabled:done,onclick:()=>step(1)},L('买入','Buy'),h('kbd',{text:'B'})),h('button',{type:'button',class:'sell',disabled:done,onclick:()=>step(-1)},L('卖出','Sell'),h('kbd',{text:'S'}))),
  h('button',{type:'button',class:'ghost wide',disabled:done,onclick:()=>step(0)},L('只观察，下一天','Skip to next session'),h('kbd',{text:'→'})),status,
  h('p',{class:'fine',text:done?L('本次练习已结束，看看下方的复盘。','This drill is over; see the review below.'):L('提交后才揭晓下一交易日开盘价，避免看到未来。','The next open is revealed only after you commit.')}));
 const log=h('div',{class:'fills'},h('h3',{text:L('最近成交','Recent fills')}));const recent=book.journal.slice(-6).reverse();
 if(!recent.length)log.append(h('p',{class:'empty',text:L('还没有成交。选一个金额，按“买入”试试。','No fills yet. Pick an amount and press Buy.')}));
 for(const e of recent)log.append(h('div',{class:'fill'},h('i',{class:e.side>0?'up':'down',text:e.side>0?L('买','B'):L('卖','S')}),h('span',{},h('b',{text:e.ticker+' '+usd(e.amount)}),h('small',{text:e.fill+' @ $'+px(e.price)}))));
 log.append(h('button',{type:'button',class:'link',onclick:()=>{if(confirm(L('从头重来这个练习？成交记录会清空。','Restart this drill from the beginning? Fills will be cleared.'))){const id=book.scen;book=newBook(id,cal);if(id!=='random'){}save('replay2',book);drawLab(page);toast(L('已重新开始','Restarted'))}}},L('重新开始本练习','Restart this drill')));
 side.append(log);box.append(h('div',{class:'labGrid'},main,side));
 if(done||book.journal.length)box.append(review(cal,done));
 keys(e=>{const k=e.key.toLowerCase();if(k==='b'){e.preventDefault();step(1)}else if(k==='s'){e.preventDefault();step(-1)}else if(e.key==='ArrowRight'){e.preventDefault();step(0)}})}
function review(cal,done){
 const eq=book.eq.map(x=>x[1]),endEq=eq.at(-1);let peak=eq[0],dd=0;for(const v of eq){peak=Math.max(peak,v);dd=Math.max(dd,1-v/peak)}
 const spy0=closeOn('SPY',book.start),spy1=closeOn('SPY',book.d),buys=book.journal.filter(j=>j.side>0).length,sells=book.journal.length-buys;
 const ret=(endEq/START_CASH-1)*100,bench=spy0&&spy1?(spy1/spy0-1)*100:null;
 const card=h('section',{class:'card review'},h('h2',{text:done?L('练习复盘','Drill review'):L('进行中的表现','Running scorecard')}));
 const cells=[[L('你的收益','Your return'),pct(ret),dir(ret)],[L('同期标普 500 ETF','S&P 500 ETF'),bench==null?'—':pct(bench),dir(bench||0)],[L('超额收益','Excess'),bench==null?'—':pct(ret-bench),dir(ret-(bench||0))],[L('最大回撤','Max drawdown'),'-'+(dd*100).toFixed(2)+'%','down'],[L('买入 / 卖出','Buys / sells'),buys+' / '+sells,'flat']];
 card.append(h('div',{class:'revGrid'},...cells.map(([a,b,c])=>h('div',{},h('small',{text:a}),h('b',{class:c,text:b})))));
 if(eq.length>1){const pts=book.eq.map(([d,v],i)=>[i,v]);const el=h('div',{class:'revChart'});spark(pts,START_CASH,el);card.append(h('small',{class:'muted',text:L('练习资产走势（虚线为起始 $1,000）','Equity curve (dashed: starting $1,000)')}),el)}
 const tips=[];if(bench!=null&&ret<bench-2)tips.push(L('这段时间你跑输了大盘。想一想：如果一直持有标普 500 ETF，会不会更省心？','You lagged the index here. Would simply holding the S&P 500 ETF have been easier?'));
 if(dd>.15)tips.push(L('资产最大回撤超过 15%，下次可以先定好单笔最多亏多少，再决定买多少。','Drawdown topped 15%. Next time decide the most you will lose per trade before sizing it.'));
 if(book.journal.length>20)tips.push(L('交易次数较多。频繁进出时，真实账户还要付价差和滑点。','You traded often; real accounts also pay spreads and slippage.'));
 if(!book.journal.length)tips.push(L('你还没有下单。只观察也是练习，但试着写下买入理由再行动。','No orders yet. Watching counts, but try writing a reason and acting on it.'));
 if(tips.length)card.append(h('ul',{class:'tips'},...tips.map(t=>h('li',{text:t}))));
 return card}

/* ---------- Live multi-chart monitor ---------- */
let watched=read('watch',['SPY','QQQ','NVDA','TSLA','AAPL','MSFT']);
async function monitor(){
 const g=generation,input=h('input',{placeholder:L('输入代码，如 TSLA','Ticker, e.g. TSLA'),'aria-label':L('股票代码','Ticker'),autocapitalize:'characters',spellcheck:'false'});
 const info=h('small',{class:'muted',text:M.hosted?L('Finnhub 实时报价 · 每分钟刷新','Live Finnhub quotes · refreshed every minute'):L('本机行情服务 · 每分钟刷新','Local data service · refreshed every minute')});
 const add=()=>{const s=input.value.trim().toUpperCase();if(!/^[A-Z][A-Z0-9.-]{0,9}$/.test(s)||watched.includes(s)||watched.length>=12){info.textContent=watched.length>=12?L('最多 12 只。','Up to 12 symbols.'):watched.includes(s)?s+L(' 已在监视中。',' is already on screen.'):L('请输入有效的股票代码。','Enter a valid ticker.');info.className='down';input.focus();return}watched.push(s);save('watch',watched);drawLab(page);toast(L('已添加 ','Added ')+s)};
 input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();add()}};
 const stamp=h('small',{class:'muted'}),count=h('small',{class:'muted countdown'});
 box.append(h('div',{class:'labTop monitorBar'},h('div',{class:'addBox'},input,h('button',{type:'button',class:'primary',onclick:add},L('添加','Add'))),
  h('div',{class:'barMeta'},info,h('span',{class:'count',text:watched.length+' / 12'}),stamp,count,h('button',{type:'button',class:'ghost icon',title:L('立即刷新','Refresh now'),'aria-label':L('立即刷新','Refresh now'),onclick:()=>refresh(true)},'↻'))));
 const grid=h('div',{class:'tiles'});box.append(grid);
 if(!watched.length)grid.append(h('p',{class:'empty',text:L('还没有监视的股票，在上方输入代码添加。','Nothing on screen yet. Add a ticker above.')}));
 const cards={};
 for(const s of watched){const card=h('article',{class:'tile loading',tabindex:'0','aria-label':s},h('div',{class:'tileHead'},h('span',{class:'mono',text:s.slice(0,2)}),h('div',{class:'tileName'},h('h3',{text:s}),h('small',{class:'muted',text:nm(s)!==s?nm(s):''})),
   h('button',{type:'button',class:'x','aria-label':L('移除 ','Remove ')+s,title:L('移除','Remove'),onclick:e=>{e.stopPropagation();watched=watched.filter(x=>x!==s);save('watch',watched);drawLab(page)}},'×')),h('div',{class:'tileBody'},h('div',{class:'skel'})));
  const open=()=>{location.hash='#/stock/'+s};card.onclick=open;card.onkeydown=e=>{if(e.key==='Enter')open()};grid.append(card);cards[s]=card}
 let next=0;
 async function one(s){const card=cards[s],body=card.querySelector('.tileBody');
  try{let pts,prev,q,closed=false;
   if(M.hosted){const d=await M.intraday(s);pts=d.pts;prev=d.prev;q=d.q;if(!pts.length)throw Error();closed=!q||Date.now()/1000-q.t>600}
   else{const r=await fetch('/api/history?period=1d&symbol='+encodeURIComponent(s));if(!r.ok)throw Error();const hd=await r.json();pts=hd.points;prev=hd.base}
   if(g!==generation)return;const last=pts.at(-1),price=q?.c??last[1],c=prev?(price/prev-1)*100:0;
   card.classList.remove('loading','failed');
   const kids=[h('div',{class:'tileQuote'},h('b',{text:'$'+px(price)}),h('span',{class:'chip '+dir(c),text:arrow(c)+' '+pct(c)}))];
   const holder=h('div');spark(pts.length>1?pts:[[0,prev||price],[1,price]],prev,holder);kids.push(holder);
   kids.push(h('div',{class:'tileMeta'},q?h('small',{class:'muted',text:L('高 ','H ')+px(q.h)+' · '+L('低 ','L ')+px(q.l)}):h('span'),h('small',{class:closed?'muted':'live',text:(closed?L('休市 · 最后成交 ','Closed · last ')+new Date((q?.t||last[0])*1000).toLocaleString(uiLocale,{timeZone:'America/New_York',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false})+' ET':'● '+et(q?.t||last[0]))})));
   body.replaceChildren(...kids)}
  catch{if(g!==generation)return;card.classList.remove('loading');card.classList.add('failed');body.replaceChildren(h('p',{class:'muted',text:L('暂时取不到行情','Quote unavailable')}),h('small',{class:'muted',text:L('代码可能有误，或数据源暂不可用；下一分钟会自动重试。','The ticker may be wrong or the provider is busy; retrying next minute.')}))}}
 async function refresh(){next=Date.now()+60000;await Promise.all(watched.map(one));if(g===generation)stamp.textContent=L('更新于 ','Updated ')+new Date().toLocaleTimeString(uiLocale,{hour:'2-digit',minute:'2-digit',second:'2-digit'})}
 refresh();
 timers.push(setInterval(()=>{if(g!==generation)return;const left=Math.max(0,Math.round((next-Date.now())/1000));count.textContent=L('下次刷新 ','Next refresh ')+left+'s';if(left<=0&&!document.hidden)refresh()},1000))}

/* ---------- Question bank ---------- */
function quiz(){window.QuizUI.draw({box,h,L,en,kchart,rowsFor,ind,keys,segmented,toast,read,save,TRADE,nm,day,px,pct,usd,vol,fmt,generation:()=>generation,redraw:()=>drawLab(page)})}

window.LabInternals={ind,rowsFor,day,kchart};
window.drawLab=name=>{page=name;generation++;box.replaceChildren();for(const t of timers)clearInterval(t);timers=[];if(keyHandler){document.removeEventListener('keydown',keyHandler);keyHandler=null}
 box.dataset.view=name;if(page==='replay')replay();if(page==='quiz')quiz();if(page==='monitor')monitor()};
})();
