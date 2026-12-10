// node tools/test-travel-shopping.mjs [--out <results.json>]
import fs from 'node:fs';import path from 'node:path';import vm from 'node:vm';import assert from 'node:assert/strict';import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const rd=f=>fs.readFileSync(path.join(root,f),'utf8');
const seed=JSON.parse(rd('tools/travel-shopping-vocab.json'));
const c={console,setTimeout,clearTimeout,AbortController};c.window=c;c.globalThis=c;vm.createContext(c);
const requested=[];c.fetch=async u=>{requested.push(u);return{ok:true,json:async()=>JSON.parse(rd(u))}};
vm.runInContext(rd('js/dict-catalog.js'),c);
const words=fs.readdirSync(path.join(root,'data/dictionary')).filter(f=>/^words-.*json$/.test(f)).flatMap(f=>JSON.parse(rd('data/dictionary/'+f)));
const norm=c.DictCatalog.normalize;
const byPair=new Map();for(const w of words){const key=w[0]+'|'+norm(w[1]);if(!byPair.has(key))byPair.set(key,[]);byPair.get(key).push(w)}
let count=0;const failures=[],scores={jp:0,kana:0,zh:0,forms:0};
for(const r of seed.entries){
 const targets=(byPair.get(r.jp+'|'+norm(r.kana))||[]).filter(w=>r.pos!=='name'||w[3]==='name');
 if(!targets.length){failures.push({jp:r.jp,reason:'匯出詞條缺漏'});continue}
 const ids=new Set(targets.map(w=>w[6]));
 for(const [kind,q] of [['jp',r.jp],['kana',r.kana],...r.zh.map(q=>['zh',q]),...r.forms.map(q=>['forms',q])]){
  const rows=await c.DictCatalog.search(q,40);count++;
  if(rows.some(w=>ids.has(w.id)))scores[kind]++;
  else failures.push({jp:r.jp,kind,q,first:rows.slice(0,3).map(w=>({jp:w.jp,zh:w.zh}))});
 }
}
// 非整段複製品名的實際購物輸入；確認臺灣用詞、店名義項、品況與規格。
const holdouts=[['透抽','ヤリイカ'],['花枝','コウイカ'],['三號電池','単三電池'],['轉接插頭','変換プラグ'],['缺底座','台座欠品'],['氣墊粉餅','クッションファンデ'],['日拋型','ワンデー'],['螢幕保護貼','保護フィルム'],['壓克力鑰匙圈','アクリルキーホルダー'],['Life超市','ライフ'],['永旺','イオン'],['安利美特','アニメイト'],['門市取貨','店頭受取']];
for(const [q,jp] of holdouts){const rows=await c.DictCatalog.search(q,40);if(!rows.some(w=>w.jp===jp))failures.push({kind:'holdout',q,jp})}
const result={candidates:seed.entries.length,queries:count,success:scores,failures,holdouts:holdouts.length,engine:'真實DictCatalog.search與匯出索引；前40筆；沒有GUI或手機真機驗證',source_review:'自編詞義與讀音待人工審核'};
if(process.argv.includes('--out'))fs.writeFileSync(process.argv[process.argv.indexOf('--out')+1],JSON.stringify(result,null,2));
console.log(JSON.stringify({...result,failures:failures.slice(0,15)},null,2));
assert.equal(failures.length,0,failures.length+' 個字面／別名搜尋未回指定詞條');
