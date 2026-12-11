// 產出主資料庫整併用的 SQL：node tools/export-sql.mjs [--verify]
//   寫出 db/001-grammar-match.sql（新增 grammar_match、grammar_alias 兩張表，並匯入本套件的規則與慣用語對照）。
//   --verify：用主站 db/schema.sql 在記憶體資料庫重建，塞入 727 條文法，執行本 SQL，檢查每條規則都對得到文法。
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { loadAll, PKG, APP } from './lib.mjs';

const { MIND, RULES, LOOK } = loadAll();
const q = s => "'" + String(s).replace(/'/g, "''") + "'";
const lid = id => 'g:' + id.replace(/^gram:/, '');          // learn_id 規則：'g:' + 文法名稱（見 db/schema.sql grammar.learn_id 註解）
const rules = RULES.filter(r => !r.off);

let sql = `-- 文法比對層（本套件預寫）。對應主站 db/schema.sql 的 grammar 表；\n-- 用 learn_id 對應（'g:〜てから'），不寫死數字 id，主資料重建後仍可重跑。\n-- 全部 review_status='待審核'；審核流程沿用 db/reviews.csv 的做法。產生方式：node tools/export-sql.mjs\n\nPRAGMA foreign_keys = ON;\n\nCREATE TABLE IF NOT EXISTS grammar_match (\n  id INTEGER PRIMARY KEY,\n  grammar_id INTEGER NOT NULL REFERENCES grammar(id) ON DELETE CASCADE,\n  rule_key TEXT NOT NULL,                 -- 規則群組鍵：同形多義時，一條規則對應多個文法並共用此鍵\n  pattern TEXT NOT NULL,                  -- 正規表示式原始碼（JavaScript 語法，不含旗標）\n  exclude_pattern TEXT,                   -- 命中範圍與此重疊就丟棄\n  confidence TEXT NOT NULL CHECK (confidence IN ('high','ref')),   -- high＝高精確；ref＝只能當參考\n  pos_samples TEXT NOT NULL DEFAULT '[]', -- JSON 陣列：必須命中的樣本\n  neg_samples TEXT NOT NULL DEFAULT '[]', -- JSON 陣列：必須不命中的樣本\n  review_status TEXT NOT NULL DEFAULT '待審核' CHECK (review_status IN ('已審','待審核','需修正','停用')),\n  created_at TEXT NOT NULL DEFAULT (datetime('now')),\n  updated_at TEXT NOT NULL DEFAULT (datetime('now')),\n  UNIQUE (grammar_id, rule_key)\n);\nCREATE INDEX IF NOT EXISTS ix_grammar_match_g ON grammar_match(grammar_id);\n\nCREATE TABLE IF NOT EXISTS grammar_alias (\n  id INTEGER PRIMARY KEY,\n  grammar_id INTEGER NOT NULL REFERENCES grammar(id) ON DELETE CASCADE,\n  query TEXT NOT NULL,                    -- 使用者在查詞句輸入的完整字串（慣用語或中文說法）\n  note TEXT,\n  review_status TEXT NOT NULL DEFAULT '待審核' CHECK (review_status IN ('已審','待審核','需修正','停用')),\n  UNIQUE (grammar_id, query)\n);\n\n`;
let n = 0;
rules.forEach((r, i) => {
  const key = 'r' + String(i + 1).padStart(3, '0');
  r.ids.forEach(id => {
    n++;
    sql += `INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)\n  SELECT id, ${q(key)}, ${q(r.re.source)}, ${r.x ? q(r.x.source) : 'NULL'}, ${q(r.c === 'h' && r.ids.length === 1 ? 'high' : 'ref')}, ${q(JSON.stringify(r.pos))}, ${q(JSON.stringify(r.neg))}\n  FROM grammar WHERE learn_id = ${q(lid(id))};\n`;
  });
});
let na = 0;
LOOK.forEach(a => a.ids.forEach(id => a.q.forEach(w => { na++; sql += `INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, ${q(w)}, ${q(a.note || '')} FROM grammar WHERE learn_id = ${q(lid(id))};\n`; })));
const out = path.join(PKG, 'db', '001-grammar-match.sql');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, sql, 'utf8');
console.log(`已寫出 ${out}\n  規則列 ${n}（${rules.length} 條規則）、慣用語對照列 ${na}`);

if (process.argv.includes('--verify')) {
  const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
  const db = new DatabaseSync(':memory:');
  db.exec(fs.readFileSync(path.join(APP, 'db', 'schema.sql'), 'utf8'));
  db.exec("INSERT INTO licenses(code,name,is_open) VALUES('T','T',1); INSERT INTO sources(code,name,license_id) VALUES('T','T',1);");
  const ins = db.prepare("INSERT INTO grammar(pattern,disambig,jlpt,ord,zh,connection,learn_id,source_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?,1,'t','t')");
  MIND.gram.forEach(g => ins.run(g.pat, g.id, g.lv, g.ord, g.zh, g.conn, lid(g.id)));
  db.exec(sql);
  const got = db.prepare('SELECT COUNT(*) c FROM grammar_match').get().c, gotA = db.prepare('SELECT COUNT(*) c FROM grammar_alias').get().c;
  const dupLearn = db.prepare('SELECT COUNT(*) c FROM (SELECT learn_id FROM grammar GROUP BY learn_id HAVING COUNT(*)>1)').get().c;
  console.log(`驗證：grammar_match ${got}/${n}、grammar_alias ${gotA}/${na}；learn_id 重複 ${dupLearn} 組`);
  if (got !== n || gotA !== na || dupLearn) { console.log('FAIL 有規則對不到文法（learn_id 不一致）'); process.exit(1); }
  const bad = db.prepare("SELECT COUNT(*) c FROM grammar_match WHERE review_status<>'待審核'").get().c;
  console.log('驗證通過；預設狀態皆為待審核：' + (bad === 0));
}
