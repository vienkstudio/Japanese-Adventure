// 延伸日中詞典：JMdict © EDRDG／Tomoshi 中文 © Y1Z，CC BY-SA 4.0。
// 字詞、假名與中文索引按首字分片；只下載這次查詢需要的資料。
(function () {
  'use strict';
  const cache = new Map();
  const normalize = s => String(s || '').normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96)).replace(/[\s・'’]/g,'');
  const bucket = s => ((normalize(s).codePointAt(0) || 0) % 256).toString(16).padStart(2,'0');
  // 分片快取上限（手機記憶體：讀長文會載入數十片、每片解析後數 MB；只留最近用的 48 片）
  const CACHE_MAX=48;
  function get(kind, id) {
    const name=kind+'-'+id+'.json';
    if(cache.has(name)){const p=cache.get(name);cache.delete(name);cache.set(name,p);return p;}
    while(cache.size>=CACHE_MAX)cache.delete(cache.keys().next().value);
    const abort=new AbortController(), timer=setTimeout(()=>abort.abort(),8000);
    const promise=fetch('data/dictionary/'+name,{signal:abort.signal}).then(r=>{
      if(!r.ok)throw new Error('延伸詞典暫時無法載入');
      return r.json();
    }).then(rows=>{
      if(!Array.isArray(rows))throw new Error('詞典格式不正確');
      return rows;
    }).catch(e=>{cache.delete(name);throw e;}).finally(()=>clearTimeout(timer));
    cache.set(name,promise);
    return promise;
  }
  async function pool(values, run) {
    const result=new Array(values.length);
    let i=0;
    await Promise.all(Array.from({length:Math.min(4,values.length)},async()=>{
      while(i<values.length){const k=i++;result[k]=await run(values[k]);}
    }));
    return result;
  }
  async function records(matches) {
    const groups=new Map();
    for(const m of matches){if(!groups.has(m[1]))groups.set(m[1],[]);groups.get(m[1]).push(m);}
    const rows=await pool([...groups],async([b,refs])=>{
      const data=await get('words',b.toString(16).padStart(2,'0'));
      return refs.map(m=>{
        const r=data[m[2]];
        if(!Array.isArray(r)||r.length<7)return null;
        // 欄位 7 常用、8 工作專業術語、9 異表記（舊版匯出沒有這三欄：視為常用、非專業、無異表記）
        return {jp:r[0],kana:r[1],zh:r[2],pos:r[3],grp:r[4],lv:r[5],id:r[6],common:r.length>7?!!r[7]:true,work:!!r[8],forms:Array.isArray(r[9])?r[9]:[],origin:r[10] && r[10].source || '',review:r[10] && r[10].review || '',key:m[0],type:m[3],score:m[4] || 0};
      }).filter(Boolean);
    });
    return rows.flat().sort((a,b)=>a.score-b.score);
  }
  // 排序：分數相同時常用詞在前、工作專業術語最後（使用者：涵蓋一般詞彙，不含工作詳細專業術語）
  const rank=w=>w.score+(w.work && w.score>=10?50:0)+(w.common?0:1);   // 完全相符的專業詞仍排第一（查 コンパイラ 就給 コンパイラ）
  // 台灣口語中文 → 詞典用詞（蝦子→蝦、蝦仁→むきえび）；結尾 子／兒／仔 的口語名詞也試去掉後的字
  const ZH_ALIAS={'蝦仁':'むきえび','花枝':'いか','透抽':'やりいか','小卷':'やりいか','鮪魚':'まぐろ','鮭魚':'さけ','鮭魚卵':'いくら','干貝':'ほたて','扇貝':'ほたて','生蠔':'かき','蚵仔':'かき','海膽':'うに','鰻魚':'うなぎ','螃蟹':'かに','毛蟹':'けがに','帝王蟹':'たらばがに','豬排':'とんかつ','炸豬排':'とんかつ','超商':'コンビニ','便利商店':'コンビニ','捷運':'地下鉄','計程車':'タクシー','高鐵':'新幹線','悠遊卡':'ICカード','西瓜卡':'Suica','衛生紙':'ティッシュ','面紙':'ティッシュ','原子筆':'ボールペン','冷氣':'エアコン','機車':'バイク','房間介紹':'ルームツアー'};
  function zhVariants(value){
    const v=String(value).trim(), out=[];
    if(ZH_ALIAS[v])out.push(ZH_ALIAS[v]);
    if(/^[一-鿿]{2,4}$/.test(v) && /[子兒仔]$/.test(v))out.push(v.slice(0,-1));
    return out;
  }
  async function search(value, limit=12, phonetic=true) {
    const q=normalize(value);
    if(!q || q.length>80)return [];
    const zv=phonetic?zhVariants(value):[];
    if(zv.length){
      const groups=await Promise.allSettled([search(value,limit,false),...zv.map(k=>search(k,limit,true))]);
      const rows=groups.filter(g=>g.status==='fulfilled').flatMap(g=>g.value);
      if(!rows.length && groups.some(g=>g.status==='rejected')) throw groups.find(g=>g.status==='rejected').reason;
      const seen=new Set(), first=rows.filter(w=>w.score<10 || w.type===2 && w.key===normalize(zv[0]));
      return [...first,...rows].filter(w=>{if(seen.has(w.id))return false;seen.add(w.id);return true;}).slice(0,limit);
    }
    if(phonetic && window.Phrase && typeof Phrase.kanaQueries==='function') {
      const variants=Phrase.kanaQueries(value);
      if(variants.length) {
        const groups=await Promise.allSettled([search(value,limit,false),...variants.map(k=>search(k,limit,false))]);
        const rows=groups.filter(g=>g.status==='fulfilled').flatMap(g=>g.value);
        // 部分分片離線仍保留已取得結果；無結果且有失敗時回報載入錯誤，不能誤稱未收錄。
        if(!rows.length && groups.some(g=>g.status==='rejected')) throw groups.find(g=>g.status==='rejected').reason;
        const seen=new Set();
        return rows.filter(w=>{if(seen.has(w.id))return false;seen.add(w.id);return true;}).slice(0,limit);
      }
    }
    const index=await get('index',bucket(q)), matched=new Map();
    for(const row of index){
      if(row[3]===3 || !row[0].startsWith(q) || row[3]===4 && row[0]!==q)continue;   // 4＝同系列（只完全相符；排在直接命中後、字首命中前）
      const id=row[1]+':'+row[2];
      const score=row[3]===4?9:(row[0]===q?0:10)+row[3];
      const existing=matched.get(id);
      if(existing){existing[4]=Math.min(existing[4],score);continue;}
      matched.set(id,[...row,score]);
    }
    const matches=[...matched.values()];
    matches.sort((a,b)=>a[4]-b[4]||a[0].length-b[0].length);
    const rows=await records(matches.slice(0,Math.min(limit>=40?150:60,limit*3)));
    return rows.sort((a,b)=>rank(a)-rank(b)||a.jp.length-b.jp.length).slice(0,limit);
  }
  // 純平假名短詞（≤3 字）只在「左邊是句首、標點、片假名或常見助詞」時才補：擋住 驚くべき→くべ、せざる→ざる、許しませぬ→ませ，保留 うざい、ころ
  const LEFT_OK=/[\s、。，．！？!?「」『』（）()…ァ-ヺーはがをにでともへや]/;   // 不含 よ、ね、か：よくねる 的よ 是「よく」的一部分
  async function forText(value, unknown) {
    const text=String(value || '').slice(0,50000);
    if(!text || !unknown.length)return [];
    const ids=new Set();
    // Include possible compound starts just before an unknown span.
    for(const t of unknown)for(let i=Math.max(0,t.i-8);i<t.i+t.s.length;i++){
      if(/[㐀-鿿々ァ-ヺぁ-ゖ]/.test(text[i] || ''))ids.add(bucket(text[i]));
    }
    const indexes=await pool([...ids].slice(0,64),async id=>{
      try{return await get('index',id);}catch{return [];}
    });
    const candidates=new Map(), normalized=normalize(text);
    // 單一漢字只補「本身就是未收錄詞」的字（柿、桃、鶏）；二字動詞（喋る、盗る）用詞幹比對活用形
    const lone=new Set(unknown.filter(t=>t.s.length===1 && /[㐀-鿿]/.test(t.s)).map(t=>t.s));
    // 片假名未收錄詞（クマ、シカ）：用讀音索引找常用名詞（熊、鹿）
    const kata=new Set(unknown.filter(t=>/^[ァ-ヺー]{2,8}$/.test(t.s)).map(t=>normalize(t.s)));
    const VEND=/^[㐀-鿿々][うくぐすつぬぶむる]$/;
    for(const row of indexes.flat()){
      if(row[3]===1 && kata.has(row[0])){ const id=row[1]+':'+row[2]; if(!candidates.has(id))candidates.set(id,[...row,-row[0].length]); continue; }
      if((row[3]!==0 && row[3]!==3) || row[0].length>12)continue;
      if(row[0].length<2 && !(row[3]===0 && lone.has(row[0])))continue;
      // Normalized positions may differ, so only use this to prefilter.
      if(!normalized.includes(row[0]) && !(row[3]===0 && VEND.test(row[0]) && normalized.includes(row[0][0])))continue;
      const id=row[1]+':'+row[2];
      if(!candidates.has(id))candidates.set(id,[...row,-row[0].length]);
    }
    const words=await records([...candidates.values()].sort((a,b)=>a[4]-b[4]).slice(0,240));
    const out=[], kataPick=new Map();
    // 同一片假名讀音有兩個以上常用名詞（ケンカ＝喧嘩／県下）就不猜，交給平假名查本站詞庫
    const kataN=new Map(); for(const w of words) if(w.type===1 && w.pos==='n' && w.common && !w.work) kataN.set(w.key,(kataN.get(w.key)||0)+1);
    for(const w of words){
      if(w.work || !/^(n|v|i|na|adv|pron|pre|int|conj)$/.test(w.pos))continue;   // 工作專業術語不自動補進閱讀
      // 片假名讀音比對：同音詞只取常用名詞（熊 而不是 隈），寫法用文中的片假名
      if(w.type===1){
        if(w.pos!=='n' || !w.common || kataN.get(w.key)>1)continue;
        const t=unknown.find(u=>normalize(u.s)===w.key);
        if(t && !kataPick.has(w.key)){kataPick.set(w.key,1);out.push(Object.assign({},w,{surf:t.s}));}
        continue;
      }
      // 寫法：主字面或異表記（喋る、殆ど），以文中出現的為準
      const surf=[w.jp].concat(w.forms).find(f=>{const st=w.pos==='v' && f.length>=2?f.slice(0,-1):f; return text.includes(st);});
      if(!surf || surf.length>12)continue;
      // 含助詞的片語（雨が多い、気分が悪い）會吃掉が／を
      if(/[㐀-鿿々ァ-ヺ][がをにで][㐀-鿿々ぁ-ゖ]/.test(surf))continue;
      const stem=w.pos==='v' && surf.length>=2?surf.slice(0,-1):surf;
      // 平假名詞：詞幹 ≤3 字（ざる、くべ、せられる）都要看左邊界，擋住「待たせられて」被切成 た＋せられて（尊敬）
      const short=/^[ぁ-ゖー]+$/.test(surf) && stem.length<=3;
      let start=text.indexOf(stem), ok=false;
      while(start>=0 && !ok){
        // 平假名短名詞後面接 ます／たい／あがる…＝其實是動詞連用形（とびます、とびあがって），不補
        const verbStem=short && w.pos==='n' && /^(ます|まし|ませ|たい|たく|たかっ|ながら|あが|だし|だす|こん|こむ|かけ|かか|つづ|なさ)/.test(text.slice(start+stem.length));
        if(!verbStem && unknown.some(t=>t.i<start+stem.length && t.i+t.s.length>start) && (!short || start===0 || LEFT_OK.test(text[start-1])))ok=true;
        start=text.indexOf(stem,start+1);
      }
      if(ok)out.push(surf===w.jp?w:Object.assign({},w,{surf}));
    }
    return out;
  }
  window.DictCatalog={search,forText,normalize,bucket};
})();
