// 將現有教材補到內容庫。--source 是由 tools/db-import.mjs 在全新路徑建立的對照庫。
// node tools/db-sync-materials.mjs --db <既有庫副本> --source <對照庫> [--apply]
// 預設回滾。只追加已知的新教材、讀音與手冊，保留既有 ID、詞彙、審核與未套用紀錄。
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../', import.meta.url));
const templateFiles = new Set([
  'data/grammar-core.js', 'data/grammar-course.js', 'data/course-practice.js', 'data/news-practice.js', 'data/grammar-expect.js', 'data/grammar-extra.js',
  'data/grammar-lookup.js', 'data/grammar-match.js', 'data/reading/lyric-lex.js', 'data/travel-dict.js',
  'data/video-words.js', 'data/videos.js', 'data/vocab-families.js', 'data/word-pairs.js'
]);
const conj='data/mind/conj.js', drills='data/drills.js', phrasebook='data/phrasebook-data.js';
const sha = s => createHash('sha256').update(s).digest('hex');
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const kana = s => (s||'').normalize('NFKC').replace(/[\s。．.！!？?…]/g,'').replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96));

function fileArg(name) {
  const i=process.argv.indexOf(name);
  if (i<0 || !process.argv[i+1]) throw Error('必須指定 '+name);
  return fs.realpathSync(path.resolve(root,process.argv[i+1]));
}
const target=fileArg('--db'), reference=fileArg('--source');
assert.notEqual(target.toLowerCase(),reference.toLowerCase(),'兩個資料庫必須分開');
const db=new DatabaseSync(target);
const stats={addedFiles:0, archivedFiles:0, raw:0, sentences:0, links:0, supplemented:0, synonymGroups:0};
const now=new Date().toISOString();
const q=sql=>db.prepare(sql);
const rawSQL=schema=>`SELECT b.id,b.file,b.sha256,s.code,r.raw FROM ${schema}.import_batches b
  JOIN ${schema}.sources s ON s.id=b.source_id JOIN ${schema}.raw_records r ON b.id=r.batch_id
  WHERE r.locator='$source' AND (b.file LIKE 'data/%' OR b.file='kana-data.js') ORDER BY b.id`;
const files=schema=>new Map(q(rawSQL(schema)).all().map(r=>[r.file,r]));
function load(row, k) {
  const c={};c.window=c;
  vm.runInNewContext(row.raw,c,{filename:row.file,timeout:5000});
  return JSON.parse(JSON.stringify(c[k],(_,v)=>typeof v==='function'?{$fn:String(v)}:v));
}

// 只接受目前已知的相容擴充。遇到改寫、移除或重新排序，退回整筆交易。
function additive(f, old, next) {
  if(f===conj){
    const a=load(old,'MIND'), b=load(next,'MIND');
    for(const k of Object.keys(a)) assert.deepEqual(b[k],a[k],'活用資料衝突 '+k);
    assert.ok(b.verbForms?.$fn && b.adjSurface?.$fn,'缺少活用函式');
  }else if(f===drills){
    const a=load(old,'DRILLS'), b=load(next,'DRILLS');
    for(const [i,question] of a.CLERK.entries()){
      const answer=b.CLERK[i]?.a;
      if(question.a?.length===2 && answer?.length===3 && typeof answer[2]==='string')answer.pop();
    }
    assert.deepEqual(a,b,'店員原問答與新教材不同');
  }else if(f===phrasebook){
    const a=load(old,'PHRASEBOOK_DATA'), b=load(next,'PHRASEBOOK_DATA');
    for(const k of ['MUST','EMER']) assert.deepEqual(a[k],b[k].slice(0,a[k].length),'旅行手冊順序或原句改變');
    for(const group of a.SYN) assert.ok(b.SYN.some(x=>same(x,group)),'旅行手冊遺失舊同義詞');
  }else throw Error('不在同步範圍 '+f);
}

function syncSources(src,dst){
  const disk=fs.readdirSync(path.join(root,'data'),{recursive:true}).filter(f=>f.endsWith('.js'))
    .map(f=>'data/'+f.replaceAll('\\','/')).concat('kana-data.js');
  assert.deepEqual([...src.keys()].sort(),disk.sort(),'對照庫未涵蓋完整教材');
  for(const f of dst.keys()) assert.ok(src.has(f),'對照庫缺少舊教材 '+f);
  for(const [f,row] of src){
    const old=dst.get(f);
    if(old && ![conj,drills,phrasebook].includes(f))continue;
    if(!old && !templateFiles.has(f)) throw Error('缺少既有來源 '+f);
    assert.equal(sha(row.raw),row.sha256,'對照庫全文雜湊不符 '+f);
    assert.equal(sha(fs.readFileSync(path.join(root,f))),row.sha256,'整理期間教材有變更 '+f);
    if(old?.raw===row.raw)continue;
    if(old){
      assert.equal(sha(old.raw),old.sha256,'不可覆蓋未同步的資料 '+f);
      additive(f,old,row);
      // 原始批次及其 raw_records 全數保留，現有的外鍵仍指向舊原文。
      q('UPDATE import_batches SET file=? WHERE id=?').run('history/'+old.sha256+'/'+f,old.id);
      stats.archivedFiles++;
    }
    const source=q('SELECT id FROM sources WHERE code=?').get(row.code);
    assert.ok(source,'缺少來源 '+row.code);
    const id=q('INSERT INTO import_batches(source_id,file,sha256,imported_at,tool) VALUES(?,?,?,?,?)')
      .run(source.id,f,row.sha256,now,'tools/db-sync-materials.mjs').lastInsertRowid;
    stats.raw+=q(`INSERT INTO raw_records(batch_id,locator,version,raw)
      SELECT ?,r.locator,CASE WHEN r.locator='$source' THEN 1 ELSE
        COALESCE((SELECT max(v.version) FROM main.raw_records v WHERE v.locator=r.locator),0)+1 END,r.raw
      FROM incoming.raw_records r WHERE r.batch_id=? ORDER BY r.id`).run(id,row.id).changes;
    stats.addedFiles++;
  }
}

function fill(s,k,roman,note){
  if(s.reading && k) assert.equal(kana(s.reading),kana(k),'讀音衝突 '+s.jp);
  if((k&&!s.reading)||(roman&&!s.romaji)||(note&&!s.use_note)){
    q('UPDATE sentences SET reading=?,romaji=?,use_note=? WHERE id=?')
      .run(s.reading||k||null,s.romaji||roman||null,s.use_note||note||null,s.id);
    stats.supplemented++;
  }
}

function syncPhrases(src) {
  const pb=load(src.get(phrasebook),'PHRASEBOOK_DATA');
  const raw=q(`SELECT r.id,b.source_id FROM raw_records r JOIN import_batches b ON b.id=r.batch_id
    WHERE b.file=? AND r.locator=?`);
  for(const name of ['MUST','EMER']){
    const code='phrasebook:'+name.toLowerCase();
    const list=q('SELECT id,payload FROM learning_contents WHERE code=?').get(code);
    assert.ok(list,'缺少原清單 '+code);
    const current=q(`SELECT i.sort,i.item_id,i.extra,s.norm,s.zh FROM content_items i
      JOIN sentences s ON s.id=i.item_id WHERE i.content_id=? AND i.item_type='sentence' AND i.role='phrase' ORDER BY i.sort`).all(list.id);
    const next=q(`SELECT i.sort,i.extra,s.norm,s.zh,s.learn_id FROM incoming.content_items i
      JOIN incoming.learning_contents l ON l.id=i.content_id JOIN incoming.sentences s ON s.id=i.item_id
      WHERE l.code=? AND i.item_type='sentence' AND i.role='phrase' ORDER BY i.sort`).all(code);
    assert.equal(next.length,pb[name].length,code+' 原始與關聯數量不同');
    assert.ok(current.length<=next.length,code+' 不得減少');
    for(const [i,r] of next.entries()){
      const vals=pb[name][i], [jp,k,romaji,zh,note]=name==='MUST'?vals.slice(1):[vals[0],vals[1],null,vals[2],vals[3]];
      assert.equal(r.sort,i);assert.equal(r.zh,zh);
      let sentence=q('SELECT * FROM sentences WHERE norm=? AND zh=?').get(r.norm,zh);
      if(sentence) fill(sentence,k,romaji,note);
      else {
        assert.ok(!current[i],'舊句子不可置換');
        const rec=raw.get(phrasebook,JSON.stringify(['PHRASEBOOK_DATA',name,i]));
        const res=q(`INSERT INTO sentences(jp,reading,romaji,zh,norm,use_note,learn_id,source_id,raw_id)
          VALUES(?,?,?,?,?,?,?,?,?)`).run(jp,k||null,romaji||null,zh,r.norm,note||null,r.learn_id,rec.source_id,rec.id);
        sentence={id:res.lastInsertRowid};stats.sentences++;
      }
      if(current[i]){
        assert.ok(current[i].sort===i && current[i].item_id===sentence.id && current[i].extra===r.extra,'手冊原有對應衝突 '+code+' '+i);
      }else{
        q("INSERT INTO content_items(content_id,item_type,item_id,role,sort,extra) VALUES(?,'sentence',?,'phrase',?,?)").run(list.id,sentence.id,i,r.extra);
        stats.links++;
      }
    }
    if(name==='MUST'){
      const info=JSON.parse(list.payload);
      for(const group of info.SYN)assert.ok(pb.SYN.some(x=>same(x,group)),'原庫同義詞未保留');
      if(!same(info.SYN,pb.SYN)){
        stats.synonymGroups=pb.SYN.length-info.SYN.length;
        q('UPDATE learning_contents SET payload=? WHERE id=?').run(JSON.stringify({...info,SYN:pb.SYN}),list.id);
      }
    }
  }
}
function syncDrills(src){
  const D=load(src.get(drills),'DRILLS');
  const answer=q(`SELECT s.* FROM conversations c JOIN conversation_lines l ON c.id=l.conversation_id
    JOIN sentences s ON s.id=l.sentence_id WHERE c.code=? AND l.ord=1`);
  for(const [i,question] of D.CLERK.entries()){
    if(!question.a)continue;
    const [jp,zh,k]=question.a;
    const matches=answer.all('drill:clerk:'+i);
    assert.ok(matches.length===1 && kana(matches[0].jp)===kana(jp) && matches[0].zh===zh,'特訓回答衝突 '+i);
    fill(matches[0],k);
  }
}
try{
  db.exec('PRAGMA foreign_keys=ON');
  db.prepare('ATTACH DATABASE ? AS incoming').run(reference);
  db.exec('BEGIN IMMEDIATE');
  const src=files('incoming'),dst=files('main');
  syncSources(src,dst);
  syncPhrases(src);
  syncDrills(src);
  assert.equal(files('main').size,src.size);
  assert.equal(q('PRAGMA main.foreign_key_check').get(),undefined,'外鍵不完整');
  const apply=process.argv.includes('--apply');
  db.exec(apply?'COMMIT':'ROLLBACK');
  console.log(apply?'已套用':'僅演練，已回滾',JSON.stringify(stats));
} catch(error){
  if(db.isTransaction)db.exec('ROLLBACK');
  throw error;
} finally { db.close(); }
