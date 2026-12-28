// 內容資料庫・第 1 階段：把現有 data/*.js（與 tools/src、tools/annot/out、tools/loan-src 原始檔）匯入 SQLite。
// 用法：node tools/db-import.mjs [--db db/japanese.sqlite]
//   會刪掉並重建資料庫（可重跑）。只讀現有檔案，不改任何 data/*.js。
//   第 5 階段起資料庫是唯一來源：還有修改沒套用到 data/ 時拒絕重建（--force 略過）；修改紀錄 change_log 會保留。
//   --strict：筆數要和盤點報告 §2 完全相同（第 1 階段的基準）
//   1) raw_records：每個資料檔的全文＋每一筆資料（依全域變數路徑）逐字保存，並驗證可 100% 重建全域變數。
//   2) 正規化：詞彙、義項、分級參考、漢字、外來語、活用、文法、例句、慣用語、會話、題目、學習內容。
//   3) 最後印出與盤點報告 §2 的筆數對照；有不符就以結束碼 1 結束。
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { DatabaseSync } from 'node:sqlite';
import { makeDerive, diff } from './db-lib.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argDb = process.argv.indexOf('--db');
const DB_PATH = path.resolve(ROOT, argDb > 0 ? process.argv[argDb + 1] : 'db/japanese.sqlite');
const NOW = new Date().toISOString();
const rel = f => path.relative(ROOT, f).split(path.sep).join('/');

/* ───────────── 授權與來源 ───────────── */
const LICENSES = [
  ['CC-BY-SA-4.0', 'Creative Commons 姓名標示－相同方式分享 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/', 1, 1, 1],
  ['EDRDG', 'EDRDG 授權（JMdict／KANJIDIC2，CC BY-SA 4.0）', 'https://www.edrdg.org/edrdg/licence.html', 1, 1, 1],
  ['CC-BY', 'Creative Commons 姓名標示', 'https://creativecommons.org/licenses/by/4.0/', 1, 0, 1],
  ['MIT', 'MIT License', 'https://opensource.org/license/mit', 1, 0, 1],
  ['Apache-2.0', 'Apache License 2.0', 'https://www.apache.org/licenses/LICENSE-2.0', 1, 0, 1],
  ['PD', '公有領域', null, 1, 0, 0],
  ['EXCEPTION', '非開放授權（使用者指定例外，不得匯出內容）', null, 0, 0, 1],
];
// [code, name, url, license, attribution, status, note]
const SOURCES = [
  ['self', '本站自編（AI 協助）', null, 'CC-BY-SA-4.0', '日語冒險 本站自編（CC BY-SA 4.0）', '待審核', '資料來源.md 自承未逐筆人工校對'],
  ['self-news-dict', '本站新聞／歌詞補充字典（dict-news）', null, 'CC-BY-SA-4.0', '日語冒險 本站自編', '待審核', null],
  ['open-anki-jlpt', 'open-anki-jlpt-decks', 'https://github.com/jamsinclair/open-anki-jlpt-decks', 'MIT', 'open-anki-jlpt-decks（MIT）', '已確認', 'tools/src/LICENSE.txt'],
  ['tanos', 'tanos.co.uk JLPT 清單（open-anki-jlpt 上游）', 'http://www.tanos.co.uk/jlpt/', 'CC-BY', 'Jonathan Waller, tanos.co.uk（CC BY）', '待審核', '未保存原始出處頁與版本'],
  ['jmdict', 'JMdict', 'https://www.edrdg.org/jmdict/j_jmdict.html', 'EDRDG', 'JMdict © Electronic Dictionary Research and Development Group', '已確認', null],
  ['kanjidic2', 'KANJIDIC2', 'https://www.edrdg.org/wiki/index.php/KANJIDIC_Project', 'EDRDG', 'KANJIDIC2 © Electronic Dictionary Research and Development Group', '已確認', null],
  ['tomoshi', 'Tomoshi dict data（中文）', 'https://github.com/tomoshi-app/tomoshi-dict-data', 'CC-BY-SA-4.0', 'Tomoshi dict data © Y1Z', '待審核', '專案內未保存 LICENSE 副本'],
  ['zhtw-mcp', 'zhtw-mcp ruleset（兩岸用語校正）', null, 'MIT', null, '已確認', '只用於校正，不產出內容'],
  ['opencc', 'OpenCC TWPhrases', 'https://github.com/BYVoid/OpenCC', 'Apache-2.0', null, '已確認', '只用於校正，不產出內容'],
  ['youtube', 'YouTube 嵌入＋oEmbed', 'https://www.youtube.com/', 'EXCEPTION', null, '已確認', '使用者指定例外；執行時取得，不入庫'],
  ['lrclib', 'LRCLIB 歌詞查詢', 'https://lrclib.net/', 'EXCEPTION', null, '待審核', '與 CONTRACT「唯一例外＝YouTube」矛盾，待統一'],
  ['cards', '本站字卡分級（cards.js）', null, 'CC-BY-SA-4.0', null, '待審核', '參考分級，僅存於 vocabulary_level_refs'],
];

/* ───────────── 要匯入的檔案（載入順序同前端） ───────────── */
const dataFiles = [
  ['data/mind/taxonomy.js', 'self'], ['data/mind/conj.js', 'self'], ['data/mind/grammar.js', 'self'], ['data/mind/grammar-ex.js', 'self'], ['data/mind/scripts.js', 'self'],
  ...['n5', 'n4', 'n3', 'n2', 'n1'].map(l => ['data/mind/lex-' + l + '.js', 'open-anki-jlpt']),
  ['data/reading/dict-news.js', 'self-news-dict'], ['data/reading/dict-fill.js', 'jmdict'], ['data/reading/dict-big-1.js', 'jmdict'], ['data/reading/dict-big-2.js', 'jmdict'], ['data/reading/dict-big-3.js', 'jmdict'], ['data/reading/dict-big-4.js', 'jmdict'],
  ['data/reading/senses.js', 'jmdict'], ['data/reading/kanji.js', 'kanjidic2'],
  ['data/reading/daily.js', 'self'], ['data/reading/biz.js', 'self'],
  ['data/loan.js', 'self'], ['data/cards.js', 'self'],
  ['data/scenes-1.js', 'self'], ['data/scenes-2.js', 'self'], ['data/scene-ext.js', 'self'],
  ['data/menus.js', 'self'], ['data/menus-culture.js', 'self'], ['data/phrasebook-data.js', 'self'], ['data/drills.js', 'self'],
  ['data/travel.js', 'self'], ['data/travel-ext.js', 'self'], ['data/travel-stops.js', 'self'], ['data/travel-people.js', 'self'],
  ...[1, 2, 3, 4].map(n => ['data/biz/units-' + n + '.js', 'self']),
  ['data/world/index.js', 'self'],
  ...fs.readdirSync(path.join(ROOT, 'data/world')).filter(f => f.endsWith('.js') && f !== 'index.js').sort().map(f => ['data/world/' + f, 'self']),
  ['data/quiz-bank.js', 'self'], ['data/learn-alias.js', 'self'],
  ['data/vocab-families.js', 'jmdict'],   // V3.36.0 詞族與語言單位（tools/import-vocab-families.mjs 產生；每列另有 attribution）
  ...['grammar-match', 'grammar-lookup', 'grammar-expect', 'grammar-extra', 'grammar-core'].map(f => ['data/' + f + '.js', 'self']),   // V3.37.0 文法系統套件（grammar-system-pack-20261211；DB 表見 db/001-grammar-match.sql）
  ['data/grammar-course.js', 'self'], ['data/course-practice.js', 'self'], ['data/news-practice.js', 'self'], ['data/word-pairs.js', 'self'],
  ['data/travel-dict.js', 'jmdict'], ['data/reading/lyric-lex.js', 'jmdict'], // 保留原有檔頭，中文釋義與自編內容來源見 docs/資料來源.md
  ['data/videos.js', 'self'], ['data/video-words.js', 'self'], // 本站整理的片單及詞彙標註
  ['kana-data.js', 'self'],
];
const textFiles = [
  ...['n5', 'n4', 'n3', 'n2', 'n1'].map(l => ['tools/src/' + l + '.csv', 'open-anki-jlpt']), ['tools/src/LICENSE.txt', 'open-anki-jlpt'],
  ...fs.readdirSync(path.join(ROOT, 'tools/annot/out')).sort().map(f => ['tools/annot/out/' + f, 'self']),
  ...fs.readdirSync(path.join(ROOT, 'tools/loan-src')).sort().map(f => ['tools/loan-src/' + f, 'self']),
];
// 每個 data 檔都要列在上面（新增資料檔卻忘了匯入 → 直接失敗）
(function () {
  const all = []; const walk = d => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).forEach(e => e.isDirectory() ? walk(d + '/' + e.name) : e.name.endsWith('.js') && all.push(d + '/' + e.name));
  walk('data'); const listed = new Set(dataFiles.map(x => x[0])); const miss = all.filter(f => !listed.has(f));
  if (miss.length) { console.error('✗ 有資料檔沒列入匯入清單：' + miss.join('、')); process.exit(1); }
})();

/* ───────────── 載入（vm 沙盒） ───────────── */
const ENV = new Set(['window', 'self', 'globalThis', 'console', 'document', 'App', 'setTimeout', 'clearTimeout', 'CustomEvent', 'localStorage', 'speak']);
function sandbox() {
  const w = { console, setTimeout: () => 0, clearTimeout() { }, CustomEvent: class { }, localStorage: { getItem: () => null, setItem() { } } };
  w.window = w; w.self = w; w.globalThis = w;
  w.document = { addEventListener() { }, dispatchEvent() { }, createElement() { return {}; } };
  w.App = { state: {}, save() { }, onChange() { }, today: () => '2026-11-25', profile: () => ({ lv: 'n5', goals: ['travel'] }) };
  return vm.createContext(w);
}
const srcOf = f => { let s = fs.readFileSync(path.join(ROOT, f), 'utf8'); if (f === 'kana-data.js') s = s.replace(/\bconst\s+(\w+)\s*=/g, 'var $1 ='); return s; };
const run = (ctx, f) => vm.runInContext(srcOf(f), ctx, { filename: f });

/* ───────────── raw：展開成「一筆一筆」 ───────────── */
const ser = v => JSON.stringify(v, (k, x) => typeof x === 'function' ? { $fn: String(x) } : x === undefined ? null : x);
const isPrim = v => v === null || typeof v !== 'object';
// 物件走到第 3 層、陣列元素就停；長字串（含換行）逐行
function flatten(name, v, out) {
  const walk = (p, x) => {
    if (typeof x === 'string' && x.length > 1000 && x.includes('\n')) { x.split('\n').forEach((l, i) => out.set(JSON.stringify([...p, { l: i }]), JSON.stringify(l))); return; }
    if (Array.isArray(x)) {
      if (!x.length || x.every(isPrim)) { out.set(JSON.stringify(p), ser(x)); return; }
      x.forEach((e, i) => out.set(JSON.stringify([...p, i]), ser(e))); return;
    }
    if (x && typeof x === 'object' && p.length < 3 && Object.keys(x).length) { for (const k of Object.keys(x)) walk([...p, k], x[k]); return; }
    out.set(JSON.stringify(p), ser(x));
  };
  walk([name], v);
}
function rebuild(map) {
  const root = {}, lines = new Map();
  for (const [loc, json] of map) {
    const p = JSON.parse(loc), last = p[p.length - 1];
    if (last && typeof last === 'object') { const k = JSON.stringify(p.slice(0, -1)); (lines.get(k) || lines.set(k, []).get(k))[last.l] = JSON.parse(json); continue; }
    put(root, p, JSON.parse(json));
  }
  for (const [k, ls] of lines) put(root, JSON.parse(k), ls.join('\n'));
  return root;
  function put(o, p, val) { for (let i = 0; i < p.length - 1; i++) { if (o[p[i]] == null) o[p[i]] = typeof p[i + 1] === 'number' ? [] : {}; o = o[p[i]]; } o[p[p.length - 1]] = val; }
}

/* ───────────── 資料庫 ───────────── */
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
// 第 5 階段起資料庫是唯一來源：重建前先檢查有沒有還沒套用到 data/ 的修改（--force 才略過），並保留修改紀錄 change_log
// 舊資料庫不刪：改名成 .prev，重建後從它搬回 change_log 與延伸詞典（dict:catalog，約 26 萬詞，data/ 裡沒有原始資料）
//   --carry <檔>：改從指定的資料庫搬（例如備份）；--no-catalog：不搬延伸詞典（會印警告）
const argCarry = process.argv.indexOf('--carry');
const PREV = DB_PATH + '.prev';
let CARRY = argCarry > 0 ? path.resolve(ROOT, process.argv[argCarry + 1]) : null;
const KEEP = { meta: [] };
const oldInfo = file => {
  const old = new DatabaseSync(file, { readOnly: true });
  try {
    const mv = k => (old.prepare('SELECT value FROM meta WHERE key=?').get(k) || {}).value;
    const since = [mv('last_apply_at') || '', mv('imported_at') || ''].sort().pop();
    const pend = old.prepare("SELECT COUNT(*) c FROM change_log WHERE at > ? AND entity_type <> 'editorial_reviews'").get(since).c;
    const cat = old.prepare("SELECT COUNT(*) c FROM content_items ci JOIN learning_contents lc ON lc.id=ci.content_id WHERE lc.code='dict:catalog'").get().c;
    return { pend, cat, meta: old.prepare("SELECT key, value FROM meta WHERE key='last_apply_at'").all() };
  } finally { old.close(); }
};
if (fs.existsSync(DB_PATH)) {
  const info = oldInfo(DB_PATH);
  if (info.pend && !process.argv.includes('--force')) { console.error(`✗ 資料庫還有 ${info.pend} 筆修改沒有套用到 data/，重建會讓它們不見。先「套用到 data/」（node tools/db-export.mjs --out .），或加 --force。`); process.exit(1); }
  KEEP.meta = info.meta;
  // 舊檔連同日誌（-journal／-wal）一起改名，SQLite 開 .prev 時才能正確回復未完成的交易
  for (const ext of ['', '-wal', '-shm', '-journal']) { if (fs.existsSync(PREV + ext)) fs.unlinkSync(PREV + ext); if (fs.existsSync(DB_PATH + ext)) fs.renameSync(DB_PATH + ext, PREV + ext); }
  if (!CARRY) CARRY = PREV;
}
if (CARRY && !fs.existsSync(CARRY)) { console.error('✗ 找不到 --carry 指定的資料庫：' + CARRY); process.exit(1); }
const CARRY_CAT = CARRY ? oldInfo(CARRY).cat : 0;
if (!CARRY_CAT && !process.argv.includes('--no-catalog')) console.warn('⚠️ 沒有可搬的延伸詞典（dict:catalog）：重建後延伸詞典是空的；要從 Tomoshi 重新匯入請用 tools/import-dict-catalog.mjs');
const db = new DatabaseSync(DB_PATH);
db.exec(fs.readFileSync(path.join(ROOT, 'db/schema.sql'), 'utf8'));
const stmts = new Map();
const prep = sql => stmts.get(sql) || stmts.set(sql, db.prepare(sql)).get(sql);
const val = v => v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : (v !== null && typeof v === 'object') ? JSON.stringify(v) : v;
function ins(table, o, mode = '') {
  const k = Object.keys(o);
  const r = prep(`INSERT ${mode} INTO ${table}(${k.join(',')}) VALUES(${k.map(() => '?').join(',')})`).run(...k.map(x => val(o[x])));
  return r.changes ? Number(r.lastInsertRowid) : null;
}
const one = (sql, ...a) => prep(sql).get(...a);
const n = sql => one(sql).c;
db.exec('BEGIN');

const LIC = {}; LICENSES.forEach(([code, name, url, is_open, share_alike, attribution_required]) => LIC[code] = ins('licenses', { code, name, url, is_open, share_alike, attribution_required }));
const SRC = {}; SOURCES.forEach(([code, name, url, lic, attribution, status, note]) => SRC[code] = ins('sources', { code, name, url, license_id: LIC[lic], attribution, status, note, retrieved_at: NOW }));
const sha = s => crypto.createHash('sha256').update(s).digest('hex');

// raw：逐檔載入，新增或被改寫的路徑記到該檔的批次
const ctx = sandbox();
let prevJson = new Map(), prevFlat = new Map();
const rawIdOf = new Map(), ver = new Map();
const W = { removed: [], rawCount: 0 };
for (const [f, src] of dataFiles) {
  const text = fs.readFileSync(path.join(ROOT, f), 'utf8');
  const batch = ins('import_batches', { source_id: SRC[src], file: f, sha256: sha(text), imported_at: NOW, tool: 'tools/db-import.mjs' });
  ins('raw_records', { batch_id: batch, locator: '$source', raw: text });
  run(ctx, f);
  const flat = new Map(), json = new Map();
  for (const k of Object.keys(ctx)) {
    if (ENV.has(k)) continue;
    const j = ser(ctx[k]); json.set(k, j);
    if (prevJson.get(k) === j) { for (const [l, v] of prevFlat) if (JSON.parse(l)[0] === k) flat.set(l, v); continue; }
    flatten(k, ctx[k], flat);
  }
  for (const [loc, j] of flat) {
    if (prevFlat.get(loc) === j) continue;
    const v = (ver.get(loc) || 0) + 1; ver.set(loc, v);
    rawIdOf.set(loc, ins('raw_records', { batch_id: batch, locator: loc, version: v, raw: j })); W.rawCount++;
  }
  // 真正被刪掉的路徑（排除「空容器後來展開成子路徑」）
  for (const loc of prevFlat.keys()) if (!flat.has(loc)) { const pre = loc.slice(0, -1) + ','; if (![...flat.keys()].some(l => l.startsWith(pre))) W.removed.push(f + ' 移除 ' + loc); }
  prevJson = json; prevFlat = flat;
}
// 驗證：由 raw（各路徑最新版）重建 → 和載入結果逐字相同
const G = ctx, rawCheck = { globals: 0, bad: [] };
{
  const latest = new Map();
  for (const r of prep(`SELECT locator, raw FROM raw_records WHERE locator <> '$source' ORDER BY id`).all()) latest.set(r.locator, r.raw);
  const rb = rebuild(latest);
  for (const k of Object.keys(G)) { if (ENV.has(k)) continue; rawCheck.globals++; if (ser(rb[k]) !== ser(G[k])) rawCheck.bad.push(k); }
}
for (const [f, src] of textFiles) {
  const text = fs.readFileSync(path.join(ROOT, f), 'utf8');
  const batch = ins('import_batches', { source_id: SRC[src], file: f, sha256: sha(text), imported_at: NOW, tool: 'tools/db-import.mjs' });
  ins('raw_records', { batch_id: batch, locator: '$source', raw: text });
  text.split(/\r?\n/).forEach((l, i) => { if (l.trim()) { ins('raw_records', { batch_id: batch, locator: f.split('/').pop() + ':' + (i + 1), raw: l }); W.rawCount++; } });
}
// 找不到這一層就往上找（例 CARDS.decks.adj 整副牌是一筆）
const raw = (...p) => { for (let k = p.length; k > 0; k--) { const id = rawIdOf.get(JSON.stringify(p.slice(0, k))); if (id) return id; } return null; };

/* ───────────── Learn ID（直接用前端 js/learn.js 的規則） ───────────── */
const lctx = sandbox();
['data/mind/lex-n5.js', 'data/mind/lex-n4.js', 'data/mind/lex-n3.js', 'data/mind/lex-n2.js', 'data/mind/lex-n1.js', 'js/learn.js'].forEach(f => run(lctx, f));
const Learn = lctx.Learn;
const normP = s => String(s || '').replace(/[\s　]+/g, '').replace(/[。．.！!？?…]+$/, '');
const hira = s => String(s || '').replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));

/* ───────────── 共用 ───────────── */
const M = G.MIND;
const CAT = new Map();
function cat(scheme, code, name, extra = {}) {
  code = String(code); const k = scheme + '\t' + code;
  if (!CAT.has(k)) CAT.set(k, ins('categories', { scheme, code, name: name || code, ...extra }));
  return CAT.get(k);
}
// 品質問題一律由 tools/db-check.mjs 寫進 editorial_reviews（匯入只負責搬資料）
const LC = new Map();
function content(o) { const id = ins('learning_contents', { source_id: SRC.self, ...o }); LC.set(o.code, id); return id; }
const SORT = new Map();
function item(content_id, item_type, item_id, role, extra, sort) {
  const k = content_id + '\t' + role; const s = sort ?? (SORT.get(k) ?? -1) + 1; SORT.set(k, Math.max(s, SORT.get(k) ?? -1));
  ins('content_items', { content_id, item_type, item_id, role, sort: s, extra });
}

// 詞彙：同形＋同讀（平假名化）＋同詞性才合併
const V = { triple: new Map(), hr: new Map(), h: new Map() };
function vocabFind(h, r) { return (V.hr.get(h + '\t' + hira(r || h)) || [])[0] || null; }
function vocabAdd(o) {
  const pos = o.pos || null, reading = o.reading || o.headword;
  const key = o.headword + '\t' + hira(reading) + '\t' + (pos || '');
  if (V.triple.has(key)) return { id: V.triple.get(key), merged: true };
  const id = ins('vocabulary', {
    headword: o.headword, reading, romaji: o.romaji, pos_id: pos ? cat('pos', pos, (M.POS || {})[pos]) : null,
    verb_group: /^[123s]$/.test(o.verb_group || '') ? o.verb_group : null, jlpt: /^N[1-5]$/.test(o.jlpt || '') ? o.jlpt : null, jlpt_basis: o.jlpt_basis,
    is_core: o.is_core ? 1 : 0, hint: o.hint, emoji: o.emoji, usage_note: o.usage_note,
    learn_id: o.learn_id || Learn.vid(o.headword, reading), source_id: SRC[o.source], raw_id: o.raw_id, created_at: NOW, updated_at: NOW,
  });
  V.triple.set(key, id);
  const hr = o.headword + '\t' + hira(reading); (V.hr.get(hr) || V.hr.set(hr, []).get(hr)).push(id);
  (V.h.get(o.headword) || V.h.set(o.headword, []).get(o.headword)).push(id);
  if (o.zh) o.zh.split(o.senseSep || /\u0000/).forEach((z, i) => z.trim() && ins('vocabulary_senses', { vocabulary_id: id, sense_set: o.sense_set || 'site', ord: i + 1, zh: z.trim(), source_id: SRC[o.sense_source || 'self'] }, 'OR IGNORE'));
  return { id, merged: false };
}
function vocabUse(o) { return vocabFind(o.headword, o.reading) || vocabAdd(o).id; }   // 場景／商務／閱讀：已有就連過去

// 例句：同一句（去空白標點）＋同中文才合併
const S = new Map();
function sent(o) {
  const norm = normP(o.jp); const k = norm + '\t' + (o.zh ?? '');
  if (S.has(k)) {
    const id = S.get(k);
    // 共用句子先由場景建立時可能還沒有讀音。只補空欄，不蓋掉先前的用字或人工讀音。
    if (o.supplement) prep(`UPDATE sentences SET reading=COALESCE(NULLIF(reading,''),?),
      romaji=COALESCE(NULLIF(romaji,''),?),use_note=COALESCE(NULLIF(use_note,''),?) WHERE id=?`)
      .run(o.reading || null, o.romaji || null, o.use_note || null, id);
    return id;
  }
  const id = ins('sentences', { jp: o.jp, reading: o.reading, romaji: o.romaji, zh: o.zh, norm, register: o.register, jlpt: o.jlpt, use_note: o.use_note, hint: o.hint, learn_id: o.learnable === false ? null : 'p:' + norm, source_id: SRC[o.source || 'self'], raw_id: o.raw_id });
  S.set(k, id); return id;
}

/* ───────────── 分類 ───────────── */
(M.WH || []).forEach((w, i) => cat('wh', w.id, w.name, { sort: i, color: w.color, description: w.desc }));
(M.SCENES || []).forEach((s, i) => cat('scene', s.id, s.name, { sort: i, description: s.icon }));
Object.entries(M.POS || {}).forEach(([k, v], i) => cat('pos', k, v, { sort: i }));
(M.GCAT || []).forEach((c, i) => cat('grammar_cat', c, c, { sort: i }));
['form', 'tense', 'aspect'].forEach((k, i) => cat('conj_kind', k, { form: '變化形', tense: '時態', aspect: '體貌' }[k], { sort: i }));
(G.SCENES || []).forEach((s, i) => cat('travel_scene', s.id, s.name, { sort: i, color: s.color, description: s.icon }));
(G.WORLD.regions || []).forEach((r, i) => cat('region', r.id, r.name, { sort: i, description: r.icon }));
Object.entries(G.DRILLS.SIGN_CATS || {}).forEach(([k, v], i) => cat('sign_cat', k, v, { sort: i }));

/* ───────────── 漢字 ───────────── */
const KJ = new Map(); const kanjiCid = content({ code: 'kanji:list', kind: 'dict_list', title: '漢字（kanji.js）', source_id: SRC.kanjidic2 });
Object.entries(G.JP_KANJI).forEach(([ch, a]) => {
  KJ.set(ch, ins('kanji', { character: ch, onyomi: a[0] || null, kunyomi: a[1] || null, zh: a[2] || null, grade: a[3] ?? null, is_joyo: a[3] != null && a[3] <= 8 ? 1 : 0, source_id: SRC.kanjidic2, raw_id: raw('JP_KANJI', ch) }));
  item(kanjiCid, 'kanji', KJ.get(ch), 'kanji');
});

/* ───────────── 詞彙：lex N5–N1 ───────────── */
const LV = ['N5', 'N4', 'N3', 'N2', 'N1'];
const lexCount = { rows: 0, merged: 0 };
for (const lv of LV) {
  const cid = content({ code: 'lex:' + lv, kind: 'word_list', title: 'JLPT ' + lv + ' 詞表', jlpt: lv, sort: LV.indexOf(lv), source_id: SRC['open-anki-jlpt'] });
  M.lex[lv].forEach((r, i) => {
    lexCount.rows++;
    const f = Learn.lexForm(r), poss = String(r[3] || '').split(/[,\/]/).filter(Boolean);
    const paren = (String(r[0]).match(/[（(][^（）()]*[）)]/g) || []).join(' ');
    const res = vocabAdd({ headword: f.jp, reading: f.kana || f.jp, pos: poss[0], verb_group: r[4], jlpt: lv, jlpt_basis: 'tanos', is_core: r[7] == 1, usage_note: paren || null, learn_id: Learn.rowId(r), source: 'open-anki-jlpt', raw_id: raw('MIND', 'lex', lv, i), zh: r[2] });
    const id = res.id;
    if (res.merged) {
      lexCount.merged++;
      if (r[7] == 1) prep('UPDATE vocabulary SET is_core=1 WHERE id=?').run(id);   // 任一列是本站常用就算常用
    } else {
      poss.slice(1).forEach((p, k) => ins('vocabulary_categories', { vocabulary_id: id, category_id: cat('pos', p, (M.POS || {})[p]), sort: k + 1 }, 'OR IGNORE'));
      if (r[5]) ins('vocabulary_categories', { vocabulary_id: id, category_id: cat('wh', r[5]), is_primary: 1 }, 'OR IGNORE');
      String(r[6] || '').split(',').filter(Boolean).forEach((s, k) => ins('vocabulary_categories', { vocabulary_id: id, category_id: cat('scene', s), is_primary: k === 0 ? 1 : 0, sort: k }, 'OR IGNORE'));
      const forms = String(r[0]).replace(/[（(][^（）()]*[）)]/g, '').split(/[;；,，、]/).map(s => s.trim()).filter(s => s && s !== f.jp);
      forms.forEach(fm => ins('vocabulary_forms', { vocabulary_id: id, form: fm, reading: f.kana || null, kind: 'variant' }, 'OR IGNORE'));
      const kanas = String(r[1] || '').replace(/[（(][^（）()]*[）)]/g, '').split(/[;；,，、|]/).map(s => s.trim()).filter(s => s && /^[ぁ-ゖァ-ヺー・]+$/.test(s) && hira(s) !== hira(f.kana));
      kanas.forEach(k => ins('vocabulary_forms', { vocabulary_id: id, form: f.jp, reading: k, kind: 'kana' }, 'OR IGNORE'));
    }
    ins('vocabulary_level_refs', { vocabulary_id: id, source_id: SRC.tanos, jlpt: lv }, 'OR IGNORE');
    item(cid, 'vocabulary', id, 'lex', null, i);
  });
}

/* ───────────── 字典：dict-news／fill／big ───────────── */
const dictCount = {}; const dictLv = {}; const DL = {};
{
  let offset = 0;
  for (const [f, name, src, senseSrc, basis] of [['data/reading/dict-news.js', 'news', 'self-news-dict', 'self-news-dict', 'self-news-dict'], ['data/reading/dict-fill.js', 'fill', 'jmdict', 'tomoshi', 'tanos'], [['data/reading/dict-big-1.js', 'data/reading/dict-big-2.js', 'data/reading/dict-big-3.js', 'data/reading/dict-big-4.js'], 'big', 'jmdict', 'tomoshi', 'tanos']]) {
    // dict-big 分成 4 片（第 7 階段）：依序合成一份清單，行號（sort）接續
    const lines = [].concat(f).flatMap(x => { const c1 = sandbox(); run(c1, x); return String(c1.JP_DICT_EXT).split('\n'); }); DL[name] = lines;
    const cid = content({ code: 'dict:' + name, kind: 'dict_list', title: '補充字典 ' + name, source_id: SRC[src], payload: { lines: lines.length, source: src } });
    const st = dictCount[name] = { lines: 0, merged: 0, added: 0, senseDup: 0 }; dictLv[name] = {};
    lines.forEach((l, i) => {
      const a = l.split('|'); if (a.length < 4 || !a[0] || l.startsWith('//')) return;
      st.lines++;
      const [surf, rd, zh, pos, grp, lv, flag] = a; dictLv[name][lv || '(空)'] = (dictLv[name][lv || '(空)'] || 0) + 1;
      const reading = rd || surf, rid = raw('JP_DICT_EXT', { l: offset + i });
      const res = vocabAdd({ headword: surf, reading, pos: pos || null, verb_group: grp, jlpt: lv, jlpt_basis: lv ? basis : null, source: src, sense_source: senseSrc, sense_set: name, senseSep: '｜', raw_id: rid, zh, learn_id: Learn.vid(surf, reading) });
      if (res.merged) {
        st.merged++;
        zh.split('｜').forEach((z, k) => { if (z.trim() && !ins('vocabulary_senses', { vocabulary_id: res.id, sense_set: name, ord: k + 1, zh: z.trim(), source_id: SRC[senseSrc] }, 'OR IGNORE')) st.senseDup++; });
      } else st.added++;
      if (/^N[1-5]$/.test(lv || '')) ins('vocabulary_level_refs', { vocabulary_id: res.id, source_id: SRC[src], jlpt: lv }, 'OR IGNORE');
      const rk = rd && rd === surf ? 1 : undefined;   // 讀音與表層相同也照寫
      item(cid, 'vocabulary', res.id, 'dict', flag || rk ? { f: flag || undefined, rk } : null, i);
    });
    offset += lines.length;
  }
}

/* ───────────── 多義：senses.js ───────────── */
const senseCount = { words: 0, segments: 0, matched: 0, unmatched: [] };
const senseCid = content({ code: 'senses:list', kind: 'dict_list', title: '多義（senses.js）', source_id: SRC.tomoshi });
for (const [surf, v] of Object.entries(G.JP_SENSES)) {
  senseCount.words++;
  String(v).split('‖').forEach(seg => {
    senseCount.segments++;
    const m = seg.match(/^([ぁ-ゖァ-ヺー・ゝゞ]+)：([\s\S]*)$/); const reading = m ? m[1] : surf, body = m ? m[2] : seg;
    const id = vocabFind(surf, reading) || (V.h.get(surf) || [])[0];
    if (!id) { senseCount.unmatched.push(surf + '（' + reading + '）'); return; }
    senseCount.matched++;
    const base = n(`SELECT COUNT(*) c FROM vocabulary_senses WHERE vocabulary_id=${id} AND sense_set='jmdict'`), parts = body.split('｜');
    const vr = one('SELECT reading FROM vocabulary WHERE id=?', id).reading;
    item(senseCid, 'vocabulary', id, 'seg', { k: surf, p: m ? 1 : 0, r: m && m[1] !== vr ? m[1] : undefined, a: base + 1, b: base + parts.length });
    parts.forEach((z, k) => ins('vocabulary_senses', { vocabulary_id: id, sense_set: 'jmdict', ord: base + k + 1, zh: z, source_id: SRC.tomoshi, note: m ? null : '讀音同表層' }));
  });
}

/* ───────────── 活用 ───────────── */
const CJ = new Map();
M.CONJ.forEach((c, i) => CJ.set(c.id, ins('conjugations', { code: c.id, name: c.name, kind_id: c.kind ? cat('conj_kind', c.kind) : null, example: c.ex, rule: c.rule, source_id: SRC.self, raw_id: raw('MIND', 'CONJ', i) })));
M.CONJ.forEach(c => c.from && prep('UPDATE conjugations SET from_id=? WHERE code=?').run(CJ.get(c.from) ?? null, c.id));

/* ───────────── 文法 ───────────── */
const GR = new Map(); const gramWarn = []; const gramCid = content({ code: 'gram:list', kind: 'gram_list', title: '文法（grammar.js）', payload: { STATS: M.STATS, GROUPS: M.GROUPS } });   // STATS／GROUPS 照原檔保存（匯出時另和重算值比對）
M.gram.forEach((g, i) => {
  const dm = g.pat.match(/（([^（）]+)）$/);
  const id = ins('grammar', {
    pattern: g.pat, disambig: dm ? dm[1] : null, jlpt: g.lv, ord: g.ord, zh: g.zh, connection: g.conn || '', note: g.note || null,
    category_id: g.cat ? cat('grammar_cat', g.cat) : null, wh_id: g.wh ? cat('wh', g.wh) : null,
    learn_id: 'g:' + g.id.replace(/^gram:/, ''), source_id: SRC.self, raw_id: raw('MIND', 'gram', i), created_at: NOW, updated_at: NOW,
  });
  GR.set(g.id, id); item(gramCid, 'grammar', id, 'gram', null, i);
  (g.sc || []).forEach((s, k) => ins('grammar_categories', { grammar_id: id, category_id: cat('scene', s), sort: k }, 'OR IGNORE'));
  (g.conj || []).forEach((c, k) => CJ.has(c) ? ins('grammar_conjugations', { grammar_id: id, conjugation_id: CJ.get(c), sort: k }, 'OR IGNORE') : gramWarn.push(g.id + ' 活用 ' + c));
  const exs = Array.isArray(g.ex && g.ex[0]) ? g.ex : g.ex ? [g.ex] : [];
  exs.forEach((e, k) => ins('sentence_grammar', { sentence_id: sent({ jp: e[0], zh: e[1], jlpt: g.lv, raw_id: raw('MIND', 'gram', i) }), grammar_id: id, role: 'example', sort: k }, 'OR IGNORE'));
});
M.gram.forEach(g => {
  const from = GR.get(g.id);
  [['pre', g.pre], ['rel', g.rel]].forEach(([kind, list]) => (list || []).forEach((t, k) => {
    const to = GR.get(t) || GR.get((M.GALIAS || {})[t]);
    if (!to) { gramWarn.push(g.id + ' ' + kind + '→' + t + '（找不到）'); return; }
    if (to === from) return;
    ins('grammar_relations', { from_id: from, to_id: to, kind, auto: kind === 'pre' && g.preAuto ? 1 : 0, sort: k }, 'OR IGNORE');
  }));
});
// 文法補充（grammar-ex.js）：多的例句 sort 1–9、易混淆比較 confusable
Object.entries(M.GEX || {}).forEach(([gid, list]) => {
  const id = GR.get(gid); if (!id) { gramWarn.push('GEX 找不到 ' + gid); return; }
  const lv = one('SELECT jlpt FROM grammar WHERE id=?', id).jlpt;
  list.forEach((e, k) => ins('sentence_grammar', { sentence_id: sent({ jp: e[0], zh: e[1] || null, jlpt: lv, raw_id: raw('MIND', 'GEX', gid, k) }), grammar_id: id, role: 'example', sort: k + 1 }, 'OR IGNORE'));
});
(M.GCMP || []).forEach(([a, b, note], k) => {
  const x = GR.get(a), y = GR.get(b); if (!x || !y || x === y) { gramWarn.push('GCMP ' + a + '／' + b + '（找不到）'); return; }
  ins('grammar_relations', { from_id: x, to_id: y, kind: 'confusable', auto: 0, sort: k, note }, 'OR IGNORE');
});
Object.entries(G.LEARN_ALIAS || {}).forEach(([o, nw]) => ins('learn_id_aliases', { old_id: o, new_id: nw, at: NOW }, 'OR IGNORE'));
Object.entries(M.GALIAS || {}).forEach(([o, nw]) => ins('learn_id_aliases', { old_id: 'g:' + o.replace(/^gram:/, ''), new_id: 'g:' + nw.replace(/^gram:/, ''), at: NOW }, 'OR IGNORE'));

/* ───────────── 場景（SCENES／SCENE_EXT／SCENE_SHOP） ───────────── */
function dialogue(code, kind, d, extra, rawId) {
  const cv = ins('conversations', { code, kind, title: d.title, source_id: SRC.self, ...extra });
  (d.steps || []).forEach((s, k) => {
    const line = ins('conversation_lines', { conversation_id: cv, ord: k, speaker: s.speaker, emoji: s.emoji, sentence_id: sent({ jp: s.jp, reading: s.kana, romaji: s.romaji, zh: s.zh, raw_id: rawId }) });
    (s.choices || []).forEach((c, j) => ins('conversation_choices', { line_id: line, ord: j, sentence_id: sent({ jp: c.jp, reading: c.kana, romaji: c.romaji, zh: c.zh, raw_id: rawId }), is_correct: c.correct ? 1 : 0, feedback: c.feedback }));
  });
  return cv;
}
const sceneCount = { scenes: 0, vocab: 0, phrases: 0, dialogues: 0, steps: 0, ext: { v: 0, p: 0 }, shop: { v: 0, p: 0 } };
const vocabItem = (cid, role, v, rid) => item(cid, 'vocabulary', vocabUse({ headword: v.jp, reading: v.kana, romaji: v.romaji, hint: v.hint, emoji: v.emoji, zh: v.zh, source: 'self', raw_id: rid }), role, v);
const phraseItem = (cid, role, p, rid) => item(cid, 'sentence', sent({ jp: p.jp, reading: p.kana, romaji: p.romaji, zh: p.zh, hint: p.hint, use_note: p.use, raw_id: rid }), role, p);
G.SCENES.forEach((s, i) => {
  sceneCount.scenes++; const rid = raw('SCENES', i);
  const cid = content({ code: 'scene:' + s.id, kind: 'scene', title: s.name, icon: s.icon, description: s.desc, goal: 'travel', sort: i, raw_id: rid, payload: { color: s.color, unlockLevel: s.unlockLevel, tips: s.tips } });
  s.vocab.forEach(v => { sceneCount.vocab++; vocabItem(cid, 'vocab', v, rid); });
  s.phrases.forEach(p => { sceneCount.phrases++; phraseItem(cid, 'phrase', p, rid); });
  (s.dialogues || []).forEach((d, k) => { sceneCount.dialogues++; sceneCount.steps += d.steps.length; item(cid, 'conversation', dialogue('scene:' + s.id + ':d' + k, 'dialogue', d, { scene_id: cat('travel_scene', s.id, s.name) }, rid), 'dialogue'); });
});
Object.entries(G.SCENE_EXT).forEach(([k, x]) => {
  const cid = LC.get('scene:' + k) || content({ code: 'scene:' + k, kind: 'scene', title: k });
  (x.vocab || []).forEach((v, j) => { sceneCount.ext.v++; vocabItem(cid, 'vocab_ext', v, raw('SCENE_EXT', k, 'vocab', j)); });
  (x.phrases || []).forEach((p, j) => { sceneCount.ext.p++; phraseItem(cid, 'phrase_ext', p, raw('SCENE_EXT', k, 'phrases', j)); });
});
Object.entries(G.SCENE_SHOP).forEach(([k, x], i) => {
  const cid = content({ code: 'sceneshop:' + k, kind: 'scene', title: '冒險世界場景 ' + k, goal: 'travel', sort: i });
  (x.vocab || []).forEach((v, j) => { sceneCount.shop.v++; vocabItem(cid, 'vocab', v, raw('SCENE_SHOP', k, 'vocab', j)); });
  (x.phrases || []).forEach((p, j) => { sceneCount.shop.p++; phraseItem(cid, 'phrase', p, raw('SCENE_SHOP', k, 'phrases', j)); });
});

/* ───────────── 情境小遊戲 MENUS、特訓 DRILLS ───────────── */
const menuCount = { scenes: 0, sits: 0 };
Object.entries(G.MENUS).forEach(([sc, list]) => {
  menuCount.scenes++;
  list.forEach((m, i) => { menuCount.sits++; content({ code: 'menu:' + sc + ':' + i, kind: 'menu', parent_id: LC.get('scene:' + sc) || null, title: m.name, icon: m.icon, sort: i, raw_id: raw('MENUS', sc, i), payload: m }); });
});
const D = G.DRILLS;
const drillCid = content({ code: 'drill:clerk', kind: 'drill_set', title: '店員問句特訓', goal: 'travel', payload: { SCENE_NAMES: D.SCENE_NAMES } });
const drillCount = { clerk: 0, variants: 0 };
D.CLERK.forEach((c, i) => {
  drillCount.clerk++; const rid = raw('DRILLS', 'CLERK', i);
  const cv = ins('conversations', { code: 'drill:clerk:' + i, kind: 'clerk_ask', context_zh: c.zh, scene_id: c.s ? cat('travel_scene', c.s, (D.SCENE_NAMES || {})[c.s]) : null, source_id: SRC.self });
  let first = null;
  c.v.forEach((v, k) => { drillCount.variants++; const l = ins('conversation_lines', { conversation_id: cv, ord: 0, speaker: '店員', sentence_id: sent({ jp: v[0], reading: v[1], zh: c.zh, raw_id: rid }), variant_of: first }); if (!first) first = l; });
  if (c.a) ins('conversation_lines', { conversation_id: cv, ord: 1, speaker: '你', sentence_id: sent({ supplement:true, jp: c.a[0], reading: c.a[2], zh: c.a[1], raw_id: rid }) });
  item(drillCid, 'conversation', cv, 'clerk', c.g ? { g: c.g } : null, i);
});
content({ code: 'drill:signs', kind: 'drill_set', title: '看板閱讀', goal: 'travel', payload: { SIGN_CATS: D.SIGN_CATS, SIGNS: D.SIGNS } });
content({ code: 'drill:counters', kind: 'drill_set', title: '量詞', goal: 'travel', payload: { COUNTERS: D.COUNTERS, COUNT_ITEMS: D.COUNT_ITEMS } });

/* ───────────── 旅程狀況題 ───────────── */
const T = G.TravelData; let travelQ = 0;
content({ code: 'travel:meta', kind: 'world_meta', title: '旅程等級說明', payload: { levels: T.levels } });
T.stops.forEach((st, i) => {
  const rid = raw('TravelData', 'stops', i); const { events, ...meta } = st;
  const cid = content({ code: 'travel:' + st.id, kind: 'travel_stop', title: st.name, title_jp: st.jp, icon: st.icon, description: st.story, goal: 'travel', sort: i, raw_id: rid, payload: meta });
  Object.entries(events || {}).forEach(([lv, list]) => list.forEach((e, k) => {
    travelQ++;
    const [scene, prompt, translation, answers, explanation, reading] = Array.isArray(e) ? e : [e.scene, e.prompt, e.translation, e.answers, e.explanation, e.reading];
    const q = ins('questions', { code: `travel:${st.id}:${lv}:${k}`, type: 'situation', jlpt: lv, stem: scene, explanation, sentence_id: prompt ? sent({ jp: prompt, reading, zh: translation, jlpt: lv, raw_id: rid }) : null, content_id: cid, source_id: SRC.self });
    (answers || []).forEach((a, j) => ins('question_options', { question_id: q, ord: j, text: a, is_correct: j === 0 ? 1 : 0 }));
    item(cid, 'question', q, 'event:' + lv, null, k);
  }));
});

/* ───────────── 商務 ───────────── */
const bizCount = { units: 0, vocab: 0, phrases: 0, grammar: 0, gramNoGid: 0, quiz: 0, steps: 0, blanks: 0 };
G.BIZ.units.forEach((u, i) => {
  bizCount.units++; const rid = raw('BIZ', 'units', i);
  const cid = content({ code: 'biz:' + u.id, kind: 'biz_unit', title: u.title, description: u.zh, icon: u.icon, jlpt: u.lv, goal: 'work', sort: i, raw_id: rid, payload: { goal: u.goal, grammar: u.grammar, email: u.email } });
  (u.vocab || []).forEach(v => { bizCount.vocab++; item(cid, 'vocabulary', vocabUse({ headword: v.jp, reading: v.kana, zh: v.zh, source: 'self', raw_id: rid }), 'vocab', v); });
  (u.phrases || []).forEach(p => { bizCount.phrases++; item(cid, 'sentence', sent({ jp: p.jp, reading: p.kana, zh: p.zh, register: p.pol, use_note: p.when, jlpt: u.lv, raw_id: rid }), 'phrase', p); });
  (u.grammar || []).forEach((g, k) => {
    bizCount.grammar++; const gid = GR.get(g.gid) || GR.get((M.GALIAS || {})[g.gid]);
    if (!gid) { bizCount.gramNoGid++; }
    (g.ex || []).forEach((e, j) => { const s = sent({ jp: e[0], zh: e[1], jlpt: u.lv, raw_id: rid }); if (gid) ins('sentence_grammar', { sentence_id: s, grammar_id: gid, role: 'example', sort: 10 + j }, 'OR IGNORE'); else item(cid, 'sentence', s, 'grammar_ex'); });
    if (gid) item(cid, 'grammar', gid, 'grammar', { pat: g.pat, conn: g.conn, zh: g.zh }, k);
  });
  if (u.dialogue) { bizCount.steps += (u.dialogue.steps || []).length; item(cid, 'conversation', dialogue('biz:' + u.id + ':dialogue', 'biz_dialogue', u.dialogue, { jlpt: u.lv }, rid), 'dialogue'); }
  (u.quiz || []).forEach((q, k) => {
    bizCount.quiz++;
    const qid = ins('questions', { code: `biz:${u.id}:q${k}`, type: q.t, jlpt: u.lv, stem: q.q || q.zh || q.jp || '', stem_zh: q.t === 'order' ? q.zh : null, explanation: q.exp, ref: q.ref, sentence_id: q.jp ? sent({ jp: q.jp, raw_id: rid, learnable: false }) : null, content_id: cid, source_id: SRC.self });
    (q.t === 'order' ? q.parts : q.opts || []).forEach((o, j) => ins('question_options', { question_id: qid, ord: j, text: o, is_correct: q.t === 'order' || j === 0 ? 1 : 0 }));
    item(cid, 'question', qid, 'quiz', null, k);
  });
  ((u.email || {}).blanks || []).forEach((b, k) => {
    bizCount.blanks++;
    const qid = ins('questions', { code: `biz:${u.id}:email:b${k}`, type: 'fill', jlpt: u.lv, stem: `${u.email.title}［${k + 1}］`, explanation: b.exp, content_id: cid, source_id: SRC.self });
    b.opts.forEach((o, j) => ins('question_options', { question_id: qid, ord: j, text: o, is_correct: j === 0 ? 1 : 0 }));
    item(cid, 'question', qid, 'email_blank', null, k);
  });
});

/* ───────────── 閱讀 ───────────── */
const readCount = { daily: 0, dailyP: 0, biz: 0, bizP: 0, q: 0, w: 0 };
[['daily', G.READING.daily, ['READING', 'daily']], ['biz', G.BIZ_READING, ['BIZ_READING']]].forEach(([kind, list, base]) => list.forEach((r, i) => {
  const rid = raw(...base, i);
  const cid = content({ code: 'read:' + r.id, kind: 'reading', title: r.zh || r.title, title_jp: r.title, icon: r.icon, level_code: r.lv, jlpt: /^n[1-5]$/.test(r.lv) ? r.lv.toUpperCase() : null, goal: kind === 'biz' ? 'work' : 'study', sort: i, raw_id: rid, payload: r.tag ? { tag: r.tag } : null });
  readCount[kind]++;
  r.p.forEach((p, k) => { readCount[kind === 'daily' ? 'dailyP' : 'bizP']++; item(cid, 'sentence', sent({ jp: p[0], zh: p[1], raw_id: rid, learnable: false }), 'para', null, k); });
  [r.q, ...(r.qs || [])].filter(Boolean).forEach((q, k) => {
    readCount.q++;
    const qid = ins('questions', { code: `read:${r.id}:q${k}`, type: 'reading', stem: q[0], content_id: cid, source_id: SRC.self });
    q.slice(1).forEach((o, j) => ins('question_options', { question_id: qid, ord: j, text: o, is_correct: j === 0 ? 1 : 0 }));
    item(cid, 'question', qid, 'q', null, k);
  });
  (r.w || []).forEach((w, k) => { readCount.w++; item(cid, 'vocabulary', vocabUse({ headword: w[0], reading: w[1], zh: w[2], source: 'self', raw_id: rid }), 'word', w, k); });
}));

/* ───────────── 固定題庫（quiz-bank.js，第 6 階段；tools/quiz-freeze.mjs 產生） ───────────── */
const QTYPE = k => k === 'form' ? 'fill' : k === 'order' ? 'order' : /^(daily|para)$/.test(k) ? 'reading' : /^l/.test(k) ? 'listen' : 'choice';
(G.QUIZ_BANK || []).forEach((q, i) => {
  const qid = ins('questions', { code: q.id, type: QTYPE(q.k), jlpt: q.lv, prompt: q.ask, stem: q.say ?? q.q ?? '', stem_zh: q.zh ?? null, explanation: q.exp ?? null, ref: q.ref ?? null, is_generated: 1, source_id: SRC.self });
  q.opts.forEach((o, j) => ins('question_options', { question_id: qid, ord: j, text: o, is_correct: j === q.ans ? 1 : 0 }));
});

/* ───────────── 旅遊手冊必備句・緊急句（phrasebook-data.js，第 7 階段從 js/phrasebook.js 移出） ───────────── */
{
  const PB = G.PHRASEBOOK_DATA || {};
  const mc = content({ code: 'phrasebook:must', kind: 'menu', title: '⭐ 必備句（旅遊手冊）', goal: 'travel', payload: { SYN: PB.SYN || [] } });
  (PB.MUST || []).forEach((m, i) => item(mc, 'sentence', sent({ supplement:true, jp: m[1], reading: m[2], romaji: m[3], zh: m[4], use_note: m[5], raw_id: raw('PHRASEBOOK_DATA', 'MUST', i) }), 'phrase', { cat: m[0] }, i));
  const ec = content({ code: 'phrasebook:emer', kind: 'menu', title: '🆘 緊急句（旅遊手冊）', goal: 'travel' });
  (PB.EMER || []).forEach((m, i) => item(ec, 'sentence', sent({ supplement:true, jp: m[0], reading: m[1], zh: m[2], use_note: m[3], raw_id: raw('PHRASEBOOK_DATA', 'EMER', i) }), 'phrase', null, i));
}

/* ───────────── 字卡（形容詞→詞彙；慣用語、諺語→idioms） ───────────── */
const cardCount = {};
Object.entries(G.CARDS.decks).forEach(([k, d], i) => {
  const cid = content({ code: 'cards:' + k, kind: 'card_deck', title: d.name, icon: d.icon, description: d.desc, sort: i });
  cardCount[k] = 0;
  d.cards.forEach((c, j) => {
    cardCount[k]++; const rid = raw('CARDS', 'decks', k, 'cards', j);
    const ex = c.ex ? sent({ jp: c.ex, zh: c.exzh, raw_id: rid }) : null;
    if (c.kind === 'idiom' || c.kind === 'proverb') {
      const id = ins('idioms', { kind: c.kind, jp: c.jp, reading: c.kana, romaji: c.romaji, zh: c.zh, hint: c.hint, jlpt: c.lv, learn_id: 'p:' + normP(c.jp), source_id: SRC.self, raw_id: rid });
      if (ex) ins('idiom_sentences', { idiom_id: id, sentence_id: ex }, 'OR IGNORE');
      item(cid, 'idiom', id, 'card', { id: c.id, source: c.source }, j);
    } else {
      const id = vocabUse({ headword: c.jp, reading: c.kana, romaji: c.romaji, hint: c.hint, zh: c.zh, source: 'self', raw_id: rid });
      if (c.lv) ins('vocabulary_level_refs', { vocabulary_id: id, source_id: SRC.cards, jlpt: c.lv }, 'OR IGNORE');
      item(cid, 'vocabulary', id, 'card', c, j);
      if (ex) item(cid, 'sentence', ex, 'card_ex', null, j);
    }
  });
});

/* ───────────── 外來語 ───────────── */
let loanN = 0; const loanCid = content({ code: 'loan:list', kind: 'dict_list', title: '外來語（loan.js）' });
Object.entries(G.LOAN).forEach(([kata, a]) => {
  loanN++;
  const lid = ins('loanwords', { vocabulary_id: (V.h.get(kata) || [])[0] || null, katakana: kata, lang_id: a[0] ? cat('loan_lang', a[0]) : null, origin: a[1] || null, note: a[2] || null, source_id: SRC.self, raw_id: raw('LOAN', kata) });
  item(loanCid, 'loanword', lid, 'loan');
});

/* ───────────── 冒險世界（唯讀匯入：world-rework 結束前不拆表，整包放 payload） ───────────── */
const WD = G.WORLD; const worldCount = { regions: 0, districts: 0, shops: 0, items: 0, asks: 0, quests: 0 };
content({ code: 'world:meta', kind: 'world_meta', title: '冒險世界等級', payload: { LEVELS: WD.LEVELS } });
WD.regions.forEach((r, i) => { worldCount.regions++; content({ code: 'world:region:' + r.id, kind: 'region', title: r.name, title_jp: r.jp, reading: r.kana, icon: r.icon, description: r.desc, goal: 'travel', sort: i, raw_id: raw('WORLD', 'regions', i), payload: r }); });
const shopDistrict = new Map(); WD.regions.forEach(r => (r.shops || []).forEach(s => shopDistrict.set(s[1], s[0])));
Object.values(WD.districts).forEach((d, i) => { worldCount.districts++; content({ code: 'world:district:' + d.id, kind: 'district', parent_id: LC.get('world:region:' + d.region) || null, title: d.name, title_jp: d.jp, reading: d.kana, icon: d.icon, description: d.desc, goal: 'travel', sort: i, raw_id: raw('WORLD', 'districts', d.id), payload: d }); });
Object.values(WD.shops).forEach((s, i) => {
  worldCount.shops++; worldCount.items += (s.items || []).length; worldCount.asks += (s.asks || []).length; worldCount.quests += (s.quests || []).length;
  content({ code: 'world:shop:' + s.id, kind: 'shop', parent_id: LC.get('world:district:' + shopDistrict.get(s.id)) || LC.get('world:region:' + s.region) || null, title: s.name, title_jp: s.jp, reading: s.kana, icon: s.icon, description: s.desc, goal: 'travel', sort: i, raw_id: raw('WORLD', 'shops', s.id), payload: s });
});

/* ───────────── 3D 任務腳本、五十音 ───────────── */
const scriptsN = { SCRIPTS: 0, TEMPLATES: 0 };
['SCRIPTS', 'TEMPLATES'].forEach(k => (M[k] || []).forEach((s, i) => { scriptsN[k]++; content({ code: 'mind:' + k.toLowerCase() + ':' + (s.id || i), kind: 'mind_script', title: s.title || s.id || k + i, icon: s.icon, description: typeof s.desc === 'string' ? s.desc : null, sort: i, raw_id: raw('MIND', k, i), payload: JSON.parse(ser(s)) }); }));
content({ code: 'kana:table', kind: 'kana_table', title: '五十音表', goal: 'kana', payload: { KANA: G.KANA, DAKU: G.DAKU, YOON: G.YOON, GRID: G.GRID, ROW_NAMES: G.ROW_NAMES } });

/* ───────────── 詞彙 × 漢字 ───────────── */
for (const r of prep('SELECT id, headword FROM vocabulary').all()) [...r.headword].forEach((ch, i) => KJ.has(ch) && ins('vocabulary_kanji', { vocabulary_id: r.id, kanji_id: KJ.get(ch), position: i }, 'OR IGNORE'));

/* ───────────── 差異覆蓋：推導不出原樣的部分記在 content_items.extra.o ───────────── */
const OV = {}; const dv = makeDerive(db);
{
  const upd = prep('UPDATE content_items SET extra=? WHERE id=?');
  const its = code => prep(`SELECT ci.id, ci.item_id, ci.sort, ci.extra FROM content_items ci JOIN learning_contents lc ON lc.id=ci.content_id WHERE lc.code=? ORDER BY ci.sort`).all(code);
  const pass = (code, rawOf, der) => {
    const st = OV[code] = { items: 0, overrides: 0 };
    its(code).forEach((r, k) => {
      st.items++; const x = r.extra ? JSON.parse(r.extra) : {};
      const o = diff(rawOf(r, k, x), der(r, x));
      if (o) { st.overrides++; x.o = o; upd.run(JSON.stringify(x), r.id); }
    });
  };
  LV.forEach(lv => pass('lex:' + lv, r => M.lex[lv][r.sort], r => dv.lex(r.item_id)));
  [['news', 'self-news-dict'], ['fill', 'jmdict'], ['big', 'jmdict']].forEach(([nm, src]) => pass('dict:' + nm, r => DL[nm][r.sort].split('|'), (r, x) => dv.dict(r.item_id, nm, src, x)));
  const segs = []; Object.entries(G.JP_SENSES).forEach(([k, v]) => String(v).split('‖').forEach(s => segs.push(s)));
  pass('senses:list', (r, k) => segs[k], (r, x) => dv.sense(r.item_id, x));
  const kj = Object.values(G.JP_KANJI); pass('kanji:list', (r, k) => kj[k], r => dv.kanji(r.item_id));
  const ln = Object.values(G.LOAN); pass('loan:list', (r, k) => ln[k], r => dv.loan(r.item_id));
  pass('gram:list', r => M.gram[r.sort], r => dv.gram(r.item_id));
}

/* ───────────── 延伸詞典（dict:catalog）搬回 ─────────────
   data/ 只有 news／fill／big 三份詞表；延伸詞典的 26 萬詞只在資料庫（tools/import-dict-catalog.mjs 匯入、後台修改）。
   依舊庫 content_items 順序：新庫已有同字面＋讀音（或同 learn_id）的詞就沿用（data/ 的義項優先，只補新庫沒有的義項組），
   沒有的詞連同原始紀錄、義項、分級參考一起搬；最後重建 dict:catalog 清單，順序與 extra 不變。 */
let CAT_STAT = null;
function carryCatalog(db) {
  const st = { items: 0, matched: 0, added: 0, senses: 0 };
  const srcMap = new Map(db.prepare('SELECT o.id oid, n.id nid FROM o.sources o JOIN main.sources n ON n.code=o.code').all().map(r => [r.oid, r.nid]));
  const posMap = new Map(db.prepare("SELECT o.id oid, n.id nid FROM o.categories o JOIN main.categories n ON n.scheme=o.scheme AND n.code=o.code").all().map(r => [r.oid, r.nid]));
  const S = id => { if (id == null) return null; const v = srcMap.get(id); if (v == null) throw new Error('來源對不上：舊 source_id ' + id); return v; };
  const oc = db.prepare("SELECT * FROM o.learning_contents WHERE code='dict:catalog'").get();
  const cid = Number(db.prepare('INSERT INTO learning_contents(code, kind, title, payload, sort, source_id, review_status) SELECT code, kind, title, payload, sort, ?, review_status FROM o.learning_contents WHERE id=?').run(S(oc.source_id), oc.id).lastInsertRowid);
  const batchMap = new Map();
  const batchOf = oid => {
    if (batchMap.has(oid)) return batchMap.get(oid);
    const b = db.prepare('SELECT * FROM o.import_batches WHERE id=?').get(oid);
    let nid = db.prepare('SELECT id FROM import_batches WHERE file=?').get(b.file)?.id;
    if (nid == null) nid = Number(db.prepare('INSERT INTO import_batches(source_id, file, sha256, imported_at, tool, note) VALUES (?,?,?,?,?,?)').run(S(b.source_id), b.file, b.sha256, b.imported_at, b.tool, b.note).lastInsertRowid);
    batchMap.set(oid, nid); return nid;
  };
  // 對應舊詞列：先用原始紀錄（同一資料檔、同一位置）找；再找詞形＋讀音＋詞性＋learn_id 全同的。不能只用詞形＋讀音（同形不同詞性會指錯列、把義項塞到別列）
  const byRaw = db.prepare('SELECT v.id FROM o.raw_records r JOIN o.import_batches b ON b.id=r.batch_id JOIN import_batches nb ON nb.file=b.file JOIN raw_records nr ON nr.batch_id=nb.id AND nr.locator=r.locator JOIN vocabulary v ON v.raw_id=nr.id WHERE r.id=? AND v.headword=? AND v.reading=? ORDER BY v.id LIMIT 1');
  const bySame = db.prepare('SELECT id FROM vocabulary WHERE headword=? AND reading=? AND pos_id IS ? AND learn_id IS ? ORDER BY id LIMIT 1');
  const getRaw = db.prepare('SELECT batch_id, locator, version, raw FROM o.raw_records WHERE id=?');
  const insRaw = db.prepare('INSERT OR IGNORE INTO raw_records(batch_id, locator, version, raw) VALUES (?,?,?,?)'), rawId = db.prepare('SELECT id FROM raw_records WHERE batch_id=? AND locator=?');
  const insV = db.prepare('INSERT INTO vocabulary(headword, reading, romaji, pos_id, verb_group, jlpt, jlpt_basis, is_core, hint, emoji, usage_note, learn_id, source_id, raw_id, review_status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
  const oSenses = db.prepare('SELECT sense_set, ord, zh, domain, note, source_id FROM o.vocabulary_senses WHERE vocabulary_id=? ORDER BY sense_set, ord');
  const nSets = db.prepare('SELECT DISTINCT sense_set s FROM vocabulary_senses WHERE vocabulary_id=?');
  const insS = db.prepare('INSERT OR IGNORE INTO vocabulary_senses(vocabulary_id, sense_set, ord, zh, domain, note, source_id) VALUES (?,?,?,?,?,?,?)');
  const insL = db.prepare('INSERT OR IGNORE INTO vocabulary_level_refs(vocabulary_id, source_id, jlpt) SELECT ?, ?, jlpt FROM o.vocabulary_level_refs WHERE vocabulary_id=? AND source_id=?');
  const oLv = db.prepare('SELECT source_id FROM o.vocabulary_level_refs WHERE vocabulary_id=?');
  const insCI = db.prepare('INSERT INTO content_items(content_id, item_type, item_id, role, sort, extra) VALUES (?,?,?,?,?,?)');
  for (const r of db.prepare('SELECT ci.role, ci.sort, ci.extra, v.* FROM o.content_items ci JOIN o.vocabulary v ON v.id=ci.item_id WHERE ci.content_id=? AND ci.item_type=\'vocabulary\' ORDER BY ci.sort').iterate(oc.id)) {
    let nid = ((r.raw_id != null && byRaw.get(r.raw_id, r.headword, r.reading)) || bySame.get(r.headword, r.reading, r.pos_id == null ? null : posMap.get(r.pos_id) ?? -1, r.learn_id) || {}).id;
    if (nid != null) {
      st.matched++;
      const have = new Set(nSets.all(nid).map(x => x.s));   // data/ 已有的義項組不動（data/ 是修好的版本）
      for (const x of oSenses.all(r.id)) if (!have.has(x.sense_set)) { insS.run(nid, x.sense_set, x.ord, x.zh, x.domain, x.note, S(x.source_id)); st.senses++; }
    } else {
      let raw = null;
      if (r.raw_id != null) { const o = getRaw.get(r.raw_id); if (o) { const b = batchOf(o.batch_id); insRaw.run(b, o.locator, o.version, o.raw); raw = rawId.get(b, o.locator).id; } }
      const pos = r.pos_id == null ? null : posMap.get(r.pos_id);
      if (r.pos_id != null && pos == null) throw new Error('詞性對不上：' + r.headword);
      nid = Number(insV.run(r.headword, r.reading, r.romaji, pos, r.verb_group, r.jlpt, r.jlpt_basis, r.is_core, r.hint, r.emoji, r.usage_note, r.learn_id, S(r.source_id), raw, r.review_status, r.created_at, r.updated_at).lastInsertRowid);
      for (const x of oSenses.all(r.id)) { insS.run(nid, x.sense_set, x.ord, x.zh, x.domain, x.note, S(x.source_id)); st.senses++; }
      for (const l of oLv.all(r.id)) insL.run(nid, S(l.source_id), r.id, l.source_id);
      st.added++;
    }
    insCI.run(cid, 'vocabulary', nid, r.role, r.sort, r.extra); st.items++;
  }
  const fk = db.prepare('PRAGMA foreign_key_check').all().length; if (fk) throw new Error('延伸詞典搬回後外鍵檢查失敗：' + fk);
  return st;
}

/* ───────────── 對照 §2 ───────────── */
const fkBad = prep('PRAGMA foreign_key_check').all().length;
const ci = (code, role) => n(`SELECT COUNT(*) c FROM content_items ci JOIN learning_contents lc ON lc.id=ci.content_id WHERE lc.code ${code.includes('%') ? 'LIKE' : '='} '${code}'${role ? ` AND ci.role='${role}'` : ''}`);
const lexBy = Object.fromEntries(LV.map(l => [l, ci('lex:' + l, 'lex')]));
const rows = [
  ['raw：全域變數可由 raw 100% 重建', rawCheck.bad.length ? '✗ ' + rawCheck.bad.join(',') : rawCheck.globals, rawCheck.globals],
  ['raw：每個檔案都有全文', n(`SELECT COUNT(*) c FROM raw_records WHERE locator='$source'`), dataFiles.length + textFiles.length],
  ['外鍵檢查錯誤', fkBad, 0],
  ['lex N5', lexBy.N5, 721], ['lex N4', lexBy.N4, 665], ['lex N3', lexBy.N3, 2140], ['lex N2', lexBy.N2, 1809], ['lex N1', lexBy.N1, 2699],
  ['lex core=1（原始列）', LV.reduce((a, l) => a + M.lex[l].filter(r => r[7] == 1).length, 0), 2310], ['常用詞彙（合併後）', n(`SELECT COUNT(*) c FROM vocabulary WHERE is_core=1`), n(`SELECT COUNT(DISTINCT v.id) c FROM content_items ci JOIN vocabulary v ON v.id=ci.item_id JOIN learning_contents lc ON lc.id=ci.content_id WHERE lc.kind='word_list' AND v.is_core=1`)],
  ['dict-news 行', ci('dict:news', 'dict'), 2845], ['dict-fill 行', ci('dict:fill', 'dict'), 379], ['dict-big 行', ci('dict:big', 'dict'), 19866],
  ['senses 詞', senseCount.words, 4170],
  ['漢字', n('SELECT COUNT(*) c FROM kanji'), 2999], ['漢字沒有中文', n('SELECT COUNT(*) c FROM kanji WHERE zh IS NULL'), 25],
  ['外來語', n('SELECT COUNT(*) c FROM loanwords'), 3052],
  ['文法', n('SELECT COUNT(*) c FROM grammar'), 727], ['文法沒有 note', n('SELECT COUNT(*) c FROM grammar WHERE note IS NULL'), 263],
  ['活用', n('SELECT COUNT(*) c FROM conjugations'), 24],
  ['場景', sceneCount.scenes, 13], ['場景 vocab', ci('scene:%', 'vocab'), 442], ['場景 phrases', ci('scene:%', 'phrase'), 299],
  ['SCENE_EXT vocab', ci('scene:%', 'vocab_ext'), 255], ['SCENE_EXT phrases', ci('scene:%', 'phrase_ext'), 206],
  ['SCENE_SHOP vocab', ci('sceneshop:%', 'vocab'), 358], ['SCENE_SHOP phrases', ci('sceneshop:%', 'phrase'), 48],
  ['場景對話', n(`SELECT COUNT(*) c FROM conversations WHERE kind='dialogue'`), 29],
  ['場景對話步', n(`SELECT COUNT(*) c FROM conversation_lines l JOIN conversations c ON c.id=l.conversation_id WHERE c.kind='dialogue'`), 96],
  ['字卡 形容詞', ci('cards:adj', 'card'), 41], ['字卡 慣用語', ci('cards:idiom', 'card'), 17], ['字卡 諺語', ci('cards:proverb', 'card'), 19],
  ['旅程狀況題', n(`SELECT COUNT(*) c FROM questions WHERE type='situation'`), 325],
  ['商務單元', bizCount.units, 8], ['商務 vocab', ci('biz:%', 'vocab'), 160], ['商務片語', ci('biz:%', 'phrase'), 106], ['商務文法', bizCount.grammar, 31],
  ['商務文法沒有 gid', bizCount.gramNoGid, 7], ['商務小考', ci('biz:%', 'quiz'), 64],
  ['商務對話步', n(`SELECT COUNT(*) c FROM conversation_lines l JOIN conversations c ON c.id=l.conversation_id WHERE c.kind='biz_dialogue'`), 64],
  ['商務 Email', n(`SELECT COUNT(*) c FROM learning_contents WHERE kind='biz_unit' AND json_extract(payload,'$.email') IS NOT NULL`), 8],
  ['每日短文', readCount.daily, 30], ['每日短文段落', readCount.dailyP, 126], ['商務閱讀', readCount.biz, 6], ['商務閱讀段落', readCount.bizP, 30],
  ['情境小遊戲 場景', menuCount.scenes, 13], ['情境小遊戲 情境', menuCount.sits, 43],
  ['特訓 店員問句', drillCount.clerk, 53], ['特訓 說法', drillCount.variants, 194], ['特訓 看板', n(`SELECT json_array_length(payload,'$.SIGNS') c FROM learning_contents WHERE code='drill:signs'`), 114],
  ['世界 地區', worldCount.regions, 5], ['世界 街區', worldCount.districts, 15], ['世界 店', worldCount.shops, 49], ['世界 商品', worldCount.items, 1453],
  ['世界 asks', worldCount.asks, 350], ['世界 quests', worldCount.quests, 146],
  ['五十音 清／濁／拗', [G.KANA.length, G.DAKU.length, G.YOON.length].join('/'), '46/25/27'],
  ['任務 SCRIPTS／TEMPLATES', scriptsN.SCRIPTS + '/' + scriptsN.TEMPLATES, '7/3'],
];
db.exec('COMMIT');
const summary = {
  vocabulary: n('SELECT COUNT(*) c FROM vocabulary'), senses: n('SELECT COUNT(*) c FROM vocabulary_senses'), sentences: n('SELECT COUNT(*) c FROM sentences'),
  questions: n('SELECT COUNT(*) c FROM questions'), conversations: n('SELECT COUNT(*) c FROM conversations'), idioms: n('SELECT COUNT(*) c FROM idioms'),
  learning_contents: n('SELECT COUNT(*) c FROM learning_contents'), content_items: n('SELECT COUNT(*) c FROM content_items'),
  raw_records: n('SELECT COUNT(*) c FROM raw_records'), lex: lexCount, dict: dictCount, dictLevels: dictLv,
  overrides: OV, senses_js: { ...senseCount, unmatched: senseCount.unmatched.length, unmatchedSample: senseCount.unmatched.slice(0, 10) }, gramWarn, rawRemoved: W.removed,
};
db.prepare('INSERT INTO meta(key,value) VALUES (?,?),(?,?),(?,?)').run('imported_at', NOW, 'node', process.version, 'summary', JSON.stringify(summary));
// 舊資料庫的修改紀錄搬過來；有 entity_key 的依鍵重新對上新的 id
{
  // 詞彙鍵拆成 字面＋讀音 再查（用得到 UNIQUE 索引；原本 headword||'|'||reading 每筆都全表掃描，26 萬筆紀錄要跑好幾小時）
  const KEYQ = { vocabulary: "SELECT id FROM vocabulary WHERE headword=substr(?1,1,instr(?1,'|')-1) AND reading=substr(?1,instr(?1,'|')+1) ORDER BY id LIMIT 1", world: 'SELECT id FROM learning_contents WHERE code=?', grammar: 'SELECT id FROM grammar WHERE learn_id=?', kanji: 'SELECT id FROM kanji WHERE character=?', loanwords: 'SELECT id FROM loanwords WHERE katakana=?', sentences: 'SELECT id FROM sentences WHERE norm=? ORDER BY id LIMIT 1', editorial_reviews: 'SELECT id FROM editorial_reviews WHERE review_key=?' };
  if (CARRY) {
    db.exec(`ATTACH DATABASE '${CARRY.replace(/'/g, "''")}' AS o`);
    db.exec('BEGIN');
    try {
      if (CARRY_CAT && !process.argv.includes('--no-catalog')) CAT_STAT = carryCatalog(db);
      // 修改紀錄：逐筆串流（不整批載入記憶體），每種類型的查詢只準備一次
      const oc = db.prepare('PRAGMA o.table_info(change_log)').all().map(c => c.name), hasKey = oc.includes('entity_key');
      const KQ = Object.fromEntries(Object.entries(KEYQ).map(([k, q]) => [k, db.prepare(q)]));
      const insLog = db.prepare('INSERT INTO change_log(entity_type, entity_id, entity_key, op, before, after, actor, at) VALUES (?,?,?,?,?,?,?,?)');
      let nLog = 0;
      for (const r of db.prepare(`SELECT entity_type, entity_id, ${hasKey ? 'entity_key' : 'NULL entity_key'}, op, before, after, actor, at FROM o.change_log ORDER BY id`).iterate()) {
        const q = r.entity_key && KQ[r.entity_type] && KQ[r.entity_type].get(r.entity_key);
        insLog.run(r.entity_type, q ? q.id : r.entity_id, r.entity_key, r.op, r.before, r.after, r.actor, r.at); nLog++;
      }
      KEEP.meta.forEach(m => db.prepare('INSERT OR REPLACE INTO meta(key,value) VALUES (?,?)').run(m.key, m.value));
      db.exec('COMMIT');
      console.log(`↪ 從 ${rel(CARRY)} 搬回：修改紀錄 ${nLog} 筆` + (CAT_STAT ? `、延伸詞典 ${CAT_STAT.items} 項（沿用 ${CAT_STAT.matched}、新增 ${CAT_STAT.added} 詞、補義項 ${CAT_STAT.senses} 筆）` : ''));
    } catch (e) { db.exec('ROLLBACK'); db.close(); console.error('✗ 搬回舊資料失敗，原資料庫保留在 ' + rel(CARRY) + '：' + (e && e.stack || e)); process.exit(1); }
    db.exec('DETACH DATABASE o');
  }
}
db.close();

// 報告 §2 是第 1 階段的基準筆數；第 5 階段起內容會增刪，不同只列出（・），--strict 才當錯誤
const STRICT = process.argv.includes('--strict');
let bad = 0;
console.log('項目'.padEnd(26) + '匯入'.padStart(10) + '報告§2'.padStart(10));
for (const [k, a, e] of rows) { const ok = String(a) === String(e); if (!ok && STRICT) bad++; console.log((ok ? '✓ ' : STRICT ? '✗ ' : '・ ') + k.padEnd(24) + String(a).padStart(10) + String(e).padStart(10)); }
console.log(JSON.stringify(summary, null, 1));
console.log(bad ? `✗ db-import：${bad} 項與報告不符（${rel(DB_PATH)}）` : `✓ db-import：全部相符（${rel(DB_PATH)}，${(fs.statSync(DB_PATH).size / 1048576).toFixed(1)} MB）`);
process.exit(bad ? 1 : 0);
