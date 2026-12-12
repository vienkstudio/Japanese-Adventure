// V3.41.0（介面對照 P1③）設計 token 檢查：字級只准 4 階 token、css 不准直接寫 px 字級、正文 token 不得小於 13px
import { readFileSync, readdirSync } from 'node:fs';
const dir = new URL('../css/', import.meta.url);
let bad = [];
for (const f of readdirSync(dir).filter(f => f.endsWith('.css'))) {
  const s = readFileSync(new URL(f, dir), 'utf8');
  s.split(/\r?\n/).forEach((l, i) => { if (/font-size:\s*\d+(\.\d+)?px/.test(l)) bad.push(`${f}:${i + 1}`); });
}
const tk = readFileSync(new URL('tokens.css', dir), 'utf8');
const need = { '--t-cap': '.8125rem', '--t-body': '1rem', '--t-h': '1.25rem', '--t-big': '1.75rem' };
for (const [k, v] of Object.entries(need)) if (!tk.includes(`${k}:${v}`)) bad.push('tokens.css 缺 ' + k + ':' + v);
for (const k of ['--s-1:4px', '--s-2:8px', '--s-3:16px', '--s-4:24px']) if (!tk.includes(k)) bad.push('tokens.css 缺 ' + k);
if (bad.length) { console.error('✗ 設計 token：', bad.join('、')); process.exit(1); }
console.log('✓ 設計 token：字級 4 階、間距 4 階，css 無 px 字級');
