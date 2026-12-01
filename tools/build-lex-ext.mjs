// 產生大詞庫、多義、漢字音訓：node tools/build-lex-ext.mjs
// 第 5 階段起改讀資料庫（db/japanese.sqlite 是唯一來源），由 tools/db-export.mjs 只寫這幾個檔：
//   data/reading/dict-big-1.js、data/reading/dict-big-2.js、data/reading/dict-big-3.js、data/reading/dict-big-4.js、data/reading/senses.js、data/reading/kanji.js
// 內容請用管理後台修改（node tools/admin/server.mjs）。舊的「從 tools/src、annot、Tomoshi 原始資料建置」封存在 tools/legacy/build-lex-ext.mjs。
import { spawnSync } from 'child_process'; import path from 'path'; import { fileURLToPath } from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const r = spawnSync(process.execPath, [path.join(ROOT, 'tools/db-export.mjs'), '--out', '.', '--only', "data/reading/dict-big-1.js,data/reading/dict-big-2.js,data/reading/dict-big-3.js,data/reading/dict-big-4.js,data/reading/senses.js,data/reading/kanji.js"], { cwd: ROOT, stdio: 'inherit' });
process.exit(r.status ?? 1);
