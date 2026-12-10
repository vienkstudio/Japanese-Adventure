import fs from 'node:fs';import path from 'node:path';import vm from 'node:vm';import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),rd=f=>fs.readFileSync(path.join(root,f),'utf8');
const db=new DatabaseSync(path.join(root,'db/japanese.sqlite'),{readOnly:true});
const entries=db.prepare(`SELECT v.id,v.headword jp,v.reading kana,v.learn_id,v.pos_id FROM content_items i JOIN learning_contents l ON l.id=i.content_id JOIN vocabulary v ON v.id=i.item_id WHERE l.code='dict:catalog' AND i.extra LIKE '%"scene_index_recovery":true%' ORDER BY v.id`).all();
assert.ok(entries.length>0);const c={console,setTimeout,clearTimeout,AbortController};c.window=c;c.fetch=async f=>({ok:true,json:async()=>JSON.parse(rd(f))});vm.createContext(c);vm.runInContext(rd('js/dict-catalog.js'),c);
const failures=[];for(const e of entries){for(const query of [e.jp,e.kana]){const rows=await c.DictCatalog.search(query,40);const hit=rows.find(w=>w.id===e.learn_id && w.jp===e.jp && (e.pos_id!=null || w.pos===''));if(!hit)failures.push({id:e.id,query});else if(e.pos_id==null)assert.equal(hit.pos,'','未知詞性不能被猜成名詞')}}
const x=(await c.DictCatalog.search('×',40)).find(w=>w.jp==='×');assert.ok(x?.attribution.includes('MIT'));
const result={recovered:entries.length,queries:entries.length*2,failures,unknown_pos_preserved:entries.filter(e=>e.pos_id==null).length,source_attribution_preserved:true};
if(process.argv.includes('--out'))fs.writeFileSync(process.argv[process.argv.indexOf('--out')+1],JSON.stringify(result,null,2));
console.log(JSON.stringify(result,null,2));db.close();assert.equal(failures.length,0);
