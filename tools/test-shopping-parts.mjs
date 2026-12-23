import fs from 'node:fs';import path from 'node:path';import vm from 'node:vm';import assert from 'node:assert/strict';import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),rd=f=>fs.readFileSync(path.join(root,f),'utf8');
function context(fail=()=>false){
 const requests=[];const c={console,setTimeout,clearTimeout,AbortController};c.window=c;c.requests=requests;
 c.fetch=async url=>{requests.push(url);if(fail(url))throw Error('offline');return{ok:true,json:async()=>JSON.parse(rd(url))}};
 vm.createContext(c);vm.runInContext(rd('js/dict-catalog.js'),c);return c;
}
const c=context(), cases=[
 ['国産若鶏もも肉切り落とし',['国産','若鶏','もも肉','切り落とし']],
 ['北海道産生食用ほたて貝柱',['生食用','貝柱']],
 ['USB-C急速充電器対応機種',['USB-C','急速充電器','対応機種']],
 ['敏感肌用無香料保湿クリーム',['敏感肌','無香料','保湿クリーム']],
 ['塗装済み完成品フィギュア台座付き',['塗装済み','完成品','フィギュア','台座']],
 ['アクリルスタンド全種セット',['アクリルスタンド','全種セット']],
 ['行動電源與螢幕保護貼',['モバイルバッテリー','保護フィルム']],
 ['未知メーカーXYZのアクリルキーホルダー',['アクリルキーホルダー']]
];
const results=[];
for(const [query,expected] of cases){
 const full=await c.DictCatalog.search(query,40),start=Date.now(),parts=await c.DictCatalog.searchParts(query,40);
 for(const jp of expected)assert.ok(parts.rows.some(w=>w.jp===jp),query+' → '+jp+'; '+parts.rows.map(w=>w.jp));
 results.push({query,exact_results:full.length,components:parts.rows.map(w=>w.jp),unmatched:parts.unmatched,elapsed_ms:Date.now()-start});
}
// 真實查頁的異步搜尋流程與輸出，必須顯示「辨識部分」而非假造整品名翻譯。
c.Learn={bar:()=>''};c.App={esc:s=>String(s||'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k])),bi:s=>s,register(){},loadScript:async()=>{}};c.App.ruby=c.App.esc;
const lookup=rd('js/lookup.js').replace('window.Lookup = { search:', 'window.__searchCatalog=searchCatalog;window.__catalogState=()=>CATALOG;window.__catalogHTML=catalogHTML;window.Lookup = { search:');
vm.runInContext(lookup,c);
const query=cases[5][0];await new Promise(resolve=>c.__searchCatalog(query,resolve));
assert.equal(c.__catalogState().mode,'parts');let html=c.__catalogHTML(query,false);
assert.ok(html.includes('品名／句子中的詞')&&html.includes('並非完整品名翻譯')&&html.includes('アクリルスタンド'));
const hostile='<img src=x onerror=alert(1)>アクリルスタンド未知';await new Promise(resolve=>c.__searchCatalog(hostile,resolve));html=c.__catalogHTML(hostile,false);assert.ok(!html.includes('<img src=x'));
const originalSearch=c.DictCatalog.search;let releaseOld,oldRefresh=0;
c.DictCatalog.search=q=>q==='old-pending-query'?new Promise(resolve=>{releaseOld=resolve}):originalSearch(q,40);
c.__searchCatalog('old-pending-query',()=>{oldRefresh++});await new Promise(resolve=>setTimeout(resolve,0));
await new Promise(resolve=>c.__searchCatalog('大吟釀',resolve));releaseOld([]);await new Promise(resolve=>setTimeout(resolve,0));
assert.equal(c.__catalogState().q,'大吟釀');assert.equal(oldRefresh,0);assert.notEqual(c.__catalogState().mode,'parts');
c.DictCatalog.search=originalSearch;
const originalParts=c.DictCatalog.searchParts;c.DictCatalog.searchParts=async()=>{throw Error('offline')};
await new Promise(resolve=>c.__searchCatalog('XYZUNSEENPRODUCTQUERY',resolve));assert.equal(c.__catalogState().error,true);assert.ok(c.__catalogHTML('XYZUNSEENPRODUCTQUERY',false).includes('重新查詢'));
c.DictCatalog.searchParts=originalParts;
const offline=context(()=>true);await assert.rejects(offline.DictCatalog.searchParts(cases[0][0]),/offline/);
const coldBucket=c.DictCatalog.bucket('サ');const partial=context(url=>url==='data/dictionary/index-'+coldBucket+'.json');
const p=await partial.DictCatalog.searchParts('サーモン冷凍',40);assert.equal(p.partial,true);assert.ok(p.rows.some(w=>w.jp==='冷凍'));
const before=c.requests.length;assert.equal((await c.DictCatalog.searchParts('あ')).rows.length,0);assert.equal(c.requests.length,before);
const long=await c.DictCatalog.searchParts('アクリルスタンド'.repeat(40));assert.equal(long.truncated,true);
const report={cases:results,gui:false,ui_flow:'查頁原始函式VM整合檢查通過',offline:'全部載入失敗會拋錯，部分失敗回partial且保留已取得詞',source:'本輪自編購物查詢，非官方全文重製'};
if(process.argv.includes('--out'))fs.writeFileSync(process.argv[process.argv.indexOf('--out')+1],JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
