// 接龍規則及每一級真實詞庫。node tools/test-chain.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
const ctx = vm.createContext({ console, App:{ state:{learn:{}}, save(){}, onChange(){} }, document:{addEventListener(){}}, setTimeout(){} });
ctx.window=ctx;
const run = file => vm.runInContext(fs.readFileSync(fileURLToPath(new URL('../'+file,import.meta.url)),'utf8'),ctx,{filename:file});
run('js/chain.js');
for (const lv of ['n5','n4','n3','n2','n1']) run('data/mind/lex-'+lv+'.js');
run('js/learn.js');
const { KanaChain:C, Learn, MIND }=ctx;
assert.equal(C.norm('　ｶﾞｯｺｳ  '),'がっこう');
assert.equal(C.norm('ハ\u309aン'),'ぱん');
assert.equal(C.norm('り んご'),'りんご');
assert.equal(C.kata('きゃく'),'キャク');
assert.equal(C.tail('コーヒー'),'ひ');
assert.equal(C.tail('でんしゃ'),'や');
assert.equal(C.tail('きって'),'て');
assert.equal(C.tail('パン'),'ん');
let seed=27; const random=()=>((seed=seed*16807%2147483647)/2147483647);
let turns=0,words=0;
for(const lv of ['zero','n5','n4','n3','n2','n1']){
 const bank=C.build(lv,MIND.lex,Learn,0);
 assert.ok(bank.by.size>120,'詞量 '+lv);
 assert.equal(bank.by.get('ねこ').zh,'貓');
 const n=lv==='zero'?5:+lv.slice(-1);
 for(const [key,w] of bank.by){
   assert.ok(+w.lv.slice(-1)>=n,'不出比目前程度更難的新字');
   assert.ok(!/ん$/.test(C.tail(key)));assert.ok(w.zh&&w.id.startsWith('v:'));
   assert.equal(C.norm(w.kana),key);assert.equal(C.norm(C.kata(key)),key);
   assert.equal(bank.by.get(key).id,Learn.vid(w.jp,w.kana));
   words++;
 }
 let first,atLevel=0;
 for(let game=0;game<12;game++){
   const records={};
   const r=C.begin(bank,records,game,random);
   assert.equal(r.lv,lv);assert.ok(r.goal>=3 && r.goal<=7);
   const used=new Set([r.seed]);if(!first)first=r;
   for(let i=0;i<r.goal;i++){
     const k=C.tail(r.played.at(-1)||r.seed);
     const options=C.options(bank,r,records,random);
     assert.ok(options.length>=2 && options.length<=4,lv+' '+k+' 要有數個中文選項');
     assert.equal(new Set(options.map(w=>w.zh)).size,options.length);
     for(const o of options){
       assert.equal(o.key[0],k);assert.ok(!used.has(o.key));
       if(o.lv==='N'+n)atLevel++;
     }
     const w=options[Math.floor(random()*options.length)];r.played.push(w.key);used.add(w.key);turns++;
   }
   assert.equal(new Set(r.played).size,r.goal);
 }
 assert.ok(atLevel>=10,'較高程度也要練到本級新字 '+lv);
 const a=C.options(bank,first,{},random);
 assert.equal(a.length,0,'完成的局不能再出題');
 if(lv==='zero'){
   const r=C.begin(bank,{},0,random);assert.equal(r.seed,'ねこ');assert.equal(r.goal,3);
   const b=C.options(bank,r,{},random);const weak=b.at(-1);
   const learned={[weak.id]:{reps:4,g:0,lapses:2,due:Date.now()-1}};
   assert.equal(C.options(bank,r,learned,random)[0].id,weak.id,'優先給錯過的詞');
   assert.ok(C.valid(bank,r));
   assert.ok(!C.valid(bank,{...r,played:['ねこ','ねこ']}));
   assert.ok(!C.valid(bank,{...r,seed:'__proto__'}));
 }
}
console.log('✓ 接龍 6 種程度，'+words+' 筆字詞、'+turns+' 回合，假名、級別、複習優先、不重複、不中斷');
