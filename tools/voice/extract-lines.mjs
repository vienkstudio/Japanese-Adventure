// 收集要預錄的日文句子：冒險世界（data/world）所有 jp 欄位＋旅遊手冊句子。輸出 tools/voice/lines.json [{h, jp, src}]
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
export const vhash = s => { s = String(s).normalize('NFKC').trim(); let h = 0x811c9dc5; for (const c of s) { h ^= c.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); };
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
function main() {
const ALIAS_ONLY = process.argv.includes('--alias-only');
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ctx = { console }; ctx.window = ctx; vm.createContext(ctx);
const run = f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
run('data/world/index.js');
for (const r of ctx.WORLD.regions) for (const f of r.files) run('data/world/' + f + '.js');
const out = new Map();
const add = (jp, src) => { if (typeof jp !== 'string') return; jp = jp.trim(); if (!jp || jp.length > 80 || !/[぀-ヿ一-龯]/.test(jp)) return; const h = vhash(jp); if (!out.has(h)) out.set(h, { h, jp, src }); };
const walk = (o, src, d = 0) => { if (!o || typeof o !== 'object' || d > 12) return; if (Array.isArray(o)) return o.forEach(x => walk(x, src, d + 1)); if (typeof o.jp === 'string') add(o.jp, src); for (const k in o) if (k !== 'jp') walk(o[k], src, d + 1); };
// 設定頁試聽、店員口音試聽用的固定句
for (const t of ['いらっしゃいませ。ご注文はお決まりですか？', 'こんにちは。いらっしゃいませ、ご注文はお決まりですか？', 'いらっしゃいませ。ありがとうございます。']) add(t, 'demo');
walk(ctx.WORLD, 'world');
try { run('data/phrasebook-data.js'); const D = ctx.PHRASEBOOK_DATA || {}; for (const k in D) walk(D[k], 'phrasebook'); (D.MUST || []).forEach(r => Array.isArray(r) && add(r[1], 'phrasebook')); } catch (e) { console.error('phrasebook', e.message); }
// 別名：畫面常用假名（kana）或去掉句尾標點的寫法念句子 → 對到已錄的漢字句（data/voice/alias.json：{別名雜湊: 句子雜湊}）
// 只對到已在 lines.json 的句子（--alias-only 不改 lines.json，錄音中也能更新）
const tail = s => String(s).normalize('NFKC').trim().replace(/[。．.！!？?…]+$/, '');
const prev = fs.existsSync(path.join(ROOT, 'tools/voice/lines.json')) ? JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/voice/lines.json'), 'utf8')) : [];
const have = new Set((ALIAS_ONLY ? prev : [...out.values()]).map(x => x.h));
const alias = {};
const aw = (o, d = 0) => { if (!o || typeof o !== 'object' || d > 12) return; if (Array.isArray(o)) return o.forEach(x => aw(x, d + 1)); if (typeof o.jp === 'string') { const h = vhash(o.jp.trim()); if (have.has(h)) { for (const k of [o.kana, tail(o.jp), o.kana && tail(o.kana)]) { if (typeof k !== 'string' || !k.trim()) continue; const a = vhash(k.trim()); if (a !== h && !have.has(a) && !(a in alias)) alias[a] = h; } } } for (const k in o) if (k !== 'jp') aw(o[k], d + 1); };
aw(ctx.WORLD); try { const D = ctx.PHRASEBOOK_DATA || {}; for (const k in D) aw(D[k]); (D.MUST || []).forEach(r => Array.isArray(r) && aw({ jp: r[1], kana: r[2] })); (D.EMER || []).forEach(r => Array.isArray(r) && aw({ jp: r[0], kana: r[1] })); } catch (e) { }
fs.writeFileSync(path.join(ROOT, 'data/voice/alias.json'), JSON.stringify(alias));
console.log('alias', Object.keys(alias).length);
if (ALIAS_ONLY) return;
const list = [...out.values()];
fs.writeFileSync(path.join(ROOT, 'tools/voice/lines.json'), JSON.stringify(list));
console.log('lines', list.length, 'chars', list.reduce((a, x) => a + x.jp.length, 0), Object.entries(list.reduce((a, x) => (a[x.src] = (a[x.src] || 0) + 1, a), {})));
}
