// 離線檢查：node tools/test-offline.mjs
// 1. offline-manifest.json 是最新（改了 js／css／data 要重跑 build-offline-manifest）
// 2. sw.js 外殼 FILES、手冊預快取 TRAVEL 都在「旅遊必備包」清單內；TRAVEL 和 phrasebook.js 的 OFFLINE_BASE 一致
// 3. index.html 每個延遲載入的 js／css 都在清單內（否則下載了也不能離線開那個功能）
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from './build-offline-manifest.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const errs = [];
const m = build();
if (rd('offline-manifest.json') !== JSON.stringify(m)) errs.push('offline-manifest.json 過期：請跑 node tools/build-offline-manifest.mjs');
const app = new Set(m.packs.app.map(x => x[0]));
const arr = (src, name) => { const x = src.match(new RegExp('const ' + name + ' = \\[([\\s\\S]*?)\\];')); return x ? [...x[1].matchAll(/'([^']+)'/g)].map(y => y[1].replace(/^\.\//, '') || './') : null; };
const sw = rd('sw.js'), FILES = arr(sw, 'FILES'), TRAVEL = arr(sw, 'TRAVEL'), FIRST = arr(sw, 'FIRST'), BASE = arr(rd('js/phrasebook.js'), 'OFFLINE_BASE');
if (!FILES || !TRAVEL || !FIRST || !BASE) errs.push('找不到 sw.js FILES／TRAVEL／FIRST 或 phrasebook.js OFFLINE_BASE');
else {
  const warm = new Set([...FILES, ...TRAVEL, ...FIRST]);
  const classroom = ['data/course-practice.js','js/lesson-notes.js','js/lessons.js','js/lesson-room.js','js/lesson-match.js',
    'js/path.js','js/word-cards.js','js/study-worker.js','js/kana-lesson.js','data/mind/grammar.js','data/mind/grammar-ex.js',
    'js/grammar-course.js','data/grammar-course.js','data/scenes-1.js','data/scenes-2.js','data/scene-ext.js',
    'js/biz.js','data/reading/biz.js',...[1,2,3,4].map(i=>'data/biz/units-'+i+'.js'),
    ...[1,2,3,4,5].map(i=>'data/mind/lex-n'+i+'.js'),...arr(rd('js/home.js'),'ACT_JS')];
  const puzzle=['js/chain.js','js/crossword.js','js/crossword-play.js','css/crossword.css','js/games.js','css/games.css','data/drills.js','data/phrasebook-data.js','js/chain-play.js','css/play.css'];
  const news=['data/news-practice.js','js/daily-news.js','js/news-lesson.js','js/reader.js','js/link-import.js','css/reader.css','data/reading/daily.js','data/reading/dict-fill.js','data/reading/dict-news.js','js/grammar-ui.js','css/grammar-sys.css','data/loan.js','data/mind/conj.js'];
  const required=news.filter(f=>!FILES.includes(f));
  if(required.length)errs.push('每日新聞與詞庫未完整預存：'+required.join('、'));
  const missing=puzzle.filter(f=>!FILES.includes(f));
  if(missing.length)errs.push('填字或遊戲入口下載中斷時會留下不完整的更新：'+missing.join('、'));
  const incomplete=classroom.filter(f=>!FILES.includes(f));
  if(incomplete.length)errs.push('課程必要檔未納入同一次安裝：'+incomplete.join('、'));
  for (const f of ['js/path.js', 'js/lessons.js', 'js/lesson-match.js', 'js/lesson-room.js', 'js/word-cards.js', 'js/study-worker.js', 'js/counter-words.js', 'js/world.js', 'js/world-quest.js', 'js/challenge.js', 'js/kana-lesson.js', 'css/activity.css', ...arr(rd('js/home.js'), 'ACT_JS')]) {
    if (!warm.has(f)) errs.push('第一課需要預存：' + f);
  }
  FILES.concat(TRAVEL, FIRST).forEach(f => { if (f !== 'offline-manifest.json' && !app.has(f)) errs.push('sw.js 預快取不在清單：' + f); });
  const b = BASE.filter(f => f !== 'index.html').sort().join(), t = TRAVEL.slice().sort().join();
  if (b !== t) errs.push('sw.js TRAVEL 與 phrasebook.js OFFLINE_BASE 不一致');
}
const idx = rd('index.html'), lazy = new Set();
for (const s of idx.matchAll(/'((?:js|css|data)\/[^']+\.(?:js|css))'/g)) lazy.add(s[1]);
for (const s of idx.matchAll(/(?:src|href)="((?:js|css)\/[^"]+)"/g)) {
  lazy.add(s[1]);
  if (!FILES?.includes(s[1])) errs.push('首次載入使用的外殼必須預存：' + s[1]);
}
lazy.forEach(f => { if (!app.has(f)) errs.push('index.html 用到但不在清單：' + f); });
if (lazy.size < 30) errs.push('index.html 只解析到 ' + lazy.size + ' 個檔案（解析規則壞了？）');
// 同版本預覽更新也可能中斷。既有快取必須存在，新版半成品才要移除。
for (const existing of [true,false]) {
  const version=sw.match(/const VERSION = '([^']+)'/)[1];
  const keys=new Set(existing?[version]:[]);
  let install,task;
  const failure=new Error('測試中斷安裝');
  const caches={
    keys:async()=>[...keys],
    open:async key=>{keys.add(key);return {addAll:async()=>{throw failure;}};},
    delete:async key=>keys.delete(key)
  };
  const self={registration:{scope:'https://example.invalid/study/'},addEventListener:(type,cb)=>{if(type==='install')install=cb;}};
  vm.runInNewContext(sw,{self,caches,URL});
  install({waitUntil:p=>{task=p;}});
  try{await task;errs.push('外殼下載中斷，卻顯示安裝成功');}catch(e){if(e!==failure)throw e;}
  if(keys.has(version)!==existing)errs.push(existing?'更新中斷時誤刪同版本離線教材':'更新中斷時留下無法使用的半成品');
}
if (errs.length) { errs.forEach(e => console.log('✗ ' + e)); process.exit(1); }
console.log(`✓ test-offline：清單最新；sw 預快取 ${new Set([...FILES,...TRAVEL,...FIRST]).size} 檔、index.html ${lazy.size} 檔都在旅遊必備包`);
