// 離線檢查：node tools/test-offline.mjs
// 1. offline-manifest.json 是最新（改了 js／css／data 要重跑 build-offline-manifest）
// 2. sw.js 外殼 FILES、手冊預快取 TRAVEL 都在「旅遊必備包」清單內；TRAVEL 和 phrasebook.js 的 OFFLINE_BASE 一致
// 3. index.html 每個延遲載入的 js／css 都在清單內（否則下載了也不能離線開那個功能）
import fs from 'node:fs';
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
  for (const f of ['js/path.js', 'js/kana-lesson.js', 'css/activity.css', ...arr(rd('js/home.js'), 'ACT_JS')]) {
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
if (errs.length) { errs.forEach(e => console.log('✗ ' + e)); process.exit(1); }
console.log(`✓ test-offline：清單最新；sw 預快取 ${FILES.length + TRAVEL.length + FIRST.length} 檔、index.html ${lazy.size} 檔都在旅遊必備包`);
