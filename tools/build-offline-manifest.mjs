// 離線清單：node tools/build-offline-manifest.mjs（寫入 offline-manifest.json）；加 --check 只檢查是否過期（tools/test-offline.mjs 會跑）
// 兩個包：app＝全部功能（外殼、程式、樣式、圖示、data/ 內除了 data/dictionary 的全部資料）；dict＝延伸詞典分片 data/dictionary/* 與漢字筆順 data/stroke/k-*
// 每筆 [路徑, 位元組, 內容雜湊]：雜湊用 sha1（換行統一成 LF），sw.js 更新版本時比對新舊清單，沒變的檔案直接從舊快取複製、變了才重新下載
// 有改 js／css／data（含 db-export 匯出）後要重跑本工具，否則 test-offline 會失敗
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'offline-manifest.json');
const ROOT_FILES = ['index.html', '日文講義.html', '50音訓練表.html', 'kana-data.js', 'manifest.webmanifest'];
const DIRS = ['js', 'css', 'icons', 'data'];

function listFiles() {
  // 僅本次讀取信任使用者指定的專案；不寫入global/system Git設定（沙盒帳號可能與目錄擁有者不同）。
  const git = args => execFileSync('git', ['-c', 'safe.directory=' + ROOT.replace(/\\/g, '/'), ...args], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 }).split('\n').filter(Boolean);
  // 已追蹤＋未追蹤但沒被忽略的檔案（新檔案也要進清單）
  const all = new Set(git(['-c', 'core.quotepath=off', 'ls-files', '--cached', '--others', '--exclude-standard', '--', ...DIRS]));
  return [...all].filter(f => fs.existsSync(path.join(ROOT, f)) && fs.statSync(path.join(ROOT, f)).isFile()).sort();
}
function entry(f) {
  const buf = fs.readFileSync(path.join(ROOT, f));
  const norm = /\.(js|css|json|html|svg|webmanifest|txt)$/i.test(f) ? Buffer.from(buf.toString('utf8').replace(/\r\n/g, '\n'), 'utf8') : buf;
  return [f, buf.length, crypto.createHash('sha1').update(norm).digest('hex').slice(0, 12)];
}
export function build() {
  const files = listFiles();
  const isDict = f => f.startsWith('data/dictionary/') || f.startsWith('data/stroke/k-');   // 漢字筆順跟完整詞典一起下載；假名筆順在 app 包
  const dict = files.filter(isDict).map(entry);
  const app = ['./'].map(f => [f, fs.statSync(path.join(ROOT, 'index.html')).size, entry('index.html')[2]])
    .concat(ROOT_FILES.map(entry), files.filter(f => !isDict(f)).map(entry));
  return { note: '由 tools/build-offline-manifest.mjs 產生，請勿手改', packs: { app, dict } };
}
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const m = build(), txt = JSON.stringify(m);
  const sum = k => `${k} ${m.packs[k].length} 檔 ${(m.packs[k].reduce((a, x) => a + x[1], 0) / 1048576).toFixed(1)}MB`;
  if (process.argv.includes('--check')) {
    const old = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
    if (old !== txt) { console.log('✗ offline-manifest.json 過期：請跑 node tools/build-offline-manifest.mjs'); process.exit(1); }
    console.log('✓ offline-manifest.json 是最新（' + sum('app') + '、' + sum('dict') + '）');
  } else {
    fs.writeFileSync(OUT, txt);
    console.log('✓ 已寫入 offline-manifest.json（' + sum('app') + '、' + sum('dict') + '）');
  }
}
