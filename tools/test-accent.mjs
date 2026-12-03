// 口音（js/accent.js）測試：規則欄位完整、轉換結果合理（不出現空字串、亂碼、句尾敬體保留）
// node tools/test-accent.mjs
import fs from 'fs';
import vm from 'vm';
const ctx = { window: {}, console };
ctx.App = { state: {}, save() { }, speak() { }, hasGender: () => true, jaVoices: () => [] };
ctx.window.App = ctx.App;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(new URL('../js/accent.js', import.meta.url), 'utf8'), ctx);
const A = ctx.window.Accent;
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
const groups = [...Object.entries(A.RULES.WHO_RULES), ...Object.entries(A.RULES.DIAL_RULES)];
for (const [g, rules] of groups) for (const r of rules) {
  ok(r.jp && r.to && r.kana && r.kto, `${g}：規則欄位不能是空的（${r.jp}）`);
  ok(r.note && /[一-鿿]/.test(r.note), `${g}：${r.jp} 要有中文說明`);
  ok(!/[?？]{2}|undefined|null/.test(r.to + r.kto), `${g}：${r.jp} 替換結果有亂碼`);
}
const S = [
  { jp: 'いらっしゃいませ。', kana: 'いらっしゃいませ' },
  { jp: 'お支払いはいかがなさいますか。', kana: 'おしはらいはいかがなさいますか' },
  { jp: 'ポイントカードはお持ちですか。', kana: 'ぽいんとかーどはおもちですか' },
  { jp: '袋はご利用ですか。', kana: 'ふくろはごりようですか' },
  { jp: '恐れ入りますが、二十歳以上でいらっしゃいますか。', kana: 'おそれいりますが、はたちいじょうでいらっしゃいますか' },
  { jp: 'ありがとうございました。', kana: 'ありがとうございました' }
];
for (const d of A.DIAL) for (const w of A.WHO) for (const x of S) {
  const y = A.line(x, { dial: d.id, who: w.id });
  ok(y.jp && y.kana, `${d.id}/${w.id}：「${x.jp}」轉換後是空的`);
  ok(!/undefined|null/.test(y.jp + y.kana), `${d.id}/${w.id}：「${x.jp}」轉換後有亂碼`);
  if (d.id === 'std' && w.id === 'mid') ok(y.jp === x.jp && !y.note, '標準／中年不該改變台詞');
  if (d.id === 'std' && (w.id === 'foreign' || w.id === 'young')) ok(/(です|ます|ください|ませ|した)か?[。？?]?$/.test(y.jp), `${w.id}：「${y.jp}」要保留敬體句尾`);
}
const t = A.line(S[0], { dial: 'osaka' }); ok(/まいど/.test(t.jp) && t.note, '大阪：いらっしゃいませ→まいど，並附說明');
const k = A.line(S[0], { dial: 'kyoto' }); ok(/おいでやす/.test(k.jp), '京都：いらっしゃいませ→おいでやす');
const h = A.line(S[2], { dial: 'hokkaido' }); ok(/お持ちでしたか/.test(h.jp) && /おもちでしたか/.test(h.kana), '北海道：お持ちですか→お持ちでしたか（讀音同步）');
const f = A.line(S[4], { who: 'foreign' }); ok(/すみません/.test(f.jp) && !/いらっしゃいますか/.test(f.jp), '外籍：恐れ入りますが／でいらっしゃいますか 簡化');
// 3.23.1 回歸：外籍不得造出「ますですか」；京都年長不得拼出「おくれやすました」；どす 讀音同步
for (const x of [{ jp: 'ご予約のお名前をお聞かせいただけますでしょうか。', kana: 'ごよやくのおなまえをおきかせいただけますでしょうか' }, { jp: 'カラオケの機種にご希望はございますでしょうか。', kana: 'からおけのきしゅにごきぼうはございますでしょうか' }, { jp: '恐れ入りますが、お履き物のサイズをお伺いできますでしょうか。', kana: 'おそれいりますが、おはきもののさいずをおうかがいできますでしょうか' }])
  for (const d of A.DIAL) { const y = A.line(x, { dial: d.id, who: 'foreign' }); ok(!/ますですか/.test(y.jp + y.kana), `${d.id}/外籍：「${y.jp}」不得出現ますですか`); ok(/ますか/.test(y.kana) === /ますか/.test(y.jp), `${d.id}/外籍：讀音要同步（${y.kana}）`); }
for (const x of [{ jp: 'ようこそお越しくださいました。', kana: 'ようこそおこしくださいました' }, { jp: 'お参りくださいました。', kana: 'おまいりくださいました' }]) { const y = A.line(x, { dial: 'kyoto', who: 'old' }); ok(!/おくれやすました/.test(y.jp + y.kana), `京都年長：「${y.jp}」不得拼成おくれやすました`); }
for (const x of [{ jp: 'お客様は何歳です。', kana: 'おきゃくさまはなんさいです' }, { jp: 'お部屋は二階です。', kana: 'おへやはにかいです' }, { jp: 'このお茶は高いです。', kana: 'このおちゃはたかいです' }]) { const y = A.line(x, { dial: 'kyoto', who: 'old' }); ok(/どす/.test(y.jp) === /どす/.test(y.kana), `京都年長：どす 台詞與讀音要同步（${y.jp}／${y.kana}）`); }
const P = A.profile({ rate: 9 }); ok(P.rate === 1.3, '語速上限 1.3');
console.log(`${fail ? '✗' : '✓'} test-accent：${pass} 通過，${fail} 失敗`);
process.exit(fail ? 1 : 0);
