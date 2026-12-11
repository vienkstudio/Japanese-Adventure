// V3.37.0 文法系統套件（tools/grammar-system）：文法引擎 73 項＋歌詞翻譯 46 項
import { execFileSync } from 'node:child_process';
let ok = true;
for (const t of ['test-grammar-sys.mjs', 'test-lyric-translate.mjs']) {
  try { const out = execFileSync(process.execPath, ['tools/grammar-system/' + t], { encoding: 'utf8' }); console.log(t + '：' + out.trim().split('\n').pop()); }
  catch (e) { ok = false; console.log('✗ ' + t + '：' + String(e.stdout || e.message).trim().split('\n').slice(-3).join(' ')); }
}
console.log(ok ? '✓ test-grammar-system：全部通過' : '✗ test-grammar-system：有失敗');
process.exit(ok ? 0 : 1);
