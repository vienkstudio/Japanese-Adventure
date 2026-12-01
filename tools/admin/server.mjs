// 內容資料庫・管理後台（第 4 階段 MVP）：只在本機 127.0.0.1 執行，不放進網站、不進 sw.js。
// 啟動：node tools/admin/server.mjs [--port 8790]，瀏覽器開 http://127.0.0.1:8790/
// 功能：搜尋、編輯（詞彙、文法、例句、漢字、外來語）、新增詞彙／文法、加入／移出／換詞表（換等級）、停用、
//       審核清單、匯出驗證／測試／套用到 data/、重建資料庫、備份還原、修改紀錄。
// 第 5 階段起資料庫是唯一來源：改完一定要「套用到 data/」前端才看得到；還有沒套用的修改時，重建資料庫會被拒絕。
import http from 'http'; import fs from 'fs'; import path from 'path'; import { spawn } from 'child_process';
import { fileURLToPath } from 'url'; import { DatabaseSync } from 'node:sqlite';
import { parseCSV, toCSV, REVIEW_COLS, REVIEW_STATUS } from '../db-lib.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const PORT = +(arg('--port') || 8790);
const DB_PATH = path.join(ROOT, 'db/japanese.sqlite');
const CSV_PATH = path.join(ROOT, 'db/reviews.csv');
const BACKUP = path.join(ROOT, 'db/backup');
let db = null;
const open = () => { db = new DatabaseSync(DB_PATH); db.exec('PRAGMA foreign_keys = ON'); };
const close = () => { if (db) { db.close(); db = null; } };
if (!fs.existsSync(DB_PATH)) { console.error('✗ 找不到資料庫，先跑 node tools/db-import.mjs'); process.exit(1); }
open();
const all = (sql, ...a) => db.prepare(sql).all(...a);
const one = (sql, ...a) => db.prepare(sql).get(...a);
const now = () => new Date().toISOString();
const hira = s => String(s || '').replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
const kata = s => String(s || '').replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x60));
const catId = (scheme, code) => code ? (one('SELECT id FROM categories WHERE scheme=? AND code=?', scheme, code) || {}).id ?? (() => { throw new Error(`沒有這個分類：${scheme} ${code}`); })() : null;
const meta = (k, v) => v === undefined ? (one('SELECT value FROM meta WHERE key=?', k) || {}).value : db.prepare('INSERT OR REPLACE INTO meta(key,value) VALUES (?,?)').run(k, v);

/* ───────────── 實體定義 ───────────── */
const STATUS = ['已審', '待審核', '需修正', '停用'];
const opts = scheme => all('SELECT code, name FROM categories WHERE scheme=? ORDER BY sort, id', scheme).map(r => [r.code, r.code === r.name ? r.code : r.code + ' ' + r.name]);
// 欄位：k 鍵、label、t 型別（text/area/select/bool/num）、ro 唯讀、col 對應匯出欄（清除差異覆蓋用）
const ENT = {
  vocabulary: {
    label: '詞彙', table: 'vocabulary',
    fields: () => [
      { k: 'headword', label: '字面', col: { lex: 0, dict: 0 } }, { k: 'reading', label: '讀音', col: { lex: 1, dict: 1 } },
      { k: 'zh', label: '中文（本站釋義）', col: { lex: 2 } }, { k: 'pos', label: '詞性', t: 'select', opts: [['', '（無）'], ...opts('pos')], col: { lex: 3, dict: 3 } },
      { k: 'verb_group', label: '活用類', t: 'select', opts: [['', '（無）'], ['1', '1 一類'], ['2', '2 二類'], ['3', '3 三類'], ['s', 's サ變']], col: { lex: 4, dict: 4 } },
      { k: 'wh', label: '人事時地物', t: 'select', opts: [['', '（無）'], ...opts('wh')], col: { lex: 5 } },
      { k: 'scenes', label: '場景（逗號分隔，第一個為主）', col: { lex: 6 } }, { k: 'is_core', label: '本站常用', t: 'bool', col: { lex: 7 } },
      { k: 'romaji', label: '羅馬字' }, { k: 'hint', label: '諧音提示' }, { k: 'emoji', label: 'emoji' }, { k: 'usage_note', label: '用法說明' },
      { k: 'review_status', label: '審核狀態', t: 'select', opts: STATUS.map(s => [s, s]) },
      { k: 'jlpt', label: 'JLPT（由所在詞表決定，用下方「詞表」換等級）', ro: 1 }, { k: 'learn_id', label: '學習 ID（改字面時自動更新並寫別名）', ro: 1 }, { k: 'source', label: '來源', ro: 1 },
    ],
    get(id) {
      const v = one(`SELECT v.*, p.code pos, s.code source FROM vocabulary v LEFT JOIN categories p ON p.id=v.pos_id JOIN sources s ON s.id=v.source_id WHERE v.id=?`, id); if (!v) return null;
      const cats = sch => all(`SELECT c.code FROM vocabulary_categories vc JOIN categories c ON c.id=vc.category_id WHERE vc.vocabulary_id=? AND c.scheme=? ORDER BY vc.sort, c.id`, id, sch).map(r => r.code);
      const zh = one(`SELECT zh FROM vocabulary_senses WHERE vocabulary_id=? AND sense_set='site' ORDER BY ord LIMIT 1`, id);
      return { ...v, verb_group: v.verb_group || '', pos: v.pos || '', zh: zh ? zh.zh : '', wh: cats('wh')[0] || '', scenes: cats('scene').join(',') };
    },
    set(id, k, val) {
      if (k === 'zh') {
        if (one(`SELECT 1 FROM vocabulary_senses WHERE vocabulary_id=? AND sense_set='site' AND ord=1`, id)) db.prepare(`UPDATE vocabulary_senses SET zh=? WHERE vocabulary_id=? AND sense_set='site' AND ord=1`).run(val, id);
        else db.prepare(`INSERT INTO vocabulary_senses(vocabulary_id, sense_set, ord, zh, source_id) VALUES (?,?,?,?,(SELECT id FROM sources WHERE code='self'))`).run(id, 'site', 1, val);
      } else if (k === 'pos') db.prepare('UPDATE vocabulary SET pos_id=? WHERE id=?').run(catId('pos', val), id);
      else if (k === 'wh') {
        db.prepare(`DELETE FROM vocabulary_categories WHERE vocabulary_id=? AND category_id IN (SELECT id FROM categories WHERE scheme='wh')`).run(id);
        if (val) db.prepare('INSERT INTO vocabulary_categories(vocabulary_id, category_id, is_primary) VALUES (?,?,1)').run(id, catId('wh', val));
      } else if (k === 'scenes') {
        db.prepare(`DELETE FROM vocabulary_categories WHERE vocabulary_id=? AND category_id IN (SELECT id FROM categories WHERE scheme='scene')`).run(id);
        String(val).split(',').map(s => s.trim()).filter(Boolean).forEach((s, i) => db.prepare('INSERT INTO vocabulary_categories(vocabulary_id, category_id, is_primary, sort) VALUES (?,?,?,?)').run(id, catId('scene', s), i ? 0 : 1, i));
      } else if (k === 'verb_group') db.prepare('UPDATE vocabulary SET verb_group=? WHERE id=?').run(val || null, id);
      else if (k === 'is_core') db.prepare('UPDATE vocabulary SET is_core=? WHERE id=?').run(val ? 1 : 0, id);
      else db.prepare(`UPDATE vocabulary SET ${k}=? WHERE id=?`).run(val === '' && k !== 'headword' && k !== 'reading' ? null : val, id);
    },
    warn(b, a) {
      const w = [];
      if (b.learn_id !== a.learn_id) w.push(`學習 ID 從「${b.learn_id}」改成「${a.learn_id}」，已寫進別名表（data/learn-alias.js）：學過的人套用到 data/ 後，舊進度會自動轉到新 ID。`);
      if (!a.reading) w.push('讀音不能空白。');
      return w;
    },
  },
  grammar: {
    label: '文法', table: 'grammar',
    fields: () => [
      { k: 'pattern', label: '句型', col: { gram: 'pat' } }, { k: 'zh', label: '中文', col: { gram: 'zh' } }, { k: 'connection', label: '接續', t: 'area', col: { gram: 'conn' } },
      { k: 'note', label: '說明', t: 'area', col: { gram: 'note' } }, { k: 'jlpt', label: 'JLPT', t: 'select', opts: ['N5', 'N4', 'N3', 'N2', 'N1'].map(x => [x, x]), col: { gram: 'lv' } },
      { k: 'category', label: '文法類別', t: 'select', opts: [['', '（無）'], ...opts('grammar_cat')], col: { gram: 'cat' } },
      { k: 'wh', label: '人事時地物', t: 'select', opts: [['', '（無）'], ...opts('wh')], col: { gram: 'wh' } },
      { k: 'register', label: '語體', t: 'select', opts: [['', '（無）'], ...['普通', '丁寧', '尊敬', '謙讓', '書面', '口語'].map(x => [x, x])] },
      { k: 'review_status', label: '審核狀態', t: 'select', opts: STATUS.map(s => [s, s]) },
      { k: 'learn_id', label: '學習 ID（凍結）', ro: 1 }, { k: 'ord', label: '學習順序', ro: 1 },
    ],
    get(id) { const g = one(`SELECT g.*, c.code category, w.code wh FROM grammar g LEFT JOIN categories c ON c.id=g.category_id LEFT JOIN categories w ON w.id=g.wh_id WHERE g.id=?`, id); return g && { ...g, category: g.category || '', wh: g.wh || '', note: g.note || '', register: g.register || '' }; },
    set(id, k, val) {
      if (k === 'category') db.prepare('UPDATE grammar SET category_id=? WHERE id=?').run(catId('grammar_cat', val), id);
      else if (k === 'wh') db.prepare('UPDATE grammar SET wh_id=? WHERE id=?').run(catId('wh', val), id);
      else db.prepare(`UPDATE grammar SET ${k}=? WHERE id=?`).run(val === '' && ['note', 'register'].includes(k) ? null : val, id);
    },
    warn(b, a) { return b.pattern !== a.pattern ? ['句型改了，但學習 ID 凍結不變（前端仍用舊 ID 記進度）。'] : []; },
  },
  sentences: {
    label: '例句', table: 'sentences',
    fields: () => [
      { k: 'jp', label: '日文', t: 'area' }, { k: 'reading', label: '讀音' }, { k: 'romaji', label: '羅馬字' }, { k: 'zh', label: '中文', t: 'area' },
      { k: 'use_note', label: '使用時機' }, { k: 'hint', label: '提示' }, { k: 'review_status', label: '審核狀態', t: 'select', opts: STATUS.map(s => [s, s]) },
      { k: 'learn_id', label: '學習 ID（凍結）', ro: 1 }, { k: 'norm', label: '比對鍵', ro: 1 },
    ],
    get(id) { const s = one('SELECT * FROM sentences WHERE id=?', id); return s && { ...s, reading: s.reading || '', romaji: s.romaji || '', zh: s.zh || '', use_note: s.use_note || '', hint: s.hint || '' }; },
    set(id, k, val) {
      db.prepare(`UPDATE sentences SET ${k}=? WHERE id=?`).run(val === '' && k !== 'jp' ? null : val, id);
      if (k === 'jp') db.prepare('UPDATE sentences SET norm=? WHERE id=?').run(String(val).replace(/[\s　]+/g, '').replace(/[。．.！!？?…]+$/, ''), id);
    },
    warn(b, a) { return []; },
    clear(id) { return all(`SELECT grammar_id id FROM sentence_grammar WHERE sentence_id=? AND role='example' AND sort=0`, id).map(r => ['grammar', r.id, ['ex']]); },
  },
  kanji: {
    label: '漢字', table: 'kanji',
    fields: () => [{ k: 'character', label: '漢字', ro: 1 }, { k: 'onyomi', label: '音讀（平假名，逗號分隔）', col: { kanji: 0 } }, { k: 'kunyomi', label: '訓讀', col: { kanji: 1 } }, { k: 'zh', label: '中文字義', col: { kanji: 2 } }, { k: 'grade', label: '年級', t: 'num', col: { kanji: 3 } }, { k: 'review_status', label: '審核狀態', t: 'select', opts: STATUS.map(s => [s, s]) }],
    get(id) { const k = one('SELECT * FROM kanji WHERE id=?', id); return k && { ...k, onyomi: k.onyomi || '', kunyomi: k.kunyomi || '', zh: k.zh || '' }; },
    set(id, k, val) { db.prepare(`UPDATE kanji SET ${k}=? WHERE id=?`).run(k === 'grade' ? (val === '' ? null : +val) : (val === '' ? null : val), id); },
    warn() { return []; },
  },
  loanwords: {
    label: '外來語', table: 'loanwords',
    fields: () => [{ k: 'katakana', label: '片假名', ro: 1 }, { k: 'lang', label: '語源', t: 'select', opts: opts('loan_lang'), col: { loan: 0 } }, { k: 'origin', label: '原文', col: { loan: 1 } }, { k: 'note', label: '備註', col: { loan: 2 } }],
    get(id) { const l = one('SELECT l.*, c.code lang FROM loanwords l LEFT JOIN categories c ON c.id=l.lang_id WHERE l.id=?', id); return l && { ...l, origin: l.origin || '', note: l.note || '' }; },
    set(id, k, val) { if (k === 'lang') db.prepare('UPDATE loanwords SET lang_id=? WHERE id=?').run(catId('loan_lang', val), id); else db.prepare(`UPDATE loanwords SET ${k}=? WHERE id=?`).run(val === '' ? null : val, id); },
    warn() { return []; },
  },
  // 冒險世界（第 8 階段）：街區、店家。內容放在 learning_contents.payload（同 data/world 的物件），匯出時只重寫改過的物件
  world: {
    label: '冒險世界', table: 'learning_contents',
    fields: () => [
      { k: 'code', label: '代碼', ro: 1 }, { k: 'kind', label: '類型', ro: 1 }, { k: 'region', label: '地區', ro: 1 },
      { k: 'name', label: '名稱（中文）' }, { k: 'jp', label: '日文名稱' }, { k: 'kana', label: '讀音' }, { k: 'icon', label: '圖示（emoji）' },
      { k: 'desc', label: '說明', t: 'area' },
      { k: 'tips', label: '小提示（店家；一行一條）', t: 'area' },
      { k: 'items', label: '商品（店家；JSON 陣列，每筆至少 id、jp、kana、zh、price）', t: 'area' },
    ],
    get(id) {
      const r = one(`SELECT id, code, kind, payload, raw_id FROM learning_contents WHERE id=? AND kind IN ('shop','district') AND code LIKE 'world:%'`, id); if (!r) return null;
      const p = JSON.parse(r.payload || '{}');
      return { id: r.id, code: r.code, kind: r.kind === 'shop' ? '店家' : '街區', region: p.region || '', raw_id: r.raw_id, name: p.name || '', jp: p.jp || '', kana: p.kana || '', icon: p.icon || '', desc: p.desc || '',
        tips: Array.isArray(p.tips) ? p.tips.join('\n') : '', items: Array.isArray(p.items) ? '[\n' + p.items.map(x => '  ' + JSON.stringify(x)).join(',\n') + '\n]' : '' };
    },
    set(id, k, val) {
      const r = one('SELECT kind, payload FROM learning_contents WHERE id=?', id), p = JSON.parse(r.payload || '{}');
      if (k === 'tips' || k === 'items') {
        if (r.kind !== 'shop') throw new Error('街區沒有' + (k === 'tips' ? '小提示' : '商品'));
        if (k === 'tips') p.tips = String(val).split(/\r?\n/).map(s => s.trim()).filter(Boolean);
        else {
          let a; try { a = JSON.parse(val); } catch (e) { throw new Error('商品不是正確的 JSON：' + e.message); }
          if (!Array.isArray(a)) throw new Error('商品要是陣列 [ … ]');
          const ids = new Set();
          a.forEach((x, i) => {
            if (!x || typeof x !== 'object') throw new Error(`第 ${i + 1} 筆商品不是物件`);
            for (const f of ['id', 'jp', 'kana', 'zh']) if (!x[f]) throw new Error(`第 ${i + 1} 筆商品缺 ${f}`);
            if (typeof x.price !== 'number') throw new Error(`第 ${i + 1} 筆商品的 price 要是數字`);
            if (ids.has(x.id)) throw new Error('商品 id 重複：' + x.id); ids.add(x.id);
          });
          p.items = a;
        }
      } else {
        if ((k === 'name' || k === 'jp' || k === 'kana') && !String(val).trim()) throw new Error('名稱、日文、讀音不能空白');
        p[k] = val;
      }
      const col = { name: 'title', jp: 'title_jp', kana: 'reading', icon: 'icon', desc: 'description' }[k];
      db.prepare('UPDATE learning_contents SET payload=? WHERE id=?').run(JSON.stringify(p), id);
      if (col) db.prepare(`UPDATE learning_contents SET ${col}=? WHERE id=?`).run(val, id);
    },
    warn() { return ['套用到 data/ 時會自動跑 check-world（冒險世界資料檢查），0 錯誤才算完成。']; },
  },
};
const ITEM_TYPE = { vocabulary: 'vocabulary', grammar: 'grammar', kanji: 'kanji', loanwords: 'loanword', sentences: 'sentence' };
const family = code => code.startsWith('lex:') ? 'lex' : code.startsWith('dict:') ? 'dict' : code === 'gram:list' ? 'gram' : code === 'kanji:list' ? 'kanji' : code === 'loan:list' ? 'loan' : code === 'senses:list' ? 'senses' : null;

function usage(type, id) {
  if (!ITEM_TYPE[type]) return [];
  return all(`SELECT lc.code, lc.title, ci.role, ci.sort, ci.extra FROM content_items ci JOIN learning_contents lc ON lc.id=ci.content_id WHERE ci.item_type=? AND ci.item_id=? ORDER BY lc.id, ci.sort`, ITEM_TYPE[type], id)
    .map(r => { const x = r.extra ? JSON.parse(r.extra) : {}; return { code: r.code, title: r.title, role: r.role, sort: r.sort, override: x.o || null, managed: !!family(r.code) }; });
}
// 修改的欄位如果被「差異覆蓋」蓋住，清掉那一欄的覆蓋，修改才會出現在匯出檔
function clearOverrides(type, id, keys) {
  if (!ITEM_TYPE[type]) return [];
  const fields = ENT[type].fields(); const note = [];
  for (const r of all(`SELECT ci.id, lc.code, ci.extra FROM content_items ci JOIN learning_contents lc ON lc.id=ci.content_id WHERE ci.item_type=? AND ci.item_id=? AND ci.extra LIKE '%"o"%'`, ITEM_TYPE[type], id)) {
    const fam = family(r.code); if (!fam) continue; const x = JSON.parse(r.extra); if (!x.o) continue;
    const cols = keys.map(k => (fields.find(f => f.k === k) || {}).col).filter(Boolean).map(c => c[fam]).filter(c => c !== undefined);
    if (!cols.length) continue;
    if (x.o.a) { cols.forEach(c => delete x.o.a[c]); if (!Object.keys(x.o.a).length) delete x.o; }
    else if (x.o.set) { cols.forEach(c => delete x.o.set[c]); if (!Object.keys(x.o.set).length && !(x.o.del || []).length) delete x.o; }
    else if ('v' in x.o) { note.push(`${r.code}#${''}：整列覆蓋，這次修改不會出現在匯出檔（要先整理覆蓋）`); continue; }
    db.prepare('UPDATE content_items SET extra=? WHERE id=?').run(Object.keys(x).length ? JSON.stringify(x) : null, r.id);
    note.push(`已清除 ${r.code} 的差異覆蓋欄位 ${cols.join(',')}`);
  }
  return note;
}
function entity(type, id) {
  const E = ENT[type]; if (!E) throw new Error('不支援的類型：' + type);
  const v = E.get(id); if (!v) return null;
  const KEY = { vocabulary: `headword||'|'||reading`, grammar: 'learn_id', kanji: 'character', sentences: 'norm', loanwords: 'katakana', world: 'code' }[type];
  const raw = v.raw_id ? (one('SELECT r.locator, r.raw, b.file FROM raw_records r JOIN import_batches b ON b.id=r.batch_id WHERE r.id=?', v.raw_id) || null) : null;
  const ex = {};
  if (type === 'vocabulary') {
    ex.senses = all(`SELECT sense_set, ord, zh, (SELECT code FROM sources WHERE id=source_id) src FROM vocabulary_senses WHERE vocabulary_id=? ORDER BY sense_set='site' DESC, sense_set, ord`, id);
    ex.forms = all('SELECT form, reading, kind FROM vocabulary_forms WHERE vocabulary_id=?', id);
    ex.levels = all('SELECT s.code src, r.jlpt FROM vocabulary_level_refs r JOIN sources s ON s.id=r.source_id WHERE r.vocabulary_id=?', id);
  }
  if (type === 'grammar') {
    ex.examples = all(`SELECT s.id, s.jp, s.zh, sg.sort FROM sentence_grammar sg JOIN sentences s ON s.id=sg.sentence_id WHERE sg.grammar_id=? ORDER BY sg.sort`, id);
    ex.relations = all(`SELECT r.kind, g.id, g.pattern, g.jlpt FROM grammar_relations r JOIN grammar g ON g.id=r.to_id WHERE r.from_id=? ORDER BY r.kind, r.sort`, id);
  }
  if (type === 'sentences') ex.grammar = all(`SELECT g.id, g.pattern, sg.role, sg.sort FROM sentence_grammar sg JOIN grammar g ON g.id=sg.grammar_id WHERE sg.sentence_id=?`, id);
  return {
    type, id, label: E.label, values: v, fields: E.fields(), raw, usage: usage(type, id), ...ex,
    reviews: all(`SELECT review_key, detected_by, issue, field, detail, suggested, status, reviewer, note FROM editorial_reviews WHERE entity_type=? AND entity_id=? ORDER BY detected_by`, type, id),
    changes: all(`SELECT op, before, after, actor, at FROM change_log WHERE entity_type=? AND entity_id=? ORDER BY id DESC LIMIT 20`, type, id),
  };
}
function update(type, id, fields, actor) {
  const E = ENT[type]; if (!E) throw new Error('不支援的類型：' + type);
  const defs = E.fields(); const before = E.get(id); if (!before) throw new Error('找不到這一筆');
  const keys = Object.keys(fields).filter(k => { const f = defs.find(d => d.k === k); if (!f || f.ro) throw new Error('不能修改：' + k); return String(before[k] ?? '') !== String(fields[k] ?? ''); });
  if (!keys.length) return { changed: [], warnings: ['沒有變更'] };
  db.exec('BEGIN');
  try {
    keys.forEach(k => E.set(id, k, typeof fields[k] === 'string' ? fields[k].trim() : fields[k]));
    if (['vocabulary', 'grammar'].includes(type)) db.prepare(`UPDATE ${E.table} SET updated_at=? WHERE id=?`).run(now(), id);
    if (type === 'vocabulary' && (keys.includes('headword') || keys.includes('reading'))) relearn(id, before.learn_id);
    const after = E.get(id);
    const pick = o => Object.fromEntries(keys.map(k => [k, o[k]]));
    log(type, id, 'update', pick(before), pick(after), actor);
    let notes = clearOverrides(type, id, keys);
    if (E.clear) for (const [t, gid, ks] of E.clear(id)) notes = notes.concat(clearOverrides(t, gid, ks));
    const warnings = E.warn(before, after);
    if (type !== 'world' && !usage(type, id).some(u => u.managed) && !(E.clear && E.clear(id).length) && !(type === 'sentences' && one("SELECT 1 FROM sentence_grammar WHERE sentence_id=? AND role='example' AND sort<10", id))) warnings.push('這一筆目前只出現在「原樣輸出」的檔案（場景、商務、閱讀…），修改要等之後的階段才會出現在前端。');
    db.exec('COMMIT');
    return { changed: keys, warnings, notes };
  } catch (e) { db.exec('ROLLBACK'); throw /UNIQUE/.test(e.message) ? new Error('已經有一筆相同的資料（例：同字面、同讀音、同詞性的詞），不能改成重複的') : e; }
}

/* ───────────── 學習 ID 別名（第 7 階段） ───────────── */
// 詞彙字面或讀音改了：依前端 js/learn.js vid() 的規則算新 ID；和舊的不同就寫 learn_id_aliases（舊→新），前端載入 data/learn-alias.js 後把舊進度搬過去
function vidOf(id) {
  const v = one('SELECT headword, reading FROM vocabulary WHERE id=?', id), hw = v.headword, rd = hira(v.reading);
  // 同字面在詞表裡有別的讀音時，詞表中第一個讀音用 v:字面，其他用 v:字面|讀音
  const first = one(`SELECT v.reading FROM content_items ci JOIN learning_contents lc ON lc.id=ci.content_id JOIN vocabulary v ON v.id=ci.item_id
    WHERE lc.code LIKE 'lex:%' AND ci.item_type='vocabulary' AND v.headword=? AND v.reading<>v.headword ORDER BY lc.sort, ci.sort LIMIT 1`, hw);
  const homo = one(`SELECT COUNT(DISTINCT v.reading) n FROM content_items ci JOIN learning_contents lc ON lc.id=ci.content_id JOIN vocabulary v ON v.id=ci.item_id
    WHERE lc.code LIKE 'lex:%' AND ci.item_type='vocabulary' AND v.headword=? AND v.reading<>v.headword`, hw).n > 1;
  return homo && first && hira(first.reading) !== rd && rd !== hw ? `v:${hw}|${rd}` : 'v:' + hw;
}
function relearn(id, old) {
  const nw = vidOf(id); if (!old || nw === old) return;
  db.prepare('UPDATE learn_id_aliases SET new_id=? WHERE new_id=?').run(nw, old);   // 更早的別名直接指到最新
  db.prepare('DELETE FROM learn_id_aliases WHERE old_id=?').run(nw);                // 改回原樣時拿掉反向別名
  db.prepare('INSERT OR REPLACE INTO learn_id_aliases(old_id, new_id, at) VALUES (?,?,?)').run(old, nw, now());
  db.prepare('DELETE FROM learn_id_aliases WHERE old_id=new_id').run();
  db.prepare('UPDATE vocabulary SET learn_id=? WHERE id=?').run(nw, id);
}

/* ───────────── 修改紀錄・新增・清單（第 5 階段） ───────────── */
// entity_key：重建資料庫後用來重新對上 id（db-import 會依它搬移 change_log）
const KEYSQL = { vocabulary: `SELECT headword||'|'||reading k FROM vocabulary WHERE id=?`, grammar: 'SELECT learn_id k FROM grammar WHERE id=?', kanji: 'SELECT character k FROM kanji WHERE id=?', loanwords: 'SELECT katakana k FROM loanwords WHERE id=?', sentences: 'SELECT norm k FROM sentences WHERE id=?', editorial_reviews: 'SELECT review_key k FROM editorial_reviews WHERE id=?', world: 'SELECT code k FROM learning_contents WHERE id=?' };
function log(type, id, op, before, after, actor) {
  const k = KEYSQL[type] ? (one(KEYSQL[type], id) || {}).k ?? null : null;
  db.prepare('INSERT INTO change_log(entity_type, entity_id, entity_key, op, before, after, actor, at) VALUES (?,?,?,?,?,?,?,?)').run(type, id, k, op, before == null ? null : JSON.stringify(before), after == null ? null : JSON.stringify(after), actor || 'admin', now());
}
const LV5 = ['N5', 'N4', 'N3', 'N2', 'N1'];
// 後台可以加入的清單（由資料表產生的檔）。補充字典 dict:* 需要各自的義項，只能移出、不能從後台加入。
const LISTS = { vocabulary: LV5.map(l => ({ code: 'lex:' + l, title: `JLPT ${l} 詞表（data/mind/lex-${l.toLowerCase()}.js）` })), grammar: [{ code: 'gram:list', title: '文法（data/mind/grammar.js）' }] };
const ROLE = code => code.startsWith('lex:') ? 'lex' : code.startsWith('dict:') ? 'dict' : code === 'gram:list' ? 'gram' : null;
const cid = code => (one('SELECT id FROM learning_contents WHERE code=?', code) || {}).id;
const lists = (type, id) => all(`SELECT lc.code FROM content_items ci JOIN learning_contents lc ON lc.id=ci.content_id WHERE ci.item_type=? AND ci.item_id=? ORDER BY lc.id`, ITEM_TYPE[type], id).map(r => r.code).filter(c => ROLE(c));
// 其他文法的「先修／相關」指向這條時不能移出（前端會指到不存在的文法）
const gramRefs = id => all(`SELECT g.pattern, g.jlpt, r.kind FROM grammar_relations r JOIN grammar g ON g.id=r.from_id WHERE r.to_id=? AND r.from_id IN (SELECT ci.item_id FROM content_items ci WHERE ci.item_type='grammar' AND ci.content_id=?)`, id, cid('gram:list'));
function listAdd(type, id, code) {
  if (!(LISTS[type] || []).some(l => l.code === code)) throw new Error('不能加入這個清單：' + code);
  const c = cid(code);
  if (one('SELECT 1 FROM content_items WHERE content_id=? AND item_type=? AND item_id=?', c, ITEM_TYPE[type], id)) throw new Error('已經在 ' + code + ' 裡');
  const sort = (one('SELECT MAX(sort) m FROM content_items WHERE content_id=?', c).m ?? -1) + 1;   // 接在最後；x.n＝後台新增（匯出時沒有原檔位置）
  db.prepare('INSERT INTO content_items(content_id, item_type, item_id, role, sort, extra) VALUES (?,?,?,?,?,?)').run(c, ITEM_TYPE[type], id, ROLE(code), sort, JSON.stringify({ n: 1 }));
}
function listRemove(type, id, code) {
  if (!ROLE(code)) throw new Error('這個清單是原樣輸出的檔，後台不能移出：' + code);
  if (type === 'grammar' && code === 'gram:list') { const refs = gramRefs(id); if (refs.length) throw new Error('其他文法的先修／相關指向這條，先改掉它們：' + refs.map(r => `${r.jlpt} ${r.pattern}（${r.kind}）`).join('、')); }
  const n = db.prepare('DELETE FROM content_items WHERE content_id=? AND item_type=? AND item_id=?').run(cid(code), ITEM_TYPE[type], id).changes;
  if (!n) throw new Error('不在 ' + code + ' 裡');
}
// 詞彙的 JLPT＝所在詞表（多個時取最簡單的一級）
function syncJlpt(id) { const lv = lists('vocabulary', id).filter(c => c.startsWith('lex:')).map(c => c.slice(4)).sort((a, b) => LV5.indexOf(a) - LV5.indexOf(b))[0] || null; db.prepare('UPDATE vocabulary SET jlpt=?, updated_at=? WHERE id=?').run(lv, now(), id); }
function listOp(type, id, b, actor) {
  if (!['vocabulary', 'grammar'].includes(type)) throw new Error('這一類還不能調整清單');
  if (!ENT[type].get(id)) throw new Error('找不到這一筆');
  const before = { lists: lists(type, id) }; const warnings = [];
  db.exec('BEGIN');
  try {
    if (b.op === 'add') listAdd(type, id, b.code);
    else if (b.op === 'remove') listRemove(type, id, b.code);
    else if (b.op === 'move') { if (!ROLE(b.code) || !b.to || b.code === b.to) throw new Error('換到哪個詞表？'); listRemove(type, id, b.code); listAdd(type, id, b.to); }
    else if (b.op === 'retire') { before.lists.forEach(c => listRemove(type, id, c)); db.prepare(`UPDATE ${ENT[type].table} SET review_status='停用' WHERE id=?`).run(id); }
    else throw new Error('不支援的動作：' + b.op);
    if (type === 'vocabulary') syncJlpt(id);
    const after = { lists: lists(type, id) };
    if (b.op === 'retire') after.review_status = '停用';
    log(type, id, 'update', before, after, actor);
    if (['remove', 'retire'].includes(b.op) && !after.lists.some(c => c.startsWith('lex:') || c === 'gram:list')) warnings.push('已不在任何詞表／文法清單：學過的人進度還在，但前端找不到這一筆（不會出現在課程與字卡）。');
    if (type === 'vocabulary' && after.lists.filter(c => c.startsWith('lex:')).length > 1) warnings.push('這個詞同時在多個等級的詞表裡。');
    db.exec('COMMIT');
    return { changed: ['清單'], warnings, notes: [`${before.lists.join('、') || '（沒有）'} → ${after.lists.join('、') || '（沒有）'}`] };
  } catch (e) { db.exec('ROLLBACK'); throw e; }
}
// 新增：詞彙（加進一個 JLPT 詞表）、文法（加進 grammar.js）
const hiraOnly = s => /^[ぁ-ゖー]+$/.test(s);
function create(type, f, actor) {
  const t = k => String(f[k] ?? '').trim();
  const src = one(`SELECT id FROM sources WHERE code='self'`).id; const warnings = [];
  db.exec('BEGIN');
  try {
    let id;
    if (type === 'vocabulary') {
      const hw = t('headword'), rd = hira(t('reading') || hw), list = t('list') || 'lex:N5';
      if (!hw) throw new Error('字面不能空白');
      if (!hiraOnly(rd)) throw new Error('讀音要用平假名（例：たべる）');
      if (!LISTS.vocabulary.some(l => l.code === list)) throw new Error('要加入哪個詞表？');
      const pos = t('pos') || null, posId = pos ? catId('pos', pos) : null;
      const dup = one('SELECT id FROM vocabulary WHERE headword=? AND reading=? AND pos_id IS ?', hw, rd, posId);
      if (dup) throw new Error(`已經有這個詞（#${dup.id}），請直接把它加進詞表`);
      // 學習 ID：同字面已有別的讀音（在詞表裡）時用 v:字面|讀音（同 js/learn.js vid）
      const homo = one(`SELECT 1 FROM vocabulary v JOIN content_items ci ON ci.item_type='vocabulary' AND ci.item_id=v.id JOIN learning_contents lc ON lc.id=ci.content_id WHERE lc.code LIKE 'lex:%' AND v.headword=? AND v.reading<>? AND v.reading<>v.headword LIMIT 1`, hw, rd);
      const learn = homo && rd !== hw ? `v:${hw}|${rd}` : 'v:' + hw;
      if (homo) warnings.push(`同字面已有別的讀音，學習 ID 用「${learn}」。`);
      id = db.prepare(`INSERT INTO vocabulary(headword, reading, pos_id, verb_group, jlpt, jlpt_basis, is_core, learn_id, source_id, review_status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`)
        .run(hw, rd, posId, t('verb_group') || null, list.slice(4), 'admin', f.is_core ? 1 : 0, learn, src, '待審核', now(), now()).lastInsertRowid;
      id = Number(id);
      if (t('zh')) ENT.vocabulary.set(id, 'zh', t('zh')); else warnings.push('沒有填中文。');
      if (t('wh')) ENT.vocabulary.set(id, 'wh', t('wh'));
      if (t('scenes')) ENT.vocabulary.set(id, 'scenes', t('scenes'));
      listAdd('vocabulary', id, list);
    } else if (type === 'grammar') {
      const pat = t('pattern'), jlpt = t('jlpt');
      if (!pat || !t('zh') || !t('connection')) throw new Error('句型、中文、接續都要填');
      if (!LV5.includes(jlpt)) throw new Error('JLPT 要選 N5–N1');
      const learn = 'g:' + pat;
      if (one('SELECT id FROM grammar WHERE learn_id=?', learn)) throw new Error('已經有同名文法；同名不同義請在句型後加（說明），例：〜ように（目的）');
      const ord = (one('SELECT MAX(ord) m FROM grammar').m || 0) + 1;
      id = Number(db.prepare(`INSERT INTO grammar(pattern, jlpt, ord, zh, connection, note, category_id, wh_id, learn_id, source_id, review_status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`)
        .run(pat, jlpt, ord, t('zh'), t('connection'), t('note') || null, t('category') ? catId('grammar_cat', t('category')) : null, t('wh') ? catId('wh', t('wh')) : null, learn, src, '待審核', now(), now()).lastInsertRowid);
      if (t('ex_jp')) {
        const norm = t('ex_jp').replace(/[\s　]+/g, '').replace(/[。．.！!？?…]+$/, '');
        const s = one('SELECT id FROM sentences WHERE norm=? AND zh IS ?', norm, t('ex_zh') || null)
          || { id: Number(db.prepare('INSERT INTO sentences(jp, zh, norm, jlpt, learn_id, source_id) VALUES (?,?,?,?,?,?)').run(t('ex_jp'), t('ex_zh') || null, norm, jlpt, 'p:' + norm, src).lastInsertRowid) };
        db.prepare(`INSERT INTO sentence_grammar(sentence_id, grammar_id, role, sort) VALUES (?,?,'example',0)`).run(s.id, id);
      } else warnings.push('沒有例句（前端例句欄會是空的）。');
      listAdd('grammar', id, 'gram:list');
    } else throw new Error('這一類還不能新增');
    log(type, id, 'insert', null, { ...f }, actor);
    db.exec('COMMIT');
    return { id, changed: ['新增'], warnings, notes: [] };
  } catch (e) { db.exec('ROLLBACK'); throw e; }
}

/* ───────────── 搜尋 ───────────── */
function search(p) {
  const q = (p.q || '').trim(), like = '%' + q + '%', lh = '%' + hira(q) + '%', lk = '%' + kata(q) + '%';
  const lim = Math.min(+p.limit || 50, 200), off = +p.offset || 0, out = [];
  const types = p.type ? [p.type] : ['vocabulary', 'grammar', 'kanji', 'sentences', 'loanwords', 'world'];
  const st = p.status ? ' AND x.review_status=@status' : '';
  const prm = { exact: q, like, lh, lk, status: p.status || null, jlpt: p.jlpt || null, src: p.src || null };
  const run = (sql) => { const s = db.prepare(sql); return s.all(Object.fromEntries(Object.entries(prm).filter(([k]) => sql.includes('@' + k)))); };
  for (const t of types) {
    let rows = [];
    if (t === 'vocabulary') rows = run(`SELECT x.id, x.headword title, x.reading sub, x.jlpt, x.review_status status, s.code src, (SELECT zh FROM vocabulary_senses WHERE vocabulary_id=x.id ORDER BY sense_set='site' DESC, ord LIMIT 1) zh,
        (SELECT COUNT(*) FROM content_items WHERE item_type='vocabulary' AND item_id=x.id AND extra LIKE '%"o"%') ov
        FROM vocabulary x JOIN sources s ON s.id=x.source_id WHERE ${q ? `(x.headword LIKE @like OR x.reading LIKE @lh OR x.reading LIKE @lk OR EXISTS (SELECT 1 FROM vocabulary_senses vs WHERE vs.vocabulary_id=x.id AND vs.zh LIKE @like))` : '1'}
        ${p.jlpt ? ' AND x.jlpt=@jlpt' : ''}${p.src ? ' AND s.code=@src' : ''}${st} ORDER BY ${q ? 'x.headword=@exact DESC, x.reading=@exact DESC,' : ''} s.code='open-anki-jlpt' DESC, length(x.headword), x.id LIMIT ${lim} OFFSET ${off}`);
    if (t === 'grammar') rows = run(`SELECT x.id, x.pattern title, x.connection sub, x.jlpt, x.review_status status, x.zh, 0 ov FROM grammar x WHERE ${q ? '(x.pattern LIKE @like OR x.zh LIKE @like OR x.learn_id LIKE @like)' : '1'}${p.jlpt ? ' AND x.jlpt=@jlpt' : ''}${st} ORDER BY x.ord LIMIT ${lim} OFFSET ${off}`);
    if (t === 'kanji') rows = run(`SELECT x.id, x.character title, COALESCE(x.onyomi,'')||'／'||COALESCE(x.kunyomi,'') sub, NULL jlpt, x.review_status status, x.zh, 0 ov FROM kanji x WHERE ${q ? '(x.character LIKE @like OR x.zh LIKE @like OR x.onyomi LIKE @lh OR x.kunyomi LIKE @lh)' : '1'}${st} ORDER BY x.id LIMIT ${lim} OFFSET ${off}`);
    if (t === 'sentences') rows = run(`SELECT x.id, x.jp title, x.reading sub, x.jlpt, x.review_status status, x.zh, 0 ov FROM sentences x WHERE ${q ? '(x.jp LIKE @like OR x.zh LIKE @like OR x.reading LIKE @lh)' : '1'}${p.jlpt ? ' AND x.jlpt=@jlpt' : ''}${st} ORDER BY length(x.jp), x.id LIMIT ${lim} OFFSET ${off}`);
    if (t === 'loanwords') rows = run(`SELECT x.id, x.katakana title, x.origin sub, NULL jlpt, NULL status, c.code zh, 0 ov FROM loanwords x LEFT JOIN categories c ON c.id=x.lang_id WHERE ${q ? '(x.katakana LIKE @lk OR x.origin LIKE @like)' : '1'} ORDER BY x.id LIMIT ${lim} OFFSET ${off}`);
    if (t === 'world') rows = run(`SELECT x.id, x.title||'（'||COALESCE(x.title_jp,'')||'）' title, CASE x.kind WHEN 'shop' THEN '店家' ELSE '街區' END||'・'||json_extract(x.payload,'$.region')||'・'||substr(x.code,7) sub, NULL jlpt, NULL status, x.description zh, 0 ov FROM learning_contents x WHERE x.kind IN ('shop','district') AND x.code LIKE 'world:%' AND ${q ? `(x.title LIKE @like OR x.title_jp LIKE @like OR x.reading LIKE @lh OR x.code LIKE @like OR x.payload LIKE @like)` : '1'} ORDER BY x.kind DESC, x.sort LIMIT ${lim} OFFSET ${off}`);
    rows.forEach(r => out.push({ type: t, label: ENT[t].label, ...r }));
  }
  return out;
}

/* ───────────── 審核清單 ───────────── */
function reviews(p) {
  const w = [], a = {};
  if (p.rule) { w.push('detected_by=@rule'); a.rule = 'qc:' + p.rule; }
  if (p.status) { w.push('status=@status'); a.status = p.status; }
  if (p.issue) { w.push('issue=@issue'); a.issue = p.issue; }
  if (p.type) { w.push('entity_type=@type'); a.type = p.type; }
  if (p.q) { w.push('(detail LIKE @q OR entity_key LIKE @q OR note LIKE @q)'); a.q = '%' + p.q + '%'; }
  const where = w.length ? 'WHERE ' + w.join(' AND ') : '';
  const lim = Math.min(+p.limit || 100, 500), off = +p.offset || 0;
  return {
    total: db.prepare(`SELECT COUNT(*) c FROM editorial_reviews ${where}`).get(a).c,
    rows: db.prepare(`SELECT id, review_key, detected_by, issue, entity_type, entity_id, entity_key, field, detail, suggested, status, reviewer, note, resolved_at FROM editorial_reviews ${where} ORDER BY detected_by, id LIMIT ${lim} OFFSET ${off}`).all(a),
    rules: all(`SELECT detected_by rule, COUNT(*) n, SUM(status='待審核') open FROM editorial_reviews GROUP BY detected_by ORDER BY CAST(substr(detected_by,5) AS INTEGER)`),
    issues: all('SELECT issue, COUNT(*) n FROM editorial_reviews GROUP BY issue ORDER BY n DESC'),
    statuses: REVIEW_STATUS,
  };
}
function setReview(b, actor) {
  if (b.status && !REVIEW_STATUS.includes(b.status)) throw new Error('狀態只能是：' + REVIEW_STATUS.join('、'));
  const r = one('SELECT * FROM editorial_reviews WHERE review_key=?', b.key); if (!r) throw new Error('找不到這筆審核');
  const at = b.status && b.status !== '待審核' ? now().slice(0, 10) : null;
  const nv = { status: b.status ?? r.status, reviewer: b.reviewer ?? r.reviewer ?? actor, note: b.note ?? r.note, suggested: b.suggested ?? r.suggested };
  db.prepare('UPDATE editorial_reviews SET status=?, reviewer=?, note=?, suggested=?, resolved_at=? WHERE id=?').run(nv.status, nv.reviewer, nv.note, nv.suggested, at, r.id);
  log('editorial_reviews', r.id, 'update', { status: r.status, reviewer: r.reviewer, note: r.note, suggested: r.suggested }, nv, actor);
  // 同步寫回 db/reviews.csv（重建資料庫後靠它套回）
  if (fs.existsSync(CSV_PATH)) {
    const rows = parseCSV(fs.readFileSync(CSV_PATH, 'utf8')); const h = rows[0]; const ix = Object.fromEntries(REVIEW_COLS.map(c => [c, h.indexOf(c)]));
    const row = rows.find(x => x[ix['審核鍵']] === b.key);
    if (row) { row[ix['狀態']] = nv.status; row[ix['審核人']] = nv.reviewer || ''; row[ix['備註']] = nv.note || ''; row[ix['建議']] = nv.suggested || ''; row[ix['處理日期']] = at || ''; fs.writeFileSync(CSV_PATH, toCSV(rows.filter(x => x.length > 1))); }
  }
  return one('SELECT * FROM editorial_reviews WHERE id=?', r.id);
}

/* ───────────── 工作（匯出、測試、重建、備份） ───────────── */
const sh = (cmd, args) => new Promise(res => {
  const p = spawn(cmd, args, { cwd: ROOT }); let out = '';
  p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d);
  p.on('close', code => res({ code, out: out.split(/\r?\n/).filter(l => l && !/ExperimentalWarning|--trace-warnings/.test(l)).join('\n') }));
});
const node = (...a) => sh(process.execPath, a);
let busy = null;
const JOBS = {
  verify: () => node('tools/db-export.mjs', '--verify'),
  test: () => node('tools/db-export.mjs', '--verify', '--test'),
  apply: async () => {
    const r = await node('tools/db-export.mjs', '--out', '.');   // 成功時 db-export 自己記 last_apply_at
    if (!r.code) { const w = await node('tools/check-world.mjs'); r.out += '\n── check-world ──\n' + w.out; if (w.code) r.code = w.code; }
    if (!r.code) { const g = await sh('git', ['diff', '--stat', '--', 'data', 'kana-data.js']); r.out += '\n── git diff --stat ──\n' + (g.out || '（data/ 沒有變動）'); }
    return r;
  },
  check: async () => { close(); try { return await node('tools/db-check.mjs'); } finally { open(); } },
  rebuild: async () => {
    close();
    // --force：畫面上已先確認過未套用的修改
    try { const a = await node('tools/db-import.mjs', '--force'); const b = await node('tools/db-check.mjs'); return { code: a.code || b.code, out: a.out.split('\n').filter(l => /^✗|db-import/.test(l)).join('\n') + '\n' + b.out }; }
    finally { open(); }
  },
  backup: async () => {
    fs.mkdirSync(BACKUP, { recursive: true });
    const f = path.join(BACKUP, 'japanese-' + now().replace(/[-:]/g, '').replace('T', '-').slice(0, 15) + '.sqlite');
    db.exec(`VACUUM INTO '${f.replace(/'/g, "''")}'`);
    return { code: 0, out: '已備份：' + path.relative(ROOT, f) };
  },
};
function pending() {
  const since = [meta('last_apply_at') || '', meta('imported_at') || ''].sort().pop();
  return one(`SELECT COUNT(*) c FROM change_log WHERE at > ? AND entity_type <> 'editorial_reviews'`, since).c;
}
function stats() {
  const c = t => one(`SELECT COUNT(*) c FROM ${t}`).c;
  return {
    counts: { vocabulary: c('vocabulary'), grammar: c('grammar'), sentences: c('sentences'), kanji: c('kanji'), loanwords: c('loanwords'), reviews: c('editorial_reviews'), open: one(`SELECT COUNT(*) c FROM editorial_reviews WHERE status='待審核'`).c, changes: c('change_log') },
    cats: Object.fromEntries(['pos', 'wh', 'grammar_cat'].map(k => [k, opts(k)])),
    imported_at: meta('imported_at'), last_apply_at: meta('last_apply_at') || null, pending: pending(), busy,
    sources: all('SELECT s.code, s.name, s.status, l.code license, s.note FROM sources s JOIN licenses l ON l.id=s.license_id ORDER BY s.id'),
    backups: fs.existsSync(BACKUP) ? fs.readdirSync(BACKUP).filter(f => f.endsWith('.sqlite')).sort().reverse().map(f => ({ name: f, size: fs.statSync(path.join(BACKUP, f)).size })) : [],
  };
}
function restore(name) {
  if (!/^japanese-[\d-]+\.sqlite$/.test(name || '')) throw new Error('備份檔名不對');
  const f = path.join(BACKUP, name); if (!fs.existsSync(f)) throw new Error('找不到備份');
  return JOBS.backup().then(b => { close(); try { fs.copyFileSync(f, DB_PATH); } finally { open(); } return { code: 0, out: b.out + '\n已還原：' + name + '（還原前的狀態也已備份）' }; });
}

/* ───────────── HTTP ───────────── */
const send = (res, code, body, type = 'application/json; charset=utf-8') => { res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
const body = req => new Promise((ok, no) => { let s = ''; req.on('data', d => { s += d; if (s.length > 1e6) req.destroy(); }); req.on('end', () => { try { ok(s ? JSON.parse(s) : {}); } catch (e) { no(e); } }); });
const STATIC = { '/': ['tools/admin/index.html', 'text/html; charset=utf-8'], '/tokens.css': ['css/tokens.css', 'text/css; charset=utf-8'] };
http.createServer(async (req, res) => {
  try {
    const host = String(req.headers.host || '');
    if (host !== '127.0.0.1:' + PORT && host !== 'localhost:' + PORT) return send(res, 403, { error: 'host' });
    const u = new URL(req.url, 'http://' + host), p = Object.fromEntries(u.searchParams);
    if (req.method === 'GET' && STATIC[u.pathname]) return send(res, 200, fs.readFileSync(path.join(ROOT, STATIC[u.pathname][0])), STATIC[u.pathname][1]);
    if (!u.pathname.startsWith('/api/')) return send(res, 404, { error: 'not found' });
    if (req.method === 'POST' && req.headers['x-admin'] !== '1') return send(res, 403, { error: '缺少 X-Admin 標頭' });
    const m = u.pathname.slice(5).split('/');
    if (busy && req.method === 'POST') return send(res, 409, { error: '正在執行：' + busy });
    if (!db && req.method === 'GET') return send(res, 503, { error: '資料庫重建中' });
    if (req.method === 'GET' && m[0] === 'stats') return send(res, 200, stats());
    if (req.method === 'GET' && m[0] === 'search') return send(res, 200, search(p));
    if (req.method === 'GET' && m[0] === 'entity') { const e = entity(m[1], +m[2]); return e ? send(res, 200, e) : send(res, 404, { error: '找不到' }); }
    if (req.method === 'GET' && m[0] === 'reviews') return send(res, 200, reviews(p));
    if (req.method === 'GET' && m[0] === 'changes') return send(res, 200, all('SELECT * FROM change_log ORDER BY id DESC LIMIT 200'));
    if (req.method === 'POST' && m[0] === 'entity') { const b = await body(req); const r = update(m[1], +m[2], b.fields || {}, b.actor); return send(res, 200, { ...r, entity: entity(m[1], +m[2]) }); }
    if (req.method === 'POST' && m[0] === 'create') { const b = await body(req); const r = create(m[1], b.fields || {}, b.actor); return send(res, 200, { ...r, entity: entity(m[1], r.id) }); }
    if (req.method === 'POST' && m[0] === 'lists') { const b = await body(req); const r = listOp(m[1], +m[2], b, b.actor); return send(res, 200, { ...r, entity: entity(m[1], +m[2]) }); }
    if (req.method === 'GET' && m[0] === 'lists') return send(res, 200, LISTS);
    if (req.method === 'POST' && m[0] === 'review') { const b = await body(req); return send(res, 200, setReview(b, b.actor)); }
    if (req.method === 'POST' && m[0] === 'restore') { const b = await body(req); busy = '還原'; try { return send(res, 200, await restore(b.name)); } finally { busy = null; } }
    if (req.method === 'POST' && m[0] === 'job' && JOBS[m[1]]) { busy = m[1]; try { return send(res, 200, await JOBS[m[1]]()); } finally { busy = null; } }
    send(res, 404, { error: 'not found' });
  } catch (e) { send(res, 400, { error: e.message }); }
}).listen(PORT, '127.0.0.1', () => console.log(`管理後台：http://127.0.0.1:${PORT}/（Ctrl+C 結束）`));
