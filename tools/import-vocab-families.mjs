// 詞族與語言單位（V3.36.0）：把交接包匯出的詞族（tools/vocab-src/vocab-families-20261209.js，E 槽旅遊日語詞庫匯出、706 筆）
// 加上「類別 kind」寫成 data/vocab-families.js。完整句不當一般單字：kind='phrase'（前端放在句子區，不進單字清單）。
// kind：word 單字｜grammar 文法・句型｜particle 助詞・後置詞｜conj 連接詞｜keigo 敬語・禮貌表達｜teinei 叮嚀語・提醒｜phrase 情境句
// 用法：node tools/import-vocab-families.mjs [來源檔]
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { fileURLToPath } from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.resolve(ROOT, process.argv[2] || 'tools/vocab-src/vocab-families-20261209.js');
const box = { window: {} }; vm.runInNewContext(fs.readFileSync(SRC, 'utf8'), box);
const rows = box.window.VOCAB_FAMILIES;
if (!Array.isArray(rows) || !rows.length) { console.error('✗ 來源沒有 VOCAB_FAMILIES'); process.exit(1); }
const BY_FAMILY = { 'daily-word': 'word', 'daily-grammar': 'grammar', 'daily-particle': 'particle', 'daily-conjunction': 'conj', 'daily-honorific': 'keigo', 'daily-reminder': 'teinei' };
const SENT = /[。？！?!]$|ください$|ません$|ますか$|ました$|ましょう$|ですか$/;
const out = rows.map(r => {
  const kind = BY_FAMILY[r.familyId] || (SENT.test(r.jp) && !/^[～〜]/.test(r.jp) ? 'phrase' : 'word');
  const self = r.origin === 'self' || /^本站自編/.test(r.origin || '');   // 來源統一：JMdict 列 origin 空白；自編一律 self＋署名（前端標「⚠ 自編・未審」）
  const o = { id: r.id, jp: r.jp, kana: r.kana, zh: r.zh, pos: r.pos || '', kind, origin: self ? 'self' : '', review: self ? '待審核' : (r.review || ''),
    attribution: self ? (r.origin === 'self' ? '本站自編（AI 協助，待審核）' : r.origin.replace('・', '（') + '，待審核）') : 'JMdict © EDRDG／Tomoshi 繁體中文 © Y1Z',
    family: r.family || '', familyId: r.familyId || '', relation: r.relation || '', rank: r.rank ?? 999, aliases: (r.aliases || []).filter(Boolean) };
  if (r.exampleJp) { o.exampleJp = r.exampleJp; o.exampleZh = r.exampleZh || ''; }
  return o;
});
const cnt = {}; out.forEach(r => cnt[r.kind] = (cnt[r.kind] || 0) + 1);
const head = `// 詞族與語言單位：自動產生（tools/import-vocab-families.mjs ← ${path.relative(ROOT, SRC).split(path.sep).join('/')}），不要手改。\n// 來源：E 槽旅遊日語詞庫匯出（JMdict © EDRDG／Tomoshi 繁中 © Y1Z，CC BY-SA 4.0；origin=self 為本站自編、待審核）。\n// kind：word 單字｜grammar 文法・句型｜particle 助詞・後置詞｜conj 連接詞｜keigo 敬語｜teinei 叮嚀語｜phrase 情境句（只當例句，不當單字）\n`;
fs.writeFileSync(path.join(ROOT, 'data/vocab-families.js'), head + 'window.VOCAB_FAMILIES=' + JSON.stringify(out) + ';\n');
console.log(`✓ data/vocab-families.js：${out.length} 筆、${new Set(out.map(r => r.familyId)).size} 組；` + Object.entries(cnt).map(([k, v]) => k + ' ' + v).join('、'));
