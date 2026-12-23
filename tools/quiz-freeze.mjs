// 題目固化（第 6 階段）：用前端出題程式（js/challenge.js）產生一批固定題目，寫進資料庫 questions（code 'bank:…'），
// 之後由 db-export 輸出 data/quiz-bank.js（window.QUIZ_BANK），可以逐題審核、統計誤答率。前端目前還沒有使用這份題庫（第 7 階段接上）。
// 用法：node tools/quiz-freeze.mjs [--n 10] [--seed 20261126] [--replace]
//   每個等級 × 每種題型產生 n 題；用固定亂數種子，同樣的資料會產生同樣的題目。Challenge.problems 檢出問題的題目不收。
//   題庫已存在時要加 --replace 才會整批換掉（換掉會讓人工審核過的題目一起重產，先確認）。
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url'; import { DatabaseSync } from 'node:sqlite';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const N = +(arg('--n') || 10), SEED = +(arg('--seed') || 20261126);
const state = { learn: {}, xp: 0, cleared: {}, chal: {} };
const App = {
  state, esc: s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]),
  register() { }, save() { }, onChange() { }, onMigrate() { }, loadScript: () => Promise.resolve(),
  ruby: (jp, kana) => String(jp) + (kana && kana !== jp ? '（' + kana + '）' : ''), profile: () => ({ lv: 'n3', goals: ['exam'] }), stars: () => 0, shuffle: a => a.slice(), today: () => '2026-11-26', reward: () => ({ gained: 0 }),
};
const ctx = { console, App, setTimeout: f => { f(); return 0; }, clearTimeout() { }, localStorage: { getItem: () => null, setItem() { } }, document: { addEventListener() { }, dispatchEvent() { } }, CustomEvent: class { } };
ctx.window = ctx; vm.createContext(ctx);
// 固定亂數（mulberry32）
vm.runInContext(`(function(){ let a = ${SEED} >>> 0; Math.random = function(){ a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; })();`, ctx);
['js/learn.js', 'data/mind/conj.js', 'data/mind/grammar.js', 'data/mind/lex-n5.js', 'data/mind/lex-n4.js', 'data/mind/lex-n3.js', 'data/mind/lex-n2.js', 'data/mind/lex-n1.js', 'data/reading/daily.js', 'js/jp-text.js', 'js/challenge.js']
  .forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f }));
const { Challenge } = ctx;

const unesc = s => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const text = h => unesc(String(h || '').replace(/<span class="ch-slot star">★<\/span>/g, '★').replace(/<span class="ch-slot[^"]*"><\/span>/g, '＿').replace(/<span class="ch-blank">[^<]*<\/span>/g, '（　　）')
  .replace(/<br\s*\/?>/g, '\n').replace(/<\/(p|div)>/g, '\n').replace(/<[^>]+>/g, '')).replace(/[ \t]+\n/g, '\n').replace(/\n{2,}/g, '\n').trim();
const TYPE = k => k === 'form' ? 'fill' : k === 'order' ? 'order' : /^(daily|para)$/.test(k) ? 'reading' : /^l/.test(k) ? 'listen' : 'choice';
const KINDS = ['mean', 'kanji', 'spell', 'ctx', 'gmean', 'form', 'order', 'sent', 'daily', 'para', 'lword', 'ljp', 'lsent', 'lpara'];

const out = []; let bad = 0;
for (const L of ['N5', 'N4', 'N3', 'N2', 'N1']) for (const k of KINDS) {
  const qs = Challenge.makeQuestions(L, [k], N).filter(q => q.k === k);
  let i = 0;
  for (const q of qs) {
    if (Challenge.problems(q, L).length) { bad++; continue; }
    const zh = (String(q.body).match(/<p class="muted center">([\s\S]*?)<\/p>/) || [])[1];
    const body = String(q.body).replace(/<p class="muted center">[\s\S]*?<\/p>/, '');
    out.push({ code: `bank:${L}:${k}:${++i}`, k, lv: L, ask: q.ask, stem: /^l/.test(k) ? (q.say || '') : text(body), zh: zh ? text(zh) : null, opts: q.opts.map(String), ans: q.ans, ref: q.id || null, exp: text(q.explain) });
  }
}

const db = new DatabaseSync(path.join(ROOT, 'db/japanese.sqlite')); db.exec('PRAGMA foreign_keys = ON');
const have = db.prepare(`SELECT COUNT(*) c FROM questions WHERE code LIKE 'bank:%'`).get().c;
if (have && !process.argv.includes('--replace')) { console.error(`✗ 題庫已有 ${have} 題；要整批重產請加 --replace`); process.exit(1); }
const self = db.prepare(`SELECT id FROM sources WHERE code='self'`).get().id;
db.exec('BEGIN');
db.prepare(`DELETE FROM questions WHERE code LIKE 'bank:%'`).run();
const insQ = db.prepare(`INSERT INTO questions(code, type, jlpt, prompt, stem, stem_zh, explanation, ref, is_generated, source_id) VALUES (?,?,?,?,?,?,?,?,1,?)`);
const insO = db.prepare(`INSERT INTO question_options(question_id, ord, text, is_correct) VALUES (?,?,?,?)`);
for (const q of out) {
  const id = Number(insQ.run(q.code, TYPE(q.k), q.lv, q.ask, q.stem, q.zh, q.exp, q.ref, self).lastInsertRowid);
  q.opts.forEach((o, j) => insO.run(id, j, o, j === q.ans ? 1 : 0));
}
db.prepare('INSERT INTO change_log(entity_type, entity_id, entity_key, op, before, after, actor, at) VALUES (?,?,?,?,?,?,?,?)')
  .run('questions', 0, 'bank', have ? 'update' : 'insert', have ? JSON.stringify({ count: have }) : null, JSON.stringify({ count: out.length, n: N, seed: SEED }), 'quiz-freeze', new Date().toISOString());
db.exec('COMMIT'); db.close();
const by = {}; out.forEach(q => by[q.lv] = (by[q.lv] || 0) + 1);
console.log(`✓ 題庫：${out.length} 題（${Object.entries(by).map(([k, v]) => k + ' ' + v).join('、')}）；Challenge.problems 剔除 ${bad} 題。執行 node tools/db-export.mjs --out . 產生 data/quiz-bank.js`);
