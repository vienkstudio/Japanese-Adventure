import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const requested=[];
const context={console,setTimeout,clearTimeout,AbortController,localStorage:{getItem:()=>null,setItem(){}}};
context.window=context;context.globalThis=context;vm.createContext(context);
context.fetch=async url=>{
  requested.push(url);
  const data=await fs.readFile(path.join(root,url),'utf8');
  return {ok:true,json:async()=>JSON.parse(data)};
};
context.App={loadScript:async src=>{if(context.loaded.has(src))return;context.loaded.add(src);vm.runInContext(await fs.readFile(path.join(root,src),'utf8'),context,{filename:src});}};
context.loaded=new Set();
await context.App.loadScript('js/dict-catalog.js');
const D=context.DictCatalog;
for(const [query,jp,reading,meaning] of [
  ['人工知能','人工知能','じんこうちのう','人工智慧'],
  ['じんこうちのう','人工知能','じんこうちのう','人工智慧'],
  ['人工智慧','人工知能','じんこうちのう','人工智慧'],
  ['サプライチェーン','サプライチェーン','さぷらいちぇーん','供應鏈'],
  ['供應鏈','サプライチェーン','さぷらいちぇーん','供應鏈']
]){
  const rows=await D.search(query), hit=rows.find(w=>w.jp===jp);
  assert.ok(hit,query+' must find '+jp);
  assert.equal(hit.kana,reading);
  assert.ok(hit.zh.includes(meaning));
  if(jp==='サプライチェーン'){
    assert.equal(hit.lv,'','Unspecified JLPT must stay ungraded');
    assert.ok(hit.id.endsWith('|'+reading));
  }
}
const count=requested.length;
await D.search('人工知能');assert.equal(requested.length,count,'Reuse successful shard responses');
assert.ok(requested.length<20,'Search must not download the whole lexicon');
await context.App.loadScript('js/jp-text.js');
const J=context.JPText;
await J.ready(true);
const sentence='人工知能でサプライチェーンを最適化します。';
const before=J.tokenize(sentence);
const added=await J.enrich(sentence), after=J.tokenize(sentence);
assert.ok(added>0,'Enrichment should load matching missing terms');
assert.equal(after.map(t=>t.s).join(''),sentence,'Tokenization must preserve the text');
for(const word of ['人工知能','サプライチェーン']){
  const token=after.find(t=>t.s===word);
  assert.ok(token?.known,word+' should be recognized after enrichment');
  assert.ok(token.kana && token.zh);
  if(word==='サプライチェーン')assert.ok(token.catalogId?.startsWith('v:'));
}
assert.ok(after.filter(t=>!t.known&&!t.sym).length<=before.filter(t=>!t.known&&!t.sym).length);
assert.equal(await J.enrich(sentence),0,'Enrichment must not register terms twice');
// A failed shard is retryable; the ordinary dictionary still works offline.
context.fetch=async()=>{throw new Error('offline')};
await assert.rejects(D.search('Xinvalid'),/offline/);
const basic=J.tokenize('ご飯を食べました。');
assert.ok(basic.some(t=>t.base==='食べる'&&t.known));
console.log('✓ 延伸詞典：日文／讀音／繁中查詢、分片快取、未知詞補入、讀音字義、穩定字卡 ID、離線降級');
