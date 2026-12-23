// V3.52.1 讀音只標在漢字上方、不另外列；辭典在手機上不能左右滑
import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';
const root = new URL('../', import.meta.url), read = f => readFileSync(new URL(f, root), 'utf8').replace(/\r\n/g, '\n');
const core = read('js/core.js');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const a = core.indexOf('  const RB_K'), b = core.indexOf('  const shuffle = ');
assert.ok(a > 0 && b > a, '找不到 App.ruby 的程式');
const { rubySegs, ruby } = new Function('esc', 'window', core.slice(a, b) + '; return { rubySegs, ruby };')(esc, {});

// 1. 讀音要落在對的漢字上（以前會把下一個詞的讀音分過來）
const cases = [
  ['お会計お願いします', 'おかいけいおねがいします', 'お[会計:かいけい]お[願:ねが]いします'],
  ['三名様ですね', 'さんめいさまですね', '[三名様:さんめいさま]ですね'],
  ['昨日の朝', 'きのうのあさ', '[昨日:きのう]の[朝:あさ]'],
  ['90日以内', 'きゅうじゅうにちいない', '[90日以内:きゅうじゅうにちいない]'],
  ['部屋の鍵', 'へやのかぎ', '[部屋:へや]の[鍵:かぎ]'],
  ['覚ます', 'さます', '[覚:さ]ます'],
  ['Tシャツ', 'てぃーしゃつ', '[T:てぃー]シャツ'],
  ['ICカード', 'あいしーかーど', '[IC:あいしー]カード'],
  ['式', '～しき', '[式:しき]'],
  ['～際に', '～さいに', '～[際:さい]に'],
  ['これください。', 'これください。', 'これください。']
];
for (const [jp, kana, want] of cases) {
  const got = rubySegs(jp, kana).map(([t, y]) => y ? `[${t}:${y}]` : t).join('');
  assert.equal(got, want, jp);
}
// 2. 拆段後原文一字不少，輸出有跳脫
for (const [jp, kana] of cases) assert.equal(rubySegs(jp, kana).map(x => x[0]).join(''), jp);
assert.ok(!ruby('<b>駅</b>', 'えき').includes('<b>'), '輸出要跳脫');
assert.equal(ruby('駅', ''), '駅', '沒有讀音就只顯示原文');

// 2b. 中文不能當讀音標上去；店員問句的回答要有讀音
assert.equal(ruby('ライスお願いします。', '請給我白飯'), 'ライスお願いします。', '中文被當成讀音');
const w = {}; new Function('window', read('data/drills.js'))(w);
const noK = w.DRILLS.CLERK.map(c => c.a).filter(a => /[㐀-鿿]/.test(a[0].replace(/（[^）]*）/g, '')) && !(a[2] && !/[㐀-鿿]/.test(a[2]) && ruby(a[0], a[2]).includes('<rt>') && !/[㐀-鿿]/.test(ruby(a[0], a[2]).replace(/<ruby>[^<]*<rt>/g, ''))));
assert.deepEqual(noK, [], '回答沒有讀音，或讀音對不上');

// 3. 畫面上不再把讀音另外列一行、一欄或放進括號
const files = ['js/', 'js/activities/'].flatMap(d => readdirSync(new URL(d, root)).filter(f => f.endsWith('.js')).map(f => d + f));
const V = String.raw`\$\{(?:ctx\.)?esc\((?:[\w.\[\]]+\.)?(?:kana|sayKana|bkana)(?: \|\| '')?\)\}`;
const SEP = [new RegExp('（(?:<span[^>]*>)?' + V, 'g'), new RegExp('<(?:small|i|td|em)\\b[^>]*>' + V, 'g'), new RegExp('class="[^"]*\\b(?:kb-kana|bz-kana|ac-kana|kk)\\b[^"]*"[^>]*>', 'g')];
const bad = [];
for (const f of files) read(f).split('\n').forEach((l, i) => { if (/^\s*(\/\/|\*)/.test(l)) return; for (const r of SEP) { r.lastIndex = 0; if (r.test(l)) bad.push(`${f}:${i + 1}`); } });
assert.deepEqual(bad, [], '讀音另外列出來了：' + bad.join('、'));

// 4. 收起讀音時，漢字上方的讀音也要一起收
const theme = read('css/theme.css'), kbcss = read('css/kb.css');
assert.match(theme, /\.no-rt rt,\.t-noaid rt\{display:none\}/);

// 5. 辭典：手機不能左右滑
assert.match(theme, /#main\.route-kb,#main\.route-kb-page,#main\.route-lookup,#main\.route-cards,#main\.route-phrasebook\{overflow-x:clip;touch-action:pan-y pinch-zoom\}/);
assert.match(theme, /\.kb \.kb-types\{display:grid;grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
assert.match(kbcss, /@media\(max-width:768px\)\{\n\s*\.kb-tw\{overflow:visible\}\n\s*\.kb-tb\{min-width:0;table-layout:fixed\}/);
assert.ok(!/\.pb \.pb-cats\{[^}]*overflow-x:auto/.test(theme), '旅遊手冊分類列不能左右滑');
console.log(`✓ 讀音 ${cases.length} 例、${files.length} 個程式檔沒有另列讀音；辭典手機版不左右滑`);
