// Merge modern JMdict/Tomoshi vocabulary into the editorial database without rebuilding it.
// node tools/import-dict-catalog.mjs --source <tomoshi.db> [--db <sqlite>] [--apply]
// Dry-run is the default. Existing words, editorial decisions and learning IDs are preserved.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = k => process.argv[process.argv.indexOf(k) + 1];
if (!process.argv.includes('--source')) throw new Error('請指定 --source <Tomoshi SQLite>');
const sourceFile = path.resolve(arg('--source')), dbFile = path.resolve(process.argv.includes('--db') ? arg('--db') : path.join(ROOT, 'db/japanese.sqlite'));
const dry = !process.argv.includes('--apply');
const up = new DatabaseSync(sourceFile, {readOnly:true});
const db = new DatabaseSync(dbFile);
db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=10000');
const now = new Date().toISOString(), hira = s => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0)-96));
const obsolete = /archaic|obsolete|historical|outdated|rarely|search-only|irregular/;
const posOf = p => {
  const v = p.join('|');
  if (/Godan verb/.test(v)) return ['v','1'];
  if (/Ichidan verb/.test(v)) return ['v','2'];
  if (/Kuru verb|suru verb - (?:special|included)/.test(v) && !/noun/.test(v)) return ['v','3'];
  if (/adjective \(keiyoushi\)/.test(v)) return ['i',null];
  if (/adjectival nouns|keiyodoshi/.test(v)) return ['na',null];
  if (/pronoun/.test(v)) return ['pron',null];
  if (/pre-noun adjectival/.test(v)) return ['pre',null];
  if (/interjection/.test(v)) return ['int',null];
  if (/conjunction/.test(v)) return ['conj',null];
  if (/counter/.test(v)) return ['ctr',null];
  if (/adverb/.test(p[0] || '')) return ['adv',null];
  if (/noun/.test(v)) return ['n', /takes the aux\. verb suru/.test(v) ? 's' : null];
  if (/expressions/.test(v)) return ['exp',null];
  return null;
};
const src = code => db.prepare('SELECT id FROM sources WHERE code=?').get(code)?.id;
const JM=src('jmdict'), ZH=src('tomoshi');
if (!JM || !ZH) throw new Error('缺少既有 jmdict/tomoshi 來源登記');
for (const t of ['entries','zh_defs_zhtw','vocab_jlpt']) {
  const license=up.prepare('SELECT license FROM table_licenses WHERE table_name=?').get(t)?.license;
  if (license !== 'CC-BY-SA-4.0') throw new Error(t+' 授權不符');
}
const posIDs = new Map(db.prepare("SELECT code,id FROM categories WHERE scheme='pos'").all().map(r=>[r.code,r.id]));
// A spelling+reading already present anywhere in the project is left to its editor.
const have = new Set(db.prepare('SELECT headword,reading FROM vocabulary').all().map(r=>r.headword+'\0'+hira(r.reading)));
const lc = db.prepare("SELECT id FROM learning_contents WHERE code='dict:catalog'").get();
const stats={entries:0,added:0,existing:0,linked:0,unusable:0,jlpt:0,ungraded:0};
const statements=new Map();
const insert = (table, o) => {
  const k=Object.keys(o);
  const sql='INSERT INTO '+table+' ('+k.join(',')+') VALUES ('+k.map(()=>'?').join(',')+')';
  if(!statements.has(sql))statements.set(sql,db.prepare(sql));
  return Number(statements.get(sql).run(...Object.values(o)).lastInsertRowid);
};
// 工作專業術語：每個義項都標了工作類領域（使用者：涵蓋全部日文詞彙，但不含工作詳細專業術語）。料理、運動、音樂、佛教等生活領域不算。
const WORK=/^(computing|medicine|chemistry|mathematics|law|anatomy|physics|biology|biochemistry|botany|zoology|genetics|pharmacology|physiology|pathology|engineering|electricity|electronics|mechanical engineering|architecture|finance|economics|business|statistics|geology|mineralogy|astronomy|linguistics|grammar|telecommunications|aviation|military|shipping|construction|civil engineering|psychiatry|psychology|surgery|dentistry|veterinary terms|optics|crystallography|paleontology|ecology|logic|philosophy|printing|photography|internet|video games|stock market|accounting|agriculture|forestry|fishing|mining|metallurgy|horticulture|entomology|ornithology|ichthyology|meteorology|oceanography|geometry|electrical engineering|biotechnology|immunology|embryology|virology|bacteriology|radiology|ophthalmology|pharmacy|criminology|politics|government|education)$/;
const isWork=e=>(e.senses || []).length>0 && e.senses.every(s=>(s.field || []).some(f=>WORK.test(f)));
const vocabOf=db.prepare('SELECT id FROM vocabulary WHERE headword=? AND reading=?');
const formIns=db.prepare("INSERT OR IGNORE INTO vocabulary_forms (vocabulary_id,form,reading,kind) VALUES (?,?,?,'kanji')");
const addForms=(vid,alts,kana)=>{ for(const f of alts) if(f && f.length<=40 && /^[\p{L}\p{N}々〆ヶー・]+$/u.test(f) && formIns.run(vid,f,kana).changes) stats.forms=(stats.forms||0)+1; };
const itemOf=db.prepare('SELECT id,extra FROM content_items WHERE content_id=? AND item_type=\'vocabulary\' AND item_id=?'), itemUpd=db.prepare('UPDATE content_items SET extra=? WHERE id=?');
let catalogId=null;
const flagItem=(vid,e)=>{ const it=catalogId && itemOf.get(catalogId,vid); if(!it) return; let x={}; try{x=JSON.parse(it.extra || '{}');}catch{} const w=isWork(e); if(x.work===w && x.common===!!e.is_common) return; x.common=!!e.is_common; x.work=w; itemUpd.run(JSON.stringify(x),it.id); stats.flagged=(stats.flagged||0)+1; };
const sourceHash=crypto.createHash('sha256');
for await (const chunk of fs.createReadStream(sourceFile)) sourceHash.update(chunk);
const sha256=sourceHash.digest('hex');
const batchFile='upstream/tomoshi-catalog/'+sha256;
db.exec('BEGIN IMMEDIATE');
try {
  const batch=db.prepare('SELECT id FROM import_batches WHERE file=?').get(batchFile)?.id ||
    insert('import_batches',{source_id:ZH,file:batchFile,sha256,imported_at:now,tool:'tools/import-dict-catalog.mjs',note:'JMdict headwords/readings + Tomoshi zh-TW; example sentences excluded'});
  const cid=lc?.id || insert('learning_contents',{code:'dict:catalog',kind:'dict_list',title:'延伸日中詞典',source_id:ZH,payload:'{}'});
  catalogId=cid;
  let order=db.prepare('SELECT COALESCE(MAX(sort),-1) n FROM content_items WHERE content_id=?').get(cid).n+1;
  for (const row of up.prepare('SELECT e.id,e.data,z.data zh,l.level FROM entries e JOIN zh_defs_zhtw z ON z.entry_id=e.id LEFT JOIN vocab_jlpt l ON l.entry_id=e.id ORDER BY CAST(e.id AS INTEGER)').iterate()) {
    stats.entries++;
    if(process.env.PROGRESS && stats.entries%20000===0)console.error('進度',stats.entries,new Date().toISOString().slice(11,19),JSON.stringify(stats));
    const e=JSON.parse(row.data), zh=JSON.parse(row.zh).senses || {};
    const senses=(e.senses || []).map((s,i)=>({s,i})).filter(x=>!(x.s.misc || []).some(m=>/archaic|obsolete|historical/.test(m)));
    if (!senses.length) {stats.unusable++;continue;}
    const head=e.kanji?.filter(k=>!(k.info || []).some(x=>obsolete.test(x))) || [];
    const readings=e.kana?.filter(k=>!(k.info || []).some(x=>obsolete.test(x))) || [];
    for (const reading of readings) {
      let spellings = head.filter(k=>!reading.restricted_to?.length || reading.restricted_to.includes(k.text));
      if (!spellings.length) { if (reading.restricted_to?.length) continue; spellings=[reading]; }
      const kanaOnly=(senses[0].s.misc || []).some(m=>/usually written using kana alone/.test(m));
      // 常寫假名的詞：主字面用假名，漢字寫法（喋る、殆ど、蜘蛛）另存 vocabulary_forms，查詢與閱讀都找得到、共用同一張詞卡
      const kanjiAlts=kanaOnly?spellings.filter(k=>k.text!==reading.text).map(k=>k.text):[];
      if (kanaOnly) spellings=[reading];
      // Include modern alternative spellings, each with a matching reading.
      for (const spelling of spellings) {
        const jp=spelling.text, kana=hira(reading.text);
        // 單一漢字詞（柿、桃、熊、頁）也收；其他一字（假名一字、符號）仍排除
        if (!jp || (jp.length<2 && !/^[㐀-鿿]$/.test(jp)) || jp.length>40 || !/^[\p{L}\p{N}々〆ヶー・]+$/u.test(jp) || !/^[ぁ-ゟー]+$/.test(kana)) {stats.unusable++;continue;}
        const signature=jp+'\0'+kana;
        if (have.has(signature)) {
          stats.existing++;
          const vid=vocabOf.get(jp,kana)?.id;
          if (vid) { addForms(vid,kanjiAlts,kana); flagItem(vid,e); }
          continue;
        }
        const valid=senses.filter(({s})=>(!s.restricted_to_kanji?.length || s.restricted_to_kanji.includes(jp)) && (!s.restricted_to_kana?.length || s.restricted_to_kana.includes(reading.text)));
        const pg=posOf(valid[0]?.s.pos || []);
        if (!pg || !posIDs.has(pg[0])) {stats.unusable++;continue;}
        const glosses=[...new Set(valid.flatMap(({i})=>(zh[String(i)]?.glosses || []).map(g=>String(g.text || '').replace(/[\r\n|｜`]/g,' ').trim())).filter(g=>g && g.length<=240))].slice(0,6);
        if (!glosses.length) {stats.unusable++;continue;}
        const rawId=insert('raw_records',{batch_id:batch,locator:JSON.stringify([e.id,jp,kana]),raw:JSON.stringify({entry_id:e.id,headword:jp,reading:kana,pos:pg,glosses,level:row.level || null})});
        const lv=/^N[1-5]$/.test(row.level || '') ? row.level : null;
        const id=insert('vocabulary',{headword:jp,reading:kana,pos_id:posIDs.get(pg[0]),verb_group:pg[1],jlpt:lv,jlpt_basis:lv?'tanos':null,learn_id:'v:'+jp+'|'+kana,source_id:JM,raw_id:rawId,review_status:'待審核',created_at:now,updated_at:now});
        glosses.forEach((g,i)=>insert('vocabulary_senses',{vocabulary_id:id,sense_set:'big',ord:i+1,zh:g,source_id:ZH}));
        if (lv) insert('vocabulary_level_refs',{vocabulary_id:id,source_id:JM,jlpt:lv});
        insert('content_items',{content_id:cid,item_type:'vocabulary',item_id:id,role:'dict',sort:order++,extra:JSON.stringify({entry:e.id,common:!!e.is_common,work:isWork(e)})});
        addForms(id,kanjiAlts,kana);
        insert('change_log',{entity_type:'vocabulary',entity_id:id,entity_key:signature.replace('\0','|'),op:'insert',after:JSON.stringify({source:'tomoshi',entry:e.id,catalog:true}),actor:'catalog-import',at:now});
        have.add(signature);stats.added++;if(lv)stats.jlpt++;else stats.ungraded++;
      }
    }
  }
  // Index existing site words too. Their meanings and stable Learn IDs stay untouched.
  const hasSense=db.prepare('SELECT 1 FROM vocabulary_senses WHERE vocabulary_id=? LIMIT 1');
  for(const v of db.prepare("SELECT v.id,v.headword,v.reading FROM vocabulary v WHERE v.pos_id IS NOT NULL AND v.review_status<>'停用' AND NOT EXISTS(SELECT 1 FROM content_items i WHERE i.content_id=? AND i.item_type='vocabulary' AND i.item_id=v.id)").all(cid)){
    if(v.headword.length>40 || !/^[\p{L}\p{N}々〆ヶー・]+$/u.test(v.headword) || !/^[ぁ-ゟー]+$/.test(hira(v.reading)) || !hasSense.get(v.id))continue;
    insert('content_items',{content_id:cid,item_type:'vocabulary',item_id:v.id,role:'dict',sort:order++,extra:JSON.stringify({existing:true})});
    stats.linked++;
  }
  const total=db.prepare('SELECT count(*) n FROM content_items WHERE content_id=?').get(cid).n;
  db.prepare('UPDATE learning_contents SET payload=? WHERE id=?').run(JSON.stringify({entries:total,sha256,source:'tomoshi',exported_at:up.prepare("SELECT value FROM meta WHERE key='exported_at'").get()?.value}),cid);
  const fk=db.prepare('PRAGMA foreign_key_check').all();if(fk.length)throw new Error('外鍵檢查失敗');
  db.exec(dry?'ROLLBACK':'COMMIT');
  console.log(JSON.stringify({dry,sha256,total,...stats},null,2));
} catch(e) {db.exec('ROLLBACK');throw e;} finally {db.close();up.close();}
