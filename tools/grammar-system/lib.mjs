// 共用載入：把主站的 data/mind 與本套件載進 Node（用 window 假物件，與瀏覽器載入方式一致）
// 主站位置：環境變數 JPAPP，或預設與本資料夾同層的 Japanese-Adventure。
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
// 已併入主站（V3.37.0）：套件的 data／js／css 都在主站根目錄
export const PKG = path.resolve(here, '..', '..');
export const APP = path.resolve(process.env.JPAPP || PKG);
const require = createRequire(import.meta.url);

export function loadAll() {
  if (!fs.existsSync(path.join(APP, 'data', 'mind', 'grammar.js'))) {
    console.error('找不到主站文法資料：' + path.join(APP, 'data', 'mind', 'grammar.js') + '\n請設定環境變數 JPAPP 指向主站資料夾。');
    process.exit(2);
  }
  globalThis.window = globalThis;   // 主站檔案用 window.MIND／window.QUIZ_BANK
  const load = p => { const f = path.join(APP, p); if (fs.existsSync(f)) require(f); };
  load('data/mind/grammar.js'); load('data/mind/grammar-ex.js'); load('data/quiz-bank.js');
  const { RULES } = require(path.join(PKG, 'data', 'grammar-match.js'));
  const LOOK = require(path.join(PKG, 'data', 'grammar-lookup.js')).LOOKUP;
  const { create } = require(path.join(PKG, 'js', 'grammar-sys.js'));
  const corpus = loadCorpus();
  const sys = create({ mind: window.MIND, rules: RULES, lookup: LOOK, corpus });
  return { MIND: window.MIND, QUIZ: window.QUIZ_BANK || [], RULES, LOOK, sys, create, corpus };
}

// 語料庫：主站短文（daily.js 段落）與手冊／場景句，只取「日文＋中文」成對的句子；只在記憶體使用，不寫入任何檔案
export function loadCorpus() {
  const rd = p => { const f = path.join(APP, p); return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : ''; };
  const out = [], seen = new Set();
  const add = (jp, zh) => { jp = String(jp || '').trim(); zh = String(zh || '').trim(); if (jp.length >= 4 && zh && /[ぁ-ん]/.test(jp) && !seen.has(jp)) { seen.add(jp); out.push([jp, zh]); } };
  for (const m of rd('data/reading/daily.js').matchAll(/\['([^'\n]+)',\s*'([^'\n]+)'\]/g)) { const zhs = m[2]; m[1].replace(/ /g, '').split(/(?<=[。！？])/).forEach(s => add(s, zhs)); }   // 段落整段中文配每句，只當「找得到例句」用
  for (const f of ['data/phrasebook-data.js', 'data/scenes-1.js', 'data/scenes-2.js']) for (const m of rd(f).matchAll(/jp:\s*'([^'\n]+)'[^}\n]*?zh:\s*'([^'\n]+)'/g)) add(m[1], m[2]);
  const ex = require(path.join(PKG, 'data', 'grammar-extra.js'));   // 本套件補充句（草稿）
  ex.grammar.concat(ex.vocab).forEach(p => add(p[0], p[1]));
  return out;
}
export const LV3 = ['N5', 'N4', 'N3'];
