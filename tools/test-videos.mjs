// 影片學習（V3.47.0）：片單格式、單字都在站內詞庫、字幕解析各種格式。node tools/test-videos.mjs
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };

const c = { console, TextDecoder, Uint8Array, App: { esc: s => String(s), toast() { }, register() { }, wordItem: (o) => Object.assign({}, o), state: {} }, Learn: { rowId: r => r[0] + '|' + (r[1] || r[0]) }, JPText: { romaji: k => k } };
c.window = c; vm.createContext(c);
['data/videos.js', 'data/video-words.js', ...['n5', 'n4', 'n3', 'n2', 'n1'].map(l => `data/mind/lex-${l}.js`), 'js/videos.js'].forEach(f => vm.runInContext(rd(f), c, { filename: f }));
const V = c.Videos, ALL = c.VIDEOS;

// 1) 片單格式
const ids = new Set();
ok(ALL.length >= 20, `片單只有 ${ALL.length} 支`);
ALL.forEach(r => {
  const [yt, cat, lv, dur, title, zh, by, cc] = r, words = c.VIDEO_WORDS[yt];
  ok(/^[\w-]{11}$/.test(yt), `${title}：YouTube id 格式 ${yt}`);
  ok(!ids.has(yt), `重複影片 ${yt}`); ids.add(yt);
  ok(['anime', 'drama', 'life'].includes(cat), `${yt}：分類 ${cat}`);
  ok(/^N[1-5]$/.test(lv), `${yt}：難度 ${lv}`);
  ok(dur > 30 && dur < 3600, `${yt}：秒數 ${dur}`);
  ok(title && zh && by, `${yt}：片名、說明、頻道要有`);
  ok(typeof cc === 'string', `${yt}：中文字幕語言碼`);
  ok(Array.isArray(words) && words.length >= 8, `${yt}：單字太少 ${words && words.length}`);
  words.forEach(([jp, kana, ts]) => ok(ts.every(at => at >= 0 && at <= dur), `${yt} ${jp}：時間 ${ts} 超出影片長度 ${dur}`));
  // 不放台詞：單字欄只能是詞，不能是句子
  words.forEach(([jp, , , zh]) => ok(jp.split(/[;；]/)[0].length <= (zh && zh[0] === '~' ? 12 : 8) && !/[。、！？]/.test(jp), `${yt}：「${jp}」像台詞，不是單字`));
});
['anime', 'drama', 'life'].forEach(k => ok(ALL.filter(r => r[1] === k).length >= 5, `${k} 少於 5 支`));

// 2) 單字都查得到站內詞庫（讀音相同），查不到的不會出現在單字頁
let miss = [];
ALL.forEach(r => { const s = V.builtin('v:' + r[0]), w = V.words(s); s.words.forEach(([jp, kana]) => { if (!w.some(x => x.it.jp === jp.split(/[;；]/)[0])) miss.push(`${r[0]} ${jp}（${kana}）`); }); ok(w.every(x => x.it.zh), `${r[0]}：單字缺中文`); });
ok(miss.length === 0, `詞庫查不到 ${miss.length} 個：${miss.slice(0, 12).join('、')}`);

// 3) 字幕解析
const P = (t, z) => V.parseSub(t, z);
let r = P('1\n00:00:01,500 --> 00:00:03,000\nこんにちは\n你好\n\n2\n00:00:04,000 --> 00:00:06,000\n（ドアの音）\n\n3\n00:00:07,000 --> 00:00:09,000\n元気ですか\n你好嗎\n');
ok(r.timed && r.lines.length === 2 && r.lines[0].t === 1.5 && r.lines[0].e === 3 && r.lines[0].zh === '你好' && r.lines[1].jp === '元気ですか', 'srt 雙語＋去音效：' + JSON.stringify(r.lines));
r = P('WEBVTT\n\n00:01.000 --> 00:02.500\n<c>おはよう</c>\n\n00:03.000 --> 00:04.000\nありがとう');
ok(r.lines.length === 2 && r.lines[0].jp === 'おはよう' && r.lines[1].t === 3, 'vtt：' + JSON.stringify(r.lines));
r = P('[Events]\nDialogue: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,{\\an8}行こう\\N走吧\nDialogue: 0,0:00:03.00,0:00:04.00,Default,,0,0,0,,待って');
ok(r.lines.length === 2 && r.lines[0].jp === '行こう' && r.lines[0].zh === '走吧', 'ass：' + JSON.stringify(r.lines));
r = P('[00:01.20]さくら\n[00:05.00]はなが咲く');
ok(r.lines.length === 2 && r.lines[0].t === 1.2, 'lrc：' + JSON.stringify(r.lines));
r = P('0:04\n4 秒\nいらっしゃいませ\n1:10\n1 分鐘 10 秒\nご注文は？');
ok(r.lines.length === 2 && r.lines[1].t === 70 && r.lines[1].jp === 'ご注文は？', 'YouTube 轉錄稿（中文介面）：' + JSON.stringify(r.lines));
r = P('0:04\n4 seconds\nすみません\n0:09\n9 seconds\nお会計お願いします');
ok(r.lines.length === 2 && r.lines[0].jp === 'すみません', 'YouTube 轉錄稿（英文介面）：' + JSON.stringify(r.lines));
r = P('0:04 いただきます\n0:08 ごちそうさま');
ok(r.lines.length === 2 && r.lines[1].t === 8, '時間＋同一行字幕：' + JSON.stringify(r.lines));
r = P('東京へ行きます\n明日は雨です');
ok(!r.timed && r.lines.length === 2, '沒有時間的純文字');
r = P('00:00:01,000 --> 00:00:03,000\nこんにちは\n\n00:00:04,000 --> 00:00:06,000\nさようなら', '00:00:01,000 --> 00:00:03,000\n你好\n\n00:00:04,000 --> 00:00:06,000\n再見');
ok(r.lines[0].zh === '你好' && r.lines[1].zh === '再見', '另一份中文字幕依時間對上：' + JSON.stringify(r.lines));
let e = ''; try { P('Hello\nWorld'); } catch (x) { e = x.message; }
ok(/沒有日文/.test(e), '沒有日文要說明：' + e);
r = P(Array.from({ length: 1600 }, (_, i) => `0:${String(i % 60).padStart(2, '0')} 第${i}文です`).join('\n'));
ok(r.lines.length === 1500 && r.cut === 100, `超過 1500 句截斷：${r.lines.length}/${r.cut}`);
ok(V.decode(new TextEncoder().encode('こんにちは').buffer) === 'こんにちは', 'UTF-8 解碼');

// 4) 入口：路由、學習分頁、搜尋、離線清單
const H = rd('index.html'), N = rd('js/nav.js'), PA = rd('js/path.js'), SRC = rd('docs/資料來源.md');
ok(/r\('videos'/.test(H) && /r\('video'/.test(H) && H.includes("'data/videos.js', 'js/videos.js'"), 'index.html 登記 videos／video 與檔案');
ok(PA.includes("video: 'videos'") && N.includes("['media', 'video', '影音', 'videos', {}]") && N.includes("['videos', '影片']"), '學習分頁「影音 › 影片」');   // V3.52.0 底部「影音」
['日劇', 'アニメ', '動畫', '字幕'].forEach(w => ok(N.includes(`'${w}'`), '搜尋別名缺 ' + w));
ok(/youtube/i.test(SRC), 'docs/資料來源.md 要寫影片來源');

console.log(`${fail ? '✗' : '✓'} test-videos：${pass} 通過，${fail} 失敗（片單 ${ALL.length} 支）`);
process.exit(fail ? 1 : 0);
