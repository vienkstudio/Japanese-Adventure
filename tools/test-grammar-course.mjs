// 文法講義：node tools/test-grammar-course.mjs。727 條每一條都要排進剛好一章；每章要有說明、例子、常錯的地方；題目不能有兩個一樣的選項
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const c = { console, App: { esc: s => String(s), register() { }, shuffle } }; c.window = c; vm.createContext(c);
['data/mind/grammar.js', 'data/mind/grammar-ex.js', 'data/grammar-course.js', 'js/grammar-course.js'].forEach(f => vm.runInContext(rd(f), c));
const G = c.MIND.gram, P = c.GrammarCourse.parse(c.GRAMMAR_COURSE_SRC, G);
ok(!P.bad.length, '講義裡寫錯的：\n  ' + P.bad.join('\n  ')); ok(!P.miss.length, `沒有排進講義的 ${P.miss.length} 條：` + P.miss.join('、'));
ok(new Set(P.list.flatMap(x => x.ids)).size === G.length && P.list.reduce((n, x) => n + x.ids.length, 0) === G.length, '每一條只能屬於一章');
const by = new Map(G.map(g => [g.id, g]));
P.list.forEach(x => {
  const n = k => x.body.filter(b => b[0] === k).length, tb = x.body.filter(b => b[0] === 'table').map(b => b[1]);
  ok(x.title && x.sum && x.ids.length, `${x.id} 要有標題、一句話說明、文法`); ok(tb.length && n('.') && n('>') && n('x') >= 2, `${x.id}「${x.title}」要有表格、說明、例句和至少兩個常錯`);
  x.body.forEach(b => { if (b[0] === 'x') ok(b.length === 4 && b[1] && b[2] && b[3] && b[1] !== b[2], `${x.id} 常錯要寫「錯的｜對的｜為什麼」：${b[1]}`); if (b[0] === '>') ok(b.length === 3 && /[ぁ-ゖァ-ヺ]/.test(b[1]) && b[2], `${x.id} 例句要有日文和中文：${b[1]}`); });
  tb.forEach(t => t.rows.forEach(r => ok(r.length === t.head.length, `${x.id} 表格欄數不一致：${r.join('｜')}`)));
  ok(!/\p{Extended_Pictographic}/u.test(JSON.stringify(x)), `${x.id} 講義不用 emoji`);
  x.body.filter(b => b[0] === 'x').forEach(b => { const q = c.GrammarCourse._test.fixQ(b); ok(q.opts[0] !== q.opts[1] && q.opts.every(o => /[ぁ-ゖァ-ヺ]/.test(o) && !/想說|勸/.test(o)), `${x.id} 常錯題的選項不對：${q.opts.join('／')}`); });
  x.ids.forEach(id => { const q = c.GrammarCourse._test.meanQ(by.get(id), x); ok(q.opts.length === 4 && new Set(q.opts).size === 4 && q.ans >= 0 && q.q && q.full, `${id} 的意思題湊不出四個不同的選項`); });
});
const H = rd('index.html'), PJ = rd('js/path.js');
ok(/js\/grammar-course\.js/.test(H) && /data\/grammar-course\.js/.test(H), 'glesson 要載入講義檔'); ok(/GrammarCourse/.test(PJ) && /'grammar', '文法'/.test(PJ), '課程要有文法分頁');
console.log(`${P.list.length} 章（${['N5', 'N4', 'N3', 'N2', 'N1'].map(l => l + ' ' + P.list.filter(x => x.lv === l).length).join('、')}），${G.length} 條`);
console.log(fail ? `✗ test-grammar-course：${pass} 通過，${fail} 失敗` : `✓ test-grammar-course：${pass} 通過，0 失敗`); process.exit(fail ? 1 : 0);
