// 不需網路。完整走過所有情境分支，檢查每個答覆都有對應反應。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const ctx = { window:{} };
vm.runInNewContext(fs.readFileSync(new URL('../js/counter-scenes.js',import.meta.url),'utf8'),ctx);
const C = ctx.window.CounterTalk;
const ids = 'konbini eat ramen station hotel airport cafe drug shop izakaya sight market rental emer'.split(' ');
assert.deepEqual(Array.from(C.list, s => s.id).sort(), ids.sort());
let paths=0;
function line(l){
  assert.match(l.jp,/[ぁ-んァ-ヶ]/); assert.match(l.zh,/[一-龥]/);
  assert.match(l.kana,/^[ぁ-んァ-ヶー、。！？ ]+$/,l.jp+' '+l.kana);
  assert.doesNotMatch(l.jp+l.zh,/undefined|NaN|[<>|]/);
}
function walk(id,answers=[]){
  const step=C.at(id,answers);
  assert.ok(step.title && step.task && step.who);
  line(step);
  if (answers.length===3) {assert.equal(step.done,true);assert.equal(step.choices.length,0);paths++;return}
  assert.equal(step.done,false);
  assert.equal(step.choices.length,2);
  const replies=step.choices.map((answer,i)=>{
    line(answer); const next=answers.concat(i); walk(id,next); return C.at(id,next).jp;
  });
  assert.notEqual(replies[0],replies[1],id+' 店員要回應選擇 '+answers);
  assert.notEqual(step.choices[0].zh,step.choices[1].zh);
}
for(const id of ids) walk(id);
assert.equal(paths,112);
assert.equal(C.at('constructor',[]),null);
assert.equal(C.at('unavailable',[]),null);
for(const bad of [null,{},'0',[0,'0'],[-1],[2],[0,1,0,1]])assert.equal(C.at('cafe',bad),null);
for(const a of [0,1]){
  for(const b of [0,1]){
    const total=b?520:523;
    assert.match(C.at('konbini',[a,b]).zh,new RegExp(total+''));
    assert.match(C.at('konbini',[a,b,0]).zh,new RegExp(1000-total+''));
    assert.doesNotMatch(C.at('konbini',[a,b,1]).zh,/找您|找零/);
  }
}
console.log(`PASS 14 場景，${paths} 條完整路徑，對應追問、金額和存檔檢核`);
