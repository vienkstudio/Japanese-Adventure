// 每日新聞。使用自編句子和受控時鐘，不連到外站，也不碰使用者的資料。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const src=fs.readFileSync(new URL('../js/daily-news.js',import.meta.url),'utf8');
let now=Date.parse('2026-04-18T08:00:00+09:00');
const date=(d=now)=>new Date(Number(d)+9*3600e3).toISOString().slice(0,10);
const link='https://ja.wikipedia.org/wiki/Portal%3A%E6%9C%80%E8%BF%91%E3%81%AE%E5%87%BA%E6%9D%A5%E4%BA%8B';
const story=(src,title,day=date())=>({src,title,day,t:Date.parse(day+'T12:00:00+09:00'),link,key:link+'#'+day+'-'+title.slice(0,40),rel:[]});
const stories=()=>[
  story('事件','男性が逮捕された。'),
  story('交通','東京の駅で、新しい電車が公開された。駅前では記念のイベントも開かれた。'),
  story('交通','東京の駅で、新しい電車が公開された。駅前では記念のイベントも開かれた。'),
  story('交通','新しい駅が開業した。'),
  story('スポーツ・野球','日本のチームが初優勝した。','2026-04-17'),
  story('科学','宇宙での実験に成功した。','2026-04-16'),
  story('文化','市民ホールで映画祭が開かれた。','2026-04-09')
];
function context(data=new Map(),fetcher=async()=>stories()){
 const calls=[];
 const c={URL,console,Date:class extends Date {static now(){return now}},
   localStorage:{getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v)},
   App:{today:date},navigator:{onLine:true},
   LinkImport:{newsList(...args){calls.push(args);return fetcher(...args)}}};
 c.window=c;vm.runInNewContext(src,c);
 return {...c,api:c.DailyNews,calls};
}
const store=new Map();
const {api,calls}=context(store);
const first=await Promise.all([api.load(),api.load(),api.load()]);
assert.equal(calls.length,1,'首頁和閱讀共用一個請求');
assert.deepEqual(calls[0].slice(0,2),['wp',7]);
assert.equal(first[0].items.length,6,'重複新聞只保留一次');
const top=api.pick(first[0].items);
assert.equal(top.length,3);
assert.equal(new Set(top.map(n=>n.src)).size,3);
assert.equal(top[0].src,'交通','優先適合初學者的生活新聞');
assert.ok(top.every(x=>x.day>='2026-04-16'));
assert.equal(api.focus(top[0].title),'東京の駅で、新しい電車が公開された。');
assert.equal(api.focus('市は「駅は休みです。明日は開きます」と発表した。補足です。'),'市は「駅は休みです。明日は開きます」と発表した。');
assert.equal(api.label('スポーツ・野球'),'運動');
assert.equal(api.label('経済・IT'),'經濟');
assert.equal(api.label('新分類'),'新分類');
const family=[story('事件','事件の容疑者が逮捕された。'),story('スポーツ','チームが初優勝。'),story('スポーツ','選手が活躍した。'),story('交通','新しい駅が開業。')];
assert.ok(api.pick(family).every(r=>r.src!=='事件'),'題材充足時，導讀不因類別去重而選到重大刑案');
assert.equal(family.length,4,'原報導清單不受挑選影響');
const variety=api.pick([story('政治','大臣が辞表を提出。'),story('スポーツ・スケート','Ａチームが初優勝。'),story('スポーツ・スケート','Ｂチームが初優勝。'),story('事故・交通','脱線事故の影響で運休した路線が全線で運行再開。')]);
assert.equal(new Set(variety.map(x=>api.label(x.src))).size,3,'交通恢復資訊可讀，避免連續選到相同的比賽結果');
const oneTopic=api.pick([story('スポーツ・スケート','Ａチームが初優勝。'),story('スポーツ・スケート','Ｂチームが初優勝。'),story('スポーツ・サッカー','試合が始まった。'),story('スポーツ・水泳','チームが世界記録を更新。')]);
assert.equal(new Set(oneTopic.map(x=>x.src)).size,3,'同主題優先不同小項');
assert.ok(api.peek().items[0]);
const cold=context(store);
await cold.api.load();assert.equal(cold.calls.length,0,'同日重開讀快取');
await cold.api.load(true);assert.equal(cold.calls.length,1,'手動更新必須重新讀取');
now+=864e5;
const next=context(store);
const day2=await next.api.load();assert.equal(next.calls.length,1);
assert.equal(day2.items[0].day,date());
const interrupted=context(store,async()=>{throw Error('network')});
const old=await interrupted.api.load(true);
assert.equal(old.stale,true);assert.equal(old.items[0].day,date(),'暫時斷線不丟資料');
const empty=context(store,async()=>[]);
assert.equal((await empty.api.load(true)).stale,true);
const newer=context(store,async()=>[story('文化','図書館がオープンした。','2026-04-01')]);
assert.equal((await newer.api.load(true)).items[0].day,date(),'異常舊的回應不可覆蓋既有快取');
const offline=context(store);offline.navigator.onLine=false;
assert.equal((await offline.api.load()).stale,true);
assert.equal(offline.calls.length,0);
assert.ok(!JSON.stringify([...store.values()]).includes('App.state'));
const badSource=context(new Map(),async()=>[
  story('予告','明日は晴れる見込み。','2027-01-01'),
  story('天気','強い雨が降った。','2026-02-31'),
  {...story('別站','新しい学校ができた。'),link:'https://invalid.example.org/'},
  {...story('交通','公園に花が咲いた。'),rel:[{href:'javascript:alert(1)',t:'リンク'}]},
  {title:'空の日付'},null
]);
const clean=await badSource.api.load();
assert.equal(clean.items.length,1);assert.equal(clean.items[0].rel.length,0);
const badStore=new Map([...store.keys()].map(k=>[k,'{']));
assert.equal(context(badStore).api.peek(),null);
const locked=context();locked.localStorage.getItem=locked.localStorage.setItem=()=>{throw Error('blocked')};
assert.equal((await locked.api.load()).items.length,6,'停用儲存空間時線上仍能用');
const noData=context(new Map(),async()=>{throw Error('blocked')});
assert.equal((await noData.api.load()).items.length,0,'沒有來源時不可虛構新聞');
const noNet=context();noNet.navigator.onLine=false;
assert.equal((await noNet.api.load()).items.length,0);
assert.equal(noNet.calls.length,0);
// 離線已安裝時，詳情可以讀取已下載詞典。沒下載的部分不發出網路請求。
const shard=fs.readFileSync(new URL('../js/dict-catalog.js',import.meta.url),'utf8');
let onlineHits=0;
const sample=(rows)=>({ok:true,json:async()=>rows});
const ctx={setTimeout,clearTimeout,AbortController,navigator:{onLine:false,serviceWorker:{controller:{}}},
 caches:{match:async key=>key.includes('words-')?sample([['辞表','じひょう','辭呈','n',null,null,'v:辞表']]):key.endsWith('index-'+ctx.DictCatalog.bucket('辞')+'.json')?sample([['辞表',1,0,0]]):undefined},
 fetch:async()=>{onlineHits++;return sample([])}};
ctx.window=ctx;vm.runInNewContext(shard,ctx);
assert.equal((await ctx.DictCatalog.search('辞表',2,false))[0]?.zh,'辭呈');
await ctx.DictCatalog.forText('試験',[{i:0,s:'試験'}]);
assert.equal(onlineHits,0);
ctx.navigator.onLine=true;
await ctx.DictCatalog.search('試験',2,false);assert.ok(onlineHits>0,'離線時沒下載的詞典可以回線後再取');
console.log('✓ 每日新聞選題、來源驗證、句界、同日快取、跨日更新、重試和離線保留');
