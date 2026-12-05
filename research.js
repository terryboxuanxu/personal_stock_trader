/* Nasdaq directory, visible-page quotes and historical chart. */
(() => {
  const api = local ? 'http://127.0.0.1:8766' : '';
  const periods = {'1d':'一天','1w':'一周','1m':'一个月','3m':'三个月','6m':'半年','1y':'一年','3y':'三年','5y':'五年','10y':'十年'};
  let catalog=window.NASDAQ_CATALOG || {items:Object.entries(names),stamp:'内置名单'};
  let period='1d',page=0,points=[],baseline=0,selected=-1,epoch=0,quoteEpoch=0,previous=false;
  const perPage=10, signed=v=>(v>0?'+':'')+v.toFixed(2);
  const date=t=>new Date(t*1000).toLocaleString('zh-CN',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',...(period==='1d'||period==='1w'?{hour:'2-digit',minute:'2-digit',hour12:false}:{})});
  const raw=p=>p.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:4});
  async function read(path){
    const r=await fetch(api+path,{signal:AbortSignal.timeout(18000),cache:'no-store'});
    if(!r.ok)throw Error('行情暂不可用');return r.json();
  }
  function rows(){
    const query=$('stockSearch').value.trim().toUpperCase();
    const matches=catalog.items.filter(([s,n])=>!query||s.includes(query)||n.toUpperCase().includes(query)||(names[s]||'').toUpperCase().includes(query));
    if(query)matches.sort((a,b)=>Number(b[0]===query)-Number(a[0]===query));
    page=Math.min(page,Math.max(0,Math.ceil(matches.length/perPage)-1));
    return {matches,visible:matches.slice(page*perPage,(page+1)*perPage)};
  }
  let debounce;
  function list(){
    const {matches,visible}=rows(),version=++quoteEpoch;
    $('catalogTitle').textContent='浏览纳斯达克目录 · '+catalog.items.length+' 只上市证券（含 ETF）';
    $('pageInfo').textContent=matches.length?'第 '+(page+1)+' / '+Math.ceil(matches.length/perPage)+' 页 · '+matches.length+' 项':'无匹配结果';
    $('prevPage').disabled=page===0;$('nextPage').disabled=(page+1)*perPage>=matches.length;
    const labels={};
    $('catalogRows').replaceChildren(...visible.map(([s,n])=>{
      const b=document.createElement('button'),ticker=document.createElement('b'),name=document.createElement('span'),q=document.createElement('small');
      ticker.textContent=s;name.textContent=n;name.title=n;q.textContent='—';labels[s]=q;
      b.append(ticker,name,q);b.onclick=()=>choose(s,n);return b;
    }));
    $('catalogStatus').textContent='Nasdaq Trader · '+catalog.stamp+' · 当前页每分钟查询，报价可能延迟。';
    clearTimeout(debounce);
    if(!$('catalogPanel').open||!visible.length)return;
    debounce=setTimeout(async()=>{
      try{
        const result=await read('/api/quotes?symbols='+encodeURIComponent(visible.map(x=>x[0]).join(',')));
        if(version!==quoteEpoch)return;
        for(const [s,node] of Object.entries(labels)){const q=result[s];node.textContent=q?'$'+raw(q[1])+' · '+new Date(q[0]*1000).toLocaleString('zh-CN',{timeZone:'America/New_York',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false})+' ET':'暂无报价'}
      }catch{if(version===quoteEpoch)$('catalogStatus').textContent+=' 当前报价连接失败。'}
    },220);
  }
  function choose(s,n){
    names[s]??=n||catalog.items.find(v=>v[0]===s)?.[1]||s;
    if(!Array.from($('alertSymbol').options).some(o=>o.value===s))$('alertSymbol').add(new Option(s,s));
    symbol=s;clearContext();if(mode==='iex')fetchLive();render();historyLoad();$('catalogPanel').open=false;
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
    for(let i=0;i<4;i++){const p=max-(max-min)*i/3;g.strokeStyle='#e1e8df';g.beginPath();g.moveTo(8,y(p));g.lineTo(w-59,y(p));g.stroke();g.fillStyle='#536459';g.font='12px monospace';g.fillText(raw(p),w-56,y(p)+4)}
    g.strokeStyle=values.at(-1)>=baseline?'#25714c':'#a84a43';g.lineWidth=2;g.beginPath();points.forEach((p,i)=>i?g.lineTo(x(i),y(p[1])):g.moveTo(x(i),y(p[1])));g.stroke();
    const i=selected<0?points.length-1:Math.min(selected,points.length-1),[t,p]=points[i];
    g.strokeStyle='#708573';g.lineWidth=1;g.setLineDash([3,3]);g.beginPath();g.moveTo(x(i),5);g.lineTo(x(i),h-21);g.stroke();g.setLineDash([]);g.fillStyle='#203f2d';g.beginPath();g.arc(x(i),y(p),4,0,Math.PI*2);g.fill();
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
  list();refreshDirectory();historyLoad();window.addEventListener('resize',draw);
  setInterval(()=>{if(!document.hidden){list();historyLoad(true)}},60000);
  setInterval(refreshDirectory,3600000);
})();
