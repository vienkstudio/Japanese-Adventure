# 已封存（唯讀）

`tools/annot/out/` 是舊版 `build-mind.mjs` 的加註輸入（詞彙中文、分類、文法）。從第 5 階段（2026-11-26）起，內容改在資料庫 `db/japanese.sqlite` 維護，請用管理後台修改：

```
node tools/admin/server.mjs
```

這裡的檔案**不要再改**：改了不會出現在前端，也可能讓人誤以為是來源。說明見 `tools/legacy/README.md`。
