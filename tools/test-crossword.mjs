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
run('js/crossword.js');
const X=ctx.KanaCrossword;
assert.ok(X);
let seed=28;
const rand=()=>((seed=seed*16807%2147483647)/2147483647);
let boards=0,items=0;
function check(bank,r){
  assert.ok(X.valid(bank,r),'有效存檔');
  assert.equal(r.entries.length,bank.goal,bank.lv);
  assert.equal(new Set(r.entries.map(e=>bank.by.get(e.key).zh)).size,bank.goal);
  const side=bank.size, grid=new Map(), expected=[],starts=new Set();
  for (const [i,e] of r.entries.entries()) {
    const {key,down,x,y}=e, w=bank.by.get(key);
    assert.ok(w && w.id===Learn.vid(w.jp,w.kana) && C.norm(w.kana)===key);
    assert.ok(C.forLevel(bank.lv).includes(w.lv));
    assert.ok(!starts.has(y*side+x),'每個起點的號碼要能各自顯示');
    starts.add(y*side+x);
    let joins=0;
    for(let j=0;j<key.length;j++){
      const a=x+(down?0:j),b=y+(down?j:0),n=b*side+a;
      assert.ok(a>=0 && a<side && b>=0 && b<side);
      const cell=grid.get(n);
      if(cell){assert.equal(cell.char,key[j]);assert.notEqual(down,cell.down);joins++;cell.ids.push(i);}
      else grid.set(n,{char:key[j],down,ids:[i]});
    }
    if(i)assert.ok(joins>0,'所有單字相連');
    expected.push(key);items++;
  }
  for(let i=0;i<bank.goal;i++)assert.ok([...grid.values()].some(c=>c.ids.length===1&&c.ids[0]===i),'每一詞都需要親自填字');
  const actual=[];
  for(const step of [1,side]){
    for(const n of grid.keys()){
      if((step===1 && n%side===0)||!grid.has(n-step)){
        let s='';
        for(let j=n;grid.has(j)&&(step>1||j===n||j%side!==0);j+=step)s+=grid.get(j).char;
        if(s.length>=2) actual.push(s);
      }
    }
  }
  assert.deepEqual(actual.sort(),expected.sort(),'橫直讀到的所有單字都對應題目');
}
for(const lv of ['zero','n5','n4','n3','n2','n1']){
  const bank=X.build(lv,MIND.lex,Learn,0);
  assert.ok(bank.by.size>=120);
  assert.ok([...bank.by.keys()].some(k=>k.endsWith('ん')),'填字可用「ん」結尾的字');
  assert.equal(C.build(lv,MIND.lex,Learn,0).lv,lv);
  assert.ok(bank.size<=6);
  assert.equal(bank.goal,({zero:3,n5:4,n4:5,n3:5,n2:6,n1:6})[lv]);
  const leads=new Set();
  let recent=[],levelHits=0;
  for(let k=0;k<100;k++){
    const r=X.begin(bank,{},recent,rand);
    check(bank,r);boards++;
    const first=r.entries[0].key;
    leads.add(first);assert.ok(!recent.includes(first));
    if(bank.by.get(first).lv===bank.target)levelHits++;
    for(const e of r.entries)assert.ok(X.cells(bank,e).every(n=>r.letters[n]===''));
    recent=r.entries.map(e=>e.key);
  }
  assert.ok(leads.size>=20,'題目要有變化');
  assert.ok(levelHits>=95,'優先目前級數 '+lv);
  console.log(lv,bank.by.size,bank.goal,leads.size,levelHits);
}
const bank=X.build('zero',MIND.lex,Learn,0);
const cat=bank.by.get('ねこ');
assert.equal(cat.zh,'貓');
const r=X.begin(bank,{[cat.id]:{reps:1,g:0}},[],rand);
assert.ok(r.entries.some(e=>e.key===cat.key),'優先練錯字');
for(let i=0;i<80;i++)assert.equal(X.begin(bank,{[cat.id]:{card:{at:1}}},[],rand).entries[0].key,cat.key,'練自己的字卡');
assert.ok(X.valid(bank,JSON.parse(JSON.stringify(r))));
for(const bad of [null,{},[],{lv:'n2'},{entries:[null]},{letters:['漢']},{at:90},{grades:[2]},{cursor:-1},{solved:[true]},{script:'bad'}]){
  assert.equal(X.valid(bank,bad&&Object.keys(bad).length?{...r,...bad}:bad),false);
}
for(const change of [
 a=>a.entries[1].x=100,a=>a.entries[1]=a.entries[0],a=>a.entries[1].key='漢',
 a=>a.solved[0]=true,a=>a.letters[a.cursor]='A',a=>a.letters[a.cursor]='ああ',a=>a.grades[0]=2
]){
 const bad=structuredClone(r);change(bad);assert.equal(X.valid(bank,bad),false);
}
assert.equal(X.begin(X.build('zero',{},Learn,0),{},[],rand),null);
console.log('填字檢查通過',boards,'局',items,'個單字');
