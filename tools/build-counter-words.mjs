// 對話詞組由既有台詞、字典與詞形修正產生。點擊第一句時不必等待整本字典。
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const load=file=>vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),ctx,{filename:file});
const ctx=vm.createContext({App:{loadScript:async file=>load(file)},console});
ctx.window=ctx;
for(const f of ['js/jp-text.js','js/word-cards.js','js/counter-scenes.js'])load(f);
await ctx.JPText.ready(false);
const lines=new Map();
const hira=t=>String(t).replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96)).replace(/[^ぁ-んー]/g,'');
for (const {id} of ctx.CounterTalk.list){
  const walk=answers=>{
    const turn=ctx.CounterTalk.at(id,answers);
    lines.set(turn.jp,turn.kana);
    turn.choices.forEach((c,i)=>{lines.set(c.jp,c.kana);walk([...answers,i]);});
  };
  walk([]);
}
const table=new Map(),encoded=[],bad=new Set();
const drift=[];
for(const [line,kana] of lines){
  const tokens=ctx.WordCards.parts(line,ctx.JPText.tokenize(line),true);
  if(hira(kana)!==hira(tokens.map(t=>t.voice||t.s).join('')))drift.push(line);
  if(tokens.map(x=>x.s).join('')!==line||tokens.every(x=>x.plain))throw Error('漏詞 '+line);
  encoded.push(tokens.map(t=>{
    if(!t.plain&&(!t.jp||!t.kana||!t.zh))bad.add(t.s);
    const key=JSON.stringify(t);
    if(!table.has(key))table.set(key,table.size);
    return table.get(key);
  }));
}
if(drift.length)throw Error('分詞後對不上原讀音 '+drift.length+' 句 '+drift.join('、'));
if(bad.size)throw Error('缺詞 '+[...bad].join('、'));
const js=`// 由 tools/build-counter-words.mjs 產生。修正台詞或詞義後請重新產生。
(function(){
  const words=[
    ${Array.from(table.keys()).join(',\n    ')}
  ], rows=${JSON.stringify(encoded)};
  window.CounterTerms=new Map(rows.map(ids=>{
    const tokens=ids.map(i=>words[i]);
    return [tokens.map(t=>t.s).join(''),tokens];
  }));
})();
`;
const output=path.join(root,'js/counter-words.js');
if(process.argv.includes('--check')){
  if(fs.readFileSync(output,'utf8').replace(/\r\n/g,'\n')!==js)throw Error('重新執行 node tools/build-counter-words.mjs');
}else fs.writeFileSync(output,js);
console.log(lines.size+' 句，'+table.size+' 組詞形，檢查通過。');
