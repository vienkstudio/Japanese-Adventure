// 詞彙涵蓋回歸測試（離線）：node --max-old-space-size=1536 tools/test-vocab-coverage.mjs
// 來源：docs/對抗審核/20261203-詞彙涵蓋/claude-vocab（Tatoeba 對抗、第二輪探針）。句子為一般例句，不含歌詞。
// 檢查：①閱讀時延伸詞典能補進一般詞（單字詞、漢字寫法、二字動詞、代名詞、片假名動物名）
//       ②不切錯文法（べき、ざる、ませぬ、させられた、が 不被片語吃掉、はみ／ろは 等假名短詞）
//       ③工作專業術語：查詢排在後面、閱讀不自動補（需要新版匯出欄位 8；舊匯出自動略過）
import fsp from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ctx = { console, setTimeout, clearTimeout, AbortController, localStorage: { getItem: () => null, setItem() { } } };
ctx.window = ctx; ctx.globalThis = ctx; vm.createContext(ctx);
ctx.fetch = async url => { const data = await fsp.readFile(path.join(ROOT, url), 'utf8'); return { ok: true, json: async () => JSON.parse(data) }; };
ctx.loaded = new Set();
ctx.App = { loadScript: async src => { if (ctx.loaded.has(src)) return; ctx.loaded.add(src); vm.runInContext(await fsp.readFile(path.join(ROOT, src), 'utf8'), ctx, { filename: src }); }, profile: () => ({ lv: 'n3' }) };
await ctx.App.loadScript('js/jp-text.js');
const J = ctx.JPText; await J.ready(true);
await ctx.App.loadScript('js/dict-catalog.js');
const D = ctx.DictCatalog;
let pass = 0; const fail = [];
const ok = (c, m) => { if (c) pass++; else fail.push(m); };
const tok = async s => { await J.enrich(s); return J.tokenize(s).filter(t => !t.sym); };
const show = tk => tk.map(t => t.s + '〔' + (t.known ? String(t.zh || '').split(/[；｜;]/)[0].slice(0, 8) : '未收錄') + '〕').join(' ');

// ① 一般詞要整詞已知、有中文（[句子, 詞]）
const KNOWN = [
  ['柿を食べた。', '柿'], ['桃が好きだ。', '桃'], ['鶏が鳴いた。', '鶏'], ['芋を煮る。', '芋'], ['鞄を持つ。', '鞄'],
  ['トムが靴を盗った。', '盗った'], ['音楽を聴いている。', '聴いて'], ['彼が警察に喋った。', '喋った'], ['価値は殆どない。', '殆ど'], ['蜘蛛は巣を張る。', '蜘蛛'],
  ['私達は友達です。', '私達'], ['彼等は学生だ。', '彼等'], ['山でクマを見た。', 'クマ'],
  ['ちょー楽しい。', 'ちょー'], ['トムはマジでうざい。', 'うざい'], ['ころは寒かった。', 'ころ'], ['そういうわけで帰った。', 'わけ']
];
for (const [s, w] of KNOWN) { const tk = await tok(s), t = tk.find(x => x.s === w || x.s.startsWith(w)); ok(t && t.known && t.zh, `一般詞「${w}」：${show(tk)}`); }
// 外國人名不能套成同音詞（トム＝富む、ケン＝券、ケイト＝毛糸、メイ＝姪）
for (const s of ['トムが来た。', 'ケンとアンはケイトに会った。', 'メイは学生だ。']) { const tk = await tok(s); ok(tk.filter(t => /^[ァ-ヺー]{2,}$/.test(t.s)).every(t => t.pos === 'name' && !t.catalogId), `人名：${show(tk)}`); }

// ② 文法不能被切錯：必須出現的切法（連續的詞）
const SPLIT = [
  ['驚くべきことに', ['驚く', 'べき']], ['いつ買うべきか迷う。', ['買う', 'べき']], ['歩むべき道', ['歩む', 'べき']],
  ['賞賛せざるをえない。', ['せざるをえない']], ['許しませぬ。', ['ませぬ']], ['私はみゆきに教えた。', ['私', 'は']],
  ['一年中雨が多い。', ['雨', 'が', '多い']], ['明日雨が降れば行かない。', ['雨', 'が']],
  ['象の大きさに少年はびっくりさせられた。', ['びっくりさせられた']], ['宿題をさせられた。', ['させられた']], ['待たせられて怒った。', ['待たせられて']],
  ['学生なのか。', ['学生', 'な', 'の', 'か']], ['好きなのは猫だ。', ['好き', 'な', 'の', 'は']]
];
for (const [s, seq] of SPLIT) { const tk = await tok(s), ss = tk.map(t => t.s); const i = ss.indexOf(seq[0]); ok(i >= 0 && seq.every((w, k) => ss[i + k] === w), `切法「${seq.join('＋')}」：${show(tk)}`); }
// 延伸詞典不能補進的污染詞
const BAD = ['くべ', 'うべ', 'むべ', 'ざる', 'ろは', 'はみ', 'どない', 'ませ', 'せられて', 'せられた'];
for (const s of ['驚くべきことに', 'いつ買うべきか迷う。', '歩むべき道', '賞賛せざるをえない。', '私はみゆきに教えた。', '価値は殆どない。', '許しませぬ。', '待たせられて怒った。', '宿題をさせられた。']) {
  const tk = await tok(s); const b = tk.find(t => t.catalogId && BAD.includes(t.s)); ok(!b, `污染「${b && b.s}」：${show(tk)}`);
}

// ③ 專業術語（需要新版匯出：words 欄位 8）
const probe = await D.search('くま', 5);
if (probe.length && probe.some(r => 'work' in r) && probe.some(r => r.common === false || r.common === true)) {
  const rows = await D.search('くま', 5); ok(rows[0] && rows[0].jp === '熊', `查「くま」第一筆應為 熊：${rows.map(r => r.jp).join('、')}`);
  // 前綴相符時專業詞排後面；完全相符時就算是專業詞也排第一（查 コンパイラ 就給 コンパイラ）
  const pro = await D.search('こんぱい', 10), firstWork = pro.findIndex(r => r.work), lastGen = pro.map(r => !r.work && r.jp !== 'こんぱい').lastIndexOf(true);
  ok(firstWork < 0 || lastGen < firstWork, `前綴查詢：專業詞應排在一般詞後面：${pro.map(r => r.jp + (r.work ? '(專)' : '')).join('、')}`);
  const exact = await D.search('コンパイラ', 5); ok(exact[0] && exact[0].jp === 'コンパイラ' && exact[0].work, `完全相符的專業詞排第一並標專業：${exact.map(r => r.jp + (r.work ? '(專)' : '')).join('、')}`);
} else console.log('（延伸詞典是舊版匯出，略過專業術語檢查）');

fail.forEach(m => console.log('✗ ' + m));
// ④ 生活／留學／在留缺詞補充（2026-12-07，本站自編待審核）：查得到、讀音對、標示 self／待審核、不推定級數
for (const [jp, kana] of [['払い戻し窓口', 'はらいもどしまどぐち'], ['臨時ダイヤ', 'りんじダイヤ'], ['特定原材料', 'とくていげんざいりょう'], ['マイナ保険証', 'マイナほけんしょう'], ['資格外活動許可', 'しかくがいかつどうきょか'], ['単位互換', 'たんいごかん'], ['自動引き落とし', 'じどうひきおとし'], ['乳成分', 'にゅうせいぶん']]) {
  const w = (await D.search(jp)).find(x => x.jp === jp);
  ok(w && w.kana === kana && w.origin === 'self' && w.review === '待審核' && !w.lv, '缺詞補充：' + jp + ' → ' + JSON.stringify(w && { kana: w.kana, origin: w.origin, review: w.review, lv: w.lv }));
}
// ⑤ 使用者回報（2026-12-08）：口語中文、單字詞義、英文外來語、同系列
{
  const top = async (q, n) => (await D.search(q, n || 12)).map(x => x.jp);
  const shrimp = await top('蝦子'); ok(shrimp[0] === 'エビ', '查「蝦子」第一筆應為 エビ：' + shrimp.join('、'));
  const one = await top('蝦'); ok(one[0] === 'エビ', '查「蝦」第一筆應為 エビ：' + one.join('、'));
  const all = await top('蝦', 40); ok([['桜エビ', '桜えび', '桜海老'], ['あまえび', '甘エビ', '甘えび'], ['車エビ', '車海老', '車えび'], ['伊勢エビ', '伊勢海老']].every(g => g.some(w => all.includes(w))), '查「蝦」要列同系列（櫻花蝦、甜蝦、車蝦、伊勢龍蝦）：' + all.join('、'));
  const jin = await top('蝦仁'); ok(jin.includes('むきえび'), '查「蝦仁」要有 むきえび：' + jin.join('、'));
  for (const q of ['roomtour', 'room tour', '房間介紹']) { const r = await top(q); ok(r[0] === 'ルームツアー', `查「${q}」第一筆應為 ルームツアー：` + r.join('、')); }
  const sub = await top('訂閱', 20); ok(sub.includes('チャンネル登録'), '查「訂閱」要有 チャンネル登録：' + sub.join('、'));
  const cover = await top('翻唱'); ok(cover.includes('歌ってみた'), '查「翻唱」要有 歌ってみた：' + cover.join('、'));
}
fail.slice(-12).forEach(m => console.log('✗ ' + m));
console.log(fail.length ? `✗ test-vocab-coverage：${pass} 通過，${fail.length} 失敗` : `✓ test-vocab-coverage：${pass} 通過，0 失敗`);
process.exit(fail.length ? 1 : 0);
