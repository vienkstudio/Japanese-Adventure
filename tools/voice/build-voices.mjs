// 產生 data/voice/voices.json：只列已錄完（涵蓋 ≥95% 句子）的聲音；來源資料 tools/voice/voices-src.json
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const src = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/voice/voices-src.json'), 'utf8')), lines = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/voice/lines.json'), 'utf8'));
const out = [];
for (const v of src) {
  const dir = path.join(ROOT, 'audio/voice', v.id);
  const have = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => /^[0-9a-f]{8}\.mp3$/.test(f) && fs.statSync(path.join(dir, f)).size > 0).map(f => f.slice(0, 8)) : [];
  const cov = have.length / lines.length;
  if (have.length) fs.writeFileSync(path.join(ROOT, 'data/voice', v.id + '.json'), JSON.stringify(have.sort()));
  console.log(v.id, have.length + '/' + lines.length, (cov * 100).toFixed(1) + '%', cov >= 0.95 ? '收錄' : '未完成，不列');
  if (cov >= 0.95) out.push(v); else if (fs.existsSync(path.join(ROOT, 'data/voice', v.id + '.json'))) fs.rmSync(path.join(ROOT, 'data/voice', v.id + '.json'));
}
fs.writeFileSync(path.join(ROOT, 'data/voice/voices.json'), JSON.stringify(out, null, 1));
