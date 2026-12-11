# 文法系統（預寫套件，待主資料整併）

在「日語冒險」既有的 727 條文法（N5–N1）上，補一層**比對與解釋**，讓歌詞、查詞句、日檢答錯、循序課都引用同一份文法資料。

| 目錄／檔案 | 內容 |
|---|---|
| `data/grammar-match.js` | 比對規則 201 條（涵蓋 N5–N3 共 210 條文法），全部 `draft` |
| `data/grammar-lookup.js` | 慣用語／中文說法 → 文法（「すみません」「必須」「如果」…） |
| `js/grammar-sys.js` | 引擎：`annotate`、`search`、`card`、`explainForm`、`lessons`、`makeQuiz` |
| `css/grammar-sys.css` | 標註與文法卡樣式 |
| `db/001-grammar-match.sql` | 主資料庫整併用（自動產生） |
| `tools/` | `test-grammar-sys.mjs`（驗收）、`inventory.mjs`（P0 盤點）、`export-sql.mjs`、`lib.mjs` |
| `js/lyric-translate.js`／`data/grammar-expect.js`／`translate-demo.html` | 歌詞翻譯系統（整首批次、去重、快取、品質與文法語意旗標；詳見 INTEGRATION.md） |
| `tools/measure-lyrics.mjs` | 對**任何歌**的歌詞量測標註（`--file`／`--dir`／`--hot`），只輸出統計與抽樣，不存歌詞 |
| `demo.html` | 示範頁：貼上任何歌詞即標註並列出「這首用到的文法」；查詞句；日檢解釋 |
| `docs/` | `INVENTORY.md`（P0 盤點）、`PLAN.md`（目標對照）、`INTEGRATION.md`（整併步驟） |

```powershell
node tools/test-grammar-sys.mjs      # 主站位置用 $env:JPAPP 指定，預設同層 Japanese-Adventure
```

**設計原則**：系統不含任何曲目或歌詞資料。匯入新歌後，對歌詞逐行呼叫 `annotateSong(lines)` 即自動標註並產生「這首用到的文法」摘要，不需逐曲登記或翻譯。

**重要**：原計畫「新建約 60 條文法」已取消——主站 N5–N3 已有 391 條且欄位齊全，缺的是比對層。詳見 `docs/PLAN.md`。
