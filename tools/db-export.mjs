// 內容資料庫・第 2 階段：由 db/japanese.sqlite 匯出前端資料檔，並和現有 data/*.js 比對。
// 用法：
//   node tools/db-export.mjs                 匯出到 db/export/（不動 data/）
//   node tools/db-export.mjs --verify        匯出後，逐一比對每個全域變數（deep-equal）與檔案位元組
//   node tools/db-export.mjs --verify --test 在獨立暫存目錄使用匯出檔，跑 3 支 check＋10 支測試
//   --out .                                  套用到 data/（第 5 階段起資料庫是唯一來源，這是更新前端資料的正規方式）
//   --out <dir>                              改匯出位置
//   --only <檔,檔>                           套用到 data/ 時只寫這些檔（tools/build-*.mjs 用）
// 匯出方式：
//   由資料表產生：lex-n5..n1、grammar.js、dict-news/fill/big、senses、kanji、loan（推導＋差異覆蓋，見 tools/db-lib.mjs）。
//     檔案外框（註解、函式）沿用 raw_records 保存的原檔，只換掉資料列（可增可刪：後台新增的列接在最後，刪掉的列連同前面的分隔一起拿掉）；
//     第一行檔頭改寫成「由資料庫產生」，grammar.js 的 STATS／GROUPS 依資料庫重算。
//   原樣輸出：其餘資料檔（場景、世界、旅程、商務、閱讀、字卡…）直接取 raw_records 的原檔全文，之後各階段再逐一改成由資料表產生。
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import crypto from 'crypto'; import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url'; import { DatabaseSync } from 'node:sqlite';
import { makeDerive, apply, worldSpans, patchValue } from './db-lib.mjs'; import { isDeepStrictEqual } from 'node:util';
import { build as buildLyricLex, render as renderLyricLex } from './export-lyric-lex.mjs';
import { exportCatalog } from './export-dict-catalog.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const has = k => process.argv.includes(k);
const DB_PATH = path.resolve(ROOT, arg('--db') || 'db/japanese.sqlite');
const OUT = path.resolve(ROOT, arg('--out') || 'db/export');
if (!fs.existsSync(DB_PATH)) { console.error('✗ 找不到資料庫，先跑 node tools/db-import.mjs'); process.exit(1); }
const db = new DatabaseSync(DB_PATH, { readOnly: path.resolve(ROOT, arg('--out') || 'db/export') !== ROOT });   // 套用到 data/ 時要記下寫出去的檔案雜湊
const dv = makeDerive(db);

/* ───────────── 共用 ───────────── */
function sandbox() {
  const w = { console, setTimeout: () => 0, clearTimeout() { }, CustomEvent: class { }, localStorage: { getItem: () => null, setItem() { } } };
  w.window = w; w.self = w; w.globalThis = w;
  w.document = { addEventListener() { }, dispatchEvent() { }, createElement() { return {}; } };
  w.App = { state: {}, save() { }, onChange() { }, today: () => '2026-11-25', profile: () => ({ lv: 'n5', goals: ['travel'] }) };
  return vm.createContext(w);
}
const prepSrc = (f, s) => f === 'kana-data.js' ? s.replace(/\bconst\s+(\w+)\s*=/g, 'var $1 =') : s;
const loadText = (f, text, ctx = sandbox()) => { vm.runInContext(prepSrc(f, text), ctx, { filename: f }); return ctx; };
const ENV = new Set(['window', 'self', 'globalThis', 'console', 'document', 'App', 'setTimeout', 'clearTimeout', 'CustomEvent', 'localStorage', 'speak']);
const ser = v => JSON.stringify(v, (k, x) => typeof x === 'function' ? { $fn: String(x) } : x === undefined ? null : x);
const items = code => db.prepare(`SELECT ci.item_id, ci.sort, ci.extra FROM content_items ci JOIN learning_contents lc ON lc.id=ci.content_id WHERE lc.code=? ORDER BY ci.sort`).all(code)
  .map(r => ({ ...r, x: r.extra ? JSON.parse(r.extra) : {} }));

// 把原檔（範本）裡的舊資料列換成資料庫的資料列，可增可刪。
// olds／news 是 [{k 對應鍵, t 文字}]：k 相同代表同一列（位置陣列用原檔第幾列，物件用鍵）；後台新增的列 k=null。
// 每列沿用它在原檔「前面的分隔」（可能含分段註解），新增列用最常見的分隔；line=true 時舊列必須是完整一行。
function templ(file, src, olds, news, line = false) {
  if (!olds.length) throw new Error(file + '：原檔沒有資料列，無法當範本');
  const pos = []; let cur = 0;
  olds.forEach((o, i) => {
    let at = src.indexOf(o.t, cur);
    if (line) while (at >= 0 && !((at === 0 || src[at - 1] === '\n') && /^(\r?\n|$)/.test(src.slice(at + o.t.length, at + o.t.length + 2)))) at = src.indexOf(o.t, at + 1);
    if (at < 0) throw new Error(`${file}：在原檔找不到第 ${i + 1} 筆「${o.t.slice(0, 40)}」`);
    pos.push([at, at + o.t.length]); cur = at + o.t.length;
  });
  const seps = pos.slice(1).map((p, i) => src.slice(pos[i][1], p[0]));
  const cnt = {}; seps.forEach(x => cnt[x] = (cnt[x] || 0) + 1);
  const typ = Object.keys(cnt).sort((x, y) => cnt[y] - cnt[x])[0] ?? (line ? '\n' : ',\n');
  const at = new Map(olds.map((o, i) => [o.k, i]));
  const out = [src.slice(0, pos[0][0])];
  news.forEach((n, j) => { if (j) { const i = n.k != null ? at.get(n.k) : undefined; out.push(i > 0 ? seps[i - 1] : typ); } out.push(n.t); });
  out.push(src.slice(pos[pos.length - 1][1])); return out.join('');
}
const K = (arr, f = (x, i) => i) => arr.map((x, i) => ({ k: f(x, i), t: x }));
const posKey = r => r.x.n ? null : r.sort;   // 後台新增的列（x.n）沒有原檔位置
// 檔頭第一行：標明由資料庫產生；說明裡的筆數跟著實際列數
const HEAD = '// 自動產生（db/japanese.sqlite → tools/db-export.mjs），勿手改；要改內容請用管理後台 tools/admin';
function header(s, n) {
  const nl = s.indexOf('\n'), first = s.slice(0, nl);
  if (!first.startsWith('// 自動產生（')) return HEAD + '。\n' + s;   // 原本手寫的檔（dict-news）：加一行
  let rest = first.replace(/^\/\/ 自動產生（[^）]*），勿手改(；要改內容請用管理後台 tools\/admin)?/, '');
  if (n != null) rest = rest.replace(/( )\d{3,}( (?:詞|行|個詞|字))/, '$1' + n + '$2');
  return HEAD + rest + s.slice(nl);
}
const J = JSON.stringify;
const LV = ['N5', 'N4', 'N3', 'N2', 'N1'];
const isDictLine = l => { const a = l.split('|'); return a.length >= 4 && a[0] && !l.startsWith('//'); };

/* ───────────── 由資料表產生的檔案 ───────────── */
const lexItems = {}, lexRows = {}; LV.forEach(lv => { lexItems[lv] = items('lex:' + lv); lexRows[lv] = lexItems[lv].map(r => apply(dv.lex(r.item_id), r.x.o)); });
const gen = {}; const NOTE = [];
// 例句與義項隨資料庫更新，與獨立匯出和 --check 共用同一份產生器。
gen['data/reading/lyric-lex.js'] = () => renderLyricLex(buildLyricLex(DB_PATH));
LV.forEach(lv => gen['data/mind/lex-' + lv.toLowerCase() + '.js'] = (f, src) => {
  const old = loadText(f, src).MIND.lex[lv];
  return header(templ(f, src, K(old.map(r => J(r))), lexRows[lv].map((r, i) => ({ k: posKey(lexItems[lv][i]), t: J(r) }))));
});
gen['data/mind/grammar.js'] = (f, src) => {
  const old = loadText(f, src).MIND.gram;
  const gits = items('gram:list'); const gram = gits.map(r => apply(dv.gram(r.item_id), r.x.o));
  // 衍生欄位（同 build-mind.mjs）：STATS 筆數、GROUPS（人事時地物|主場景）、GALIAS（文法舊 id）
  const stats = { lex: {}, gram: {} }, groups = {};
  LV.forEach(lv => { stats.lex[lv] = lexRows[lv].length; lexRows[lv].forEach(r => { const k = r[5] + '|' + String(r[6]).split(',')[0]; (groups[lv] = groups[lv] || {})[k] = (groups[lv][k] || 0) + 1; }); });
  gram.forEach(g => stats.gram[g.lv] = (stats.gram[g.lv] || 0) + 1);
  const galias = {}; db.prepare("SELECT old_id, new_id FROM learn_id_aliases WHERE old_id LIKE 'g:%' ORDER BY rowid").all().forEach(a => galias['gram:' + a.old_id.slice(2)] = 'gram:' + a.new_id.slice(2));
  let s = header(templ(f, src, K(old.map(g => J(g))), gram.map((g, i) => ({ k: posKey(gits[i]), t: J(g) }))));
  const line = (k, v) => { const re = new RegExp('^(  M\\.' + k + ' = ).*;$', 'm'); if (!re.test(s)) throw new Error(f + '：找不到 M.' + k); s = s.replace(re, (m, a) => a + J(v) + ';'); };
  // STATS／GROUPS 一律依資料庫重算（第 5 階段起；原檔的 GROUPS 已過時）
  line('STATS', stats); line('GROUPS', groups); line('GALIAS', galias);
  return s;
};
for (const [nm, file, src] of [['news', 'data/reading/dict-news.js', 'self-news-dict'], ['fill', 'data/reading/dict-fill.js', 'jmdict']]) {
  gen[file] = (f, s) => {
    const old = K(String(loadText(f, s).JP_DICT_EXT).split('\n')).filter(o => isDictLine(o.t));   // 鍵＝JP_DICT_EXT 第幾行（同匯入時的 sort）
    const its = items('dict:' + nm);
    return header(templ(f, s, old, its.map(r => ({ k: posKey(r), t: apply(dv.dict(r.item_id, nm, src, r.x), r.x.o).join('|') })), true), nm === 'news' ? null : its.length);
  };
}
// dict-big 分 4 片：鍵＝4 片依序合成的行號（同 db-import）；後台新增的列放最後一片
const BIG = ["data/reading/dict-big-1.js","data/reading/dict-big-2.js","data/reading/dict-big-3.js","data/reading/dict-big-4.js"];
BIG.forEach((file, k) => gen[file] = (f, s) => {
  const raws = BIG.map(b => db.prepare("SELECT r.raw FROM import_batches i JOIN raw_records r ON r.batch_id=i.id AND r.locator='$source' WHERE i.file=?").get(b).raw);
  const len = raws.map((t, j) => String(loadText(BIG[j], t).JP_DICT_EXT).split('\n').length);
  const off = len.slice(0, k).reduce((a, b) => a + b, 0);
  const old = K(String(loadText(f, s).JP_DICT_EXT).split('\n'), (x, i) => off + i).filter(o => isDictLine(o.t));
  const its = items('dict:big').filter(r => r.x.n ? k === BIG.length - 1 : r.sort >= off && r.sort < off + len[k]);
  return header(templ(f, s, old, its.map(r => ({ k: posKey(r), t: apply(dv.dict(r.item_id, 'big', 'jmdict', r.x), r.x.o).join('|') })), true), its.length);
});
// 冒險世界（第 8 階段）：data/world 各地區資料包（index.js 以外）由資料庫產生。
// 原檔當範本，逐一比對每個街區／店家：資料庫的內容（learning_contents.payload）和原檔物件相同就保留原文（含註解、排版），不同才重寫那一個物件。
const WP = new Map(db.prepare("SELECT code, payload FROM learning_contents WHERE kind IN ('shop','district') AND code LIKE 'world:%'").all().map(r => [r.code, JSON.parse(r.payload)]));
const isWorldPack = f => /^data\/world\/(?!index\.js$)[^/]+\.js$/.test(f);
function worldGen(f, s) {
  let out = '', cur = 0;
  for (const sp of worldSpans(s)) {
    const text = s.slice(sp.start, sp.end), o = JSON.parse(JSON.stringify(vm.runInNewContext('(' + text + ')')));
    const code = 'world:' + (sp.key === 'shops' ? 'shop' : 'district') + ':' + o.id;
    const p0 = WP.get(code); if (!p0) { NOTE.push(f + '：資料庫沒有 ' + code + '，照原檔輸出'); continue; }
    const p = JSON.parse(JSON.stringify(p0)); if (!('region' in o)) delete p.region;   // region 是 WORLD.pack 載入時補上的
    if (isDeepStrictEqual(p, o)) continue;
    // 只重寫真正不同的值（同結構就逐層比對），其餘保留原文
    for (const x of patchValue(s, sp.start, sp.end, o, p).sort((a, b) => a.start - b.start)) { out += s.slice(cur, x.start) + x.text; cur = x.end; }
  }
  return header(out + s.slice(cur));
}
const objEntries = o => Object.entries(o).map(([k, v]) => ({ k, t: J(k) + ':' + J(v) }));
// 文法補充（第 6 階段新檔，整檔由資料庫產生）：GEX＝每條文法 ex 之外的例句（sort 1–9）、GCMP＝易混淆比較
gen['data/mind/grammar-ex.js'] = () => {
  const EX = db.prepare(`SELECT s.jp, s.zh FROM sentence_grammar sg JOIN sentences s ON s.id=sg.sentence_id WHERE sg.grammar_id=? AND sg.role='example' AND sg.sort BETWEEN 1 AND 9 ORDER BY sg.sort`);
  const gid = l => 'gram:' + l.slice(2);
  const gex = [];
  for (const r of items('gram:list')) { const ex = EX.all(r.item_id); if (ex.length) gex.push(J(gid(db.prepare('SELECT learn_id FROM grammar WHERE id=?').get(r.item_id).learn_id)) + ':' + J(ex.map(e => [e.jp, e.zh || '']))); }
  const cmp = db.prepare(`SELECT a.learn_id a, b.learn_id b, r.note FROM grammar_relations r JOIN grammar a ON a.id=r.from_id JOIN grammar b ON b.id=r.to_id WHERE r.kind='confusable' ORDER BY r.sort, a.ord, b.ord`).all().map(r => J([gid(r.a), gid(r.b), r.note || '']));
  return `${HEAD}。文法補充：${gex.length} 條文法有補充例句、易混淆比較 ${cmp.length} 組。
// MIND.GEX = {文法 id: [[日文, 中文], …]}（grammar.js 每條 ex 之外的例句）；MIND.GCMP = [[文法 id A, 文法 id B, 差別說明], …]
// 知識庫文法頁（js/kb.js）、日檢挑戰替代例句（js/challenge.js）會載入；缺檔時兩者照常運作。來源與授權：本站自編（AI 協助），CC BY-SA 4.0
(function () {
  const M = window.MIND = window.MIND || { lex: {}, gram: [] };
  M.GEX = {${gex.length ? '\n' + gex.join(',\n') + '\n  ' : ''}};
  M.GCMP = [${cmp.length ? '\n' + cmp.join(',\n') + '\n  ' : ''}];
})();
`;
};
// 學習 ID 別名（第 7 階段新檔）：詞彙等改了字面後，舊 Learn ID → 新 ID（文法的別名照舊放 grammar.js 的 GALIAS）
gen['data/learn-alias.js'] = () => {
  const rows = db.prepare("SELECT old_id, new_id FROM learn_id_aliases WHERE old_id NOT LIKE 'g:%' ORDER BY old_id").all().map(r => J(r.old_id) + ':' + J(r.new_id));
  return `${HEAD}。學習 ID 別名 ${rows.length} 筆。
// window.LEARN_ALIAS = {舊 Learn ID: 新 Learn ID}：js/learn.js 啟動後載入，把存檔裡舊 ID 的進度搬到新 ID，之後遇到舊 ID 也自動換成新的。
window.LEARN_ALIAS = {${rows.length ? '\n' + rows.join(',\n') + '\n' : ''}};
`;
};
// 固定題庫（第 6 階段新檔，整檔由資料庫產生；題目由 tools/quiz-freeze.mjs 寫進資料庫）
gen['data/quiz-bank.js'] = () => {
  const O = db.prepare('SELECT text, is_correct FROM question_options WHERE question_id=? ORDER BY ord');
  const rows = db.prepare(`SELECT * FROM questions WHERE code LIKE 'bank:%' ORDER BY id`).all().map(q => {
    const k = q.code.split(':')[2], o = O.all(q.id), e = { id: q.code, lv: q.jlpt, k, ask: q.prompt || '' };
    if (/^l/.test(k)) e.say = q.stem; else e.q = q.stem;
    if (q.stem_zh) e.zh = q.stem_zh;
    e.opts = o.map(x => x.text); e.ans = o.findIndex(x => x.is_correct);
    if (q.ref) e.ref = q.ref; if (q.explanation) e.exp = q.explanation;
    return J(e);
  });
  return `${HEAD}。固定題庫 ${rows.length} 題。
// window.QUIZ_BANK = [{id, lv, k 題型, ask 指示, q 題幹（聽解題為 say 朗讀文字）, zh?, opts, ans 正解索引, ref? Learn id, exp? 解說}]
// 由 tools/quiz-freeze.mjs 用前端出題程式產生後固定下來，供逐題審核與日後統計誤答率；前端不載入本檔。本站自編，CC BY-SA 4.0
window.QUIZ_BANK = [${rows.length ? '\n' + rows.join(',\n') + '\n' : ''}];
`;
};
gen['data/reading/senses.js'] = (f, s) => {
  const old = loadText(f, s).JP_SENSES; const m = new Map();
  items('senses:list').forEach(r => { const v = apply(dv.sense(r.item_id, r.x), r.x.o); (m.get(r.x.k) || m.set(r.x.k, []).get(r.x.k)).push(v); });
  return header(templ(f, s, objEntries(old), [...m].map(([k, v]) => ({ k, t: J(k) + ':' + J(v.join('‖')) }))), m.size);
};
gen['data/reading/kanji.js'] = (f, s) => {
  const old = loadText(f, s).JP_KANJI;
  const nw = items('kanji:list').map(r => { const k = db.prepare('SELECT character FROM kanji WHERE id=?').get(r.item_id).character; return { k, t: J(k) + ':' + J(apply(dv.kanji(r.item_id), r.x.o)) }; });
  return header(templ(f, s, objEntries(old), nw), nw.length);
};
gen['data/loan.js'] = (f, s) => {
  const old = loadText(f, s).LOAN;
  const nw = items('loan:list').map(r => { const k = db.prepare('SELECT katakana FROM loanwords WHERE id=?').get(r.item_id).katakana; return { k, t: J(k) + ':' + J(apply(dv.loan(r.item_id), r.x.o)) }; });
  return header(templ(f, s, objEntries(old), nw));
};

/* ───────────── 匯出 ───────────── */
const files = db.prepare(`SELECT b.file, b.sha256, r.raw FROM import_batches b JOIN raw_records r ON r.batch_id=b.id AND r.locator='$source' WHERE b.file LIKE 'data/%' OR b.file='kana-data.js' ORDER BY b.id`).all();
const result = [];
const toRoot = OUT === ROOT;
const ONLY = arg('--only') ? new Set(arg('--only').split(',')) : null;
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const inventory = new Set(fs.readdirSync(path.join(ROOT,'data'),{recursive:true}).filter(f=>f.endsWith('.js'))
  .map(f=>'data/'+f.replaceAll('\\','/')).concat('kana-data.js'));
const active = new Set(files.map(row=>row.file));
const missing = [...inventory].filter(f=>!active.has(f));
const extraFiles = [...active].filter(f=>!inventory.has(f));
let bad = 0;
if(missing.length || extraFiles.length) {
  console.error('✗ 教材清單不符，缺少 '+(missing.join('、')||'無')+'，多出 '+(extraFiles.join('、')||'無'));
  bad++;
  if(toRoot) throw Error('未套用，請先核對來源');
}
const refused=[], written=[];
for(const {file,sha256,raw} of files) {
  if(!/^data\/[\w./-]+\.js$/.test(file) && file!=='kana-data.js' || file.split('/').includes('..')) throw Error('非法教材路徑 '+file);
  if (!gen[file] && isWorldPack(file)) gen[file] = worldGen;
  const text = gen[file] ? gen[file](file, raw) : raw;
  const dest = path.join(OUT, file);
  result.push({file,mode:gen[file]?'資料表':'原樣',text});
  if (toRoot) {
    if (ONLY && !ONLY.has(file)) continue;
    const disk = fs.existsSync(dest) ? fs.readFileSync(dest, 'utf8') : null;
    const mine = (db.prepare('SELECT value FROM meta WHERE key=?').get('disk_sha:' + file) || {}).value;
    if (disk!==text) {
      if (disk!==null && sha(disk)!==sha256 && sha(disk)!==mine) refused.push(file);
      else written.push(file);
    }
  } else { fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.writeFileSync(dest, text); }
}
if (toRoot) {
  // 所有來源先通過保護檢查才開始寫入。被擋的批次也不能改掉詞典或待套用日期。
  if(ONLY) for(const f of ONLY) if(!active.has(f)) refused.push(f);
  if(refused.length) throw Error('未覆蓋，請先核對手改或缺少的來源：'+refused.join('、'));
  for(const r of result) if(written.includes(r.file)) fs.writeFileSync(path.join(ROOT,r.file),r.text);
  console.log(written.length ? `已寫入 data/：${written.join('、')}` : 'data/ 沒有需要更新的檔案');
}
const ov = db.prepare(`SELECT lc.code, COUNT(*) n, SUM(json_extract(ci.extra,'$.o') IS NOT NULL) o FROM content_items ci JOIN learning_contents lc ON lc.id=ci.content_id WHERE lc.code LIKE 'lex:%' OR lc.code LIKE 'dict:%' OR lc.code IN ('senses:list','kanji:list','loan:list','gram:list') GROUP BY lc.code ORDER BY lc.id`).all();
console.log(`匯出 ${result.length} 個檔到 ${path.relative(ROOT, OUT) || '.'}：由資料表產生 ${result.filter(r => r.mode === '資料表').length}、原樣 ${result.filter(r => r.mode === '原樣').length}`);
NOTE.forEach(n => console.log('⚠ ' + n));
console.log('差異覆蓋（推導不出原樣、需人工整理的資料列）：' + ov.map(r => `${r.code} ${r.o}/${r.n}`).join('、'));

/* ───────────── 驗證 ───────────── */
if (has('--verify')) {
  const A = sandbox(), B = sandbox(); let same = 0; const diffFiles = [];
  for (const r of result) {
    const disk = fs.readFileSync(path.join(ROOT, r.file), 'utf8');
    if (disk === r.text) same++; else diffFiles.push(r.file);
    loadText(r.file, disk, A); loadText(r.file, r.text, B);
  }
  const keys = Object.keys(A).filter(k => !ENV.has(k)); const badG = keys.filter(k => ser(A[k]) !== ser(B[k]));
  const extra = Object.keys(B).filter(k => !ENV.has(k) && !(k in A));
  console.log(`${badG.length || extra.length ? '✗' : '✓'} 全域變數 deep-equal：${keys.length - badG.length}/${keys.length}${badG.length ? '，不同：' + badG.join('、') : ''}${extra.length ? '，多出：' + extra.join('、') : ''}`);
  console.log(`${diffFiles.length ? '✗' : '✓'} 檔案位元組相同：${same}/${result.length}${diffFiles.length ? '（有差異：' + diffFiles.join('、') + '）' : ''}`);
  bad += badG.length + extra.length + diffFiles.length;
}
if(!ONLY) {
  const catalog=exportCatalog(db,OUT);
  if (catalog.words) {
    console.log(`延伸詞典：${catalog.words} 筆，${catalog.files} 個分片與說明檔`);
    if(has('--verify') && !toRoot){
      const dir=path.join(OUT,'data/dictionary'), live=path.join(ROOT,'data/dictionary');
      const names=['manifest.json','README.md',...Object.keys(JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'),'utf8')).files)];
      const changed=names.filter(f=>!fs.existsSync(path.join(live,f)) || !fs.readFileSync(path.join(live,f)).equals(fs.readFileSync(path.join(dir,f))));
      if(fs.existsSync(live)) for(const f of fs.readdirSync(live)) if(/^(words|index)-.*\.json$/.test(f) && !names.includes(f)) changed.push(f);
      console.log(`${changed.length?'✗':'✓'} 詞典分片與說明檔 ${names.length} 份，差異 ${changed.length}${changed.length?'（'+changed.slice(0,8).join('、')+'）':''}`);
      bad+=changed.length;
    }
  } else if (fs.existsSync(path.join(ROOT,'data/dictionary/manifest.json'))) {
    console.error('✗ 資料庫缺少延伸詞典，不能將此批次標為已套用');bad++;
  }
}
if (has('--test')) {
  const tests=['check-sources','check-version','check-world','test-activity','test-cover','test-gloss','test-lexid','test-nav','test-quiz','test-reading','test-romaji','test-v18','test-jptext'];
  // 不複製工作樹、帳號目錄、預錄音檔或資料庫。只從本次產物取得教材 JS，漏匯時不能靠原檔補上。
  const v=fs.mkdtempSync(path.join(ROOT,'db/.verify-'));
  let fail=0;
  try {
    const copy=f=>{ const dst=path.join(v,f); fs.mkdirSync(path.dirname(dst),{recursive:true}); fs.cpSync(path.join(ROOT,f),dst,{recursive:true}); };
    for(const f of ['js','css','sw.js','docs/資料來源.md',...fs.readdirSync(ROOT).filter(f=>f.endsWith('.html'))]) copy(f);
    if(fs.existsSync(path.join(ROOT,'vendor'))) copy('vendor');
    for(const t of tests) copy('tools/'+t+'.mjs');
    copy('tools/test-jptext.base.txt');
    for (const r of result) {
      const dest=path.join(v,r.file);
      fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,r.text);
    }
    for (const t of tests) {
      const p=spawnSync(process.execPath,[path.join(v,'tools',t+'.mjs')],{cwd:v,encoding:'utf8'});
      const lines=((p.stdout||'')+(p.stderr||'')).trim().split('\n').filter(l=>!/ExperimentalWarning|--trace-warnings/.test(l));
      const ok=!p.error && p.status===0;
      if(!ok) fail++;
      const msg=ok ? lines.at(-1) : p.error?.message || lines.find(l=>/Error:|✗/.test(l)) || lines.slice(-4).join(' ');
      console.log(`${ok?'✓':'✗'} ${t}：${(msg||'').replace(/^[✓✗]\s*/,'')}`);
    }
  } finally { fs.rmSync(v,{recursive:true,force:true}); }
  console.log(fail?`✗ 用匯出檔跑測試：${fail}/${tests.length} 失敗`:`✓ 用匯出檔跑測試：${tests.length}/${tests.length} 通過`);
  bad+=fail;
}
if(toRoot && !bad && !process.exitCode) {
  // 已核對相同的檔案也要記住雜湊，否則下一次套用時會誤認為手動修改。
  const put=db.prepare('INSERT OR REPLACE INTO meta(key,value) VALUES (?,?)');
  db.exec('BEGIN');
  try {
    for(const r of result) if(!ONLY||ONLY.has(r.file)) put.run('disk_sha:'+r.file,sha(r.text));
    if(!ONLY) put.run('last_apply_at',new Date().toISOString());
    db.exec('COMMIT');
  } catch(e) { db.exec('ROLLBACK');throw e; }
}
db.close();
process.exit(bad || process.exitCode ? 1 : 0);
