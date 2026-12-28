// 歌詞補充詞庫：db/japanese.sqlite ＋ tools/src/lyric/*.tsv → data/reading/lyric-lex.js（歌曲頁延遲載入）
//   node tools/export-lyric-lex.mjs [--db db/japanese.sqlite] [--check]
// 內容：words＝補充詞（全部義項，讀音鍵讓片假名寫法也查得到）、colloq＝口語縮寫、rules＝上下文挑義項、
//       corpus＝雙語例句（整句中文的語句配對來源）。JMdict © EDRDG／Tomoshi © Y1Z，CC BY-SA 4.0。
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const DB = path.resolve(ROOT, arg('--db') || 'db/japanese.sqlite');
const OUT = path.join(ROOT, 'data/reading/lyric-lex.js');
const SRC = path.join(ROOT, 'tools/src/lyric');
const rows = f => fs.readFileSync(path.join(SRC, f), 'utf8').split(/\r?\n/).filter(l => l.trim() && !l.startsWith('#')).map(l => l.split('\t').map(x => x.trim()));

export function build(dbPath = DB) {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  const one = db.prepare(`SELECT v.id, v.headword jp, v.reading kana, v.verb_group grp, p.code pos FROM vocabulary v LEFT JOIN categories p ON p.id=v.pos_id
    WHERE v.headword=? AND v.review_status<>'停用' ORDER BY v.is_core DESC, v.id`);
  const sen = db.prepare(`SELECT zh, sense_set FROM vocabulary_senses WHERE vocabulary_id=? ORDER BY CASE sense_set WHEN 'site' THEN 0 WHEN 'news' THEN 1 WHEN 'fill' THEN 2 WHEN 'big' THEN 3 ELSE 4 END, ord`);
  const words = [], senses = {}, missing = [];
  for (const [w] of rows('words.txt').concat(rows('sense-rules.tsv').map(r => [r[0]]))) {
    const hits = one.all(w);
    if (!hits.length) { missing.push(w); continue; }
    const groups = [];
    for (const h of hits) {
      const list = [...new Set(sen.all(h.id).flatMap(s => String(s.zh).split(/[；;]/)).map(s => s.trim()).filter(Boolean))];
      if (!list.length) continue;
      if (!words.some(x => x[0] === h.jp)) words.push([h.jp, h.kana || '', list.slice(0, 3).join('；'), h.pos || 'n', h.grp || '']);
      const g = groups.find(x => x.kana === h.kana);
      if (g) list.forEach(z => { if (!g.list.includes(z)) g.list.push(z); }); else groups.push({ kana: h.kana || '', list });
    }
    if (groups.length) senses[w] = groups.map(g => (g.kana ? g.kana + '：' : '') + g.list.slice(0, 12).join('｜')).join('‖');
  }
  const colloq = rows('colloquial.tsv').map(([s, kana, zh, pos, std]) => [s, kana, zh, pos, std]);
  const rules = rows('sense-rules.tsv').map(([base, form, prev, next, zh]) => [base, form, prev, next, zh]);
  // 雙語例句：停用與過長（>40 字）不收；同一日文只留第一筆
  const seen = new Set(), corpus = [];
  for (const r of db.prepare(`SELECT jp, zh FROM sentences WHERE zh<>'' AND length(jp)<=40 AND review_status<>'停用' ORDER BY id`).iterate()) {
    const k = r.jp.replace(/[\s。．、，！？!?「」『』…]/g, '');
    if (!k || seen.has(k)) continue; seen.add(k); corpus.push([r.jp, r.zh]);
  }
  db.close();
  return { words, senses, colloq, rules, corpus, missing };
}

export function render(r) {
  return `// 由 tools/export-lyric-lex.mjs 從 db/japanese.sqlite 與 tools/src/lyric/ 產生，請勿手改。\n` +
    `// JMdict © EDRDG／Tomoshi dict data © Y1Z，CC BY-SA 4.0；口語縮寫、上下文規則為本站自編。\n` +
    `window.LYRIC_LEX = ${JSON.stringify({ words: r.words, senses: r.senses, colloq: r.colloq, rules: r.rules, corpus: r.corpus })};\n`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = build();
  const body = render(r);
  if (process.argv.includes('--check')) {
    const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
    if (cur !== body) { console.error('lyric-lex.js 與資料庫不一致，請重新匯出'); process.exit(1); }
    console.log('lyric-lex.js 一致'); process.exit(0);
  }
  fs.writeFileSync(OUT, body);
  console.log(`lyric-lex.js：補充詞 ${r.words.length}、多義 ${Object.keys(r.senses).length}、口語 ${r.colloq.length}、規則 ${r.rules.length}、例句 ${r.corpus.length}、${(body.length / 1024).toFixed(0)} KB` + (r.missing.length ? `；資料庫沒有：${r.missing.join('、')}` : ''));
}
