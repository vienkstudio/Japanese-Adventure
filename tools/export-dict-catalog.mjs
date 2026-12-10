// Deterministic, sharded dictionary export; importing this module does not write files.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
export const normalize = s => String(s).normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96)).replace(/[\s・'’]/g,'');
export const bucket = s => (normalize(s).codePointAt(0) % 256).toString(16).padStart(2,'0');
export function exportCatalog(db, output) {
  const content=db.prepare("SELECT id,payload FROM learning_contents WHERE code='dict:catalog'").get();
  if (!content) return {files:0,words:0};
  const rows=Array.from({length:256},()=>[]), indexes=Array.from({length:256},()=>[]);
  const senses=db.prepare("SELECT zh,sense_set FROM vocabulary_senses WHERE vocabulary_id=? ORDER BY CASE sense_set WHEN 'site' THEN 0 WHEN 'news' THEN 1 WHEN 'fill' THEN 2 WHEN 'big' THEN 3 ELSE 4 END,ord");
  let count=0;
  // 異表記（vocabulary_forms：常寫假名詞的漢字寫法等）也進索引，指向同一列
  const formsOf=db.prepare("SELECT form FROM vocabulary_forms WHERE vocabulary_id=? AND kind IN ('kanji','variant')");
  for (const r of db.prepare("SELECT v.id,v.headword jp,v.reading kana,v.jlpt lv,v.verb_group grp,v.learn_id,p.code pos,i.extra FROM content_items i JOIN vocabulary v ON v.id=i.item_id LEFT JOIN categories p ON p.id=v.pos_id WHERE i.content_id=? AND v.review_status<>'停用' ORDER BY i.sort").iterate(content.id)) {
    const meanings=senses.all(r.id), first=meanings[0]?.sense_set;
    const zh=meanings.filter(x=>x.sense_set===first).map(x=>x.zh).join('；');
    let x={}; try{x=JSON.parse(r.extra || '{}');}catch{}
    const forms=formsOf.all(r.id).map(f=>f.form).filter(f=>f && f!==r.jp);
    const b=parseInt(bucket(r.jp),16), n=rows[b].length;
    // 欄位 7＝常用（JMdict common；本站既有詞也算），同音詞排序用；8＝工作專業術語（查詢排後面、閱讀不自動補）；9＝異表記
    const row=[r.jp,r.kana,zh,r.pos || '',r.grp || '',r.lv || '',r.learn_id,(x.common || x.existing)?1:0,x.work?1:0,forms];
    if(x.editorial || x.attribution) row.push({source:x.source || 'self',review:x.review || '待審核',topics:x.travel_topics || [],...(x.attribution?{attribution:x.attribution}:{}),...(!r.pos?{posUnspecified:true}:{})});
    rows[b].push(row);
    const keys=new Map([[normalize(r.jp),0]]);
    if(!keys.has(normalize(r.kana)))keys.set(normalize(r.kana),1);
    if(r.pos==='v' && r.jp.length>=2 && !keys.has(normalize(r.jp.slice(0,-1)))) keys.set(normalize(r.jp.slice(0,-1)),3);
    for(const f of forms){ if(!keys.has(normalize(f)))keys.set(normalize(f),0); if(r.pos==='v' && f.length>=2 && !keys.has(normalize(f.slice(0,-1))))keys.set(normalize(f.slice(0,-1)),3); }
    // 自編繁中同義詞由SQLite content_items.extra保存，和詞義一樣進索引。
    for(const alias of x.zh_aliases || []) if(alias && !keys.has(normalize(alias))) keys.set(normalize(alias),2);
    const segs=zh.split(/[；;，,／/（()）]/).map(x=>x.trim()).filter(Boolean);
    // 中文詞義：2～32 字整段；單一漢字（蝦、魚）也收，才查得到 エビ
    for(const meaning of segs.filter(x=>(x.length>=2 && x.length<=32) || /^[一-鿿]$/.test(x))) if(!keys.has(normalize(meaning))) keys.set(normalize(meaning),2);
    // 同系列（type 4）：2～3 字中文詞義的最後一字（甜蝦、櫻花蝦 → 蝦），只完全相符才命中、排在直接結果後；專業術語不收
    if(!x.work) for(const t of new Set(segs.filter(s=>/^[一-鿿]{2,3}$/.test(s)).map(s=>s.slice(-1)))) if(!keys.has(t)) keys.set(t,4);
    for(const [key,type] of keys) if(key) indexes[parseInt(bucket(key),16)].push([key,b,n,type]);
    count++;
  }
  const directory=path.join(output,'data/dictionary');
  fs.mkdirSync(directory,{recursive:true});
  let bytes=0;
  const hashes={};
  for(let i=0;i<256;i++) {
    const id=i.toString(16).padStart(2,'0');
    for(const [prefix,value] of [['words',rows[i]],['index',indexes[i]]]) {
      const file=prefix+'-'+id+'.json', text=JSON.stringify(value)+'\n';
      const target=path.join(directory,file);
      if(!fs.existsSync(target)||fs.readFileSync(target,'utf8')!==text)fs.writeFileSync(target,text);
      bytes+=Buffer.byteLength(text);hashes[file]=crypto.createHash('sha256').update(text).digest('hex');
    }
  }
  const manifest={format:1,words:count,bytes,source:JSON.parse(content.payload),license:'CC-BY-SA-4.0',attribution:'JMdict © EDRDG; Traditional Chinese glosses © Y1Z / Tomoshi',sources:['https://www.edrdg.org/edrdg/licence.html','https://github.com/tomoshi-app/tomoshi-dict-data'],files:hashes};
  fs.writeFileSync(path.join(directory,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
  fs.writeFileSync(path.join(directory,'README.md'),'# 延伸日中詞典\n\n由內容資料庫產生，請勿手改 JSON。主要字面、讀音來源為 [JMdict © EDRDG](https://www.edrdg.org/jmdict/j_jmdict.html)；主要繁體中文來源為 [Tomoshi dict data © Y1Z](https://github.com/tomoshi-app/tomoshi-dict-data)。另含本站自編補充（AI協助，待審核），記錄於 manifest.json 的 source.editorial_additions；詞條第11欄保留自編來源及審核狀態。資料與改作依 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) 釋出。來源與雜湊詳見 manifest.json。\n\n依首字索引延遲載入，查詢、閱讀補詞不會一次載入整套詞庫。無可靠 JLPT 標記的詞保持級外，沒有自行推定為 N1。\n');
  return {files:514,words:count,bytes};
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
  const arg=k=>process.argv[process.argv.indexOf(k)+1];
  const db=new DatabaseSync(path.resolve(root,process.argv.includes('--db')?arg('--db'):'db/japanese.sqlite'),{readOnly:true});
  try {console.log(JSON.stringify(exportCatalog(db,path.resolve(root,process.argv.includes('--out')?arg('--out'):'.'))));} finally{db.close();}
}
