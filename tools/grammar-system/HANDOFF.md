# 交接說明（給接手帳號）

內容：文法系統＋歌詞翻譯系統的預寫套件，**不含任何歌詞／曲目資料**，未修改主站。

## 先做這 5 步
1. 解壓到與主站同層：`work/grammar-system/` 與 `work/Japanese-Adventure/`（或設 `JPAPP` 環境變數指向主站）。
2. `node tools/test-grammar-sys.mjs`（應 73 通過）、`node tools/test-lyric-translate.mjs`（應 46 通過）。
3. 照 `docs/INTEGRATION.md` 把檔案併入主站：`data/grammar-match.js`、`grammar-lookup.js`、`grammar-extra.js`、`grammar-core.js`、`grammar-expect.js`、`js/grammar-sys.js`、`js/lyric-translate.js`、`css/grammar-sys.css`；`sw.js` 的 `TRAVEL` 與 `js/phrasebook.js` 的 `OFFLINE_BASE` 兩處同步加入；`node tools/build-offline-manifest.mjs`；跑 `check-version`／`test-offline`／`test-v18`／`test-nav`。
4. 資料庫：`db/001-grammar-match.sql`（`node tools/export-sql.mjs --verify` 可重產與驗證；review_status 預設待審核）。
5. 看 `docs/PLAN.md` 的目標對照與「尚未完成」清單。

## 尚待人工／主站處理
- 歌詞標註抽查 29/30 為 AI 自判，需第二人用 `node tools/measure-lyrics.mjs --hot --sample 30` 複核。
- 規則、核心 60 條、32 句補充例句、文法線索表為 AI 自審（2026-12-11），待人工複核；DB 仍為「待審核」。
- 不會清單接線（`sys.trackerHooks(Tracker)`）只用模擬 Tracker 測過，要在主站實測。
- 翻譯的 Claude 供應者只用假回應驗證，未用真實金鑰實測；機翻無法保證信達雅。
- 在正式主站重跑導覽／版本／離線測試（本套件只在複本驗過）。
