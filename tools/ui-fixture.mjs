// 介面流程測試。安裝 Playwright 後執行 node tools/test-easy-learning.mjs 或 node tools/test-play.mjs，可用 CHROME_BIN 指定 Chrome。
// 每個案例使用自己的瀏覽器儲存區。只連本機臨時靜態站，不接觸帳號或使用者的學習進度。
import assert from 'node:assert/strict';
import { existsSync, statSync, createReadStream } from 'node:fs';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('../', import.meta.url));
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', json: 'application/json', webmanifest: 'application/manifest+json', png: 'image/png', mp3: 'audio/mpeg' };
const server = createServer((req, res) => {
  try {
    const name = decodeURIComponent(new URL(req.url, 'http://localhost').pathname.slice(1)) || 'index.html';
    const file = path.resolve(root, name);
    if (!file.startsWith(root) || !/^(?:(?:js|css|data|icons|audio)\/|index\.html$|manifest\.webmanifest$|kana-data\.js$|sw\.js$|offline-manifest\.json$)/.test(name) || !existsSync(file) || !statSync(file).isFile()) return res.writeHead(404).end();
    res.setHeader('Content-Type', (types[path.extname(file).slice(1)] || 'application/octet-stream') + '; charset=utf-8');
    createReadStream(file).pipe(res);
  } catch { res.writeHead(400).end(); }
});
const cases = [], test = (name, run) => cases.push({ name, run });
const byName = (p, name) => p.getByRole('button', { name }).first();
const visible = async (p, selector) => p.locator(selector).first().waitFor({ state: 'visible' });
async function start(p) {
  const b = byName(p, /開始第一課/);
  assert.ok(await b.isVisible(), '未選日檢級數，也能直接開始第一課');
  assert.ok(await b.isEnabled());
  const box = await b.boundingBox();
  assert.ok(box.y + box.height <= p.viewportSize().height && box.height >= 48, '第一屏就有完整的大按鈕');
  await b.click();
  await visible(p, '.ac-card .ac-jp');
}
async function home(p, lv = 'n5', goals = ['travel']) {
  await p.evaluate(([lv, goals]) => { App.setProfile({ lv, goals }); App.go('home'); }, [lv, goals]);
  await visible(p, '#hm-main');
}
const textOf = p => p.locator('#main').innerText();
async function resize(p, width, height) {
  await p.setViewportSize({width,height});
  // 等瀏覽器套用 @media 與側欄的 matchMedia 通知後再量實際版面。
  await p.waitForFunction(w => innerWidth === w && document.body.classList.contains('nv-wide') === (w >= 1024), width);
}
async function fits(p, label) {
  const issues = await p.evaluate(() => {
    const errors = [], vw=document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth > vw+1) errors.push('頁面寬 '+document.documentElement.scrollWidth+' 大於 '+vw);
    for (const e of document.querySelectorAll('#top button,#nav a,#ob-first,.easy-rows button,#hm-main,.ac-dock button,.ac-opts button')) {
      const b = e.getBoundingClientRect();
      if (!b.height || !b.width) continue;
      const key = e.id || e.innerText.slice(0,12);
      if (b.left < -1 || b.right > vw + 1 || b.height < 43 || b.width < 43) errors.push([key,b.x,b.width,b.height]);
      if (e.scrollWidth > e.clientWidth + 2) errors.push(key + ' 文字超出');
    }
    return errors;
  });
  assert.deepEqual(issues, [], label + ' ' + JSON.stringify(issues));
}
const tab = (p, name) => p.locator('#nav a').filter({hasText:name}).first().click();
export { test, byName, visible, start, home, textOf, resize, fits, tab };
export async function runCases() {
  const only = process.argv[2] || '';
  const selected = cases.filter(c => !only || c.name.startsWith(only));
  assert.ok(selected.length, '沒有選到任何測試');
  // 這台 Windows 會把 6697 等瀏覽器禁用的埠配給 listen(0)。只綁本機動態埠，忙碌時另取。
  for(let attempt=0;attempt<12;attempt++){
    const port=49152+Math.floor(Math.random()*16384);
    try{
      server.listen(port,'127.0.0.1');
      await once(server,'listening');
      break;
    }catch(error){
      if(attempt===11||!['EADDRINUSE','EACCES'].includes(error.code))throw error;
    }
  }
  const url = 'http://127.0.0.1:' + server.address().port + '/';
  let browser, failed = 0;
  try {
    const executablePath = process.env.CHROME_BIN || ['C:/Program Files/Google/Chrome/Application/chrome.exe','/usr/bin/chromium','/usr/bin/google-chrome'].find(existsSync);
    browser = await chromium.launch({ executablePath, headless:true, args:['--mute-audio','--disable-background-networking'] });
    for (const { name, run } of selected) {
      const ctx = await browser.newContext({ locale:'zh-TW', viewport:{width:375,height:740}, hasTouch:true, reducedMotion:'reduce', serviceWorkers:'block' });
      const errors = [];
      try {
        await ctx.route('**/*', r => r.request().url().startsWith(url) ? r.continue() : r.abort());
        const p = await ctx.newPage(); p.setDefaultTimeout(15000);
        p.on('pageerror', e => errors.push(e.message));
        await p.goto(url,{waitUntil:'domcontentloaded'}); await visible(p, '#main > *');
        await run(p);
        assert.deepEqual(errors, []); assert.doesNotMatch(await textOf(p), /頁面發生錯誤|載入失敗，請確認/);
        console.log('✓', name);
      } catch (e) { console.error('✗', name, e.stack.split('\n').slice(0,7).join('\n')); failed++; }
      finally { await ctx.close(); }
    }
  } finally { await browser?.close(); server.closeAllConnections(); server.close(); }
  console.log('介面流程', selected.length - failed, '通過，', failed, '失敗');
  if (failed) process.exitCode = 1;
}
