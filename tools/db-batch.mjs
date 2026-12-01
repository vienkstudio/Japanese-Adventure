// 內容資料庫・整批加入內容（第 6 階段）：把 JSONL 檔的每一行套進資料庫，寫 change_log，新內容一律「待審核」。
// 用法：node tools/db-batch.mjs <檔.jsonl> [--actor 名字] [--dry]
//   --dry 只檢查、不寫入。寫入後要「套用到 data/」（node tools/db-export.mjs --out .）前端才看得到。
// 每行一個物件，op：
//   {"op":"gex","g":"g:〜てもいい","jp":"…","zh":"…"}        文法多加一句例句（grammar-ex.js 的 GEX，排在 ex 之後，最多 9 句）
//   {"op":"gcmp","a":"g:〜ために","b":"g:〜ように","note":"…"}  易混淆文法比較（grammar-ex.js 的 GCMP）
//   {"op":"kanji","ch":"僧","zh":"…"}                          補漢字中文字義（kanji.js）
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url'; import { DatabaseSync } from 'node:sqlite';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const FILE = process.argv[2], DRY = process.argv.includes('--dry'), ACTOR = arg('--actor') || 'batch';
if (!FILE || !fs.existsSync(FILE)) { console.error('用法：node tools/db-batch.mjs <檔.jsonl> [--actor 名字] [--dry]'); process.exit(1); }
const db = new DatabaseSync(path.join(ROOT, 'db/japanese.sqlite')); db.exec('PRAGMA foreign_keys = ON');
const one = (s, ...a) => db.prepare(s).get(...a), run = (s, ...a) => db.prepare(s).run(...a);
const now = new Date().toISOString();
const normP = s => String(s || '').replace(/[\s　]+/g, '').replace(/[。．.！!？?…]+$/, '');
const SELF = one(`SELECT id FROM sources WHERE code='self'`).id;
const log = (type, id, key, op, before, after) => run('INSERT INTO change_log(entity_type, entity_id, entity_key, op, before, after, actor, at) VALUES (?,?,?,?,?,?,?,?)', type, id, key, op, before == null ? null : JSON.stringify(before), JSON.stringify(after), ACTOR, now);
const G = l => { const g = one('SELECT id, jlpt, pattern FROM grammar WHERE learn_id=?', l); if (!g) throw new Error('找不到文法 ' + l); return g; };

const st = { ok: 0, skip: 0, err: [] }, by = {};
const lines = fs.readFileSync(FILE, 'utf8').split(/\r?\n/).filter(l => l.trim() && !l.startsWith('//'));
db.exec('BEGIN');
lines.forEach((l, i) => {
  try {
    const o = JSON.parse(l); by[o.op] = (by[o.op] || 0) + 1;
    if (o.op === 'gex') {
      const g = G(o.g), jp = String(o.jp || '').trim(), zh = String(o.zh || '').trim(), norm = normP(jp);
      if (!jp || !zh) throw new Error('日文、中文都要填');
      const have = db.prepare(`SELECT s.norm, sg.sort FROM sentence_grammar sg JOIN sentences s ON s.id=sg.sentence_id WHERE sg.grammar_id=? AND sg.role='example' AND sg.sort<10`).all(g.id);
      if (have.some(h => h.norm === norm)) { st.skip++; return; }
      const sort = Math.max(0, ...have.map(h => h.sort)) + 1; if (sort > 9) throw new Error(o.g + ' 例句已滿 9 句');
      const s = one('SELECT id FROM sentences WHERE norm=? AND zh IS ?', norm, zh)
        || { id: Number(run('INSERT INTO sentences(jp, zh, norm, jlpt, learn_id, source_id) VALUES (?,?,?,?,?,?)', jp, zh, norm, g.jlpt, 'p:' + norm, SELF).lastInsertRowid) };
      run(`INSERT INTO sentence_grammar(sentence_id, grammar_id, role, sort) VALUES (?,?,'example',?)`, s.id, g.id, sort);
      log('grammar', g.id, o.g, 'update', null, { example: [jp, zh], sort });
    } else if (o.op === 'gcmp') {
      const a = G(o.a), b = G(o.b); if (a.id === b.id) throw new Error('同一條文法');
      if (!String(o.note || '').trim()) throw new Error('差別說明不能空白');
      if (one(`SELECT 1 FROM grammar_relations WHERE kind='confusable' AND ((from_id=? AND to_id=?) OR (from_id=? AND to_id=?))`, a.id, b.id, b.id, a.id)) { st.skip++; return; }
      const sort = (one(`SELECT MAX(sort) m FROM grammar_relations WHERE kind='confusable'`).m ?? -1) + 1;
      run(`INSERT INTO grammar_relations(from_id, to_id, kind, auto, sort, note) VALUES (?,?,'confusable',0,?,?)`, a.id, b.id, sort, o.note.trim());
      log('grammar', a.id, o.a, 'update', null, { confusable: o.b, note: o.note.trim() });
    } else if (o.op === 'kanji') {
      const k = one('SELECT id, zh FROM kanji WHERE character=?', o.ch); if (!k) throw new Error('找不到漢字 ' + o.ch);
      if (k.zh) { st.skip++; return; }
      run(`UPDATE kanji SET zh=?, review_status='待審核' WHERE id=?`, String(o.zh).trim(), k.id);
      log('kanji', k.id, o.ch, 'update', { zh: k.zh }, { zh: String(o.zh).trim() });
    } else throw new Error('不支援的 op：' + o.op);
    st.ok++;
  } catch (e) { st.err.push(`第 ${i + 1} 行：${e.message}`); }
});
if (DRY || st.err.length) db.exec('ROLLBACK'); else db.exec('COMMIT');
db.close();
console.log(`${st.err.length ? '✗' : '✓'} ${path.basename(FILE)}：${Object.entries(by).map(([k, v]) => k + ' ' + v).join('、')}；套用 ${st.ok}、已存在略過 ${st.skip}${DRY ? '（--dry，未寫入）' : st.err.length ? '（有錯誤，全部未寫入）' : ''}`);
st.err.slice(0, 30).forEach(e => console.log('  ' + e));
process.exit(st.err.length ? 1 : 0);
