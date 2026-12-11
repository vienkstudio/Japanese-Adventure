// 文法系統驗收測試：node tools/test-grammar-sys.mjs   （主站位置用環境變數 JPAPP，預設同層 Japanese-Adventure）
// 對應目標 P1–P5 的可檢查驗收；失敗會 exit 1，「報告」類只列數字不判失敗。
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { loadAll, PKG, LV3 } from './lib.mjs';

const { MIND, QUIZ, RULES, LOOK, sys, corpus } = loadAll();
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL ' + m); } };
const info = m => console.log('  ' + m);
const sec = t => console.log('\n■ ' + t);
const idsOf = (t, o) => new Set(sys.annotate(t, Object.assign({ draft: true }, o)).flatMap(h => h.ids));
const G = MIND.gram, BY = new Map(G.map(g => [g.id, g]));
const g3 = G.filter(g => LV3.includes(g.lv));

sec('A. 規則本身（id 存在、樣本命中、反例不命中）');
const all = RULES.filter(r => !r.off);
let bad = 0;
all.forEach(r => {
  r.ids.forEach(id => { if (!BY.has(id)) { bad++; ok(false, `規則 id 不存在：${id}`); } });
  r.pos.forEach(p => { const s = idsOf(p); if (!r.ids.some(id => s.has(id))) { bad++; ok(false, `應命中卻沒命中：${r.ids[0]} ← 「${p}」`); } });
  r.neg.forEach(p => { const s = idsOf(p); if (r.ids.some(id => s.has(id))) { bad++; ok(false, `不該命中卻命中：${r.ids[0]} ← 「${p}」`); } });
  if (!r.pos.length && !r.off) { bad++; ok(false, `沒有正例樣本：${r.ids[0]}`); }
  if (r.st !== 'draft' && r.st !== 'ok') { bad++; ok(false, `st 必須是 draft 或 ok：${r.ids[0]}`); }
});
ok(bad === 0, '規則檢查有 ' + bad + ' 項錯誤');
const covered = new Set(all.flatMap(r => r.ids));
info(`規則 ${all.length} 條，涵蓋文法 ${covered.size} 條（N5–N3 共 ${g3.length} 條，${(covered.size / g3.length * 100).toFixed(0)}%）；高精確規則 ${all.filter(r => r.c === 'h' && r.ids.length === 1).length} 條`);
const dup = all.map(r => r.ids.join('|') + '::' + r.re.source); ok(new Set(dup).size === dup.length, '有重複規則');
ok(all.every(r => r.st === 'ok'), '規則狀態應為 ok（已自審）；要停用請標 draft');
ok(sys.annotate('歩きながら歌った').length > 0 && sys.annotate('歩きながら歌った', { draft: false }).length > 0, '預設應輸出已審核規則的標註');
ok(sys.annotate('歩きながら歌った', { draft: true }).length === 1, 'draft 模式應輸出標註');

sec('B. 規則對主站自己的例句（一致性）');
const own = new Map(); let ownHit = 0, ownTot = 0;
for (const id of covered) {
  const g = BY.get(id); if (!g) continue;
  const sents = [].concat(g.ex && g.ex[0] ? [g.ex[0]] : [], (MIND.GEX[id] || []).map(e => e[0]));
  const hit = sents.filter(s => idsOf(s).has(id)).length;
  own.set(id, [hit, sents.length]); ownHit += hit; ownTot += sents.length;
}
const miss0 = [...own].filter(([, [h, n]]) => n > 0 && h === 0).map(([id]) => id);
info(`自己的例句命中：${ownHit}/${ownTot}（${(ownHit / ownTot * 100).toFixed(0)}%）；完全沒命中自己例句的規則 ${miss0.length} 條`);
if (miss0.length) info('  ↳ ' + miss0.map(s => s.replace('gram:', '')).join('、'));
ok(miss0.length <= Math.ceil(covered.size * 0.15), `規則與自家例句脫節太多（${miss0.length} 條沒命中）`);

sec('C. 通用性（不含任何歌詞／曲目資料；歌詞正確率另用 tools/measure-lyrics.mjs 對「實際匯入的歌」量測）');
// 容易被誤認成文法的日常詞：不得有任何命中（這是「詞」的清單，不是歌詞）
const TRAPS = ['素晴らしい', 'すばらしい', '憎らしい', 'いやらしい', 'わざとらしい', 'ごめんなさい', 'おやすみなさい', 'おかえりなさい', '冷たい', '眠たい', '重たい', 'さようなら', 'さよなら', 'さよーなら', '新しい', 'くだらない', '見当たらない', '何でもいい', 'いつでもいいです', 'できます', 'ぜんぶで300えんです', 'よにんです', 'サービスである', '喫茶店ならではのメニュー', 'どちらになさいますか', 'お気に入り', 'ひとり', 'すみません'];
const trapHit = TRAPS.filter(w => sys.annotate(w, { draft: true }).length > 0);
ok(trapHit.length === 0, '日常詞不該有命中：' + trapHit.join('、'));
info(`日常詞陷阱 ${TRAPS.length} 個，誤命中 ${trapHit.length}`);
// 任意文字都能標註（整首歌＝逐行呼叫），不需要事先登記曲目
const song = sys.annotateSong(['手を洗ってから行きます', '冷たい水', '', '雨が降ったら帰りましょう'], { draft: true });
ok(song.lines.length === 4 && song.lines[1].hits.length === 0 && song.lines[2].hits.length === 0, 'annotateSong 逐行結果不對');
ok(song.summary.length >= 3 && song.summary.every(s => s.count >= 1 && s.gram), 'annotateSong 的整首文法摘要不對');
const again = sys.annotateSong(['手を洗ってから行きます'], { draft: true }); ok(again.lines[0].hits.length > 0, '同一句重複標註應穩定（快取）');
// 主站短文／手冊語料（非歌詞）上的命中分布，只報告
let cHit = 0; corpus.forEach(s => { if (sys.annotate(s[0], { draft: true }).length) cHit++; });
info(`主站短文／手冊語料 ${corpus.length} 句，有命中 ${cHit} 句（${(cHit / corpus.length * 100).toFixed(0)}%）`);

sec('D. 查詞句文法卡（目標：10 句預設測試，首筆符合預期 ≥ 9 句）');
const T = [['すみません', '〜ません'], ['食べたい', '〜たい'], ['見てください', '〜てください'], ['食べてしまった', '〜てしまう'], ['行ったことがある', '〜たことがある'], ['雨が降ったら行かない', '〜たら'], ['食べないでください', '〜ないでください'], ['来年日本へ行くつもりです', '〜つもりだ'], ['必須', '〜なければならない'], ['如果', '〜たら'], ['ちゃった', '〜ちゃう']];
let lk = 0;
T.forEach(([q, exp]) => { const r = sys.search(q); const hit = r[0] && r[0].id === 'gram:' + exp; if (hit) lk++; else info(`  首筆不符：「${q}」→ ${r[0] ? r[0].id : '（無）'}，預期 ${exp}`); });
info(`首筆符合 ${lk}/${T.length}`);
ok(lk >= 9, '查詞句首筆符合不足 9 句');
LOOK.forEach(a => a.ids.forEach(id => ok(BY.has(id), 'grammar-lookup 的 id 不存在：' + id)));

sec('E. 日檢填空解釋（目標：文法題 100% 有解釋）');
const forms = QUIZ.filter(q => q.k === 'form' && LV3.includes(q.lv));
let withExp = 0, full = 0, cmp = 0, wrongN = 0;
forms.forEach(q => { const e = sys.explainForm(q); const good = e.wrong.length === (q.opts.length - 1) && e.wrong.every(w => w.why && w.why.length > 6); if (good) withExp++; if (e.fully) full++; wrongN += e.wrong.length; cmp += e.wrong.filter(w => w.hasCompare).length; });
info(`N5–N3 form 題 ${forms.length} 題；每個錯誤選項都有說明 ${withExp} 題；錯誤選項都能對到文法條目 ${full} 題（${(full / Math.max(1, forms.length) * 100).toFixed(0)}%）；有主站易混比較的錯誤選項 ${cmp}/${wrongN}`);
ok(forms.length > 0, '題庫沒有 form 題（可能沒載到 data/quiz-bank.js）');
ok(withExp === forms.length, `有 ${forms.length - withExp} 題缺錯誤選項說明`);
const sample = forms.find(q => sys.explainForm(q).wrong.some(w => w.hasCompare)) || forms[0];
if (sample) { info('範例：' + sample.q + ' ／正解 ' + sample.opts[sample.ans]); sys.explainForm(sample).wrong.forEach(w => info('  ✗ ' + w.why)); }

sec('F. 循序課與練習題（目標：每條可進課、每課 ≥ 3 題）');
const L = sys.lessons(); const L3 = L.issues.filter(i => LV3.includes((BY.get(i.id) || {}).lv));
info(`先修順序問題（N5–N3）：${L3.length} 項` + (L3.length ? '，例：' + L3.slice(0, 3).map(i => `${i.id}←${i.pre}（${i.why}）`).join('、') : ''));
ok(L3.length === 0, '先修順序有問題，循序課會出現「先學後修」');
let q3 = 0, qLess = [];
covered.forEach(id => { const n = sys.makeQuiz(id, 3).length; if (n >= 3) q3++; else qLess.push(id.replace('gram:', '') + '(' + n + ')'); });
info(`有規則的文法 ${covered.size} 條中，能自動出滿 3 題的 ${q3} 條；不足：${qLess.length ? qLess.slice(0, 20).join('、') : '無'}`);
const sq = sys.makeQuiz('gram:〜てから', 3); if (sq[0]) { info('範例題：' + sq[0].q + '　選項 ' + sq[0].opts.join(' / ') + '　答案 ' + sq[0].opts[sq[0].ans]); ok(sq.every(x => x.opts.length === 4 && x.opts[x.ans] && !x.opts.slice(0, x.ans).concat(x.opts.slice(x.ans + 1)).includes(x.opts[x.ans])), '填空題選項重複或答案錯位'); }
ok(sq.length >= 3, '〜てから 應能自動出 3 題');

sec('G. 文法庫欄位完整度（N5–N3，P1 驗收的現況）');
const miss = { zh: 0, conn: 0, ex2: 0, exzh: 0, cat: 0, confuse: 0, note: 0 };
g3.forEach(g => {
  if (!g.zh) miss.zh++; if (!g.conn) miss.conn++; if (!g.ex || !g.ex[0]) miss.ex2++; if (!g.ex || !g.ex[1]) miss.exzh++; if (!g.cat) miss.cat++;
  const c = (MIND.GCMP || []).some(([a, b]) => a === g.id || b === g.id) || (g.rel || []).length > 0; if (!c) miss.confuse++;
  if (!g.note) miss.note++;
});
info(`N5–N3 ${g3.length} 條：缺中文釋義 ${miss.zh}、缺接續 ${miss.conn}、缺例句 ${miss.ex2}、例句缺中文 ${miss.exzh}、缺分類 ${miss.cat}、沒有易混/相關對象 ${miss.confuse}、沒有補充說明 ${miss.note}`);
ok(miss.zh + miss.conn + miss.ex2 + miss.exzh + miss.cat === 0, '核心欄位不齊全');

sec('H. 詞彙題例句（目標：詞彙題至少有例句）');
const vq = QUIZ.filter(q => (q.k === 'mean' || q.k === 'read') && LV3.includes(q.lv));
const vHit = vq.filter(q => sys.explainVocab(q).example).length;
info(`N5–N3 詞彙題 ${vq.length} 題，找得到含該詞的例句 ${vHit} 題（${(vHit / Math.max(1, vq.length) * 100).toFixed(0)}%）；語料庫 ${corpus.length} 句＋文法例句`);
const v0 = vq.find(q => sys.explainVocab(q).example); if (v0) { const e = sys.explainVocab(v0); info('範例：' + e.word + ' → ' + e.example[0] + '／' + e.example[1]); }
ok(vq.length > 0, '題庫沒有詞彙題');
ok(vHit === vq.length, `詞彙題例句覆蓋 ${(vHit / Math.max(1, vq.length) * 100).toFixed(0)}% 偏低（<50%）`);

sec('I. 循序課流程（答錯要通知主站寫入不會清單）');
const les = sys.lesson('gram:〜てから', 3);
ok(les && les.questions.length === 3 && les.learnId === 'g:〜てから', '課程資料不完整');
const wrongCalls = [];
const rWrong = sys.grade(les, 0, (les.questions[0].ans + 1) % 4, { onWrong: (id, q) => wrongCalls.push([id, q.q]) });
const rRight = sys.grade(les, 1, les.questions[1].ans, { onWrong: (id) => wrongCalls.push([id]) });
ok(rWrong && rWrong.correct === false && wrongCalls.length === 1 && wrongCalls[0][0] === 'g:〜てから', '答錯應呼叫 onWrong 並帶 learnId');
ok(rRight && rRight.correct === true && wrongCalls.length === 1, '答對不應呼叫 onWrong');
ok(sys.ruleIds().every(id => sys.lesson(id, 3)), '有規則的文法都應能開成一課');
const withCorpus = [...covered].filter(id => sys.makeQuiz(id, 3).length >= 3).length;
info(`加入語料庫後，能自動出滿 3 題：${withCorpus}/${covered.size}`);
ok(withCorpus === covered.size, `自動出題滿 3 題只有 ${(withCorpus / covered.size * 100).toFixed(0)}%（<90%）`);

sec('J. 核心 60 條進課＋錯題入不會清單（以模擬 Tracker 驗證接線）');
const CORE = createRequire(import.meta.url)(path.join(PKG, 'data', 'grammar-core.js')).ids;
ok(CORE.length === 60 && new Set(CORE).size === 60, '核心清單應為 60 條且不重複');
const mock = { items: new Map(), add(it) { if (!it || !it.id || this.items.has(it.id)) return false; this.items.set(it.id, it); return true; } };
const hk = sys.trackerHooks(mock);
let coreBad = [];
CORE.forEach(id => {
  const L = sys.lesson(id, 3);
  if (!L || !L.card || L.questions.length < 3) { coreBad.push(id); return; }
  sys.grade(L, 0, (L.questions[0].ans + 1) % 4, hk);          // 故意答錯第一題
});
ok(coreBad.length === 0, '核心條目不能進課或題數 <3：' + coreBad.join('、'));
ok(mock.items.size === 60, `60 課各答錯一題，不會清單應有 60 項，實得 ${mock.items.size}`);
const it0 = mock.items.get('g:' + CORE[0].replace('gram:', ''));
ok(it0 && it0.jp && it0.zh && it0.source === '文法' && it0.id.startsWith('g:'), '不會清單項目欄位不完整（需 id／jp／zh／source）');
const lvc = { N5: 0, N4: 0, N3: 0 }; CORE.forEach(id => { lvc[MIND.gram.find(g => g.id === id).lv]++; });
info(`核心 60：N5 ${lvc.N5}／N4 ${lvc.N4}／N3 ${lvc.N3}`);

console.log(`\n結果：${pass} 通過，${fail} 失敗`);
process.exit(fail ? 1 : 0);
