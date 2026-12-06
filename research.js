/* Nasdaq directory, visible-page quotes and historical chart. */
(() => {
  const api = local ? 'http://127.0.0.1:8766' : '';
  const periods = {'1d':'一天','1w':'一周','1m':'一个月','3m':'三个月','6m':'半年','1y':'一年','3y':'三年','5y':'五年','10y':'十年'};
  let catalog=window.NASDAQ_CATALOG || {items:Object.entries(names),stamp:'内置名单'};
  let period='1d',page=0,points=[],baseline=0,selected=-1,epoch=0,quoteEpoch=0,previous=false;
  const perPage=10, signed=v=>(v>0?'+':'')+v.toFixed(2);
  const date=t=>new Date(t*1000).toLocaleString(uiLocale,{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',...(period==='1d'||period==='1w'?{hour:'2-digit',minute:'2-digit',hour12:false}:{})});
  const raw=p=>p.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:4});
  async function read(path){
    const r=await fetch(api+path,{signal:AbortSignal.timeout(18000),cache:'no-store'});
    if(!r.ok)throw Error('行情暂不可用');return r.json();
  }
  const issuers={NVDA:['英伟达','NVIDIA','nvidia.com'],AAPL:['苹果','Apple','apple.com'],MSFT:['微软','Microsoft','microsoft.com'],TSLA:['特斯拉','Tesla','tesla.com'],AMZN:['亚马逊','Amazon','amazon.com'],META:['Meta','Meta','meta.com'],GOOG:['谷歌','Alphabet','google.com'],GOOGL:['谷歌','Alphabet','google.com'],COST:['好市多','Costco','costco.com'],PEP:['百事','PepsiCo','pepsico.com'],AMD:['超威半导体','AMD','amd.com'],JPM:['摩根大通','JPMorgan Chase','jpmorganchase.com'],KO:['可口可乐','Coca-Cola','coca-cola.com'],DIS:['迪士尼','Disney','disney.com'],WMT:['沃尔玛','Walmart','walmart.com'],V:['维萨','Visa','visa.com'],TSM:['台积电','TSMC','tsmc.com'],AVGO:['博通','Broadcom','broadcom.com'],ORCL:['甲骨文','Oracle','oracle.com'],NFLX:['奈飞','Netflix','netflix.com'],INTC:['英特尔','Intel','intel.com'],IBM:['IBM','IBM','ibm.com']};
  const displayName=s=>issuers[s]?.[uiLanguage==='en'?1:0];
  window.brandMark=(el,s)=>{
    if(!issuers[s])return;
    const img=document.createElement('img');img.className='issuer';img.alt='';img.referrerPolicy='no-referrer';
    img.src='https://www.google.com/s2/favicons?sz=64&domain='+issuers[s][2];img.onerror=()=>img.remove();el.prepend(img);
  };
  let activeIndex='^GSPC',hoverIndex=null;
  const indexSeries=new Map(),marketLabels={'^DJI':['道琼斯工业平均指数','Dow Jones Industrial Average'],'^GSPC':['标普 500','S&P 500'],'^IXIC':['纳斯达克综合指数','Nasdaq Composite']};
  function hero(){
    const en=uiLanguage==='en',p=indexSeries.get(activeIndex),canvas=$('heroChart'),w=canvas.clientWidth,h=canvas.clientHeight;
    $('heroName').textContent=marketLabels[activeIndex][en?1:0];$('heroPeriod').textContent=en?'Intraday · index points':'日内走势 · 指数点位';
    for(const b of $('heroTabs').children)b.classList.toggle('selected',b.dataset.ticker===activeIndex);
    if(!w||!h)return;
    const d=devicePixelRatio||1;canvas.width=w*d;canvas.height=h*d;const g=canvas.getContext('2d');g.scale(d,d);
    if(!p){$('heroValue').textContent='—';$('heroMove').textContent='';$('heroTime').textContent=en?'Waiting for data':'等待数据';return}
    const a=p.points,i=hoverIndex===null?a.length-1:Math.round(hoverIndex*(a.length-1)),[t,v]=a[i],pct=(v/p.base-1)*100;
    $('heroValue').textContent=v.toLocaleString(uiLocale,{minimumFractionDigits:2,maximumFractionDigits:2});$('heroMove').textContent=signed(pct)+'%';$('heroMove').className=pct>=0?'up':'down';$('heroTime').textContent=et(t*1000);
    const vs=a.map(z=>z[1]),lo=Math.min(...vs),span=Math.max(...vs)-lo||1,x=k=>5+(w-10)*k/Math.max(1,a.length-1),y=n=>10+(h-22)*(1-(n-lo)/span);
    g.strokeStyle='#343437';g.setLineDash([2,5]);for(let k=0;k<4;k++){const yy=10+k*(h-22)/3;g.beginPath();g.moveTo(0,yy);g.lineTo(w,yy);g.stroke()}g.setLineDash([]);
    g.beginPath();a.forEach((z,k)=>k?g.lineTo(x(k),y(z[1])):g.moveTo(x(k),y(z[1])));g.strokeStyle='#e1e1e6';g.lineWidth=1.6;g.stroke();g.lineTo(w-5,h);g.lineTo(5,h);g.closePath();const fill=g.createLinearGradient(0,0,0,h);fill.addColorStop(0,'#b5b5c538');fill.addColorStop(1,'#b5b5c500');g.fillStyle=fill;g.fill();
    if(hoverIndex!==null){g.beginPath();g.moveTo(x(i),0);g.lineTo(x(i),h);g.strokeStyle='#99999e';g.stroke()}g.beginPath();g.arc(x(i),y(v),3.5,0,Math.PI*2);g.fillStyle='white';g.fill()
  }
  for(const [id,label] of [['^GSPC','S&P 500'],['^IXIC','Nasdaq'],['^DJI','Dow Jones']]){const b=document.createElement('button');b.dataset.ticker=id;b.textContent=label;b.onclick=()=>{activeIndex=id;hoverIndex=null;hero()};$('heroTabs').append(b)}
  $('heroChart').onpointermove=e=>{hoverIndex=Math.max(0,Math.min(1,(e.offsetX-5)/Math.max(1,e.currentTarget.clientWidth-10)));hero()};
  $('heroChart').onpointerleave=()=>{hoverIndex=null;hero()};window.addEventListener('resize',hero);
  async function rail(){const symbols=['TSLA','NVDA','AAPL','MSFT','META'];$('railTitle').textContent=uiLanguage==='en'?'Company quotes':'公司行情';
    let data={};try{data=await read('/api/quotes?symbols='+symbols.join(','))}catch{}
    $('railStocks').replaceChildren(...symbols.map(s=>{const b=document.createElement('button'),logo=document.createElement('b'),info=document.createElement('span'),name=document.createElement('small'),price=document.createElement('small');logo.className='railMark';logo.textContent=s[0];window.brandMark(logo,s);const img=logo.querySelector('img');if(img){logo.lastChild.remove();img.onerror=()=>{logo.textContent=s[0]}}
    info.append(s);name.textContent=displayName(s);info.append(name);price.textContent=data[s]?'$'+raw(data[s][1]):'—';price.title=data[s]?et(data[s][0]*1000):'';b.append(logo,info,price);b.onclick=()=>choose(s);return b}))
  }
  async function benchmarks(){
    const entries=[['^DJI','道琼斯工业平均指数','Dow Jones Industrial Average'],['^GSPC','标普 500','S&P 500'],['^IXIC','纳斯达克综合指数','Nasdaq Composite']];
    const cards=await Promise.all(entries.map(async ([ticker,zh,en])=>{
      const el=document.createElement('article'),title=document.createElement('b');title.textContent=uiLanguage==='en'?en:zh;el.append(title);
      try{const data=await read('/api/history?symbol='+encodeURIComponent(ticker)+'&period=1d'),v=data.points.map(p=>p[1]),end=v.at(-1),pct=(end/data.base-1)*100;
        indexSeries.set(ticker,data);const value=document.createElement('strong'),change=document.createElement('span'),stamp=document.createElement('small');value.textContent=raw(end);change.className=pct>=0?'up':'down';change.textContent=signed(pct)+'%';stamp.textContent=et(data.points.at(-1)[0]*1000);
        const lo=Math.min(...v),span=Math.max(...v)-lo||1;
        const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 200 38');svg.setAttribute('preserveAspectRatio','none');
        const line=document.createElementNS(svg.namespaceURI,'polyline');line.setAttribute('points',v.map((p,i)=>[200*i/Math.max(1,v.length-1),36-34*(p-lo)/span].join(',')).join(' '));line.setAttribute('fill','none');line.setAttribute('stroke',pct>=0?'#72c9a2':'#e58991');line.setAttribute('vector-effect','non-scaling-stroke');svg.append(line);el.append(value,change,svg,stamp);
      }catch{el.append(document.createTextNode(uiLanguage==='en'?' · Data unavailable':' · 暂无指数数据'))}return el;
    }));$('indices').replaceChildren(...cards);hero()
  }
  function rows(){
    const query=$('stockSearch').value.trim().toUpperCase();
    const matches=catalog.items.filter(([s,n])=>!query||s.includes(query)||n.toUpperCase().includes(query)||(issuers[s]?.[0]||'').toUpperCase().includes(query)||(names[s]||'').toUpperCase().includes(query));
    if(query)matches.sort((a,b)=>Number(b[0]===query)-Number(a[0]===query));
    page=Math.min(page,Math.max(0,Math.ceil(matches.length/perPage)-1));
    return {matches,visible:matches.slice(page*perPage,(page+1)*perPage)};
  }
  let debounce;
  function list(){
    const {matches,visible}=rows(),version=++quoteEpoch;
    $('catalogTitle').textContent='浏览证券目录 · '+catalog.items.length+' 只上市证券（含 ETF）';
    $('pageInfo').textContent=matches.length?(uiLanguage==='en'?'Page ':'第 ')+(page+1)+' / '+Math.ceil(matches.length/perPage)+(uiLanguage==='en'?' · ':' 页 · ')+matches.length+' 项':'无匹配结果';
    $('prevPage').disabled=page===0;$('nextPage').disabled=(page+1)*perPage>=matches.length;
    const labels={};
    $('catalogRows').replaceChildren(...visible.map(([s,n])=>{
      const b=document.createElement('button'),ticker=document.createElement('b'),name=document.createElement('span'),q=document.createElement('small');
      ticker.textContent=s;name.textContent=displayName(s)||n;window.brandMark(name,s);name.title=n;q.textContent='—';labels[s]=q;
      b.append(ticker,name,q);b.onclick=()=>choose(s,n);return b;
    }));
    $('catalogStatus').textContent='Nasdaq Trader · '+catalog.stamp+' · 当前页每分钟查询，报价可能延迟。';
    clearTimeout(debounce);
    if(!$('catalogPanel').open||!visible.length)return;
    debounce=setTimeout(async()=>{
      try{
        const result=await read('/api/quotes?symbols='+encodeURIComponent(visible.map(x=>x[0]).join(',')));
        if(version!==quoteEpoch)return;
        for(const [s,node] of Object.entries(labels)){const q=result[s];node.textContent=q?'$'+raw(q[1])+' · '+new Date(q[0]*1000).toLocaleString(uiLocale,{timeZone:'America/New_York',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false})+' ET':'暂无报价'}
      }catch{if(version===quoteEpoch)$('catalogStatus').textContent+=' 当前报价连接失败。'}
    },220);
  }
  function choose(s,n){
    names[s]=displayName(s)||names[s]||n||catalog.items.find(v=>v[0]===s)?.[1]||s;
    if(!Array.from($('alertSymbol').options).some(o=>o.value===s))$('alertSymbol').add(new Option(s,s));
    symbol=s;clearContext();if(mode==='iex')fetchLive();render();historyLoad();$('catalogPanel').open=false;location.hash='/stock/'+s;
  }
  window.selectResearchSymbol=choose;
  $('stockSearch').oninput=()=>{page=0;$('catalogPanel').open=true;list()};
  $('catalogPanel').ontoggle=list;$('prevPage').onclick=()=>{page--;list()};$('nextPage').onclick=()=>{page++;list()};
  async function refreshDirectory(){try{const next=await read('/api/directory');if(next.items?.length){catalog=next;list()}}catch{list()}}
  const chart=$('historyChart');
  function draw(){
    const w=chart.clientWidth,h=chart.clientHeight,d=devicePixelRatio||1;chart.width=w*d;chart.height=h*d;
    const g=chart.getContext('2d');g.scale(d,d);if(!points.length)return;
    const values=points.map(p=>p[1]),min=Math.min(...values),max=Math.max(...values),span=max-min||1;
    const x=i=>8+(w-72)*i/Math.max(1,points.length-1),y=v=>12+(h-42)*(max-v)/span;
    for(let i=0;i<4;i++){const p=max-(max-min)*i/3;g.strokeStyle='#293849';g.beginPath();g.moveTo(8,y(p));g.lineTo(w-59,y(p));g.stroke();g.fillStyle='#a1b4c9';g.font='12px monospace';g.fillText(raw(p),w-56,y(p)+4)}
    g.strokeStyle=values.at(-1)>=baseline?'#69dbc3':'#ff8998';g.lineWidth=2;g.beginPath();points.forEach((p,i)=>i?g.lineTo(x(i),y(p[1])):g.moveTo(x(i),y(p[1])));g.stroke();const shade=g.createLinearGradient(0,0,0,h);shade.addColorStop(0,g.strokeStyle+"52");shade.addColorStop(1,g.strokeStyle+"00");g.lineTo(x(points.length-1),h-21);g.lineTo(x(0),h-21);g.closePath();g.fillStyle=shade;g.fill();
    const i=selected<0?points.length-1:Math.min(selected,points.length-1),[t,p]=points[i];
    g.strokeStyle='#8bb2d2';g.lineWidth=1;g.setLineDash([3,3]);g.beginPath();g.moveTo(x(i),5);g.lineTo(x(i),h-21);g.moveTo(8,y(p));g.lineTo(w-59,y(p));g.stroke();g.setLineDash([]);g.fillStyle='#cfedff';g.beginPath();g.arc(x(i),y(p),4,0,Math.PI*2);g.fill();
    g.fillText(date(points[0][0]),8,h-3);g.textAlign='right';g.fillText(date(points.at(-1)[0]),w-8,h-3);
    $('pointReadout').textContent=date(t)+' ET　$'+raw(p)+'　'+(previous?'较前收':'较区间首点')+' '+signed(p-baseline)+' 美元（'+signed((p/baseline-1)*100)+'%）';
  }
  chart.onpointermove=e=>{if(!points.length)return;selected=Math.max(0,Math.min(points.length-1,Math.round((e.clientX-chart.getBoundingClientRect().left-8)/(chart.clientWidth-72)*(points.length-1))));draw()};
  chart.onpointerleave=()=>{selected=-1;draw()};
  chart.onkeydown=e=>{if(!points.length||!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();selected=Math.max(0,Math.min(points.length-1,(selected<0?points.length-1:selected)+(e.key==='ArrowLeft'?-1:1)));draw()};
  function teach(){
    if(!points.length){$('lesson').textContent='所选区间尚无历史行情，无法解读。';return}
    let peak=0,from=0,to=0,dd=0,big=0;
    for(let i=1;i<points.length;i++){
      if(points[i][1]>points[peak][1])peak=i;
      const loss=1-points[i][1]/points[peak][1];
      if(loss>dd){dd=loss;from=peak;to=i}
      if(i===1||Math.abs(points[i][1]/points[i-1][1]-1)>Math.abs(points[big][1]/points[Math.max(0,big-1)][1]-1))big=i;
    }
    const end=points.at(-1)[1];
    $('lesson').textContent=symbol+' · '+periods[period]+'：从基准 $'+raw(baseline)+' 到 $'+raw(end)+'，变化 '+signed((end/baseline-1)*100)+'%。'+(dd?'按图中收盘价，最大回撤为 '+(dd*100).toFixed(2)+'%（'+date(points[from][0])+' 至 '+date(points[to][0])+'）。':'采样收盘价未出现从高点回落。')+(big?' 最大单段变化出现在 '+date(points[big][0])+'，较上一点 '+signed((points[big][1]/points[big-1][1]-1)*100)+'%。':'')+' 波峰和波谷记录了成交价格的变化。判断背后的原因，还要对照同期新闻、成交量和同行走势。每笔卖出都有买方接单；卖家连续接受更低的买价时，成交价可能下移。';
  }
  $('teach').onclick=teach;$('teach').textContent='解读所选区间';$('teach').parentElement.previousElementSibling.textContent='观察整条历史走势，再查看区间收益、回撤与波动。';
  async function historyLoad(refresh=false){
    const id=++epoch;
    if(!refresh){points=[];selected=-1;$('rangeValue').textContent='';$('pointReadout').textContent='';$('lesson').textContent='';draw()}
    $('historyTitle').textContent=symbol+' · 历史走势';$('historyStatus').textContent='正在查询历史行情…';
    $('periods').replaceChildren(...Object.entries(periods).map(([k,v])=>{const b=document.createElement('button');b.textContent=v;b.className=k===period?'on':'';b.onclick=()=>{period=k;historyLoad()};return b}));
    try{
      const p=await read('/api/history?symbol='+encodeURIComponent(symbol)+'&period='+period);if(id!==epoch)return;
      points=p.points;baseline=p.base;previous=p.previous;const last=points.at(-1)[1];
      $('rangeValue').textContent=periods[period]+'变化　'+signed(last-baseline)+' 美元　'+signed((last/baseline-1)*100)+'%';
      $('historyStatus').textContent='公开历史行情 · '+p.interval+' 采样 · 报价可能延迟 · 每分钟查询 · 实际覆盖 '+date(points[0][0])+' — '+date(points.at(-1)[0])+' ET';draw();
    }catch{if(id===epoch)$('historyStatus').textContent=(points.length?'刷新失败，保留上次数据。':'该区间暂无可用行情。')+(local?' 请启动本机行情服务或打开本机工作台。':' 请稍后重试。')}
  }
   // The daily views use public history and licensed publishers' linked headlines.
  const make=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});
  const et=t=>new Date(t).toLocaleString(uiLocale,{timeZone:'America/New_York',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false})+' ET';
  let watch=['NVDA','AAPL'], briefVersion=0;
  try{const saved=JSON.parse(localStorage.getItem('guanshi.briefWatch')||'null');if(Array.isArray(saved)&&saved.length===2)watch=saved}catch{}
  function newsLine(row){
    const el=document.createElement('article');el.className='newsItem';
    const a=make('a',row.title);a.href=row.url;a.target='_blank';a.rel='noopener noreferrer';
    el.append(a,make('small',row.source+' · '+et(row.time*1000)));return el;
  }
  async function loadBrief(){
    const version=++briefVersion;
    try{
      const d=await read('/api/brief?watch='+encodeURIComponent(watch.join(',')));if(version!==briefVersion)return;
      $('briefDay').textContent=d.day+' · 08:00 ET';
      $('briefLead').replaceChildren(make('h3','市场头条'),d.top?newsLine(d.top):make('p','截至截稿时间，所连新闻源暂无可用头条。'));
      $('briefWatch').replaceChildren(...d.watch.map(s=>{
        const row=document.createElement('div');row.append(make('b',s));
        const news=d.notes.find(n=>n.symbol===s);
        row.append(news?newsLine(news):make('p','本期暂无新增报道。'));return row;
      }));
      $('briefStatus').textContent=d.failures.length?'部分来源暂不可用：'+d.failures.join('、'):'收录截稿前 24 小时的报道 · 标题保留来源原文。';
    }catch{if(version!==briefVersion)return;$('briefStatus').textContent='日报加载失败，请检查本机服务后刷新。'}
  }
  $('useForBrief').onclick=()=>{if(watch.includes(symbol)){$('briefStatus').textContent=symbol+' 已在日报名单中。';return}
    watch=['NVDA',symbol];try{localStorage.setItem('guanshi.briefWatch',JSON.stringify(watch))}catch{}
    $('briefWatch').replaceChildren();$('briefStatus').textContent='正在加载 NVDA 和 '+symbol+' 的消息…';loadBrief()
  };
  async function loadPicks(){
    try{
      const p=await read('/api/picks');
      $('pickSession').textContent=p.weekend?'周末休市 · 下一交易日观察':'基于最近可用收盘价 · 模拟候选';
      $('pickList').replaceChildren(...p.picks.map(row=>{
        const card=document.createElement('article'),button=make('button','查看走势');
        const heading=make('h3',[displayName(row.symbol),row.symbol].filter(Boolean).join(' · '));window.brandMark(heading,row.symbol);card.append(heading,make('small',row.date+' 收盘 · $'+raw(row.price)),make('p','20 日涨幅 +'+(row.gain*100).toFixed(2)+'%'),make('p','同期最大回撤 '+(row.drawdown*100).toFixed(2)+'%'));
        button.onclick=()=>{period='1m';choose(row.symbol);$('historyTitle').scrollIntoView({behavior:'smooth',block:'center'})};card.append(button);return card;
      }));
      if(!p.picks.length)$('pickList').append(make('p',p.covered?'本次可用样本中没有符合条件的候选。':'未取得可用行情，暂缓推荐。'));
      $('pickStatus').textContent='行情覆盖 '+p.covered+'/'+p.pool.length+' · 筛选池 '+p.pool.join('、')+' · 数据源 Yahoo Finance。';
    }catch{$('pickStatus').textContent='选股数据未能刷新，请核对卡片日期。'}
  }
  rail();setInterval(()=>{if(!document.hidden)rail()},60000);benchmarks();setInterval(()=>{if(!document.hidden)benchmarks()},60000);loadBrief();loadPicks();setInterval(()=>{if(!document.hidden){loadBrief();loadPicks()}},900000);
  list();refreshDirectory();historyLoad();window.addEventListener('resize',draw);
  setInterval(()=>{if(!document.hidden){list();historyLoad(true)}},60000);
  setInterval(refreshDirectory,3600000);
})();
