// 筆順資料：node tools/build-strokes.mjs <kanjivg-*.xml>（KanjiVG 官方釋出檔，解壓後的 xml；原始檔不進 repo）
// 輸出 data/stroke/kana.json（假名）與 k-00～k-3f.json（漢字，依字碼 % 64 分片）：{字: "第1筆|第2筆|…"}，路徑座標系 109×109
// 收錄範圍：全部假名＋ data/reading/kanji.js 的漢字＋辭典單字用到的漢字。來源 KanjiVG © Ulrich Apel，CC BY-SA 3.0；輸出檔沿用同授權
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), OUT = path.join(ROOT, 'data/stroke');
const src = process.argv[2]; if (!src) { console.log('用法：node tools/build-strokes.mjs <kanjivg-*.xml>'); process.exit(1); }
const all = {};
for (const m of fs.readFileSync(src, 'utf8').matchAll(/<kanji id="kvg:kanji_([0-9a-f]+)">([\s\S]*?)<\/kanji>/g))
  all[String.fromCodePoint(parseInt(m[1], 16))] = [...m[2].matchAll(/ d="([^"]+)"/g)].map(x => x[1].replace(/\s*([a-zA-Z,])\s*/g, '$1').trim()).join('|');
const need = new Set(), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
for (const m of rd('data/reading/kanji.js').matchAll(/^"(.)":/gmu)) need.add(m[1]);
for (const f of fs.readdirSync(path.join(ROOT, 'data/mind')).filter(f => /^lex-n\d/.test(f))) for (const m of rd('data/mind/' + f).matchAll(/\["([^"]+)"/g)) for (const c of m[1].match(/[㐀-鿿々]/gu) || []) need.add(c);
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
const kana = {}, sh = {}, miss = [];
for (let c = 0x3041; c <= 0x30ff; c++) { const k = String.fromCodePoint(c); if (all[k]) kana[k] = all[k]; }
for (const k of [...need].sort()) { if (!all[k]) { miss.push(k); continue; } const s = (k.codePointAt(0) % 64).toString(16).padStart(2, '0'); (sh[s] = sh[s] || {})[k] = all[k]; }
let bytes = 0; const put = (n, o) => { const t = JSON.stringify(o); bytes += t.length; fs.writeFileSync(path.join(OUT, n), t); };
put('kana.json', kana); for (const s of Object.keys(sh)) put('k-' + s + '.json', sh[s]);
fs.writeFileSync(path.join(OUT, 'README.md'), '# 筆順資料\n\n由 `tools/build-strokes.mjs` 從 [KanjiVG](http://kanjivg.tagaini.net)（© 2009-2013 Ulrich Apel）r20260714 產生：只取筆畫路徑、去空白、分片。\n\n授權：[CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)，本資料夾的檔案沿用相同授權。\n');
console.log(`✓ 假名 ${Object.keys(kana).length}、漢字 ${need.size - miss.length}（${Object.keys(sh).length} 片），共 ${(bytes / 1048576).toFixed(1)}MB；KanjiVG 沒有的字 ${miss.length}：${miss.slice(0, 40).join('')}`);
