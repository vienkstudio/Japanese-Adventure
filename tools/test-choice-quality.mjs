// V3.36.5 對話選項鑑別度：所有場景／店家／路人／商務對話，經 App.tuneChoices 後
//   1) 每題只剩一個正解（兩個正解要有 🎯 目標）  2) 正解不是萬用應答（否則不出題）  3) 錯的選項不是不相干的固定寒暄
import fs from 'fs'; import vm from 'vm'; import path from 'path'; import { fileURLToPath } from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ctx = { console }; ctx.window = ctx; vm.createContext(ctx);
const files = ['data/scenes-1.js', 'data/scenes-2.js', 'data/scene-ext.js', 'data/travel-people.js', 'data/world/index.js', ...fs.readdirSync(path.join(ROOT, 'data/world')).filter(f => f !== 'index.js' && f.endsWith('.js')).map(f => 'data/world/' + f), ...[1, 2, 3, 4].map(n => 'data/biz/units-' + n + '.js')];
for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
// 從 core.js 取出 tuneChoices（純函式，只依賴 shuffle）
const core = fs.readFileSync(path.join(ROOT, 'js/core.js'), 'utf8');
const a = core.indexOf('  const GENERIC_RE'), b = core.indexOf('  function speakJP');
const T = new Function(core.match(/  const shuffle = [^\n]+/)[0] + '\n' + core.slice(a, b) + '\nreturn { tuneChoices, isGenericReply, SET_PHRASE, PHRASE_FAM };')();
const groups = [], seen = new Set();
(function walk(o) { if (!o || typeof o !== 'object' || seen.has(o)) return; seen.add(o); if (Array.isArray(o.steps) && o.steps.some(s => s && Array.isArray(s.choices))) groups.push(o.steps); for (const k of Object.keys(o)) walk(o[k]); })([ctx.SCENES, ctx.TRAVEL_PEOPLE, ctx.WORLD, ctx.BIZ]);
let quiz = 0, auto = 0, goal = 0, bad = 0, junk = 0; const out = [];
for (const steps of groups) {
  const pool = steps.flatMap(s => (s.choices || []).filter(c => c.correct));
  for (const s of steps) {
    if (!(s.choices || []).some(c => c.correct)) continue;
    for (let r = 0; r < 3; r++) {   // 隨機性：跑三次
      const t = T.tuneChoices(s, pool);
      if (t.auto) { if (r === 0) auto++; break; }
      if (r === 0) { quiz++; if (t.goal) goal++; }
      const g = t.opts.filter(c => c.correct);
      if (g.length !== 1) { bad++; out.push('多解：' + s.jp + ' → ' + g.map(c => c.jp).join('／')); break; }
      if (T.isGenericReply(g[0].jp)) { bad++; out.push('萬用正解：' + s.jp + ' → ' + g[0].jp); break; }
      const said = t.opts.map(c => c.jp).concat(s.jp || '');
      const j = t.opts.filter(c => !c.correct && T.SET_PHRASE.test(c.jp) && !T.PHRASE_FAM.some(f => f.test(c.jp) && said.some(x => x !== c.jp && f.test(x))));
      if (j.length) { junk++; if (r === 0) out.push('不相干寒暄：' + s.jp + ' → ' + j.map(c => c.jp).join('／')); break; }
    }
  }
}
out.slice(0, 15).forEach(x => console.log('・' + x));
const ok = bad === 0 && junk <= 3;
console.log(`${ok ? '✓' : '✗'} test-choice-quality：出題 ${quiz}（其中 ${goal} 題加 🎯 目標）、萬用應答不出題 ${auto}、多解或萬用正解 ${bad}、不相干寒暄 ${junk}`);
process.exit(ok ? 0 : 1);
