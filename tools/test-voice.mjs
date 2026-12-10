// 預錄男聲：core.js 與 tools/voice 的句子雜湊一致；voices.json 列的聲音都有清單、清單裡的音檔都存在、涵蓋 ≥95%、有標示 credit
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { vhash } from './voice/extract-lines.mjs';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0; const fail = []; const ok = (c, m) => c ? pass++ : fail.push(m);
const core = fs.readFileSync(path.join(ROOT, 'js/core.js'), 'utf8');
const src = core.match(/const vhash = (s => \{[^\n]+\});/); ok(src, 'core.js 找不到 vhash');
if (src) { const h2 = eval(src[1]); for (const s of ['いらっしゃいませ。', '東京', 'ｶﾞ　ABC ', '生麩田楽']) ok(h2(s) === vhash(s), '雜湊不一致：' + s); }
const lines = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/voice/lines.json'), 'utf8'));
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/voice/voices.json'), 'utf8'));
for (const v of V) {
  ok(v.credit && v.g === 'm' && v.name, v.id + ' 缺 credit／名稱');
  const f = path.join(ROOT, 'data/voice', v.id + '.json'); ok(fs.existsSync(f), v.id + ' 缺清單'); if (!fs.existsSync(f)) continue;
  const hs = JSON.parse(fs.readFileSync(f, 'utf8'));
  ok(hs.length / lines.length >= 0.95, v.id + ' 涵蓋不足 ' + hs.length);
  const miss = hs.filter(h => !fs.existsSync(path.join(ROOT, 'audio/voice', v.id, h + '.mp3'))); ok(!miss.length, v.id + ' 缺音檔 ' + miss.slice(0, 3));
  ok(hs.includes(vhash('いらっしゃいませ。ご注文はお決まりですか？')), v.id + ' 沒有設定頁試聽句');
}
// 別名：手冊、店員念假名（kana）也要對到已錄的漢字句
const AL = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/voice/alias.json'), 'utf8')), LH = new Set(lines.map(x => x.h));
ok(Object.values(AL).every(h => LH.has(h)), 'alias.json 指到不存在的句子');
for (const k of ['トイレはどこですか', 'ふくろはいりません', 'いらっしゃいませ']) { const h = AL[vhash(k)] || (LH.has(vhash(k)) ? vhash(k) : null); ok(h && LH.has(h), '假名／去標點念法對不到預錄：' + k); }
fail.forEach(m => console.log('✗ ' + m));
console.log(fail.length ? `✗ test-voice：${pass} 通過，${fail.length} 失敗` : `✓ test-voice：${pass} 通過，0 失敗（${V.length} 位預錄男聲）`);
process.exit(fail.length ? 1 : 0);
