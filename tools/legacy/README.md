# 已封存的建置程式與原始檔（第 5 階段，2026-11-26）

從第 5 階段起，**`db/japanese.sqlite` 是內容的唯一來源**：

- 改內容：管理後台 `node tools/admin/server.mjs`，開 http://127.0.0.1:8790/
- 更新前端資料檔：後台「套用到 data/」，或 `node tools/db-export.mjs --out .`
- `tools/build-mind.mjs`、`build-fill.mjs`、`build-lex-ext.mjs`、`build-loan.mjs` 仍然可以用，但現在只是從資料庫匯出各自負責的檔

## 這裡封存的東西

| 檔案／資料夾 | 以前的用途 | 現在 |
|---|---|---|
| `tools/legacy/build-mind.mjs`、`csv.mjs`、`split-annot.mjs` | 讀 `tools/src/n*.csv`＋`tools/annot/out/` 產生 `lex-n*.js`、`grammar.js` | 封存，加 `--legacy` 才會執行 |
| `tools/legacy/build-fill.mjs`、`build-lex-ext.mjs` | 讀 Tomoshi／JMdict 原始資料產生 `dict-fill.js`、`dict-big.js`、`senses.js`、`kanji.js` | 封存，加 `--legacy` 才會執行 |
| `tools/legacy/build-loan.mjs` | 讀 `tools/loan-src/*.tsv` 產生 `data/loan.js` | 封存，加 `--legacy` 才會執行 |
| `tools/annot/out/`、`tools/src/`、`tools/loan-src/` | 上面這些程式的輸入 | **唯讀**：不要再改；改了也不會出現在前端。`db-import` 仍把它們存進 `raw_records`，當作出處紀錄 |

## 真的要從上游原始資料整批重建時

1. 先在後台把所有修改「套用到 data/」，並備份資料庫。
2. `node tools/legacy/build-xxx.mjs --legacy …`（會直接覆蓋 data/）。
3. 用 `git diff data/` 檢查；確定要採用，再 `node tools/db-import.mjs --force` 把 data/ 收回資料庫，最後 `node tools/db-check.mjs`。
4. 注意：後台在舊建置之後做的修改，只要沒套用到 data/，都會被覆蓋。
