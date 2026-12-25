// 產生 data/travel-dict.js：離線常用詞（沒下載完整詞典、又斷網時，查詞頁改查這份）
// 來源＝延伸詞典 data/dictionary（JMdict © EDRDG／Tomoshi © Y1Z，CC BY-SA 4.0）；只收 ① 站內旅遊內容出現過的詞 ② 下面的招牌、標示、旅途用語
// 五級單字（data/mind/lex-*）已另外預存，這裡不重複收。用法：node tools/build-travel-dict.mjs [--check]
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
export const SIGNS = `充電 充電器 携帯充電器 喫煙 喫煙所 喫煙席 禁煙席 分煙 満席 満室 満車 空席 空室 空車 営業中 営業時間 営業日 準備中 休業 臨時休業 本日休業 開店 閉店 年中無休 使用中 使用禁止 故障 故障中 調整中 点検中 工事中 清掃中 立入禁止 撮影禁止 駐車禁止 飲食禁止 土足厳禁 禁止 注意 危険 非常口 避難所 避難 入場料 入場券 無料 有料 半額 割引券 免税店 免税 税込 税抜 売り切れ 品切れ 在庫 限定 期間限定 数量限定 予約席 相席 食べ放題 飲み放題 お通し 日替わり 定食 大盛り 並盛り 食券 券売機 持ち帰り 店内 温め 割り箸 紙袋 レジ袋 おしぼり お冷 会計 領収書 精算 精算機 両替 両替所 小銭 お釣り 暗証番号 署名 返品 返金 交換 試着 試着室 試食 切符売り場 改札口 中央口 東口 西口 南口 北口 地下鉄 新幹線 特急 特急券 急行 快速 各駅停車 普通 始発 終電 乗り場 乗り換え 乗り継ぎ 往復 片道 回数券 乗車券 一日乗車券 指定席 自由席 優先席 番線 ホーム 待合室 遅延 運休 運転見合わせ 遺失物 忘れ物 落とし物 迷子 荷物預かり所 手荷物 手荷物預かり 預かり所 コインロッカー 搭乗口 搭乗券 出発 到着 国際線 国内線 入国審査 税関 検疫 大浴場 露天風呂 貸切 脱衣所 朝食 夕食 素泊まり 客室 受付 案内所 観光案内所 宿泊 連泊 延泊 救急車 病院 薬局 交番 警察署 大使館 診察 診断書 保険証 処方箋 風邪薬 胃薬 頭痛薬 鎮痛剤 解熱剤 目薬 酔い止め 絆創膏 湿布 包帯 体温計 生理用品 日焼け止め 虫除け 虫刺され 吐き気 腹痛 発熱 骨折 捻挫 火傷 脱水 熱中症 食物アレルギー 地震 津波 台風 停電 お手洗い 化粧室 多目的トイレ 授乳室 車椅子 自動販売機 充電ケーブル 変換プラグ 延長コード 電源 無線 延長 満タン 給油 免許証 国際免許証 駐車場 駐輪場 有料道路 助けて 泥棒 盗難 紛失 紛失届 再発行 お会計 乾杯 お土産 神社 お守り 御朱印 参拝 拝観料`.split(/\s+/);
export function build() {
  const words = new Set(SIGNS), inLex = new Set();
  for (const l of ['n5', 'n4', 'n3', 'n2', 'n1']) { const w = { MIND: { lex: {} } }; new Function('window', 'var MIND=window.MIND;' + rd(`data/mind/lex-${l}.js`))(w); Object.values(w.MIND.lex).flat().forEach(a => { String(a[0]).split(/[;；]/).forEach(x => inLex.add(x.trim())); }); }
  const files = ['data/scenes-1.js', 'data/scenes-2.js', 'data/scene-ext.js', 'data/travel.js', 'data/travel-ext.js', 'data/menus.js', ...fs.readdirSync(path.join(ROOT, 'data/world')).filter(f => f.endsWith('.js')).map(f => 'data/world/' + f)];
  for (const f of files) for (const m of rd(f).matchAll(/["']?\bjp["']?\s*:\s*(["'])((?:(?!\1).){1,14})\1/g)) words.add(m[2].replace(/[。、！？!?]/g, ''));
  const hit = [], dir = path.join(ROOT, 'data/dictionary');
  for (const f of fs.readdirSync(dir).filter(f => /^words-/.test(f)).sort()) for (const r of JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))) {
    if (!words.has(r[0]) || inLex.has(r[0]) || r[8]) continue;   // 專業術語不收
    if (r.length > 7 && !r[7] && !SIGNS.includes(r[0])) continue;   // 罕用讀音、罕用詞不收
    hit.push([r[0], r[1], r[2], r[5] || '', r[6], ...(r[10] && r[10].source ? [r[10].source] : [])]);   // 第 6 欄：本站自編（self／mixed），畫面會標「自編・未審」
  }
  hit.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[4] < b[4] ? -1 : 1);
  return `// 由 tools/build-travel-dict.mjs 產生，請勿手改。離線常用詞 [日文, 讀音, 中文, 級數, id, 來源（自編才有）]\n// JMdict © EDRDG／Tomoshi 繁體中文 © Y1Z；部分本站自編（待審核），CC BY-SA 4.0（data/dictionary/README.md）\nwindow.TRAVEL_DICT=[\n${hit.map(x => JSON.stringify(x)).join(',\n')}\n];\n`;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = build(), f = path.join(ROOT, 'data/travel-dict.js'), n = out.split('\n').length - 5;
  if (process.argv.includes('--check')) { const same = fs.existsSync(f) && fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n') === out; console.log(same ? `✓ 離線常用詞是最新（${n} 詞）` : '✗ data/travel-dict.js 過期，請重跑 node tools/build-travel-dict.mjs'); process.exit(same ? 0 : 1); }
  fs.writeFileSync(f, out); console.log(`✓ 已寫入 data/travel-dict.js（${n} 詞，${(out.length / 1024).toFixed(0)}K 字）`);
}
