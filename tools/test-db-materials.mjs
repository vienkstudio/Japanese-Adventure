// 唯讀驗證現有資料庫或 --db 指定的隔離副本。與 db-export --verify 的產出比對互補。
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const root = fileURLToPath(new URL('../', import.meta.url));
const index = process.argv.indexOf('--db');
const db = new DatabaseSync(path.resolve(root, index < 0 ? 'db/japanese.sqlite' : process.argv[index+1]), {readOnly:true});
const errors = [];
const check = (ok, msg) => { if (!ok) errors.push(msg); };
const source = new Map(db.prepare(`SELECT b.file,r.raw FROM import_batches b JOIN raw_records r ON b.id=r.batch_id
  WHERE r.locator='$source' AND (b.file LIKE 'data/%' OR b.file='kana-data.js')`).all().map(r=>[r.file,r.raw]));
const expected = fs.readdirSync(path.join(root,'data'),{recursive:true}).filter(f=>f.endsWith('.js'))
  .map(f=>'data/'+f.replaceAll('\\','/')).concat('kana-data.js');
const missing = expected.filter(f=>!source.has(f));
check(!missing.length,'未入庫 '+missing.join('、'));
check([...source.keys()].every(f=>expected.includes(f)),'有不屬於目前教材的匯出路徑');
function material(f) {
  const s = source.get(f);
  check(s === fs.readFileSync(path.join(root,f),'utf8'),f+' 原樣教材與資料庫不同');
  const w = {}; w.window=w;vm.runInNewContext(s || '',w,{filename:f});return w;
}
const m=material('data/mind/conj.js').MIND;
check(typeof m?.verbForms==='function' && m.verbForms('食べる','2','たべる').length>0,'MIND.verbForms 無法產生動詞活用');
check(typeof m?.adjSurface==='function' && m.adjSurface('高い','たかい').some(([jp,k])=>jp==='高かった' && k==='たかかった'),'MIND.adjSurface 無法產生形容詞活用');

const norm = s => String(s||'').normalize('NFKC').replace(/\s+/g,'').replace(/[。．.！!？?…]+$/,'');
const kana = s => norm(s).replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96));
const pb=material('data/phrasebook-data.js').PHRASEBOOK_DATA;
const drills=material('data/drills.js').DRILLS;
if (pb) {
  const item=db.prepare(`SELECT i.sort,i.extra,s.jp,s.zh,s.reading FROM learning_contents lc
    JOIN content_items i ON i.content_id=lc.id JOIN sentences s ON s.id=i.item_id
    WHERE lc.code=? AND i.item_type='sentence' AND i.role='phrase' ORDER BY i.sort`);
  for(const name of ['MUST','EMER']){
    const rows=item.all('phrasebook:'+name.toLowerCase());
    check(rows.length===pb[name].length,'手冊句數 '+name);
    for(const [i,row] of pb[name].entries()){
      const [jp,k,zh]=name==='MUST'?[row[1],row[2],row[4]]:row;
      const r=rows[i];
      check(r?.sort===i && norm(r.jp)===norm(jp) && r.zh===zh && (!k||kana(r.reading)===kana(k))
        && (name!=='MUST'||JSON.parse(r.extra)?.cat===row[0]),'手冊對應 '+name+' '+i);
    }
  }
  const info=db.prepare("SELECT payload FROM learning_contents WHERE code='phrasebook:must'").get();
  check(JSON.stringify(JSON.parse(info?.payload||'{}').SYN)===JSON.stringify(pb.SYN),'手冊同義詞未同步');
}
if (drills) {
  const lines=db.prepare(`SELECT c.code,s.jp,s.zh,s.reading FROM conversations c JOIN conversation_lines l ON l.conversation_id=c.id
    JOIN sentences s ON s.id=l.sentence_id WHERE c.code LIKE 'drill:clerk:%' AND l.ord=1`).all();
  const byId=new Map(lines.map(l=>[l.code,l]));
  check(lines.length===drills.CLERK.filter(c=>c.a).length,'店員特訓回答數');
  for(const [i,c] of drills.CLERK.entries()){
    if(!c.a)continue;
    const r=byId.get('drill:clerk:'+i);
    check(r&&norm(r.jp)===norm(c.a[0])&&r.zh===c.a[1]&&(!c.a[2]||kana(r.reading)===kana(c.a[2])),'店員回答或讀音 '+i);
  }
}
// 教室內的提示與情境題由相同來源發佈。對照真正匯入的內容，不允許漏掉同形異音的卡片。
const course=material('data/course-practice.js').COURSE_PRACTICE;
if(course){
  check(course.words.length===98 && Object.keys(course.practice).length===88,'五十音或 N5 句型數量不完整');
  const seen=new Set();
  for(const [field,count] of [['beginner',733],['business',160]]){
    const list=course[field],keys=new Set();
    for(const [jp,kana,line,zh,start,s,voice] of list){
      const key=jp+'|'+kana;
      check(jp && kana && zh && s && voice && Number.isInteger(start) && start>=0 &&
        line.slice(start,start+s.length)===s,'例句詞形或讀音不完整 '+field+' '+key);
      check(!keys.has(key),'同一課程重複例詞 '+key);keys.add(key);
      check(!seen.has(line),'兩項練習使用同一句 '+line);seen.add(line);
    }
    check(keys.size===count,'詞彙情境題筆數 '+field);
  }
  for(const [pattern,[answer,a,b,why]] of Object.entries(course.practice))
    check(answer && a && b && new Set([answer,a,b]).size===3 && why,'N5 填空選項或解說不完整 '+pattern);
  console.log('情境題 '+seen.size+' 句，N5 文法 '+Object.keys(course.practice).length+' 條');
}else check(false,'未匯入課堂筆記或情境題');
const news=material('data/news-practice.js').NEWS_PRACTICE;
if(news){
  const keys=new Set(),examples=new Set(),headings=new Set();
  for(const [word,kana,zh] of [...news.actions,...news.terms]){
    check(word && !keys.has(word) && /^[ぁ-ゖー]+$/u.test(kana) && zh,'新聞詞不完整或重複 '+word);
    keys.add(word);
  }
  for(const [word,,,jp,translation] of news.actions){
    check(jp && jp.includes(word) && translation && !examples.has(jp),'新聞動作沒有對應生活例句 '+word);
    examples.add(jp);
  }
  for(const [phrase,zh] of news.points){
    check(phrase && !headings.has(phrase) && zh,'新聞提示不完整或重複 '+phrase);
    headings.add(phrase);
  }
  check(news.actions.length>=36&&news.terms.length>=12&&news.points.length>=12,'每日新聞內容不足');
  console.log('每日新聞 '+keys.size+' 詞，'+examples.size+' 句，'+headings.size+' 條重點');
}else check(false,'未匯入每日新聞教材');
db.close();
console.log(`教材入庫 ${expected.length-missing.length}/${expected.length}，手冊 ${pb?.MUST.length}＋${pb?.EMER.length} 句，${pb?.SYN.length} 組同義詞，特訓 ${drills?.CLERK.length} 題`);
if(errors.length){console.error(errors.slice(0,14).join('\n'));process.exitCode=1;}
else console.log('✓ 活用函式、各教材來源、手冊與店員練習的關聯資料均一致');
