// 查詞（js/lookup.js＋js/deinflect.js）：變化後的動詞、形容詞要找得到原形，而且排第一、寫出是什麼意思。
// 變化是用手寫的語幹做出來的，不用 conj.js 產生，避免拿同一份規則自己驗自己。
// 用法：node tools/test-lookup.mjs
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), rd = f => fs.readFileSync(path.join(R, f), 'utf8');
let pass = 0; const bad = []; const ok = (c, m) => { if (c) pass++; else bad.push(m); };
const c = { console, setTimeout, clearTimeout, AbortController, localStorage: { getItem: () => null, setItem() { } } }; c.window = c;
c.fetch = async u => ({ ok: true, json: async () => JSON.parse(rd(u)) });
c.App = { esc: s => String(s == null ? '' : s).replace(/[&<>"']/g, k => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[k])), bi: s => s, ruby: s => c.App.esc(s), register() { }, loadScript: async () => { }, profile: () => ({ goals: ['travel'] }), state: {}, idb: { get: async () => null } };
c.Learn = { bar: () => '' };
vm.createContext(c); const load = f => vm.runInContext(rd(f), c, { filename: f });
['data/mind/conj.js', 'data/mind/grammar.js', ...[5, 4, 3, 2, 1].map(n => `data/mind/lex-n${n}.js`), 'js/deinflect.js', 'js/dict-catalog.js'].forEach(load);
vm.runInContext(rd('js/lookup.js').replace('window.Lookup = { search:', 'window.__t = { findBase, results, searchCatalog, state: () => CATALOG }; window.Lookup = { search:'), c);
const T = c.__t;

/* 1. 變化表：每一種都要第一筆就是原形 */
const V = [   // 原形, ない前, ます前, て形, 可能（去る）, 被動（去る）, 使役（去る）, ば形, 意向形
  ['使う', '使わ', '使い', '使って', '使え', '使われ', '使わせ', '使えば', '使おう'], ['書く', '書か', '書き', '書いて', '書け', '書かれ', '書かせ', '書けば', '書こう'],
  ['泳ぐ', '泳が', '泳ぎ', '泳いで', '泳げ', '泳がれ', '泳がせ', '泳げば', '泳ごう'], ['話す', '話さ', '話し', '話して', '話せ', '話され', '話させ', '話せば', '話そう'],
  ['待つ', '待た', '待ち', '待って', '待て', '待たれ', '待たせ', '待てば', '待とう'], ['飲む', '飲ま', '飲み', '飲んで', '飲め', '飲まれ', '飲ませ', '飲めば', '飲もう'],
  ['遊ぶ', '遊ば', '遊び', '遊んで', '遊べ', '遊ばれ', '遊ばせ', '遊べば', '遊ぼう'], ['乗る', '乗ら', '乗り', '乗って', '乗れ', '乗られ', '乗らせ', '乗れば', '乗ろう'],
  ['行く', '行か', '行き', '行って', '行け', '行かれ', '行かせ', '行けば', '行こう'], ['食べる', '食べ', '食べ', '食べて', '食べられ', '食べられ', '食べさせ', '食べれば', '食べよう'],
  ['見る', '見', '見', '見て', '見られ', '見られ', '見させ', '見れば', '見よう'], ['開ける', '開け', '開け', '開けて', '開けられ', '開けられ', '開けさせ', '開ければ', '開けよう'],
  ['来る', '来', '来', '来て', '来られ', '来られ', '来させ', '来れば', '来よう']
];
const A = [['高い', '高'], ['寒い', '寒'], ['美味しい', '美味し'], ['新しい', '新し'], ['いい', 'よ']];
const F = [];
for (const [b, n, m, te, pot, pas, cau, ba, vol] of V) {
  const d = te.endsWith('で'), tb = te.slice(0, -1), ta = tb + (d ? 'だ' : 'た');
  [m + 'ます', m + 'ました', m + 'ません', m + 'ませんでした', m + 'ましょう', m + 'たい', m + 'たかった', m + 'たくない', n + 'ない', n + 'なかった', n + 'なくて', n + 'ないで', n + 'なければ', n + 'なければなりません', n + 'ないでください',
    te, ta, te + 'いる', te + 'いた', te + 'います', te + 'いました', te + 'いない', te + 'る', te + 'た', te + 'ます', te + 'ない', ta + 'ら', ta + 'り', te + 'ください', te + 'しまった', tb + (d ? 'じゃ' : 'ちゃ') + 'った', te + 'も', te + 'もいいですか', te + 'みたい', te + 'おく', te + 'くれました',
    pot + 'る', pot + 'ます', pot + 'ますか', pot + 'ない', pot + 'なかった', pot + 'ません', pot + 'ませんでした', pot + 'た', pas + 'た', pas + 'ました', pas + 'ている', cau + 'る', cau + 'た', cau + 'られた', ba, vol].forEach(x => F.push([x, b]));
}
for (const [b, s] of A) ['くない', 'かった', 'くなかった', 'くて', 'ければ', 'く', 'くなった', 'くないです', 'かったです', 'くありません', 'そう', 'すぎる', 'すぎます'].forEach(x => F.push([s + x, b]));
const miss = F.filter(([x, b]) => { const w = T.findBase(x)[0]; return !w || w.jp !== b; });
ok(!miss.length, `${miss.length}／${F.length} 種變化第一筆不是原形：` + miss.slice(0, 12).map(([x, b]) => `${x}→${(T.findBase(x)[0] || {}).jp || '無'}（應為 ${b}）`).join('、'));

/* 2. 查詞頁真正的輸出：第一筆是誰、中文怎麼寫 */
const text = h => h.replace(/<[^>]+>/g, '');
async function page(q) { T.searchCatalog(q, () => { }); for (let i = 0; i < 400 && T.state().busy; i++) await new Promise(r => setTimeout(r, 10)); const h = T.results(q); return { h, rows: [...h.matchAll(/<button type="button" class="lk-w"[^>]*>([\s\S]*?)<\/button>/g)].map(m => ({ jp: text((m[1].match(/<b lang="ja">([\s\S]*?)<\/b>/) || [])[1] || ''), via: text((m[1].match(/<em class="lk-via">([\s\S]*?)<\/em>/) || [])[1] || '') })) }; }
const WANT = [
  ['使えます', '使う', '可以使用（禮貌）'], ['飲んでる', '飲む', '正在喝'], ['食べられない', '食べる', '不能吃'], ['食べられなかった', '食べる', '不能吃（過去）'], ['高くなかった', '高い', '不高（過去）'], ['書かれた', '書く', '被寫（過去）'],
  ['飲んでいる', '飲む', '正在喝'], ['飲んだら', '飲む', '如果喝'], ['食べちゃった', '食べる', '吃了（口語）'], ['待ってください', '待つ', '請等待（禮貌）'],
  ['食べました', '食べる', '吃了（禮貌）'], ['飲みます', '飲む', '喝（禮貌）'], ['食べたかった', '食べる', '想吃（過去）'], ['待って', '待つ', '等待'], ['寒かった', '寒い', '冷（過去）'], ['読んだ', '読む', '讀了'], ['来ない', '来る', '不來'], ['行きたくない', '行く', '不想去'],
  ['見えない', '見える', '看不見'], ['できない', 'できる', '不能夠'], ['撮ってもいいですか', '撮る', '可以拍嗎（禮貌）'], ['触らないでください', '触る', '請不要碰（禮貌）'], ['安くしてください', '安い', '請弄便宜一點（禮貌）'], ['勉強しています', '勉強', '正在學習（禮貌）'], ['知らなかった', '知る', '不知道（過去）'],
  ['売り切れました', '売り切れる', '賣完了（禮貌）'], ['落としました', '落とす', '弄掉了（禮貌）'], ['気をつけてください', '気をつける', '請小心（禮貌）']
];
for (const [q, jp, zh] of WANT) {
  const { h, rows } = await page(q), a = rows[0] || {};
  ok(a.jp === jp && a.via.startsWith(`「${q}」＝${zh}`), `${q}：第一筆是「${a.jp || '無'}」${a.via}，應為 ${jp}＝${zh}`);
  ok(!/尚未辨識|品名／句子中的詞/.test(h), `${q}：已找到原形，仍列出拆開的字`);
}
// 表示狀態的「～ている」：招牌上常見，不能寫成「正在關閉」
const STATE = [['閉まっています', '閉まる', '關著'], ['開いています', '開く', '開著'], ['空いてます', '空く', '空著'], ['混んでいます', '混む', '很擠'], ['止まっています', '止まる', '停著'], ['壊れています', '壊れる', '壞了'], ['売り切れています', '売り切れる', '賣完了'], ['落ちてる', '落ちる', '掉在那裡'], ['知っています', '知る', '知道'], ['結婚しています', '結婚', '已婚'],
  ['閉まっていますか', '閉まる', '關著嗎'], ['知っていた', '知る', '知道（過去）'], ['結婚していません', '結婚', '還沒結婚'], ['持っていません', '持つ', '沒有'], ['濡れていたら', '濡れる', '如果濕了'], ['気に入っています', '気に入る', '喜歡'], ['含まれています', '含む', '包含在內'], ['含まれていません', '含む', '沒有包含'], ['間違っています', '間違う', '錯了']];
for (const [q, jp, zh] of STATE) { const { rows } = await page(q), a = rows[0] || {}; ok(a.jp === jp && a.via.startsWith(`「${q}」＝${zh}`) && !a.via.includes('正在'), `${q}：第一筆是「${a.jp || '無'}」${a.via}，應為 ${jp}＝${zh}`); }
// 真的在做的動作仍寫「正在…」
for (const [q, zh] of [['食べています', '正在吃'], ['飲んでいる', '正在喝'], ['待っています', '正在等待'], ['降っています', '正在下'], ['食べていました', '正在吃（過去']]) { const { rows } = await page(q); ok(rows[0].via.includes('＝' + zh), `${q}：應為「${zh}」，現在是 ${rows[0].via}`); }
// 慣用說法：気に入った 不拆成「気」和「入る」
{ const { rows } = await page('気に入った'); ok(rows[0].jp === '気に入る' && !rows.some(r => r.jp === '入る'), '気に入った：應為 気に入る，現在是 ' + rows.slice(0, 3).map(r => r.jp).join('、')); }
// 名詞＋動詞
{ const { h, rows } = await page('おなかすいた'); ok(rows[0].jp === 'お腹' && rows[1].jp === '空く' && rows[1].via === '「すいた」＝空了' && !/尚未辨識/.test(h), 'おなかすいた：應為 お腹、空く，現在是 ' + rows.slice(0, 3).map(r => r.jp + r.via)); }
// 兩種讀法都列，常用的在前
for (const [q, l] of [['入れません', '入れる 入る'], ['つかえます', '使う 仕える'], ['開けます', '開ける 開く'], ['いきました', '行く 生きる']]) ok(T.findBase(q).map(w => w.jp).join(' ').startsWith(l), `${q}：應為 ${l}，現在是 ${T.findBase(q).map(w => w.jp).join(' ')}`);
// 本身就是單字：完全相同的排第一
for (const q of ['改札', 'コンビニ', '中', '出る', '話', 'すみません', '見える', '食べる']) { const { rows } = await page(q); ok(rows[0] && rows[0].jp === q && !rows[0].via, `${q}：第一筆應是它自己，現在是 ${(rows[0] || {}).jp}`); }
// 延伸詞典本身就收的詞：它自己排第一，原形跟在後面
for (const [q, b] of [['連れていく', '連れる'], ['がんばって', '頑張る'], ['食べすぎる', '食べる'], ['変わらない', '変わる']]) { const { rows } = await page(q); ok(rows[0] && !rows[0].via && rows[1] && rows[1].jp === b && rows[1].via, `${q}：應先列它自己再列 ${b}，現在是 ${rows.slice(0, 2).map(r => r.jp + r.via).join('、')}`); }
// 中文、羅馬字、整句：不套用變化還原
for (const q of ['多少錢', '廁所', 'taberu', 'いくらですか', '撮影禁止', 'ありがとうございました']) ok(!T.findBase(q).length, `${q}：不該當成動詞變化`);
{ const { rows } = await page('廁所'); ok(rows[0].jp === 'トイレ', '廁所：第一筆應是トイレ'); }
{ const { h } = await page('<img src=x onerror=1>食べました'); ok(!/<img/.test(h), '輸入的符號要跳脫'); }

/* 3. 打字不能卡：一次查詢只算開頭相同的詞 */
{ const t = process.hrtime.bigint(); F.forEach(([x]) => T.findBase(x + 'よ')); const ms = Number(process.hrtime.bigint() - t) / 1e6 / F.length; ok(ms < 15, `每次還原平均 ${ms.toFixed(1)} 毫秒，太慢`); }
ok(!/jp-text/.test(rd('js/lookup.js')), '查詞頁不載入整套斷詞字典（手機要十幾秒）');
/* 4. 離線也要能用 */
const H = rd('index.html'), man = rd('offline-manifest.json');
for (const f of ['data/mind/conj.js', 'js/deinflect.js']) { ok(new RegExp(`r\\('lookup'[^\\n]*'${f}'[^\\n]*'js/lookup\\.js'`).test(H), `${f} 要在 lookup.js 之前載入`); ok(man.includes(`"${f}"`), `${f} 不在離線清單`); ok(rd('sw.js').includes(`'./${f}'`), `${f} 不在 sw.js 旅遊離線清單`); }

/* 5. 沒下載完整詞典又斷網（V3.55.0）：改查預存的離線常用詞 */
for (const f of ['data/travel-dict.js', 'data/loan.js', 'js/dict-catalog.js', ...[1, 2, 3, 4, 5].map(x => `data/mind/lex-n${x}.js`)]) ok(rd('sw.js').includes(`'./${f}'`), `${f} 沒有預存，斷網查不到`);
load('data/travel-dict.js'); c.fetch = async () => { throw new Error('offline'); };
for (const [q, jp] of [['満席', '満席'], ['まんしつ', '満室'], ['救急車', '救急車'], ['朝食', '朝食'], ['營業中', '営業中'], ['免税店', '免税店']]) {
  vm.runInContext('DictCatalog.clear && DictCatalog.clear()', c);
  await new Promise(r => { T.searchCatalog(q, r); setTimeout(r, 3000).unref(); });
  const s = T.state(); ok(s.lite && s.rows[0] && s.rows[0].jp === jp, `斷網查「${q}」：第一筆應是 ${jp}，現在是 ${(s.rows[0] || {}).jp}`);
  ok(/先查這台裝置裡存好的詞/.test(T.results(q)), `斷網查「${q}」：要說明只查得到存好的詞`);
}

if (bad.length) { console.error('✗ 查詞\n  ' + bad.join('\n  ')); process.exit(1); }
console.log(`✓ 查詞：${F.length} 種變化都找得到原形，另外 ${pass} 項檢查通過`);
