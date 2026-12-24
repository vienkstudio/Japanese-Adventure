// 影片學習測試：片單（單字都要在站內詞庫、時間在片長內、不放台詞）、字幕解析（srt、vtt、ass、lrc、YouTube 轉錄稿、雙語、純文字）、編碼
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}\n   得到 ${JSON.stringify(a)}\n   應為 ${JSON.stringify(b)}`);

const c = { console, TextDecoder, Uint8Array, localStorage: { getItem: () => null, setItem() { } }, App: { esc: x => String(x), toast() { }, register() { }, state: {}, wordItem: (w, s) => Object.assign({ source: s }, w) }, JPText: { romaji: x => x }, Learn: { rowId: r => 'v:' + r[0] } };
c.window = c; vm.createContext(c);
['data/videos.js', 'data/video-words.js', 'data/mind/lex-n5.js', 'data/mind/lex-n4.js', 'data/mind/lex-n3.js', 'data/mind/lex-n2.js', 'data/mind/lex-n1.js', 'data/mind/grammar.js', 'js/videos.js'].forEach(f => vm.runInContext(rd(f), c));
const { Videos: V, VIDEOS } = c;

/* 1) 片單 */
ok(VIDEOS.length >= 20, '片單太少：' + VIDEOS.length);
ok(new Set(VIDEOS.map(r => r[0])).size === VIDEOS.length, '影片重複');
['anime', 'drama', 'life'].forEach(k => ok(VIDEOS.filter(r => r[1] === k).length >= 5, k + ' 不到 5 支'));
VIDEOS.forEach(r => {
  const [id, cat, lv, dur, title, zh, by, cc, mix] = r, words = c.VIDEO_WORDS[id] || [];
  ok(/^[\w-]{11}$/.test(id) && ['anime', 'drama', 'life'].includes(cat) && /^N[1-5]$/.test(lv) && dur > 60 && title && by, id + ' 欄位不對');
  ok(/[一-鿿]/.test(zh) && !/[ぁ-んァ-ヶ]/.test(zh), id + ' 中文說明：' + zh);
  ok(words.length >= 40, `${title}：單字太少 ${words.length}`);   // V3.49.0 列出整支影片聽得到的單字片語
  const got = V.words(V.builtin('v:' + id));
  ok(got.length === words.length, `${title}：單字不在站內詞庫：${words.filter(w => !got.some(g => g.it.jp === w[0])).map(w => w.join('|'))}`);
  ok(words.every((w, i) => w[2].length && w[2].every((t, k) => t >= 0 && t <= dur && (!k || t > w[2][k - 1])) && (!i || w[2][0] >= words[i - 1][2][0])), title + ' 時間要在片長內、由早到晚');
  ok(words.every(w => w[0].split(/[;；]/)[0].length <= (w[3] && w[3][0] === '~' ? 12 : 8)), title + ' 只能放單字片語，不能放台詞');
  ok(new Set(words.map(w => w[0] + '|' + w[1])).size === words.length, title + ' 單字重複');
  const n = ['N5', 'N4', 'N3', 'N2', 'N1'].map(l => got.filter(g => g.it.lv === l).length);
  ok(JSON.stringify(n) === JSON.stringify([...mix]) && V.mixOf(mix).lv === lv, `${title}：各級單字數或級數和單字表不一致 ${n}｜${mix}｜${lv}`);
  ok(got.every(g => g.it.zh && !/[ぁ-んァ-ヶ]/.test(g.it.zh.replace(/（[^）]*）|〜\S*/g, '')) || g.it.lv), title + '：詞庫外的單字中文不對 ' + got.filter(g => !g.it.lv && /[ぁ-んァ-ヶ]/.test(g.it.zh)).map(g => g.it.jp + '=' + g.it.zh));
});
/* 1b) V3.54.0：文法、每一次出現、依時間分組 */
{
  const G = c.VIDEO_GRAM, ids = new Set(c.MIND.gram.map(g => g.id)), sys = { trackerItem: id => { const g = c.MIND.gram.find(x => x.id === id); return g && { id, jp: g.pat, zh: g.zh }; }, byId: id => c.MIND.gram.find(x => x.id === id) };
  let occ = 0, gocc = 0;
  VIDEOS.forEach(r => {
    const s = V.builtin('v:' + r[0]), g = G[r[0]] || [], W = V.words(s), X = W.concat(V.grams(s, sys)), B = V.beats(X);
    ok(g.length >= 5, `${r[4]}：文法太少 ${g.length}`);
    ok(g.every(x => ids.has('gram:' + x[0]) && x[1].length && x[1].every((t, k) => t >= 0 && t <= r[3] && (!k || t > x[1][k - 1]))), `${r[4]}：文法編號或時間不對`);
    ok(X.length === W.length + g.length, `${r[4]}：文法庫查不到`);
    W.forEach(w => { occ += w.ts.length; }); g.forEach(x => { gocc += x[1].length; });
    ok(B.every((b, i) => b.xs.length && b.xs.every(x => x.ts.some(t => t >= b.t && t < b.t + 5)) && (!i || b.t > B[i - 1].t)), `${r[4]}：一組要在 5 秒內、由早到晚`);
    ok(X.every(x => x.ts.every(t => { let k = -1; B.forEach((b, i) => { if (b.t <= t) k = i; }); return k >= 0 && B[k].xs.includes(x); })), `${r[4]}：每一次出現都要在當時那一組裡`);
    ok(B.every(b => b.xs.filter(x => x.k !== 'g').length <= 14), `${r[4]}：一組太多字`);
  });
  ok(occ >= 13000 && gocc >= 2500, `單字、文法出現次數變少了 ${occ}／${gocc}`);
  ok(W1('いい') && W1('行く') && W1('来る') && W1('分かる'), '片中寫假名的常用字也要收');
  function W1(jp) { return VIDEOS.filter(r => c.VIDEO_WORDS[r[0]].some(w => w[0].split(/[;；]/)[0] === jp)).length >= 15; }
  ok(V.words({ title: '', words: [['行く', 'いく; ゆく', [1]], ['いい; よい', '', [2]]] }).every(w => !/[;；]/.test(w.it.jp + w.it.kana)), '畫面上不能出現「いい; よい」這種寫法');
}
ok(V.builtin('v:xxxxxxxxxxx') === null && V.builtin('yt:abc') === null, '不在片單的 id 要回傳 null');

/* 2) 字幕解析 */
const P = (a, b) => V.parseSub(a, b).lines.map(l => [l.t, l.jp, l.zh]);
eq(P('1\n00:00:01,500 --> 00:00:03,000\n今日はいい天気です\n\n2\n00:00:04,000 --> 00:00:06,000\n<i>そうですね</i>\n'), [[1.5, '今日はいい天気です', ''], [4, 'そうですね', '']], 'srt');
ok(V.parseSub('1\n00:00:01,500 --> 00:00:03,000\nはい').lines[0].e === 3, 'srt 結束時間');
eq(P('WEBVTT\n\nNOTE x\n\n00:01.000 --> 00:02.500 align:start\n{\\an8}行きます\n\n01:00:02.000 --> 01:00:03.000\nただいま'), [[1, '行きます', ''], [3602, 'ただいま', '']], 'vtt（有無小時）');
eq(P('1\n00:00:01,000 --> 00:00:02,000\nはい\n2\n00:00:03,000 --> 00:00:04,000\nいいえ'), [[1, 'はい', ''], [3, 'いいえ', '']], 'srt 編號之間沒有空行');
eq(P('[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:05.10,0:00:07.00,JP,,0,0,0,,{\\fad(100,100)}お願い,します\\Nね\nDialogue: 0,0:00:05.10,0:00:07.00,CN,,0,0,0,,拜託了\nDialogue: 0,0:00:01.00,0:00:02.00,JP,,0,0,0,,はい\nDialogue: 1,0:00:09.00,0:00:10.00,JP,,0,0,0,,{\\p1}m 0 0 l 1 1'), [[1, 'はい', ''], [5.1, 'お願い,します ね', '拜託了']], 'ass 雙語分兩行、逗號、排序、繪圖指令');
eq(P('[ti:x]\n[00:12.50]春の風が吹く\n[00:15.00][01:15.00]ららら歌う'), [[12.5, '春の風が吹く', ''], [15, 'ららら歌う', ''], [75, 'ららら歌う', '']], 'lrc 與重複時間');
eq(P('0:04\n昔々あるところに\n0:12\nおじいさんがいました\n1:02:03\n終わり'), [[4, '昔々あるところに', ''], [12, 'おじいさんがいました', ''], [3723, '終わり', '']], 'YouTube 轉錄稿');
eq(P('0:04\n4 秒\n昔々あるところに\n1:10\n1 分鐘 10 秒\nおじいさんが\n1:12\n1 minute, 12 seconds\nいました'), [[4, '昔々あるところに', ''], [70, 'おじいさんが', ''], [72, 'いました', '']], '轉錄稿多一行秒數（中、英文介面）');
eq(P('0:04 昔々あるところに\n0:12 おじいさんがいました'), [[4, '昔々あるところに', ''], [12, 'おじいさんがいました', '']], '時間和文字同一行');
eq(P('1\n00:00:01,000 --> 00:00:02,000\nおはよう\n早安\n\n2\n00:00:03,000 --> 00:00:04,000\n東京駅\n東京車站\n\n3\n00:00:05,000 --> 00:00:06,000\n行こう\n走吧'), [[1, 'おはよう', '早安'], [3, '東京駅', '東京車站'], [5, '行こう', '走吧']], '同一格雙語（含純漢字的日文）');
eq(P('1\n00:00:01,000 --> 00:00:02,000\n早安\nおはよう\n\n2\n00:00:03,000 --> 00:00:04,000\n東京車站\n東京駅\n\n3\n00:00:05,000 --> 00:00:06,000\n走吧\n行こう'), [[1, 'おはよう', '早安'], [3, '東京駅', '東京車站'], [5, '行こう', '走吧']], '中文在上的雙語');
eq(P('1\n00:00:01,000 --> 00:00:02,000\n東京都\n渋谷区です\n\n2\n00:00:03,000 --> 00:00:04,000\nはい\n\n3\n00:00:05,000 --> 00:00:06,000\nいいえ'), [[1, '東京都 渋谷区です', ''], [3, 'はい', ''], [5, 'いいえ', '']], '只有日文時，純漢字那行不能當成中文');
eq(P('0:01\n（ドアの音）\n0:03\n（桃太郎）鬼だ！\n0:05\n♪〜\n0:07\n[音楽]\n0:09\n♪ 歌おう ♪'), [[3, '鬼だ！', ''], [9, '歌おう', '']], '音效、音樂不要，說話者名字拿掉');
eq(P('はい\n\nいいえ'), [[null, 'はい', ''], [null, 'いいえ', '']], '純文字一行一句');
ok(V.parseSub('はい\nいいえ').timed === false && V.parseSub('0:01\nはい\n0:02\nいいえ').timed === true, 'timed');
eq(P('0:01\nはい\n0:05\nいいえ', '0:01\n是\n0:05\n不是').map(x => x[2]), ['是', '不是'], '另貼中文：依時間對');
eq(P('1\n00:00:01,000 --> 00:00:03,000\nはい\n\n2\n00:00:03,000 --> 00:00:06,000\nいいえ\n\n3\n00:00:09,000 --> 00:00:10,000\nまた', '1\n00:00:01,200 --> 00:00:02,900\n是\n\n2\n00:00:03,100 --> 00:00:05,800\n不是').map(x => x[2]), ['是', '不是', ''], '中文少一句時不能往後錯位');
eq(P('はい\nいいえ', '是\n不是').map(x => x[2]), ['是', '不是'], '另貼中文：沒有時間就依行');
const err = t => { try { V.parseSub(t); return ''; } catch (e) { return e.message; } };
ok(/沒有日文/.test(err('0:01\n你好\n0:03\n再見')), '只有中文要說明'); ok(/讀不到/.test(err('  \n')), '空白要說明');
{ const r = V.parseSub(Array.from({ length: 1600 }, (_, i) => `[${String(Math.floor(i / 60)).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}.00]はい${i}`).join('\n')); ok(r.lines.length === 1500 && r.cut === 100, '上限 1500 句'); }

/* 3) 編碼 */
const enc = a => Uint8Array.from(a).buffer;
ok(V.decode(new TextEncoder().encode('こんにちは').buffer) === 'こんにちは', 'UTF-8');
ok(V.decode(enc([0x82, 0xB1, 0x82, 0xF1])) === 'こん', 'Shift_JIS');
ok(V.decode(enc([0xFF, 0xFE, 0x53, 0x30])) === 'こ', 'UTF-16LE');
ok(V.decode(enc([0xA7, 0x41, 0xA6, 0x6E])) === '你好', 'Big5');

/* 4) 接線 */
{
  const S = rd('js/songs.js'), I = rd('index.html'), PJ = rd('js/path.js');
  ok(/r\('videos'/.test(I) && /r\('video'/.test(I) && I.includes("'data/videos.js', 'js/videos.js'"), 'index.html 要登記影片路由');
  ok(PJ.includes("video: 'videos'") && rd('js/nav.js').includes("['media', 'video', '影音', 'videos', {}]"), '學習分頁「影音」要進影片');   // V3.52.0 底部「影音」
  ok(!/sg-dispb|sg-dispp/.test(S + rd('js/videos.js')) && /sg-tog" role="group"/.test(S), '讀音、中文、羅馬字要直接排出來，不能收在「顯示」裡');   // V3.54.0
  ok(/V\.WB = \{ els, at, beats/.test(rd('js/videos.js')) && /W\.beats \? nearIndex/.test(S), '內建影片的單字文法要跟著播放捲');
  ok(/idx = idx\.filter\(x => !x\.cat\)/.test(S), '我的歌曲不能混進影片');
  ok(!/https?:\/\/[^'"`\s]*(timedtext|get_transcript)/.test(S + rd('js/videos.js')), '不能抓 YouTube 字幕');
}
console.log(fail ? `✗ test-video：${pass} 通過，${fail} 失敗` : `✓ test-video：${pass} 通過，0 失敗`); process.exit(fail ? 1 : 0);
