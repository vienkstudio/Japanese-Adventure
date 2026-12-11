// 歌詞翻譯系統回歸測試（2026-12-11 使用者截圖的 5 類問題）：
//   1 文法詞有灰色短中文　2 多義詞依上下文　3 片假名寫法　4 口語縮寫　5 整句中文（站內配對＋上下文拼句，不連外部服務）
//   node --max-old-space-size=2048 tools/test-lyric.mjs
// 句子為自擬、仿歌詞常見句型（不收真實歌詞）
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ctx = { console, localStorage: { getItem: () => null, setItem() { } } };
ctx.window = ctx; ctx.globalThis = ctx;
vm.createContext(ctx);
['data/mind/conj.js', 'data/mind/lex-n5.js', 'data/mind/lex-n4.js', 'data/mind/lex-n3.js', 'data/mind/lex-n2.js', 'data/mind/lex-n1.js',
  'data/reading/dict-news.js', 'data/reading/dict-fill.js', 'data/reading/dict-big-1.js', 'data/reading/dict-big-2.js', 'data/reading/dict-big-3.js', 'data/reading/dict-big-4.js',
  'data/scenes-1.js', 'data/scenes-2.js', 'data/cards.js', 'js/jp-text.js', 'data/reading/lyric-lex.js', 'js/lyric-zh.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f }));
const J = ctx.JPText; J._build(); J.lyricLex();

// reader.js 的文法詞短中文（與畫面同一規則）
const rd = fs.readFileSync(path.join(ROOT, 'js/reader.js'), 'utf8');
const gramSrc = rd.match(/function gramZh\(g\) \{[\s\S]*?\n  \}/)[0];
const gramZh = new Function(gramSrc + '; return gramZh;')();
const GRAM_POS = /^(part|aux|cop)$/;

let ok = 0; const bad = [];
const check = (name, got, want) => { if (want instanceof RegExp ? want.test(got) : got === want) ok++; else bad.push(`${name}：期望「${want}」，實際「${got}」`); };
const tok = (line, w) => J.tokenize(line).find(t => t.s === w);

// [句子, 詞, 逐詞中文]（內容詞＝綠字；文法詞＝灰字短中文）
const WORD = [
  // 1 文法詞
  ['やなことばかり', 'ばかり', '光是'], ['君さえいればいい', 'さえ', '連…都'], ['限りある数字が減るように', 'よう', '像…一樣'],
  ['そんなの嘘じゃない', 'じゃない', '不是'], ['なんて綺麗な空', 'なんて', '多麼'], ['この寿命の通りに', 'の', '的'],
  // 2 多義詞依上下文
  ['この寿命の通りに', '通り', '按照'], ['君はちょっと抜けてる', '抜けてる', '迷糊'], ['髪が抜けてる', '抜けてる', '在脫落'], ['大通りを歩く', '大通り', /街|道|路/], ['通りを渡る', '通り', /街|道|路/],
  ['恋に落ちた', '落ちた', '墜入（愛河）'], ['抱きしめたいのに届かない', '届かない', '到不了'],
  // 3 片假名寫法
  ['ジャマモノは消えろ', 'ジャマモノ', '礙事的傢伙'],
  // 4 口語縮寫
  ['やなことばかり', 'やな', '討厭的'], ['いいとこだけ見て', 'とこ', /地方/], ['もうやだ', 'やだ', /不要/], ['わかんない', 'わかんない', '不懂']
];
for (const [line, w, want] of WORD) {
  const t = tok(line, w);
  const g = !t ? '（沒切出）' : GRAM_POS.test(t.pos || '') ? gramZh(J.gloss(t)) : J.gloss(t);
  check(`${line}｜${w}`, g, want);
}
// 文法詞一定要有灰字（截圖問題 1：之前整個不顯示）
for (const [line, w] of [['やなことばかり', 'ばかり'], ['君さえいればいい', 'さえ'], ['限りある数字が減るように', 'に'], ['そんなの嘘じゃない', 'じゃない'], ['なんて綺麗な空', 'なんて']]) {
  const t = tok(line, w);
  check(`灰字｜${line}｜${w}`, t && GRAM_POS.test(t.pos || '') && gramZh(J.gloss(t)) ? 'yes' : 'no', 'yes');
}
// 5 整句中文：[句子, 期望（字串或正規式）]
const LINE = [
  ['この寿命の通りに', '按照這個壽命'],
  ['限りある数字が減るように', /^為了讓有限.*數字減少$/],
  ['君はちょっと抜けてる', '你有點迷糊'],
  ['ジャマモノは消えろ', /礙事.*消失/],
  ['やなことばかり', '全是討厭的事情'],
  ['いいとこだけ見て', '只看好的地方'],
  ['君さえいればいい', '只要你在就好'],
  ['なんて綺麗な空', '多麼漂亮的天空啊'],
  ['君のそばにいたかった', /想在你的(旁邊|身邊)/],
  ['僕は君を愛してる', '我愛著你'],
  ['明日も君に会いたい', '明天也想見你'],
  ['空に向かって歌う', '朝向天空唱歌'],
  ['抱きしめたいのに届かない', '明明想緊緊擁抱，卻到不了'],
  ['笑ってたって心は泣いてる', '就算笑，心也在哭'],
  ['このまま時が止まればいい', '要是時間就這樣停止就好了'],
  ['夢を見ていなかった', /沒(有)?做夢/],
  ['風が吹いている', '風吹著'],
  ['星が見えない夜に', '在星星看不見的夜晚'],
  ['ありがとう', /謝/]
];
for (const [line, want] of LINE) check(`整句｜${line}`, ctx.LyricZh.line(line, J.tokenize(line)).zh, want);
// 語句配對：和站內例句相同的句子用例句中文（不拼句）
const pair = ctx.LYRIC_LEX.corpus.find(([jp]) => jp.length >= 6);
check('例句配對', ctx.LyricZh.line(pair[0]).src, 'pair');
// 不連外部服務
const lz = fs.readFileSync(path.join(ROOT, 'js/lyric-zh.js'), 'utf8');
check('lyric-zh 不連外部', /fetch\(|XMLHttpRequest|https?:\/\//.test(lz) ? 'external' : 'local', 'local');

console.log(`歌詞翻譯：${ok}/${ok + bad.length} 通過`);
if (bad.length) { bad.forEach(b => console.log('  ✗ ' + b)); process.exit(1); }
