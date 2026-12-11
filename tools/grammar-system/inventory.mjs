// P0 盤點：node tools/inventory.mjs   → 印出並寫入 docs/INVENTORY.md
import fs from 'node:fs';
import path from 'node:path';
import { loadAll, PKG, APP } from './lib.mjs';
import { fileURLToPath as _f } from 'node:url';
const here0 = path.dirname(_f(import.meta.url));

const { MIND, QUIZ, RULES, sys } = loadAll();
const G = MIND.gram, LVS = ['N5', 'N4', 'N3', 'N2', 'N1'];
const covered = new Set(RULES.filter(r => !r.off).flatMap(r => r.ids));
const inCmp = new Set((MIND.GCMP || []).flatMap(([a, b]) => [a, b]));
const pct = (a, b) => b ? (a / b * 100).toFixed(0) + '%' : '－';
const rows = LVS.map(lv => {
  const L = G.filter(g => g.lv === lv), n = L.length;
  const exs = L.filter(g => (MIND.GEX[g.id] || []).length > 0).length;
  const cmp = L.filter(g => inCmp.has(g.id)).length;
  const rel = L.filter(g => (g.rel || []).length > 0).length;
  const note = L.filter(g => g.note).length;
  const pre = L.filter(g => (g.pre || []).length > 0).length;
  const rule = L.filter(g => covered.has(g.id)).length;
  const forms = QUIZ.filter(q => (q.k === 'form' || q.k === 'order') && q.lv === lv).length;
  return { lv, n, core: L.filter(g => g.zh && g.conn && g.ex && g.ex[0] && g.ex[1] && g.cat).length, exs, cmp, rel, note, pre, rule, forms };
});
const T = a => a.reduce((s, r) => s + r, 0);
const cats = {}; G.filter(g => ['N5', 'N4', 'N3'].includes(g.lv)).forEach(g => cats[g.cat] = (cats[g.cat] || 0) + 1);
const ruleByC = { h: RULES.filter(r => !r.off && r.c === 'h' && r.ids.length === 1).length, r: RULES.filter(r => !r.off && !(r.c === 'h' && r.ids.length === 1)).length };

let md = `# P0 盤點表（自動產生，請勿手改）\n\n產生方式：\`node tools/inventory.mjs\`；主站：\`${APP.replace(/\\/g, '/')}\`\n\n## 一、主站現有文法條目（📗）\n\n| 等級 | 條數 | 核心欄位齊全* | 有補充例句 | 有易混比較 | 有相關條目 | 有補充說明 | 有先修條目 | 已有比對規則 | 日檢填空／排序題 |\n|---|---|---|---|---|---|---|---|---|---|\n`;
rows.forEach(r => { md += `| ${r.lv} | ${r.n} | ${r.core}（${pct(r.core, r.n)}） | ${r.exs}（${pct(r.exs, r.n)}） | ${r.cmp}（${pct(r.cmp, r.n)}） | ${r.rel}（${pct(r.rel, r.n)}） | ${r.note}（${pct(r.note, r.n)}） | ${r.pre}（${pct(r.pre, r.n)}） | ${r.rule}（${pct(r.rule, r.n)}） | ${r.forms} |\n`; });
md += `| **合計** | **${T(rows.map(r => r.n))}** | ${T(rows.map(r => r.core))} | ${T(rows.map(r => r.exs))} | ${T(rows.map(r => r.cmp))} | ${T(rows.map(r => r.rel))} | ${T(rows.map(r => r.note))} | ${T(rows.map(r => r.pre))} | ${T(rows.map(r => r.rule))} | ${T(rows.map(r => r.forms))} |\n\n`;
md += `*核心欄位＝中文釋義、接續、第一例句＋中文、分類 全都有。\n\n`;
md += `## 二、結論（對照原計畫）\n\n- 原計畫「新建約 60 條 N5–N3 文法」**不需要**：主站 N5–N3 已有 ${T(rows.slice(0, 3).map(r => r.n))} 條，核心欄位齊全率 ${pct(T(rows.slice(0, 3).map(r => r.core)), T(rows.slice(0, 3).map(r => r.n)))}；全部 ${T(rows.map(r => r.n))} 條都有補充例句（GEX），並有 ${(MIND.GCMP || []).length} 組易混比較（GCMP）。\n- 真正缺的是「把文法接到各功能」的**比對層**（歌詞、查詞句、日檢解釋、循序課出題）；本套件補的就是這一層。\n- 資料缺口：易混比較只覆蓋 ${T(rows.map(r => r.cmp))}/${T(rows.map(r => r.n))} 條（${pct(T(rows.map(r => r.cmp)), T(rows.map(r => r.n)))}）；N5–N3 沒有補充說明的有 ${T(rows.slice(0, 3).map(r => r.n - r.note))} 條。\n\n## 三、比對規則現況（本套件）\n\n- 規則 ${RULES.filter(r => !r.off).length} 條，涵蓋 ${covered.size} 條文法（N5–N3 ${rows.slice(0, 3).reduce((s, r) => s + r.rule, 0)}/${T(rows.slice(0, 3).map(r => r.n))}）。\n- 高精確（單一對應）${ruleByC.h} 條；參考級（同形多義或需語境）${ruleByC.r} 條。\n- 全部 st=draft；主資料審核後改 ok 才會在預設模式輸出。\n- **不做規則的文法**：單一助詞（は・が・の・に・で…）與過於通用的形式（〜ない、〜た、〜て），自動標註只會產生大量誤判，改由查詞句與循序課處理。\n\n## 四、N5–N3 文法分類分布\n\n| 分類 | 條數 |\n|---|---|\n${Object.entries(cats).sort((a, b) => b[1] - a[1]).map(([k, v]) => `| ${k} | ${v} |`).join('\n')}\n`;
fs.mkdirSync(path.join(here0, 'docs'), { recursive: true });
fs.writeFileSync(path.join(here0, 'docs', 'INVENTORY.md'), md, 'utf8');
console.log(md);
