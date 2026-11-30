// 延伸日中詞典：JMdict © EDRDG／Tomoshi 中文 © Y1Z，CC BY-SA 4.0。
// 字詞、假名與中文索引按首字分片；只下載這次查詢需要的資料。
(function () {
  'use strict';
  const cache = new Map();
  const normalize = s => String(s || '').normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96)).replace(/[\s・'’]/g,'');
  const bucket = s => ((normalize(s).codePointAt(0) || 0) % 256).toString(16).padStart(2,'0');
  function get(kind, id) {
    const name=kind+'-'+id+'.json';
    if(cache.has(name))return cache.get(name);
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
        return {jp:r[0],kana:r[1],zh:r[2],pos:r[3],grp:r[4],lv:r[5],id:r[6],score:m[4] || 0};
      }).filter(Boolean);
    });
    return rows.flat().sort((a,b)=>a.score-b.score);
  }
  async function search(value, limit=12) {
    const q=normalize(value);
    if(!q || q.length>80)return [];
    const index=await get('index',bucket(q)), matched=new Map();
    for(const row of index){
      if(row[3]===3 || !row[0].startsWith(q))continue;
      const id=row[1]+':'+row[2];
      const score=(row[0]===q?0:10)+row[3];
      const existing=matched.get(id);
      if(existing){existing[4]=Math.min(existing[4],score);continue;}
      matched.set(id,[...row,score]);
    }
    const matches=[...matched.values()];
    matches.sort((a,b)=>a[4]-b[4]||a[0].length-b[0].length);
    return records(matches.slice(0,Math.min(30,limit)));
  }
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
    for(const row of indexes.flat()){
      if((row[3]!==0 && row[3]!==3)||row[0].length<2 || row[0].length>12)continue;
      // Normalized positions may differ, so only use this to prefilter.
      if(!normalized.includes(row[0]))continue;
      const id=row[1]+':'+row[2];
      if(!candidates.has(id))candidates.set(id,[...row,-row[0].length]);
    }
    const words=await records([...candidates.values()].sort((a,b)=>a[4]-b[4]).slice(0,180));
    return words.filter(w=>{
      if(w.jp.length>12 || !/^(n|v|i|na|adv)$/.test(w.pos))return false;
      const stem=w.pos==='v' && w.jp.length>2?w.jp.slice(0,-1):w.jp;
      let start=text.indexOf(stem);
      while(start>=0){
        if(unknown.some(t=>t.i<start+stem.length && t.i+t.s.length>start))return true;
        start=text.indexOf(stem,start+1);
      }
      return false;
    });
  }
  window.DictCatalog={search,forText,normalize,bucket};
})();
