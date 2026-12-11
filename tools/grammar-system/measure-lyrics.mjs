// 歌詞標註量測（通用，不含任何歌詞資料）：對「任何歌」的歌詞跑標註並統計，抽樣給人工判斷正確率。
//   node tools/measure-lyrics.mjs --file 歌詞.txt            一行一句的純文字（或 JSON 字串陣列）
//   node tools/measure-lyrics.mjs --dir 資料夾               資料夾內所有 .txt／.json
//   node tools/measure-lyrics.mjs --hot [--limit 5]          主站熱門歌清單（js/songs.js 的 HOT）→ 即時向 LRCLIB 查詞（與主站相同的「只在使用者裝置查、不收進專案」做法）
//   選項：--sample 40（抽樣筆數，預設 40）、--high（只算高精確規則）
// 歌詞只存在記憶體；本工具不寫任何檔案，輸出只有統計與每筆命中的前後各 4 字，供判斷「這個命中對不對」。
import fs from 'node:fs';
import path from 'node:path';
import { loadAll, APP } from './lib.mjs';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i < 0 ? d : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true); };
const { sys } = loadAll();
const sources = [];                              // [{name, lines}]
const toLines = t => { t = String(t); try { const j = JSON.parse(t); if (Array.isArray(j)) return j.map(String); } catch (e) { /* 純文字 */ } return t.split(/\r?\n/); };

if (arg('--file')) sources.push({ name: path.basename(arg('--file')), lines: toLines(fs.readFileSync(arg('--file'), 'utf8')) });
if (arg('--dir')) for (const f of fs.readdirSync(arg('--dir'))) if (/\.(txt|json)$/i.test(f)) sources.push({ name: f, lines: toLines(fs.readFileSync(path.join(arg('--dir'), f), 'utf8')) });
if (arg('--hot')) {
  const src = fs.readFileSync(path.join(APP, 'js', 'songs.js'), 'utf8');
  const hot = JSON.parse(src.match(/const HOT = (\[\[.*?\]\]);/s)[1]).slice(0, +arg('--limit', 999));
  for (const [title, artist] of hot) {
    try {
      const r = await fetch('https://lrclib.net/api/search?track_name=' + encodeURIComponent(title) + '&artist_name=' + encodeURIComponent(artist), { headers: { 'user-agent': 'grammar-measure/0.1' }, signal: AbortSignal.timeout(12000) });
      const hit = ((await r.json()) || []).find(x => x.plainLyrics && /[ぁ-ん]/.test(x.plainLyrics));
      if (hit) sources.push({ name: title, lines: toLines(hit.plainLyrics) });
    } catch (e) { /* 查不到就略過 */ }
  }
}
if (!sources.length) { console.log('沒有歌詞來源。用法見檔頭（--file／--dir／--hot）。'); process.exit(2); }

const opt = { draft: true, onlyHigh: !!arg('--high') };
let lines = 0, hitLines = 0; const hits = [], byRule = {};
sources.forEach(s => { const { lines: rows } = sys.annotateSong(s.lines.map(l => l.trim()).filter(l => /[ぁ-んァ-ヶ一-龥]/.test(l)), opt); rows.forEach(r => { lines++; if (r.hits.length) hitLines++; r.hits.forEach(h => { const id = h.ids.map(x => x.replace('gram:', '')).join('／'); byRule[id] = (byRule[id] || 0) + 1; hits.push({ conf: h.conf, id, ctx: r.text.slice(Math.max(0, h.start - 4), h.end + 4), m: h.text }); }); }); });
console.log(`來源 ${sources.length} 首／份；歌詞行 ${lines}；有命中的行 ${hitLines}（${(hitLines / Math.max(1, lines) * 100).toFixed(0)}%）；命中 ${hits.length}（高精確 ${hits.filter(h => h.conf === 'ok').length}、參考 ${hits.filter(h => h.conf === 'ref').length}）`);
console.log('最常命中：' + Object.entries(byRule).sort((a, b) => b[1] - a[1]).slice(0, 15).map(([k, v]) => `${k}×${v}`).join('、'));
const n = +arg('--sample', 40), step = Math.max(1, Math.floor(hits.length / n));
console.log(`\n— 抽樣 ${Math.min(n, hits.length)} 筆（每 ${step} 筆取 1），請逐筆判斷「這個命中對不對」；正確率＝對的筆數／抽樣筆數 —`);
hits.filter((_, i) => i % step === 0).slice(0, n).forEach((h, i) => console.log(`${String(i + 1).padStart(2)}. [${h.conf === 'ok' ? '高' : '參'}] …${h.ctx}…　「${h.m}」→ ${h.id}`));
