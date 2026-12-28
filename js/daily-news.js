// 每日新聞的選題、換日和離線保留。日文維基百科「最近の出来事」CC BY-SA 4.0。
// 快取只放公開摘要及其站內出處，不保存閱讀者資料，也不計入學習進度。
(function(){
  'use strict';
  const KEY='jpq.daily-news.v1',DAY=86400000;
  const topics=[
    [/交通|鉄道|航空/,'交通'],[/経済|金融|産業|企業/,'經濟'],[/スポーツ|野球|サッカー|オリンピック/,'運動'],
    [/科学|宇宙|技術|IT|研究/,'科技'],[/文化|芸術|映画|文学|音楽/,'文化'],[/芸能|放送/,'娛樂'],
    [/教育|学校/,'教育'],[/医療|健康/,'健康'],[/気象|天気/,'天氣'],[/環境|自然/,'自然'],
    [/政治|選挙|行政|自治/,'政治'],[/国際|外交/,'國際'],[/社会|生活/,'生活'],[/災害|地震/,'災害'],
    [/事件|裁判|事故/,'社會'],[/訃報/,'人物'],[/観光|旅行/,'旅遊']
  ];
  function label(src){
    return topics.find(([re])=>re.test(src))?.[1]||String(src||'綜合').split('・')[0].slice(0,10);
  }
  // 不在引號中央截斷，也不將句中的逗號當作結尾。
  function focus(text){
    let depth=0;
    for(let i=0;i<text.length;i++){
      if('「『（【'.includes(text[i]))depth++;
      else if('」』）】'.includes(text[i]))depth=Math.max(0,depth-1);
      else if(!depth&&'。！？'.includes(text[i]))return text.slice(0,i+1);
    }
    return text;
  }
  function wiki(href){
    try{
      const u=new URL(href);
      return u.origin==='https://ja.wikipedia.org'&&!u.username&&!u.password&&u.pathname.startsWith('/wiki/')?u.href:'';
    }catch{return '';}
  }
  function clean(rows){
    const out=[],seen=new Set(),inJapan=new Date(Date.now()+9*3600e3).toISOString().slice(0,10);
    if(!Array.isArray(rows))return out;
    for(const n of rows.slice(0,80)){
      if(!n||typeof n.title!=='string'||typeof n.day!=='string'||!/^\d{4}-\d\d-\d\d$/.test(n.day))continue;
      const day=n.day,dt=Date.parse(day+'T00:00:00Z'),link=wiki(n.link);
      if(!Number.isFinite(dt)||new Date(dt).toISOString().slice(0,10)!==day||day>inJapan||!link)continue;
      const title=n.title.replace(/\s+/g,' ').trim();
      if(title.length<4||title.length>900||!/[ぁ-ゖァ-ヿー]/.test(title)||seen.has(title))continue;
      seen.add(title);
      const src=typeof n.src==='string'?n.src.slice(0,60):'綜合';
      const rel=(Array.isArray(n.rel)?n.rel:[]).slice(0,3)
        .map(r=>({t:String(r?.t||'').slice(0,80),href:wiki(r?.href)})).filter(r=>r.t&&r.href);
      out.push({title,day,src,rel,link,t:Date.parse(day+'T12:00:00+09:00'),key:link+'#'+day+'-'+title.slice(0,40)});
    }
    return out.sort((a,b)=>b.t-a.t).slice(0,40);
  }
  // 正文清單仍保留所有分類，導讀優先挑短、好懂且不同主題的近三天新聞。
  function pick(items){
    if(!items.length)return [];
    const latest=Math.max(...items.map(n=>n.t));
    const sensitive=n=>/殺傷|殺人|戦争|死刑|死去|死亡|逮捕|殺害|爆発|襲撃/.test(n.title)||/事件|訃報/.test(n.src)||
      (/事故/.test(n.src)&&!/(?:運行|運転)(?:を)?再開/.test(n.title));
    const rank=n=>{
      const group=label(n.src);
      const heavy=sensitive(n);
      return (heavy?90:0)+(latest-n.t)/DAY*5+Math.max(0,focus(n.title).length-52)/5+
        (['生活','教育','運動','交通','天氣','文化','科技','旅遊','自然'].includes(group)?0:3);
    };
    const recent=items.filter(n=>n.t>latest-3*DAY).sort((a,b)=>rank(a)-rank(b));
    const gentle=recent.filter(n=>!sensitive(n));
    const pool=gentle.length>=3?gentle:recent;
    const result=[];
    // 先分大類，三則不夠時再分小項。最後才補同一項目的其他消息。
    for(const group of [n=>label(n.src),n=>n.src,n=>n.title]){
      const seen=new Set(result.map(group));
      for(const n of pool){
        const key=group(n);
        if(seen.has(key))continue;
        seen.add(key);result.push(n);
        if(result.length===3)return result;
      }
    }
    return result;
  }
  let memory=null,pending=null,lastMiss=0;
  function peek(){
    try{
      const data=JSON.parse(localStorage.getItem(KEY)||'null');
      if(data&&Number.isFinite(data.at)&&data.at<=Date.now()&&(!memory||data.at>memory.at)){
        const items=clean(data.items);
        if(items.length)memory={items,at:data.at,day:App.today(new Date(data.at))};
      }
    }catch{/* 儲存空間停用或資料損壞時仍可看線上內容。 */}
    return memory;
  }
  const isFresh=old=>old?.day===App.today()&&Date.now()-old.at<6*3600e3;
  async function update(force){
    const old=peek(),now=Date.now();
    const fallback=()=>({...old,items:old?.items||[],stale:true});
    if(navigator.onLine===false)return fallback();
    if(!force){
      if(lastMiss&&now-lastMiss<60000)return fallback();
      if(isFresh(old))return old;
    }
    try{
      const items=clean(await LinkImport.newsList('wp',7,true));
      if(items.length&&(!old||items[0].day>=old.items[0].day)){
        lastMiss=0;
        memory={items,at:Date.now(),day:App.today()};
        try{localStorage.setItem(KEY,JSON.stringify(memory));}catch{/* 不影響本次閱讀。 */}
        return memory;
      }
    }catch{/* 請求失敗，保持上次成功下載的內容。 */}
    lastMiss=Date.now();
    return fallback();
  }
  function load(force=false){
    if(!pending)pending=update(force).finally(()=>{pending=null;});
    return pending;
  }
  window.DailyNews={load,peek,pick,label,focus,isFresh};
})();
