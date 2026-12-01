// 把各級 CSV 切成加註用的輸入檔：idx<TAB>expression<TAB>reading<TAB>english
// ⚠ 已封存（第 5 階段，2026-11-26）：資料庫 db/japanese.sqlite 才是唯一來源，前端資料檔由 tools/db-export.mjs 產生。
//   這支舊建置程式會直接覆蓋 data/，蓋掉後台的修改；只在「要從上游原始資料整批重建」時才用，且要加 --legacy。
//   跑完後 data/ 和資料庫不一致：先檢查 git diff，確定要採用再跑 node tools/db-import.mjs（--force）把 data/ 收回資料庫。
if (!process.argv.includes('--legacy')) { console.error('✗ 已封存：改內容請用管理後台（node tools/admin/server.mjs）或 node tools/db-export.mjs --out .；真的要用舊建置請加 --legacy（見檔頭說明）'); process.exit(1); }
import fs from 'node:fs';
import { readLevel } from './csv.mjs';
const PLAN = { 5: 1, 4: 1, 3: 2, 2: 2, 1: 3 };
for (const n of [5, 4, 3, 2, 1]) {
  const rows = readLevel(n), parts = PLAN[n], size = Math.ceil(rows.length / parts);
  for (let p = 0; p < parts; p++) {
    const name = `n${n}${parts > 1 ? '-' + 'abc'[p] : ''}`;
    const out = rows.slice(p * size, (p + 1) * size).map((r, i) => [p * size + i, r.expr, r.kana, r.en.replace(/\t/g, ' ')].join('\t'));
    fs.writeFileSync(new URL(`../annot/in/${name}.tsv`, import.meta.url), out.join('\n') + '\n');
    console.log(name, out.length);
  }
}
