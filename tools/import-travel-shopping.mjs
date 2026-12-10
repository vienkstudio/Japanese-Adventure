// 本站自編旅遊購物詞彙（CC BY-SA 4.0）；只增補、不重建資料庫。
// node tools/import-travel-shopping.mjs --db <sqlite> --seed <json> [--apply]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const arg=k=>process.argv.includes(k)?process.argv[process.argv.indexOf(k)+1]:null;
const dbPath=arg('--db')||path.join(root,'db/japanese.sqlite');
const seedPath=arg('--seed')||path.join(root,'tools/travel-shopping-vocab.json');
const apply=process.argv.includes('--apply'), seed=JSON.parse(fs.readFileSync(seedPath,'utf8'));
const sha=crypto.createHash('sha256').update(fs.readFileSync(seedPath)).digest('hex');
const hira=s=>s.normalize('NFKC').replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96));
for(const r of seed.entries){
 if(!r.jp||!r.kana||!r.zh?.length||!r.topic||!/^[ぁ-ゖー・\s]+$/.test(hira(r.kana)))throw Error('缺欄位或讀音不合法：'+JSON.stringify(r));
 if(r.jp.length>80||r.zh.some(s=>!s||s.length>240))throw Error('欄位過長：'+r.jp);
}
const db=new DatabaseSync(dbPath);db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=10000');
const stmt=new Map();const q=s=>{if(!stmt.has(s))stmt.set(s,db.prepare(s));return stmt.get(s)};
const insert=(t,o)=>Number(q(`INSERT INTO ${t} (${Object.keys(o).join(',')}) VALUES (${Object.keys(o).map(()=>'?')})`).run(...Object.values(o)).lastInsertRowid);
const now=new Date().toISOString(),self=q("SELECT id FROM sources WHERE code='self'").get()?.id;
if(!self)throw Error('缺self來源');
const pos=new Map(q("SELECT code,id FROM categories WHERE scheme='pos'").all().map(r=>[r.code,r.id]));
const existing=new Map();for(const r of q('SELECT * FROM vocabulary').all()){
 const k=r.headword+'\0'+hira(r.reading);if(!existing.has(k))existing.set(k,[]);existing.get(k).push(r);
}
const stats={dry:!apply,seed_sha256:sha,candidates:seed.entries.length,inserted:0,updated:0,unchanged:0,senses:0,forms:0,aliases:0,by_topic:{}};
db.exec('BEGIN IMMEDIATE');
try{
 const batchName='self/travel-shopping/'+sha;
 const batch=q('SELECT id FROM import_batches WHERE file=?').get(batchName)?.id||insert('import_batches',{source_id:self,file:batchName,sha256:sha,imported_at:now,tool:'tools/import-travel-shopping.mjs',note:'自編購物詞、同義詞、店名義項；AI協助待審核，不複製官方商品文案'});
 const catalog=q("SELECT id,payload FROM learning_contents WHERE code='dict:catalog'").get();if(!catalog)throw Error('缺dict:catalog');
 let order=q('SELECT COALESCE(MAX(sort),-1)+1 n FROM content_items WHERE content_id=?').get(catalog.id).n;
 for(const r of seed.entries){
  const kana=hira(r.kana),signature=r.jp+'\0'+kana;
  const candidates=existing.get(signature)||[], desired=r.pos||'n';
  let v=candidates.find(x=>x.pos_id===pos.get(desired)) || (r.pos==='name'?null:candidates[0]);
  const before=v?{id:v.id,learn_id:v.learn_id,pos_id:v.pos_id}:null;let changed=false;
  // 舊場景詞可能沒有詞性；補齊後才會進入匯出器的詞性JOIN。
  if(v && v.pos_id==null){q('UPDATE vocabulary SET pos_id=? WHERE id=?').run(pos.get(desired),v.id);v={...v,pos_id:pos.get(desired)};changed=true;}
  if(!v){
   const raw=insert('raw_records',{batch_id:batch,locator:JSON.stringify([r.topic,r.jp,kana]),raw:JSON.stringify(r)});
   let learn='v:'+r.jp+'|'+kana;
   if(q('SELECT 1 FROM vocabulary WHERE learn_id=?').get(learn))learn+='|'+desired;
   const id=insert('vocabulary',{headword:r.jp,reading:kana,pos_id:pos.get(desired),learn_id:learn,source_id:self,raw_id:raw,review_status:'待審核',created_at:now,updated_at:now});
   v=q('SELECT * FROM vocabulary WHERE id=?').get(id);existing.set(signature,[...candidates,v]);stats.inserted++;changed=true;
  }
  const allSenses=q("SELECT zh,sense_set FROM vocabulary_senses WHERE vocabulary_id=? ORDER BY CASE sense_set WHEN 'site' THEN 0 WHEN 'news' THEN 1 WHEN 'fill' THEN 2 WHEN 'big' THEN 3 ELSE 4 END,ord").all(v.id);
  const senseSet=allSenses[0]?.sense_set||'site';
  const glosses=new Set(allSenses.filter(x=>x.sense_set===senseSet).flatMap(x=>x.zh.split(/[；;]/).map(s=>s.trim())));
  let senseOrder=q('SELECT COALESCE(MAX(ord),0)+1 n FROM vocabulary_senses WHERE vocabulary_id=? AND sense_set=?').get(v.id,senseSet).n;
  for(const zh of r.zh)if(!glosses.has(zh)){insert('vocabulary_senses',{vocabulary_id:v.id,sense_set:senseSet,ord:senseOrder++,zh,source_id:self});stats.senses++;changed=true;glosses.add(zh)}
  let item=q("SELECT id,extra FROM content_items WHERE content_id=? AND item_type='vocabulary' AND item_id=?").get(catalog.id,v.id);
  let extra=item?.extra?JSON.parse(item.extra):{};const oldExtra=JSON.stringify(extra);
  const oldAliases=new Set(extra.zh_aliases||[]);
  const aliases=[...new Set([...oldAliases,...r.zh,...(r.aliases||[])])];stats.aliases+=aliases.length-oldAliases.size;
  extra={...extra,common:true,work:false,zh_aliases:aliases,travel_topics:[...new Set([...(extra.travel_topics||[]),r.topic])]};
  if(changed||JSON.stringify(extra)!==oldExtra||extra.editorial)extra={...extra,editorial:true,source:v.source_id===self?'self':'mixed',review:'待審核'};
  if(item){if(JSON.stringify(extra)!==oldExtra){q('UPDATE content_items SET extra=? WHERE id=?').run(JSON.stringify(extra),item.id);changed=true}}
  else {insert('content_items',{content_id:catalog.id,item_type:'vocabulary',item_id:v.id,role:'dict',sort:order++,extra:JSON.stringify(extra)});changed=true}
  for(const form of r.forms||[])if(form!==r.jp){const add=q("INSERT OR IGNORE INTO vocabulary_forms(vocabulary_id,form,reading,kind) VALUES (?,?,?,'variant')").run(v.id,form,kana);if(add.changes){stats.forms++;changed=true}}
  if(changed){
   q("UPDATE vocabulary SET review_status='待審核',updated_at=? WHERE id=?").run(now,v.id);
   insert('change_log',{entity_type:'vocabulary',entity_id:v.id,entity_key:r.jp+'|'+kana,op:before?'update':'insert',before:before?JSON.stringify(before):null,after:JSON.stringify({seed:sha,...r,learn_id:v.learn_id}),actor:'travel-shopping-import',at:now});
   if(before)stats.updated++;
  }else stats.unchanged++;
  stats.by_topic[r.topic]=(stats.by_topic[r.topic]||0)+1;
 }
 const payload=JSON.parse(catalog.payload||'{}');
 payload.entries=q('SELECT count(*) n FROM content_items WHERE content_id=?').get(catalog.id).n;
 if(!payload.editorial_additions?.some(x=>x.seed_sha256===sha)){
  payload.editorial_additions=[...(payload.editorial_additions||[]),{date:now,source:'self',license:'CC-BY-SA-4.0',review:'待審核',seed_sha256:sha,words:seed.entries.map(x=>x.jp)}];
 }
 q('UPDATE learning_contents SET payload=? WHERE id=?').run(JSON.stringify(payload),catalog.id);
 if(q('PRAGMA foreign_key_check').all().length)throw Error('外鍵檢查失敗');
 db.exec(apply?'COMMIT':'ROLLBACK');console.log(JSON.stringify(stats,null,2));
}catch(e){db.exec('ROLLBACK');throw e}finally{db.close()}
