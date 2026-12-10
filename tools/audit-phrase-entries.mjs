// 整句詞條盤點與分層（V3.36.0）：讀交接包「旅遊日語.sqlite」的 pos=phrase（3,227 筆），自動分層並對照本站延伸詞典。
// 用法：node tools/audit-phrase-entries.mjs <旅遊日語.sqlite> [輸出目錄=docs/20261210-詞庫分層]
// 分層（自動初分，須人工複核）：
//   X 非日文（中文情境描述誤當詞條）→ 排除
//   S 看板・標示文字 → 歸看板資料
//   K 固定客套・寒暄（敬語／叮嚀語單位候選）
//   G 含可組合句型（〜てください、〜でお願いします…）→ 文法單位的例句
//   C 情境會話句 → 留在場景／會話資料，只當例句
import fs from 'fs'; import path from 'path'; import { DatabaseSync } from 'node:sqlite'; import { fileURLToPath } from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DB = process.argv[2]; if (!DB || !fs.existsSync(DB)) { console.error('用法：node tools/audit-phrase-entries.mjs <旅遊日語.sqlite> [輸出目錄]'); process.exit(1); }
const OUT = path.resolve(ROOT, process.argv[3] || 'docs/20261210-詞庫分層'); fs.mkdirSync(OUT, { recursive: true });
const db = new DatabaseSync(DB, { readOnly: true });
const rows = db.prepare("select id,jp,kana,zh,origin from entries where pos='phrase' order by id").all();
const KANA = /[ぁ-ゖァ-ヺ]/;
const FIXED = ['いらっしゃいませ', 'かしこまりました', 'ありがとうございます', 'ありがとうございました', 'すみません', 'すいません', 'お願いします', 'お願いいたします', '少々お待ちください', 'お待たせしました', 'お待たせいたしました', '申し訳ございません', '申し訳ありません', 'ごゆっくりどうぞ', 'どうぞ', 'はい', 'いいえ', '大丈夫です', '結構です', 'ごちそうさまでした', 'いただきます', 'おはようございます', 'こんにちは', 'こんばんは', '失礼します', '失礼しました', 'よろしくお願いします', 'お疲れ様です', 'またお越しくださいませ', 'またお越しください', 'お大事に', 'どうも'];
const PAT = [['〜をください', /をください|をくれ/], ['〜てください', /[てで]ください/], ['〜ないでください', /ないでください/], ['〜でお願いします', /でお願いします|でおねがいします/], ['〜をお願いします', /をお願いします/],
  ['〜てもいいですか', /[てで]も(いい|よろしい)ですか/], ['〜はどこですか', /はどこですか/], ['〜はいくらですか', /(は)?いくらですか/], ['〜ありますか', /ありますか/], ['〜できますか', /できますか/], ['〜ませんか', /ませんか/], ['〜たいです', /たいです/],
  ['〜ています', /[てで]います/], ['〜から', /から[、。]/], ['〜ので', /ので[、。]/], ['〜けど', /けど/], ['〜でしょうか', /でしょうか/], ['〜ましょう', /ましょう/], ['お〜します（謙讓）', /^お.+(します|いたします)/], ['ご〜ください（尊敬）', /^[ごお].+ください/]];
const norm = s => String(s || '').normalize('NFKC').replace(/[\s。、！？!?「」]/g, '');
// 本站延伸詞典的字面（判斷整句是否誤入單字索引）
const catalog = new Set();
for (const f of fs.readdirSync(path.join(ROOT, 'data/dictionary'))) {
  if (f.startsWith('index') || !f.endsWith('.json')) continue;
  try { const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/dictionary', f), 'utf8')); if (Array.isArray(d)) d.forEach(r => Array.isArray(r) && catalog.add(norm(r[0]))); } catch (e) { }
}
const out = rows.map(r => {
  const jp = String(r.jp || ''), n = norm(jp);
  let layer, unit = '';
  if (!KANA.test(jp) && /[，（）]|^[（(]/.test(jp)) layer = 'X';
  else if (!KANA.test(jp) || (/[・：]|可$|禁止|専用|中$|方面|番線|出口|入口/.test(jp) && !/[ますた]$|[。？]$/.test(jp))) layer = 'S';
  else if (FIXED.some(f => n === norm(f) || n === norm(f + 'ませ'))) layer = 'K';
  else { const hit = PAT.filter(([, re]) => re.test(jp)).map(([p]) => p); if (hit.length) { layer = 'G'; unit = hit.join('；'); } else layer = 'C'; }
  const src = r.id.startsWith('w:world') ? '冒險世界' : r.id.startsWith('p:scene') ? '旅遊場景' : r.id.startsWith('p:phrasebook') ? '會話手冊' : '其他';
  return { id: r.id, src, layer, unit, inCatalog: catalog.has(n) ? 'Y' : '', jp, kana: r.kana || '', zh: r.zh || '' };
});
const LN = { X: '非日文（排除）', S: '看板・標示', K: '固定客套・寒暄（敬語／叮嚀語候選）', G: '含可組合句型（文法單位例句）', C: '情境會話句（留在場景）' };
const esc = s => String(s).replace(/[\t\r\n]/g, ' ');
fs.writeFileSync(path.join(OUT, '整句詞條分層.tsv'), '\ufeff' + ['id\t來源\t分層\t分層說明\t句型單位\t誤入本站單字索引\t日文\t讀音\t中文'].concat(out.map(o => [o.id, o.src, o.layer, LN[o.layer], o.unit, o.inCatalog, o.jp, o.kana, o.zh].map(esc).join('\t'))).join('\n') + '\n');
const sum = { 總數: out.length, 依來源: {}, 依分層: {}, 依句型: {}, 誤入本站單字索引: out.filter(o => o.inCatalog).length };
out.forEach(o => { sum.依來源[o.src] = (sum.依來源[o.src] || 0) + 1; sum.依分層[o.layer + ' ' + LN[o.layer]] = (sum.依分層[o.layer + ' ' + LN[o.layer]] || 0) + 1; o.unit.split('；').filter(Boolean).forEach(u => sum.依句型[u] = (sum.依句型[u] || 0) + 1); });
fs.writeFileSync(path.join(OUT, '整句詞條分層摘要.json'), JSON.stringify(sum, null, 2));
console.log(JSON.stringify(sum, null, 1));
console.log('誤入索引例：' + out.filter(o => o.inCatalog).slice(0, 12).map(o => o.jp).join('／'));
