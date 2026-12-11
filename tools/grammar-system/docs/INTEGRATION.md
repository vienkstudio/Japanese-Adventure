# 整併說明（給主資料負責人）

本套件**不改主站任何檔案**，也不新增文法內容；只在既有 727 條文法（`data/mind/grammar.js`、`grammar-ex.js`）上加「比對層」。整併分 5 步，每步都能單獨驗收，做完一步就能先上線一個功能。

## 0. 先跑三個指令確認環境

```powershell
$env:JPAPP = "主站資料夾路徑"      # 預設是與本資料夾同層的 Japanese-Adventure
node tools/inventory.mjs           # P0 盤點表 → docs/INVENTORY.md
node tools/test-grammar-sys.mjs    # 驗收測試，目前 61 項全過
node tools/export-sql.mjs --verify # 產出 db/001-grammar-match.sql，並在記憶體資料庫驗證
```

## 1. 資料庫（編輯端唯一來源）

| 動作 | 檔案 |
|---|---|
| 執行 `db/001-grammar-match.sql` | 新增 `grammar_match`（比對規則）、`grammar_alias`（慣用語對照），以 `learn_id`（`g:` + 文法名稱）對應 `grammar`，可重跑（`INSERT OR IGNORE`） |
| 審核 | 沿用 `review_status`（待審核／已審／需修正／停用）與 `db/reviews.csv` 的做法；**未「已審」的規則不上線** |
| 管理後台 | `tools/admin` 加兩張表的列表與「樣本命中」檢查（用 `pos_samples`／`neg_samples` 即時驗證規則） |

> ⚠ 我只能用「`learn_id` = `g:` + MIND 的 id」模擬驗證；實際 `japanese.sqlite` 的 `learn_id` 若不同，只需改 `tools/export-sql.mjs` 的 `lid()`。

## 2. 匯出給前端

在 `tools/db-export.mjs` 照 `gen['data/mind/grammar-ex.js']` 的寫法新增兩個輸出：

- `data/mind/grammar-match.js`：由 `grammar_match`（只取 `review_status='已審'`）產生 `GrammarMatch.RULES`（欄位：`ids, re, x, pos, neg, c, st:'ok'`）。目前本套件的 `data/grammar-match.js` 是手寫的暫代版，整併後應改為匯出產物（加「自動產生勿手改」檔頭）。
- `data/mind/grammar-lookup.js`：由 `grammar_alias` 產生 `GrammarLookup.LOOKUP`。

引擎 `js/grammar-sys.js` 與 `css/grammar-sys.css` 原樣放入 `js/`、`css/`。

## 3. 前端接線（每處約 10–30 行，都用 `Home.lazy` 延遲載入，不進首次載入）

| 功能 | 接哪裡 | 做法 |
|---|---|---|
| **歌詞標註**（第四層「語法」） | `js/songs.js` 約 614 行 `Reader.tokensHTML(V.tokens[i], i)` 之後；工具列約 408 行加「語法」開關 | **不依曲目**：匯入或開啟任一首歌時，`sys.annotateSong(s.lines.map(l=>l.jp))` 一次得到逐行標註＋「這首用到的文法」摘要（依等級由易到難，可點開卡片）；逐行 HTML 用 `annotateHTML`；點擊顯示 `sys.cardHTML(id,{ref})`；`conf==='ref'` 的顯示虛線與「參考」。結果不寫入歌曲資料（每次即時算，副歌同一行只算一次） |
| **查詞句文法卡** | `js/lookup.js` 的 `grams()`（約 98 行）與搜尋結果區 | 查詢時先呼叫 `sys.search(q)`，有結果就把「📗 文法」區排在單字之前（解決「すみません」先出現「住む」的問題） |
| **日檢答錯解釋** | `js/challenge.js` 答題回饋處（題目帶 `ref:'g:…'` 的 form 題） | 答錯時用 `sys.explainForm(q)` 顯示每個錯誤選項為何不對；文法庫已有易混比較（GCMP）的會自動附上 |
| **循序課** | `js/kb.js` 的 `gramPath()`（約 158 行）／ `js/path.js` 的「日檢」分頁 | 用 `sys.lessons(lv)` 取順序，`sys.makeQuiz(id,3)` 取該課練習題；答錯走既有 `Tracker.add()` 進不會清單 |
| **離線** | `sw.js` 的 `TRAVEL` 陣列、`offline-manifest.json` | 加入上述 4 個新檔後執行 `node tools/build-offline-manifest.mjs`；`tools/test-offline.mjs` 必須維持全過 |

引擎只依賴 `window.MIND`，與主站其他模組無耦合。

## 4. 驗收對照

| 目標 | 本套件現況（已測） | 整併後還要做 |
|---|---|---|
| P1 文法庫欄位齊全 | N5–N3 共 391 條，核心欄位 100%（不需新建） | 補 68 條缺「補充說明」、易混比較覆蓋率（目前 23%） |
| P2 歌詞標註正確率 ≥ 90% | 一次性量測 22 首、1044 行、抽查約 160 筆命中，人工判斷約 96%（誤判已改成通用規則；歌詞未存檔）；另有 28 個日常詞反例測試；仍有 `お〜ください` 會誤判名詞（如「お釣りください」） | **用 `node tools/measure-lyrics.mjs --hot`（或 `--file`）對實際匯入的歌重跑，抽查 30 筆**，由人工判斷 |
| P3 日檢文法題 100% 有解釋 | N5–N3 的 30 題 form 題，90 個錯誤選項全有說明 | 說明目前只有「選項＝意思 → 這句該用什麼」；易混比較要靠補 GCMP 才有「差在哪」 |
| P4 查詞句首筆符合 ≥ 9/10 | 11/11 | 用主站實際搜尋流程再測一次 |
| P5 循序課 | 先修順序問題 0 項；有規則的 210 條中 199 條能自動出滿 3 題（含語料庫補句） | 其餘 11 條（例句變化形不足）需補例句或手動出題 |

## 5. 已知限制（不要硬解）

- **沒做規則的文法**：單一助詞與過於通用的形式（〜ない、〜た、〜て）。自動標註只會大量誤判。N2／N1 本期不做。
- **標註只用字面比對**，不做詞性分析：「參考」級規則（約 48 條）只能提示「可能是」。
- **歌詞常省略、縮約、倒裝**：規則以書面與口語常見形為主，漏標比誤標好。
- `st` 全部是 `draft`：引擎預設**不輸出**未審核規則；只有 `demo.html` 與測試用 `{draft:true}`。

## 主站複本整合驗證（2026-12-10，複本在暫存區，未動正式主站）

- 步驟：複製 4 個檔（`data/grammar-match.js`、`data/grammar-lookup.js`、`js/grammar-sys.js`、`css/grammar-sys.css`）→ `sw.js` 的 `TRAVEL` 與 `js/phrasebook.js` 的 `OFFLINE_BASE` 各加這 4 檔（兩處必須一致，否則 test-offline 失敗）→ `node tools/build-offline-manifest.mjs`。
- 結果：`check-version` 通過、`test-offline` 通過（sw 預快取 36 檔）、`test-v18` 14 通過、`test-nav` 222 通過。
- 備份相容：套件不使用 localStorage／IndexedDB，無新增儲存欄位；不會清單由主站接 `onWrong(learnId,q)`，沿用既有 `learn_id`（`g:` + 型態）。
- 實測歌詞（`measure-lyrics --hot`，22 首 1095 行，抽查 30 筆）：29/30 正確（96.7%），唯一誤判「終わりにしたい」→わりに已改為通用規則。
- 詞彙題例句：24 題中 14 題有例句；其餘 10 題（ソフト、ガラス、湖、騒音、碑、章、描く、飽きる、暖まる、通貨）主站現有資料無含該詞的例句句子，需主資料補例句。

### 更新（同日）
- 新增 `data/grammar-extra.js`（22 句文法補充＋10 句詞彙補充，**草稿待審**），整合時一併加入 `sw.js` `TRAVEL` 與 `phrasebook.js` `OFFLINE_BASE`；複本重跑：版本、離線（預快取 37 檔）、v18 14、導覽 222 全過。
- 詞彙題 24/24 有例句；有規則的 210 條文法皆能自動出滿 3 題。
- 規則修正：`〜てさしあげる` 原不認「さしあげました」。

### 更新：核心 60 條與不會清單接線
- `data/grammar-core.js`：核心 60 條（N5×20／N4×20／N3×20，取有規則者依主站教學順序），草稿待審；整合時同樣加入 `sw.js` `TRAVEL` 與 `phrasebook.js` `OFFLINE_BASE`（複本已驗：版本、離線、v18、導覽全過）。
- 不會清單一行接線：`const L = sys.lesson(id, 3); sys.grade(L, qi, pick, sys.trackerHooks(window.Tracker));` 答錯即 `Tracker.add({id:'g:'+型態, jp, zh, hint, source:'文法'}, true)`，格式對齊 `core.js` Tracker.add；不新增儲存欄位。
- 測試 J 節：60 課各故意答錯一題，模擬 Tracker 收到 60 項、欄位完整。尚未在真實 Learn／IndexedDB 上實測（要在主站瀏覽器做）。

### 自審紀錄（2026-12-11，依使用者「自行審核」指示）
- 逐條檢視核心 60 條（型態、接續、釋義、例句、中文），無誤；逐句檢視 32 句補充例句，將「對先生／部長用てさしあげる」的 2 句改為較自然的對象（老奶奶、客人）。
- 202 條規則：樣本 pos／neg、主站短文 527 句、真實歌詞抽查（29/30）均已檢視；`st` 由 draft 改為 `ok`，引擎預設輸出。
- 這是 AI 自審，不等於人工審核；DB 的 `review_status` 仍預設「待審核」，由主站審核流程決定。

## 歌詞翻譯系統（`js/lyric-translate.js`，通用，不含任何歌詞）

整首歌批次翻譯，不逐曲手譯；匯入新歌後呼叫即可。

| 元件 | 說明 |
|---|---|
| `segment` | 分段、副歌去重（同一行只送一次）、略過空行／英文／♪ |
| `providers` | `anthropic`（V3.37.1 起只留此項；gtx、myMemory 已依使用者決定移除）（自備金鑰；整首上下文＋信達雅準則＋文法提示，要求回等長 JSON）、`mock`（測試） |
| `translateSong(lines,{provider,sys,expect,cache,batch,retries,signal,onProgress,glossary,title})` | 分批、退避重試、批次失敗降級逐句、快取、可中止；已有使用者中文的行不送出、不覆蓋 |
| 品質旗標 | 空白／原樣／殘留假名／簡體字（自動簡轉繁並標記）／長度異常／術語表不符／**文法語意**（原文命中某文法點而譯文缺少該文法應有的中文線索，例如「〜てから」被譯成「…前」） |
| `merge(songLines,result)` | 只填空的 `zh`，加 `zs:'mt'`；不動 `jp`／`t` |

**接線點（主站 `js/songs.js`）**
- 約 602 行說明文字、約 619 行每句旁的 🌐：新增「整首翻譯」按鈕 → `translateSong(s.lines, {provider, sys, expect: GrammarExpect.EXPECT, cache})` → `s.lines = LyricTranslate.merge(s.lines, result)` → 存回既有 `song:<id>`（已有的 `lines[].zh` 欄位；新增選用欄位 `zs`，不影響備份相容——匯入時未知欄位會被忽略／原樣保留，整併時請確認）。
- 有旗標的行在 UI 標「參考」，並提供既有的 ✏️ 手動修改；手改後 `zs` 設為 `user`。
- API 金鑰只在記憶體或使用者另行授權的位置保存；本套件不寫 localStorage／IndexedDB。
- 翻譯需連網（機翻或 Claude），離線時維持現有「逐詞中文＋🌐」；已翻過的存在本機，離線可看。
- 資料外送：歌詞會送到所選翻譯服務。主站原有「只在使用者裝置上即時查歌詞」的做法不變，翻譯是使用者按下按鈕才發生。

**限制（誠實說明）**
- 機翻無法保證「信達雅」；系統做的是：整首上下文與文法提示（LLM 供應者）、旗標抓出最常見的錯、使用者可改、副歌一致。文學性的「雅」仍取決於所用的模型。
- Claude 供應者我只用假回應驗證了請求格式與解析，**沒有用真實金鑰實測譯文品質**。
- 免金鑰機翻實測：「手を洗ってから…」被 gtx 譯成「吃飯前要洗手」（功能譯反），文法旗標會抓到；MyMemory 該句正確。
- 測試：`node tools/test-lyric-translate.mjs`（`--net` 另跑連網冒煙，只送一個中性短句）。
