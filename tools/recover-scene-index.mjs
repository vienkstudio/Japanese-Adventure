// 將既有詞彙資料納入延伸詞典；保留原詞條、義項、詞性、學習ID及來源。
// node tools/recover-scene-index.mjs [--apply] [--db <sqlite>]
import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';import {DatabaseSync} from 'node:sqlite';import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const i=process.argv.indexOf('--db'),dbPath=i>=0?path.resolve(process.argv[i+1]):path.join(root,'db/japanese.sqlite'),apply=process.argv.includes('--apply');
const db=new DatabaseSync(dbPath);db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=10000');
const catalog=db.prepare("SELECT id,payload FROM learning_contents WHERE code='dict:catalog'").get();if(!catalog)throw Error('缺少dict:catalog');
const rows=db.prepare(`SELECT v.id,v.headword,v.reading,v.learn_id,v.source_id,v.review_status,s.code source_code,s.attribution,s.name source_name,l.code license,
 (SELECT group_concat(zh,'；') FROM vocabulary_senses WHERE vocabulary_id=v.id) zh
 FROM vocabulary v JOIN sources s ON s.id=v.source_id JOIN licenses l ON l.id=s.license_id
 WHERE v.review_status<>'停用' AND NOT EXISTS(SELECT 1 FROM content_items i WHERE i.content_id=? AND i.item_type='vocabulary' AND i.item_id=v.id) ORDER BY v.id`).all(catalog.id);
const eligible=rows.filter(r=>r.headword?.trim() && r.headword.length<=80 && r.reading?.trim() && r.zh?.trim());
const stats={dry:!apply,unindexed:rows.length,eligible:eligible.length,linked:0,skipped:rows.filter(r=>!eligible.includes(r)).map(r=>({id:r.id,jp:r.headword,reason:'字面、讀音、釋義不完整或字面超過80字'}))};
if(!eligible.length){console.log(JSON.stringify(stats,null,2));db.close();process.exit(0)}
const now=new Date().toISOString(),sha=crypto.createHash('sha256').update(JSON.stringify(eligible.map(r=>[r.id,r.headword,r.reading,r.zh]))).digest('hex');
db.exec('BEGIN IMMEDIATE');
try{
 const self=db.prepare("SELECT id FROM sources WHERE code='self'").get().id;
 db.prepare('INSERT OR IGNORE INTO import_batches(source_id,file,sha256,imported_at,tool,note) VALUES (?,?,?,?,?,?)').run(self,'self/scene-index-recovery/'+sha,sha,now,'tools/recover-scene-index.mjs','只修復索引，不重寫原詞義、讀音、詞性或來源');
 let order=db.prepare('SELECT COALESCE(MAX(sort),-1)+1 n FROM content_items WHERE content_id=?').get(catalog.id).n;
 const add=db.prepare("INSERT INTO content_items(content_id,item_type,item_id,role,sort,extra) VALUES (?,'vocabulary',?,'dict',?,?)");
 const log=db.prepare("INSERT INTO change_log(entity_type,entity_id,entity_key,op,before,after,actor,at) VALUES ('vocabulary',?,?,'update',?,?,'scene-index-repair',?)");
 for(const r of eligible){
  const own=r.source_code.startsWith('self');
  const extra={existing:true,common:true,work:false,editorial:own,source:own?'self':'project',review:r.review_status,scene_index_recovery:true,travel_topics:['既有場景詞彙']};
  if(!own)extra.attribution=r.attribution || r.source_name+'（'+r.license+'）';
  add.run(catalog.id,r.id,order++,JSON.stringify(extra));
  log.run(r.id,r.headword+'|'+r.reading,JSON.stringify({catalog:false}),JSON.stringify({catalog:true,source:r.source_code,learn_id:r.learn_id,seed_sha256:sha}),now);stats.linked++;
 }
 const payload=JSON.parse(catalog.payload||'{}');payload.entries=db.prepare('SELECT count(*) n FROM content_items WHERE content_id=?').get(catalog.id).n;
 payload.scene_index_recovery=[...(payload.scene_index_recovery||[]),{date:now,sha256:sha,count:stats.linked,ids:eligible.map(r=>r.id)}];
 db.prepare('UPDATE learning_contents SET payload=? WHERE id=?').run(JSON.stringify(payload),catalog.id);
 if(db.prepare('PRAGMA foreign_key_check').all().length)throw Error('外鍵檢查失敗');
 db.exec(apply?'COMMIT':'ROLLBACK');console.log(JSON.stringify({...stats,sha256:sha,total:payload.entries},null,2));
}catch(error){db.exec('ROLLBACK');throw error}finally{db.close()}
