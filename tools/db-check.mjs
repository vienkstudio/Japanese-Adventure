// 內容資料庫・第 3 階段：結構檢查＋品質篩檢（寫進 editorial_reviews）＋人工審核清單 CSV。
// 用法：
//   node tools/db-check.mjs               結構檢查、重跑品質規則、套回 db/reviews.csv 的人工決定、重寫 db/reviews.csv
//   node tools/db-check.mjs --no-csv      不重寫 CSV（只檢查、只寫資料庫）
//   node tools/db-check.mjs --rule Q12    只印出某條規則的清單（仍會整批更新）
// 流程：db-import（重建資料庫）→ db-check（審核清單回來）→ 人工在 db/reviews.csv 填「狀態／審核人／備註／建議」→ 再跑 db-check 套回。
//   狀態：待審核、已修正、維持原樣、不處理。清單用「規則＋對象穩定鍵＋欄位」對應，重建資料庫也不會丟。
// 結構錯誤（外鍵、多型參照、題目無正解…）結束碼 1；品質篩檢只列清單，不算失敗。
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { DatabaseSync } from 'node:sqlite';
import { parseCSV as _parseCSV, toCSV, REVIEW_COLS, REVIEW_STATUS } from './db-lib.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const DB_PATH = path.resolve(ROOT, arg('--db') || 'db/japanese.sqlite');
const CSV_PATH = path.resolve(ROOT, arg('--csv') || 'db/reviews.csv');
const NOW = new Date().toISOString();
if (!fs.existsSync(DB_PATH)) { console.error('✗ 找不到資料庫，先跑 node tools/db-import.mjs'); process.exit(1); }
const db = new DatabaseSync(DB_PATH);
const all = (sql, ...a) => db.prepare(sql).all(...a);
const one = (sql, ...a) => db.prepare(sql).get(...a);
const cnt = sql => Object.values(one(sql))[0];
const hira = s => String(s || '').replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));

/* ───────────── 1. 結構檢查 ───────────── */
const S = [];
const st = (name, n, sample = []) => S.push({ name, n, sample });
st('integrity_check', one('PRAGMA integrity_check').integrity_check === 'ok' ? 0 : 1);
st('外鍵', all('PRAGMA foreign_key_check').length);
const TB = { vocabulary: 'vocabulary', sentence: 'sentences', grammar: 'grammar', idiom: 'idioms', question: 'questions', conversation: 'conversations', kanji: 'kanji', loanword: 'loanwords' };
st('content_items 指向不存在的資料', Object.entries(TB).reduce((a, [t, tb]) => a + cnt(`SELECT COUNT(*) FROM content_items ci WHERE item_type='${t}' AND NOT EXISTS (SELECT 1 FROM ${tb} x WHERE x.id=ci.item_id)`), 0));
st('content_items 類型未登記', cnt(`SELECT COUNT(*) FROM content_items WHERE item_type NOT IN (${Object.keys(TB).map(k => `'${k}'`).join(',')})`));
st('題目沒有正解', cnt(`SELECT COUNT(*) FROM questions q WHERE NOT EXISTS (SELECT 1 FROM question_options o WHERE o.question_id=q.id AND o.is_correct=1)`));
st('選擇題選項少於 2', cnt(`SELECT COUNT(*) FROM questions q WHERE type<>'order' AND (SELECT COUNT(*) FROM question_options WHERE question_id=q.id)<2`));
st('對話步驟有選項但沒有正確選項', cnt(`SELECT COUNT(*) FROM conversation_lines l WHERE EXISTS (SELECT 1 FROM conversation_choices x WHERE x.line_id=l.id) AND NOT EXISTS (SELECT 1 FROM conversation_choices x WHERE x.line_id=l.id AND x.is_correct=1)`));
st('文法別名指向不存在的文法', cnt(`SELECT COUNT(*) FROM learn_id_aliases a WHERE a.old_id LIKE 'g:%' AND NOT EXISTS (SELECT 1 FROM grammar g WHERE g.learn_id=a.new_id)`));
st('詞彙別名指向不存在的詞', cnt(`SELECT COUNT(*) FROM learn_id_aliases a WHERE a.old_id LIKE 'v:%' AND NOT EXISTS (SELECT 1 FROM vocabulary v WHERE v.learn_id=a.new_id)`));
st('文法 learn_id 重複', cnt(`SELECT COUNT(*) - COUNT(DISTINCT learn_id) FROM grammar`));
st('詞彙沒有中文義項', cnt(`SELECT COUNT(*) FROM vocabulary v WHERE NOT EXISTS (SELECT 1 FROM vocabulary_senses s WHERE s.vocabulary_id=v.id)`));
for (const t of ['vocabulary', 'grammar', 'sentences', 'kanji', 'loanwords', 'idioms']) st(t + ' 沒有原始紀錄 raw_id', cnt(`SELECT COUNT(*) FROM ${t} WHERE raw_id IS NULL`));
st('每個資料來源都有授權', cnt(`SELECT COUNT(*) FROM sources s WHERE NOT EXISTS (SELECT 1 FROM licenses l WHERE l.id=s.license_id)`));

/* ───────────── 2. 穩定鍵 ───────────── */
const KEYSQL = {
  vocabulary: `SELECT v.headword||'|'||v.reading||'|'||COALESCE(p.code,'') k, v.headword||'（'||v.reading||'）' label FROM vocabulary v LEFT JOIN categories p ON p.id=v.pos_id WHERE v.id=?`,
  grammar: `SELECT learn_id k, jlpt||' '||pattern label FROM grammar WHERE id=?`,
  kanji: `SELECT character k, character label FROM kanji WHERE id=?`,
  sentences: `SELECT norm||'|'||COALESCE(zh,'') k, jp label FROM sentences WHERE id=?`,
  loanwords: `SELECT katakana k, katakana label FROM loanwords WHERE id=?`,
  learning_contents: `SELECT code k, title label FROM learning_contents WHERE id=?`,
  sources: `SELECT code k, name label FROM sources WHERE id=?`,
  idioms: `SELECT learn_id k, jp label FROM idioms WHERE id=?`,
  questions: `SELECT code k, code label FROM questions WHERE id=?`,
};
const keyOf = (t, id) => one(KEYSQL[t], id);

/* ───────────── 3. 品質規則 ───────────── */
const F = []; const RULES = {};
// add(規則, 規則名稱, 對象類型, id, 欄位, 類別, 說明, 建議, 區分鍵)
function add(rule, type, id, field, issue, detail, suggested = null, sub = null) { F.push({ rule, type, id, field, issue, detail, suggested, sub }); }
const rule = (id, name) => RULES[id] = name;

// 詞表原始列（含原檔的字面格式），對回 vocabulary
const LEX = all(`SELECT lc.code, ci.sort, ci.item_id vid, r.raw FROM content_items ci JOIN learning_contents lc ON lc.id=ci.content_id
  JOIN raw_records r ON r.locator = '["MIND","lex","' || substr(lc.code,5) || '",' || ci.sort || ']' WHERE lc.kind='word_list' ORDER BY lc.sort, ci.sort`)
  .map(r => ({ lv: r.code.slice(4), i: r.sort, vid: r.vid, row: JSON.parse(r.raw) }));
const V = new Map(all(`SELECT v.*, p.code pos FROM vocabulary v LEFT JOIN categories p ON p.id=v.pos_id`).map(v => [v.id, v]));
const site = new Map(all(`SELECT vocabulary_id, zh FROM vocabulary_senses WHERE sense_set='site' AND ord=1`).map(r => [r.vocabulary_id, r.zh]));

rule('Q1', '同一個詞出現在兩個等級（或同級重複）');
{ const m = new Map(); LEX.forEach(x => (m.get(x.vid) || m.set(x.vid, []).get(x.vid)).push(x));
  for (const [vid, xs] of m) if (xs.length > 1) add('Q1', 'vocabulary', vid, 'jlpt', '重複', '詞表出現 ' + xs.map(x => `${x.lv}#${x.i}「${x.row[2]}」`).join('、'), '留一筆，其餘刪除或改成別的詞'); }

rule('Q2', '同形異讀（同字面不同讀音），確認中文有分開');
{ const m = new Map(); for (const x of LEX) { const v = V.get(x.vid); if (/^[ぁ-ゖァ-ヺー]+$/.test(v.headword)) continue; (m.get(v.headword) || m.set(v.headword, new Map()).get(v.headword)).set(hira(v.reading), x); }
  for (const [h, rs] of m) if (rs.size > 1) { const xs = [...rs.values()]; const zh = xs.map(x => site.get(x.vid));
    add('Q2', 'vocabulary', xs[0].vid, 'reading', '假名', xs.map(x => `${V.get(x.vid).reading}(${x.lv})：${site.get(x.vid)}`).join('／'), new Set(zh).size < zh.length ? '不同讀音的中文相同，請分開' : null); } }

rule('Q3', '讀音欄或字面一格塞了多個寫法／讀音');
rule('Q4', '讀音欄出現漢字（欄位可能顛倒）');
rule('Q5', '字面混入用法說明（括號、(かん) 等）');
for (const x of LEX) {
  const [jp, kana] = x.row;
  if (/[;；、,，]|\s/.test(kana) || /[;；]/.test(jp) || (/\s/.test(jp) && !/[()（）]/.test(jp))) add('Q3', 'vocabulary', x.vid, 'reading', '格式', `${x.lv}#${x.i}：字面「${jp}」讀音「${kana}」`, '拆成主詞條＋異表記（vocabulary_forms）', x.lv + '#' + x.i);
  if (/[一-龯]/.test(String(kana).split('|')[0]) || /\|.*[一-龯]/.test(kana)) add('Q4', 'vocabulary', x.vid, 'reading', '假名', `${x.lv}#${x.i}：讀音欄「${kana}」`, null, x.lv + '#' + x.i);
  if (/[()（）]/.test(jp)) add('Q5', 'vocabulary', x.vid, 'headword', '格式', `${x.lv}#${x.i}：「${jp}」`, '括號內容移到 usage_note', x.lv + '#' + x.i);
}

rule('Q6', '詞性與活用類別不一致');
rule('Q7', '一類動詞以い段／え段＋る結尾（例外動詞，逐筆確認）');
for (const v of V.values()) {
  if (/^[123]$/.test(v.verb_group || '') && v.pos && v.pos !== 'v') add('Q6', 'vocabulary', v.id, 'verb_group', '詞性', `詞性 ${v.pos} 卻標 ${v.verb_group} 類`);
  else if (v.verb_group === 's' && v.pos && !['n', 'v'].includes(v.pos)) add('Q6', 'vocabulary', v.id, 'verb_group', '詞性', `詞性 ${v.pos} 卻標サ變`);
  if (v.pos === 'v' && v.verb_group === '1' && /[いきぎしじちにひびみりえけげせぜてでねへべめれ]る$/.test(hira(v.reading))) add('Q7', 'vocabulary', v.id, 'verb_group', '詞性', `${v.headword}（${v.reading}）標一類`);
}

rule('Q8', '中文和日文字面相同的同形詞（已知易誤會的詞）');
const FF = ['勉強', '手紙', '大丈夫', '新聞', '質問', '汽車', '東西', '先生', '留守', '切手', '娘', '丈夫', '人参', '迷惑', '結構', '邪魔', '我慢', '怪我', '心中', '愛人', '工夫', '顔色', '真面目', '階段', '用意', '床', '湯', '走る', '暗算', '大家', '約束', '放心', '検討', '一旦'];
for (const x of LEX) { const v = V.get(x.vid), zh = site.get(x.vid) || ''; if (FF.includes(v.headword) && zh.split(/[；;]/).some(z => z.trim() === v.headword)) add('Q8', 'vocabulary', v.id, 'zh', '中文釋義', `中文「${zh}」含同形字面`, '補上和中文的差異說明', x.lv + '#' + x.i); }

rule('Q9', '疑似大陸用語');
const CN = ['數據', '程序', '搞砸', '視頻', '軟件', '信息', '網絡', '質量', '打印', '默認', '屏幕', '鼠標', '硬件', 'U盤', '激光', '短信', '攝像頭', '出租車', '土豆', '服務器', '博客', '充電寶', '高鐵站', '盒飯', '水平'];
for (const s of all(`SELECT vocabulary_id id, zh FROM vocabulary_senses WHERE sense_set IN ('site','news')`)) { const hit = CN.filter(w => s.zh.includes(w)); if (hit.length) add('Q9', 'vocabulary', s.id, 'zh', '中文釋義', `「${s.zh}」含 ${hit.join('、')}`, null, hit.join(',')); }
for (const s of all(`SELECT id, zh FROM sentences WHERE zh IS NOT NULL`)) { const hit = CN.filter(w => s.zh.includes(w)); if (hit.length) add('Q9', 'sentences', s.id, 'zh', '中文釋義', `「${s.zh}」含 ${hit.join('、')}`, null, hit.join(',')); }

rule('Q10', 'JLPT 分級：採用等級與其他來源不同');
for (const r of all(`SELECT v.id, v.headword, v.jlpt, s.code src, r.jlpt ref FROM vocabulary_level_refs r JOIN vocabulary v ON v.id=r.vocabulary_id JOIN sources s ON s.id=r.source_id WHERE v.jlpt IS NOT NULL AND r.jlpt LIKE 'N_' AND r.jlpt<>v.jlpt`))
  add('Q10', 'vocabulary', r.id, 'jlpt', 'JLPT分級', `採用 ${r.jlpt}，${r.src} 標 ${r.ref}`, null, r.src);

const G = all(`SELECT g.*, c.code cat FROM grammar g LEFT JOIN categories c ON c.id=g.category_id`);
const core = p => p.replace(/[〜～]/g, '').replace(/（[^）]*）|\([^)]*\)/g, '').trim();
rule('Q11', '文法重複（去掉〜後相同；括號標用法的不算）');
{ const m = new Map(); G.forEach(g => { const k = g.pattern.replace(/[〜～]/g, '').trim(); (m.get(k) || m.set(k, []).get(k)).push(g); });
  for (const [k, gs] of m) if (gs.length > 1 && k) add('Q11', 'grammar', gs[0].id, 'pattern', '重複', gs.map(g => `${g.jlpt} ${g.pattern}：${g.zh}`).join('／'), '合併，或在中文與 note 寫清楚差別'); }

rule('Q12', '相似文法用同一個中文（學習者會混淆）');
{ const m = new Map(); G.forEach(g => (m.get(g.zh) || m.set(g.zh, []).get(g.zh)).push(g));
  for (const [zh, gs] of m) if (gs.length > 1) add('Q12', 'grammar', gs[0].id, 'zh', '相似文法', `「${zh}」← ${gs.map(g => g.jlpt + ' ' + g.pattern).join('、')}`, '各寫出差異（語氣、場合、接續），並建 confusable 關聯'); }

const EX = all(`SELECT sg.grammar_id gid, s.id sid, s.jp, s.zh, sg.sort FROM sentence_grammar sg JOIN sentences s ON s.id=sg.sentence_id WHERE sg.role='example'`);
const exOf = new Map(); EX.forEach(e => (exOf.get(e.gid) || exOf.set(e.gid, []).get(e.gid)).push(e));
rule('Q13', '例句裡找不到句型本身（不能直接挖空出題）');
rule('Q15', '例句翻譯可疑（中文含假名，或比原文短很多）');
rule('Q16', '文法例句少於 3 句');
for (const g of G) {
  const ex = exOf.get(g.id) || [];
  const alts = core(g.pattern).split(/[／\/・]/).map(s => s.replace(/[＋+…].*$/, '').trim()).filter(Boolean);
  const e0 = ex.find(e => e.sort === 0);
  if (e0 && alts.length && !alts.some(a => e0.jp.includes(a))) add('Q13', 'grammar', g.id, 'example', '例句翻譯', `${g.pattern}｜${e0.jp}`, null);
  for (const e of ex) if (e.zh && (/[ぁ-ゖァ-ヺ]{2,}/.test(e.zh) || e.zh.length < e.jp.length * 0.35)) add('Q15', 'sentences', e.sid, 'zh', '例句翻譯', `${e.jp}｜${e.zh}`, null);
  if (ex.length < 3) add('Q16', 'grammar', g.id, 'example', '例句不足', `${g.pattern} 只有 ${ex.length} 句`, '補到 3 句以上，含普通體與丁寧體');
}

rule('Q14', '文法分類可疑（歸在「敬語」卻看不出敬語形式）');
for (const g of G) if (g.cat === '敬語' && !/お|ご|いただ|くださ|申|参|いた[しす]|られ|れる|様|存|拝|召|なさ|でござ|ござい|伺|致|差し上げ|おり|まいる|頂/.test(g.pattern + g.connection)) add('Q14', 'grammar', g.id, 'category', '其他', `${g.pattern} 歸在敬語`, null);

rule('Q17', '漢字：沒有中文字義，或詞庫用到但漢字表沒有');
for (const k of all(`SELECT id, character FROM kanji WHERE zh IS NULL OR zh=''`)) add('Q17', 'kanji', k.id, 'zh', '中文釋義', `「${k.character}」沒有中文字義`);
{ const KJ = new Set(all('SELECT character FROM kanji').map(r => r.character)); const miss = new Map();
  for (const v of V.values()) for (const ch of v.headword) if (/[一-龯]/.test(ch) && !KJ.has(ch) && !miss.has(ch)) miss.set(ch, v);
  for (const [ch, v] of miss) add('Q17', 'vocabulary', v.id, 'headword', '來源缺漏', `「${ch}」不在漢字表（表外字或異體字），例：${v.headword}`, '漢字表另加「表外字」標記', ch); }

rule('Q18', '同一個詞在不同場景、店家有不同中文（應改成義項）');
{ const m = new Map();
  for (const r of all(`SELECT lc.code, ci.item_id, ci.extra FROM content_items ci JOIN learning_contents lc ON lc.id=ci.content_id WHERE lc.kind='scene' AND ci.item_type='vocabulary'`)) { const x = JSON.parse(r.extra || '{}'); if (!x.zh) continue; (m.get(r.item_id) || m.set(r.item_id, new Map()).get(r.item_id)).set(x.zh, r.code); }
  for (const lc of all(`SELECT code, payload FROM learning_contents WHERE kind='shop'`)) for (const it of (JSON.parse(lc.payload).items || [])) { const v = all(`SELECT id FROM vocabulary WHERE headword=?`, it.jp)[0]; if (v && it.zh) (m.get(v.id) || m.set(v.id, new Map()).get(v.id)).set(it.zh, lc.code); }
  for (const [vid, zs] of m) if (zs.size > 1) add('Q18', 'vocabulary', vid, 'zh', '中文釋義', [...zs].map(([z, c]) => `${c}：${z}`).join('／'), '拆成義項，場景／店家指向義項'); }

rule('Q19', '外來語語源標成 ja（非外來語）或 other');
for (const l of all(`SELECT l.id, l.katakana, l.origin, c.code lang FROM loanwords l LEFT JOIN categories c ON c.id=l.lang_id WHERE c.code IN ('ja','other')`)) add('Q19', 'loanwords', l.id, 'lang', '其他', `${l.katakana}：${l.lang}（${l.origin || '—'}）`);

rule('Q21', '來源或授權待確認');
for (const s of all(`SELECT id, code, name, note FROM sources WHERE status='待審核'`)) add('Q21', 'sources', s.id, 'status', /tomoshi|lrclib/.test(s.code) ? '授權不明' : '來源缺漏', `${s.name}${s.note ? '：' + s.note : ''}`);
for (const lc of all(`SELECT lc.id, lc.code, lc.payload FROM learning_contents lc WHERE kind='biz_unit'`)) for (const g of JSON.parse(lc.payload).grammar || []) if (!g.gid || !cnt(`SELECT COUNT(*) FROM grammar WHERE learn_id='g:${String(g.gid).replace(/^gram:/, '').replace(/'/g, "''")}'`)) add('Q21', 'learning_contents', lc.id, 'grammar', '來源缺漏', `商務文法「${g.pat}」沒有對應到文法庫`, null, g.pat);

rule('Q22', '同字面同讀音卻分成多筆（只有詞性不同）');
for (const r of all(`SELECT MIN(v.id) id, v.headword, v.reading, group_concat(COALESCE(p.code,'-')||'@'||s.code, '、') d FROM vocabulary v LEFT JOIN categories p ON p.id=v.pos_id JOIN sources s ON s.id=v.source_id GROUP BY v.headword, v.reading HAVING COUNT(*)>1`))
  add('Q22', 'vocabulary', r.id, 'pos', '詞性', `${r.headword}（${r.reading}）：${r.d}`, '合併成一筆，詞性用多對多');
rule('Q23', '同一句日文配了不同中文');
for (const r of all(`SELECT MIN(id) id, norm, group_concat(zh, ' ／ ') z FROM sentences WHERE zh IS NOT NULL GROUP BY norm HAVING COUNT(*)>1`)) add('Q23', 'sentences', r.id, 'zh', '例句翻譯', `${r.norm}：${r.z}`, '統一中文或標明語境');
rule('Q24', '詞彙沒有詞性（場景、商務、閱讀新增的詞）');
for (const v of V.values()) if (!v.pos) add('Q24', 'vocabulary', v.id, 'pos', '詞性', `${v.headword}（${v.reading}）`);
rule('Q25', '匯出時有「差異覆蓋」的資料列（該欄位在資料表改了不會生效）');
for (const r of all(`SELECT lc.code, ci.sort, ci.item_type, ci.item_id, json_extract(ci.extra,'$.o') o FROM content_items ci JOIN learning_contents lc ON lc.id=ci.content_id WHERE json_extract(ci.extra,'$.o') IS NOT NULL`)) {
  const t = { vocabulary: 'vocabulary', grammar: 'grammar', kanji: 'kanji', loanword: 'loanwords' }[r.item_type]; if (!t) continue;
  const o = JSON.parse(r.o); add('Q25', t, r.item_id, o.a ? 'cols:' + Object.keys(o.a).join(',') : 'row', '格式', `${r.code}#${r.sort}：${JSON.stringify(o.a || o.set || o.v).slice(0, 120)}`, '把原檔格式整理進資料表後移除覆蓋', r.code + '#' + r.sort);
}

// 第 6 階段新增的內容（AI 協助撰寫），每一項都要人工看過；看完在 reviews.csv 或後台把狀態改成「已修正／維持原樣」
rule('Q26', '第 6 階段新增內容待人工審核（補充例句、易混淆比較、漢字字義、慣用語、N2／N1 閱讀、固定題庫）');
for (const g of G) { const ex = (exOf.get(g.id) || []).filter(e => e.sort >= 1 && e.sort <= 9).sort((a, b) => a.sort - b.sort); if (ex.length) add('Q26', 'grammar', g.id, 'examples', '例句翻譯', g.pattern + '｜' + ex.map(e => e.jp + '（' + e.zh + '）').join('／'), null, 'gex'); }
for (const c of all(`SELECT r.from_id, a.pattern pa, b.pattern pb, b.learn_id lb, r.note FROM grammar_relations r JOIN grammar a ON a.id=r.from_id JOIN grammar b ON b.id=r.to_id WHERE r.kind='confusable' ORDER BY r.sort`)) add('Q26', 'grammar', c.from_id, 'confusable', '相似文法', `${c.pa}／${c.pb}：${c.note}`, null, c.lb);
for (const k of all(`SELECT id, character, zh FROM kanji WHERE zh LIKE '「%」的異體字%'`)) add('Q26', 'kanji', k.id, 'zh', '中文釋義', `${k.character}：${k.zh}`, null, 'stage6');
for (const i of all('SELECT id, kind, jp, zh FROM idioms ORDER BY id')) add('Q26', 'idioms', i.id, 'zh', '中文釋義', `${i.kind === 'proverb' ? '諺語' : '慣用語'} ${i.jp}：${i.zh}`, null, 'stage6');
for (const lc of all(`SELECT id, code, title_jp, title FROM learning_contents WHERE code IN ('read:s03','read:s04','read:s05','read:s06','read:k03','read:k04','read:k05','read:k06')`)) add('Q26', 'learning_contents', lc.id, 'text', '其他', `閱讀 ${lc.code.slice(5)}「${lc.title_jp}」（${lc.title}）：日文、翻譯、題目`, null, 'stage6');
for (const q of all(`SELECT q.id, q.code, q.prompt, q.stem, (SELECT text FROM question_options o WHERE o.question_id=q.id AND o.is_correct=1) ans FROM questions q WHERE q.code LIKE 'bank:%' ORDER BY q.id`)) add('Q26', 'questions', q.id, 'question', '其他', `${q.code}：${q.prompt}｜${String(q.stem).replace(/\s+/g, ' ').slice(0, 80)}｜正解：${q.ans}`, null, 'stage6');
// Q20（文件與資料不一致）屬於文件，不在資料庫；見 docs/盤點報告-資料庫遷移.md §5。

/* ───────────── 4. 寫進 editorial_reviews，套回人工決定 ───────────── */
const parseCSV = _parseCSV, COLS = REVIEW_COLS, STATUS = new Set(REVIEW_STATUS);
const decided = new Map();
if (fs.existsSync(CSV_PATH)) {
  const rows = parseCSV(fs.readFileSync(CSV_PATH, 'utf8')); const h = rows.shift() || [];
  const ix = Object.fromEntries(COLS.map(c => [c, h.indexOf(c)]));
  for (const r of rows) { const k = r[ix['審核鍵']]; if (!k) continue; decided.set(k, { status: r[ix['狀態']], reviewer: r[ix['審核人']], note: r[ix['備註']], suggested: r[ix['建議']], at: r[ix['處理日期']], row: r }); }
}
db.exec('BEGIN');
db.exec(`DELETE FROM editorial_reviews WHERE detected_by LIKE 'qc:%'`);
const ins = db.prepare(`INSERT OR IGNORE INTO editorial_reviews(entity_type, entity_id, entity_key, field, issue, detail, suggested, status, detected_by, reviewer, note, created_at, resolved_at, review_key) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
const out = []; let applied = 0, badStatus = 0; const seen = new Set();
for (const f of F) {
  const k = keyOf(f.type, f.id); const rk = [f.rule, f.type, k.k, f.field || '', f.sub || ''].join('|');
  if (seen.has(rk)) continue; seen.add(rk);
  const d = decided.get(rk); let status = '待審核', reviewer = null, note = null, at = null, sug = f.suggested;
  if (d) {
    if (d.status && !STATUS.has(d.status)) badStatus++;
    else if (d.status) { status = d.status; if (status !== '待審核') applied++; }
    reviewer = d.reviewer || null; note = d.note || null; at = d.at || (status !== '待審核' ? NOW.slice(0, 10) : null); if (d.suggested) sug = d.suggested;
  }
  ins.run(f.type, f.id, k.k, f.field, f.issue, f.detail, sug, status, 'qc:' + f.rule, reviewer, note, NOW, at, rk);
  out.push([rk, f.rule, RULES[f.rule], f.issue, f.type, k.label, f.field || '', f.detail, sug || '', status, reviewer || '', note || '', at || '']);
}
// 已有人工決定、但這次沒偵測到的列（資料已改好或規則改了）：保留在 CSV 末尾，狀態前加「（未再偵測）」
const gone = [...decided].filter(([k, d]) => !seen.has(k) && d.status && d.status !== '待審核' && !String(d.row[COLS.indexOf('規則')] || '').startsWith('（'));
db.exec('COMMIT');

/* ───────────── 5. 輸出 ───────────── */
if (!process.argv.includes('--no-csv')) {
  fs.mkdirSync(path.dirname(CSV_PATH), { recursive: true });
  const body = [COLS, ...out.sort((a, b) => a[1].localeCompare(b[1], 'en', { numeric: true }) || 0), ...gone.map(([k, d]) => { const r = [...d.row]; r[1] = '（未再偵測）' + (r[1] || ''); return r; })];
  fs.writeFileSync(CSV_PATH, toCSV(body));
}
let sbad = 0;
console.log('結構檢查');
for (const s of S) { if (s.n) sbad++; console.log(`  ${s.n ? '✗' : '✓'} ${s.name}${s.n ? '：' + s.n : ''}`); }
console.log('品質篩檢（寫進 editorial_reviews，全部標「待審核」，不代表確定是錯的）');
const by = {}; out.forEach(r => { by[r[1]] = by[r[1]] || { n: 0, open: 0 }; by[r[1]].n++; if (r[9] === '待審核') by[r[1]].open++; });
Object.keys(RULES).forEach(r => console.log(`  ${r.padEnd(4)}${String(by[r] ? by[r].n : 0).padStart(6)} 筆（待審 ${by[r] ? by[r].open : 0}）  ${RULES[r]}`));
const only = process.argv.includes('--rule') ? arg('--rule') : null;
if (only) out.filter(r => r[1] === only).slice(0, 200).forEach(r => console.log(`    ${r[5]}｜${r[7]}${r[8] ? '｜建議：' + r[8] : ''}`));
console.log(`合計 ${out.length} 筆；套回人工決定 ${applied} 筆${badStatus ? `；⚠ ${badStatus} 筆狀態不是「${[...STATUS].join('／')}」，已當成待審核` : ''}${gone.length ? `；${gone.length} 筆已決定但未再偵測（保留在 CSV 末尾）` : ''}`);
console.log(process.argv.includes('--no-csv') ? '（未寫 CSV）' : `審核清單：${path.relative(ROOT, CSV_PATH)}（Excel 可直接開；填「狀態／審核人／備註／建議」後再跑一次）`);
console.log(sbad ? `✗ db-check：結構錯誤 ${sbad} 項` : '✓ db-check：結構檢查全部通過');
db.close();
process.exit(sbad ? 1 : 0);
