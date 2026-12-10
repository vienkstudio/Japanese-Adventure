// 實際呼叫搜尋引擎檢查每個主字面；同形字未回的ID再用讀音複驗。
import fs from 'node:fs';import path from 'node:path';import vm from 'node:vm';import crypto from 'node:crypto';import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const output=process.argv.includes('--out')?path.resolve(process.argv[process.argv.indexOf('--out')+1]):path.join(root,'db/catalog-audit.json');
const parsed=new Map(),read=f=>fs.readFileSync(path.join(root,f),'utf8'),get=f=>{if(!parsed.has(f))parsed.set(f,JSON.parse(read(f)));return parsed.get(f)};
const words=Array.from({length:256},(_,i)=>get('data/dictionary/words-'+i.toString(16).padStart(2,'0')+'.json'));
const manifest=get('data/dictionary/manifest.json'),errors=[],hashErrors=[];
for(const [file,hash] of Object.entries(manifest.files)){const h=crypto.createHash('sha256').update(fs.readFileSync(path.join(root,'data/dictionary',file))).digest('hex');if(h!==hash)hashErrors.push(file)}
const context={console,setTimeout,clearTimeout,AbortController};context.window=context;context.fetch=async f=>({ok:true,json:async()=>get(f)});vm.createContext(context);vm.runInContext(read('js/dict-catalog.js'),context);
const D=context.DictCatalog,bySurface=new Map(),byId=new Map();let indexRows=0,entryRows=0;
for(let b=0;b<256;b++){
 for(const row of words[b]){entryRows++;if(!row[0]||!row[1]||!row[2]||!row[6])errors.push({kind:'incomplete',bucket:b,row:row.slice(0,7)});if(!bySurface.has(row[0]))bySurface.set(row[0],new Set());bySurface.get(row[0]).add(row[6]);if(!byId.has(row[6]))byId.set(row[6],{jp:row[0],kana:row[1]})}
 const file='data/dictionary/index-'+b.toString(16).padStart(2,'0')+'.json';
 for(const row of get(file)){indexRows++;if(!words[row[1]]?.[row[2]]||parseInt(D.bucket(row[0]),16)!==b||![0,1,2,3,4].includes(row[3]))errors.push({kind:'invalid_reference',file,row})}
}
const reached=new Set(),surfaceFailures=[],start=Date.now();let queryCount=0,finished=0;
for(const [query,wanted] of bySurface){
 const rows=await D.search(query,40);queryCount++;
 const found=new Set(rows.map(w=>w.id));for(const id of wanted)if(found.has(id))reached.add(id);
 if(![...wanted].some(id=>found.has(id)))surfaceFailures.push({query,expected:[...wanted],actual:rows.slice(0,3).map(w=>({jp:w.jp,kana:w.kana}))});
 if(++finished%20000===0)console.log(JSON.stringify({phase:'主字面',finished,total:bySurface.size,reached:reached.size,elapsed_seconds:Math.round((Date.now()-start)/1000)}));
}
const afterSurface=reached.size,readingChecks=[];
for(const [id,word] of byId)if(!reached.has(id)){
 const rows=await D.search(word.kana,40);queryCount++;const ok=rows.some(w=>w.id===id);if(ok)reached.add(id);readingChecks.push({id,...word,reached:ok});
}
const unreachable=[...byId].filter(([id])=>!reached.has(id)).map(([id,w])=>({id,...w}));
const result={entry_rows:entryRows,unique_learning_ids:byId.size,main_surfaces:bySurface.size,index_rows:indexRows,manifest_words:manifest.words,hash_errors:hashErrors,index_errors:errors,actual_search_queries:queryCount,reached_by_surface:afterSurface,reached_after_reading:reached.size,surface_failures:surfaceFailures,reading_fallbacks:readingChecks,unreachable,elapsed_seconds:Math.round((Date.now()-start)/1000),scope:'所有本機匯出詞條的主字面＋未回ID讀音，limit40；不是所有日語、所有中文別名或母語者審校的證明'};
fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(result,null,2));console.log(JSON.stringify({...result,index_errors:errors.length,surface_failures:surfaceFailures.length,reading_fallbacks:readingChecks.length,unreachable:unreachable.slice(0,25)},null,2));
if(errors.length||hashErrors.length||entryRows!==manifest.words||unreachable.length)process.exitCode=1;
