// 詞族與語言單位索引（V3.36.0）：data/vocab-families.js（tools/import-vocab-families.mjs 產生）
// search(q, limit) → 命中列（score 0 完全相同、10 開頭相同、50 同詞族）；kind 見資料檔檔頭。
// 個人備註沿用 App.Notes（S.wnote，鍵 jp|kana）：查詢由 lookup.js 另外列「我的備註」，這裡只在列上標記有備註。
(function () {
  'use strict';
  const normalize = s => String(s || '').normalize('NFKC').toLowerCase()
    .replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96))
    .replace(/[\s\-‐‑–—・'’「」『』（）()，,。.!！?？～〜]/g, '');
  const KIND = { word: ['📘', '單字'], grammar: ['🧩', '文法・句型'], particle: ['🔗', '助詞・後置詞'], conj: ['➰', '連接詞'], keigo: ['🙇', '敬語'], teinei: ['🫱', '叮嚀語'], phrase: ['💬', '情境句'] };
  let IDX = null;
  const index = () => IDX || (IDX = (window.VOCAB_FAMILIES || []).map(row => ({ row, terms: [row.jp, row.kana, row.zh, ...(row.aliases || [])].map(normalize).filter(Boolean) })));
  function search(value, limit) {
    const q = normalize(value);
    if (!q || q.length > 200) return [];
    const hit = new Map();
    const add = (row, score) => { const o = hit.get(row.id); if (!o || score < o.score) hit.set(row.id, Object.assign({}, row, { score })); };
    for (const { row, terms } of index()) {
      if (terms.includes(q)) add(row, 0);
      else if (q.length >= 2 && terms.some(t => t.startsWith(q))) add(row, 10);
    }
    const fam = new Set([...hit.values()].filter(r => r.score === 0 && r.familyId && !/^daily-/.test(r.familyId)).map(r => r.familyId));   // 語言單位不展開整組（助詞不帶出其他助詞）
    if (fam.size) for (const { row } of index()) if (fam.has(row.familyId)) add(row, 50);
    return [...hit.values()].sort((a, b) => a.score - b.score || (a.rank ?? 999) - (b.rank ?? 999) || a.jp.length - b.jp.length).slice(0, Math.max(1, Math.min(100, limit || 40)));
  }
  window.VocabOverlay = { search, normalize, KIND };
})();
