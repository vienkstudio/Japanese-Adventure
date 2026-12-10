// V3.36.0 詞族與語言單位：資料分類（單字／文法／助詞／連接詞／敬語／叮嚀語／情境句）、查詢、整句不當單字、來源署名
import fs from 'fs'; import vm from 'vm';
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
const ctx = { window: {} }; ctx.window.window = ctx.window; vm.createContext(ctx);
vm.runInContext(fs.readFileSync('data/vocab-families.js', 'utf8'), ctx); vm.runInContext(fs.readFileSync('js/vocab-overlay.js', 'utf8'), ctx);
const F = ctx.window.VOCAB_FAMILIES, O = ctx.window.VocabOverlay;
ok(Array.isArray(F) && F.length >= 700, '詞族筆數 ≥700：' + (F && F.length));
const kinds = {}; F.forEach(r => kinds[r.kind] = (kinds[r.kind] || 0) + 1);
for (const k of ['word', 'grammar', 'particle', 'conj', 'keigo', 'teinei']) ok(kinds[k] > 0, '要有類別 ' + k);
ok(F.every(r => ['word', 'grammar', 'particle', 'conj', 'keigo', 'teinei', 'phrase'].includes(r.kind)), '每筆都有合法類別');
ok(F.filter(r => r.kind === 'word').every(r => !/[。？！]$|ください$|ますか$|ません$/.test(r.jp)), '完整句不可標成單字');
ok(F.filter(r => /^daily-/.test(r.familyId)).every(r => r.exampleJp), '日常語言單位都要有例句');
ok(F.every(r => r.attribution && (r.origin === 'self' ? /自編/.test(r.attribution) : /JMdict/.test(r.attribution))), '每筆都有署名（自編標自編、JMdict 標 JMdict）');
ok(F.every(r => r.origin !== 'self' || r.review === '待審核'), '自編都標待審核');
const top = (q, n = 5) => O.search(q, 40).slice(0, n);
ok(top('蝦').some(r => r.familyId === 'shrimp'), '查「蝦」要有蝦類詞族');
ok(top('shrimp').some(r => r.jp === 'エビ'), '英文 shrimp 查到 エビ');
ok(top('蝦', 40).length >= 10 || O.search('エビ', 40).filter(r => r.familyId === 'shrimp').length >= 10, '詞族展開整組');
const unitOf = q => O.search(q, 40).find(r => r.score === 0);
for (const [q, kind] of [['から', null], ['でも', null]]) { const r = unitOf(q); ok(r && r.kind !== 'word' && r.kind !== 'phrase', `「${q}」應是語言單位（非單字）：` + (r ? r.kind : '無')); }
const units = F.filter(r => /^daily-(grammar|particle|conjunction|honorific|reminder)$/.test(r.familyId));
let first = 0; units.forEach(u => { const r = O.search(u.jp, 40); if (r[0] && r[0].id === u.id) first++; });
ok(first / units.length >= 0.9, `語言單位以字面查詢首筆命中 ≥90%：${first}/${units.length}`);
ok(O.search('x'.repeat(201)).length === 0 && O.search('').length === 0, '空字串與超長字串回空');
// 官網商品不得進前端
const raw = fs.readFileSync('data/vocab-families.js', 'utf8');
ok(!/官網商品|aeon\.com|family\.co\.jp\/goods/i.test(raw), '前端資料不含官網商品快照');
console.log(fail ? `✗ test-vocab-units：${pass} 通過，${fail} 失敗` : `✓ test-vocab-units：${pass} 通過，0 失敗（${F.length} 筆：` + Object.entries(kinds).map(([k, v]) => k + ' ' + v).join('、') + '）');
process.exit(fail ? 1 : 0);
