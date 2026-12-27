// 介面流程測試。安裝 Playwright 後執行 node tools/test-easy-learning.mjs，可用 CHROME_BIN 指定 Chrome。
// 每個案例使用自己的瀏覽器儲存區。只連本機臨時靜態站，不接觸帳號或使用者的學習進度。
import assert from 'node:assert/strict';
import { existsSync, statSync, createReadStream } from 'node:fs';
import { createServer } from 'node:http';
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
test('start | 新手免填表就能開始三個音', async p => {
  assert.equal(await p.locator('button[data-lv]:visible').count(), 0, '第一屏不要求分級');
  assert.equal(await p.locator('button[data-min]:visible').count(), 0);
  await start(p);
  assert.equal((await p.locator('.ac-card .ac-jp').first().innerText()).trim(), 'あ');
  assert.deepEqual(await p.evaluate(() => App.state.today.tracks['zero:kana'].run.fresh), ['kana:あ', 'kana:い', 'kana:う']);
});
test('start | 自選程度、時間與目的不被快速入門覆蓋', async p => {
  const select = byName(p, /自己選課程/);
  assert.ok(await select.isVisible(), '第一屏保留其他課程');
  await select.click();
  await p.click('button[data-mode=exam]'); await p.click('button[data-lv=n3]');
  if (!await p.locator('button[data-min="15"]').isVisible()) await p.click('summary:has-text("時間")');
  await p.click('button[data-min="15"]'); await p.click('#ob-go');
  const pr = await p.evaluate(() => App.profile());
  assert.deepEqual([pr.lv, pr.goals[0], pr.mins], ['n3', 'exam', 15]);
  await p.waitForFunction(() => document.querySelector('#hm-main,.route-path .pa,.route-today .ac-card'));
});
test('start | 查字及緊急求助都不必填資料', async p => {
  const lookup = byName(p, /查單字/);
  assert.ok(await lookup.isVisible());
  await lookup.click(); await visible(p, 'input.lk-q'); await p.click('#backBtn');
  await visible(p, '#nvSos'); assert.ok(await p.locator('#nvSos').isVisible());
  await p.click('#nvSos'); await visible(p, '.route-phrasebook a[href^="tel:"]');
  assert.equal(await p.evaluate(() => App.profile().placed), false);
});
test('home | 既有學員看到具體下一步，瀏覽首頁不改紀錄', async p => {
  await home(p);
  await p.evaluate(() => { Learn.record('v:駅', 2, { src: 'test', item: { jp: '駅', zh: '車站' } }); App.render(); });
  const before = await p.evaluate(() => JSON.stringify(App.state.learn));
  const action = await p.locator('#hm-main').innerText();
  assert.match(action, /練習|學習|接著|繼續/);
  assert.ok(await byName(p, /複習/).isVisible());
  await byName(p, /查單字/).click(); await visible(p, 'input.lk-q'); await p.click('#backBtn'); await visible(p, '#hm-main');
  assert.equal(await p.evaluate(() => JSON.stringify(App.state.learn)), before);
});
test('home | 回到自訂首頁仍可用自己的捷徑與原順序', async p => {
  await home(p);
  const original = await p.evaluate(() => {
    Object.assign(App.state.home, { layoutMode:'custom', lay3:{ order:['sample','today','rv'], hide:['sample','rv','watch','three','roll','song','quick','scenes','all','cont'] }, fav:['boot','song','pen','read','map'] });
    App.save(); App.render(); return JSON.stringify(App.state.home);
  });
  await p.reload(); await visible(p, '#hm-main');
  assert.deepEqual(await p.locator('.journey-tools [data-open]').evaluateAll(a => a.map(b => b.dataset.open)), ['boot','song','pen','read','map']);
  assert.equal(await p.locator('#hm-sample').count(), 0);
  assert.equal(await p.evaluate(() => JSON.stringify(App.state.home)), original);
});
test('layout | 大字模式不需進設定，字級跨頁保留', async p => {
  const size = byName(p, /放大字/);
  assert.ok(await size.isVisible(), '首頁能直接放大字');
  const before = await p.locator('#main p').first().evaluate(e => parseFloat(getComputedStyle(e).fontSize));
  await size.click();
  assert.ok(await p.locator('#main p').first().evaluate(e => parseFloat(getComputedStyle(e).fontSize)) > before);
  await p.reload(); await visible(p, '#ob-first'); assert.equal(await p.evaluate(() => App.state.ui.fs), 'l');
  await start(p); assert.equal(await p.evaluate(() => App.state.ui.fs), 'l');
  await p.click('#backBtn'); await visible(p, '#hm-main');
  await byName(p, /標準字/).click(); assert.equal(await p.evaluate(() => App.state.ui.fs), 'm');
});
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
test('layout | 窄螢幕、桌機、放大模式都讀得到操作與求助', async p => {
  for (const [width,height] of [[320,568],[375,812],[768,900],[810,980],[1280,850]]) {
    await resize(p,width,height);
    for (const fs of ['m','xl']) {
      await p.evaluate(f => App.setTheme(f === 'xl' ? 'dark' : 'light',null,f), fs);
      const sos = p.locator('#nvSos');
      assert.match(await sos.innerText(), /求助/, '求助要有中文');
      await fits(p, '首次 '+width+' '+fs);
      const box = await p.locator('#ob-first').boundingBox();
      if (fs === 'm') assert.ok(box.y + box.height <= height, '在第一屏開始 '+width);
    }
  }
  await home(p,'zero',['kana']);
  for (const width of [320,360,390,790,1024,1280]) {
    await resize(p,width,760); await fits(p, '首頁 '+width);
    const tabs = p.locator('#nav a:visible');
    if (width <= 768) assert.equal(await tabs.count(), 5);
    await p.locator('#hm-find').click(); await visible(p, '.lk-q');
    assert.match(await p.locator('#backBtn').innerText(),/返回/);
    await fits(p,'查詢 '+width);
    await p.click('#backBtn'); await visible(p, '#hm-main');
  }
});
test('layout | 導覽有文字、當前位置及可操作的字級', async p => {
  await home(p);
  assert.match(await p.locator('#nvMe').innerText(), /我的/);
  const nav = p.locator('#nav [aria-current=page]');
  assert.match(await nav.innerText(), /首頁/);
  assert.ok(await nav.evaluate(b=>parseFloat(getComputedStyle(b).fontSize) >= 15));
  await p.click('#nvMe'); await visible(p, '.route-me > *'); assert.match(await p.locator('#nvMe').innerText(),/設定/);
  await p.click('#nvMe'); await visible(p, '.st-index');
});
test('lesson | 初學者可以用按鈕完成一課，答對後仍能讀完', async p => {
  await start(p);
  for (const c of ['あ','い','う']) {
    await p.waitForFunction(k=>document.querySelector('.ac-card .ac-jp')?.textContent===k,c);
    const step = await textOf(p);
    assert.match(step, /跟著念|跟著讀|念一遍/);
    assert.match(await p.locator('.ac-say').first().innerText(), /聽|發音/);
    await fits(p,'字卡 '+c);
    await p.locator('.ac-dock .primary').click();
  }
  for (const [i,c] of ['あ','い','う'].entries()) {
    await visible(p, '.ac-opts button:not(:disabled)');
    assert.match(await textOf(p), /選.*讀音/);
    const choices = p.locator('.ac-opts [data-o]');
    const correct = ['a','i','u'][i];
    const labels = (await choices.allTextContents()).map(s=>s.trim());
    assert.deepEqual([...labels].sort(), ['a','i','u'], '第一課只用練過的讀音');
    await choices.nth(i===1 ? labels.findIndex(k=>k!==correct) : labels.indexOf(correct)).click();
    const fb = p.locator('.ac-fb'); await visible(p, '.ac-fb .ac-go');
    if (i===0) await p.waitForTimeout(900);
    assert.match(await fb.innerText(),i===1 ? /正確|答案/ : /答對/);
    assert.ok(await fb.locator('.ac-go').isVisible(),'讀完才換題');
    await fb.locator('.ac-go').click();
  }
  await visible(p, '#tdHome');
  assert.match(await textOf(p), /完成|練完/);
  assert.match(await textOf(p), /2\s*[/／]\s*3|3 題.*2 題/);
  await p.click('#tdHome'); await visible(p,'#hm-main');
  assert.equal(await p.evaluate(()=>App.state.today.tracks['zero:kana'].done),1);
  assert.equal(await p.evaluate(()=>Learn.get('kana:い').lapses)>0,true);
});
test('lesson | 已作答的字卡在離開和重開後不重複', async p => {
  await start(p); await p.click('.ac-dock .primary');
  await p.waitForFunction(()=>document.querySelector('.ac-card .ac-jp')?.textContent==='い');
  await p.click('#backBtn'); await p.locator('.modal-btns button').filter({hasText:/離開/}).click(); await visible(p,'#hm-main');
  await p.reload(); await visible(p,'#hm-main'); assert.match(await p.locator('#hm-main').innerText(),/繼續/);
  await p.click('#hm-main'); await visible(p,'.ac-card .ac-jp'); assert.equal(await p.locator('.ac-card .ac-jp').first().textContent(),'い');
  assert.equal(await p.evaluate(()=>Learn.get('kana:あ').reps),1);
});
test('lesson | 小螢幕字卡按鈕無遮擋，題目第一個選項按得到', async p => {
  await p.setViewportSize({width:320,height:568});
  await p.addInitScript(()=>{Object.defineProperty(window,'speechSynthesis',{value:undefined,configurable:true});});
  await p.reload(); await visible(p,'#ob-first');
  await start(p); await visible(p,'.ac-voice');
  assert.equal(await p.locator('#nav').isVisible(),false,'進行活動時固定下方按鈕需保有空間');
  const reachable = async sel => {
    const b = p.locator(sel).first(); await b.scrollIntoViewIfNeeded();
    const report = await b.evaluate(e=>{
      const r=e.getBoundingClientRect(), el=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
      return [e.contains(el),e.scrollHeight<=e.clientHeight+1,e.scrollWidth<=e.clientWidth+1];
    }); assert.deepEqual(report,[true,true,true],sel+' 無遮擋且文字不會溢出');
  };
  await reachable('.ac-say'); await reachable('.ac-dock .primary');
  await p.click('.ac-write summary'); await visible(p, '.ac-write .stk-svg'); await p.click('.ac-write summary');
  for (const char of ['あ','い','う']) {
    await p.waitForFunction(k=>document.querySelector('.ac-card .ac-jp')?.textContent===k,char);
    await p.click('.ac-dock .primary');
  }
  await visible(p,'.ac-opts button');
  await reachable('.ac-say'); await reachable('.ac-opts button');
  await p.locator('.ac-opts button').first().click(); await visible(p,'.ac-go'); await reachable('.ac-go');
});
test('lesson | 中途重開小測驗只會看到學過的讀音', async p => {
  await start(p);
  for (const char of ['あ','い','う']) {
    await p.waitForFunction(k=>document.querySelector('.ac-card .ac-jp')?.textContent===k,char);
    await p.click('.ac-dock .primary');
  }
  await p.locator('.ac-opts button').filter({hasText:/^a$/}).click(); await visible(p,'.ac-go');
  await p.reload(); await visible(p,'.ac-opts button');
  assert.deepEqual((await p.locator('.ac-opts [data-o]').allTextContents()).sort(),['a','i','u']);
  assert.match(await textOf(p), /第\s*2\s*題/);
});
const tab = (p, name) => p.locator('#nav a').filter({hasText:name}).first().click();
test('pages | 課程説明第一步、五十音可發音，旅遊可開手冊', async p => {
  await home(p,'zero',['kana']); await tab(p,'課程');
  await visible(p,'[data-ct=kana]'); await p.click('[data-ct=kana]');
  await visible(p,'[data-go=kana-quiz]');
  assert.match(await textOf(p),/點.*聽.*發音/);
  assert.match(await p.locator('.pa .cta .primary').innerText(),/學.*個發音/);
  await p.click('[data-ct=travel]'); await visible(p,'.tiles [data-pbc]');
  assert.match(await textOf(p),/放大.*看/);
  await p.click('[data-pbc=eat]'); await visible(p,'.route-phrasebook > *');
});
test('pages | 沒有複習資料時，從練習或複習都能開始上課', async p => {
  await home(p,'zero',['kana']); await tab(p,'練習'); await visible(p,'[data-rv]');
  assert.match(await p.locator('[data-rv]').innerText(),/今天的練習/);
  assert.equal(await p.locator('[data-dr]').count(),9);
  await p.click('[data-rv]'); await visible(p,'.ac-card .ac-jp');
  await p.click('#backBtn'); await visible(p,'#hm-main');
  await p.click('#hm-review'); await visible(p,'#rvLearn');
  assert.match(await p.locator('#rvLearn').innerText(),/今天的練習/);
  await p.click('#rvLearn'); await visible(p,'.ac-card .ac-jp');
});
test('pages | 辭典可直接查中文、使用範例、清除、返回與展開篩選', async p => {
  await home(p); await tab(p,'辭典'); await visible(p,'.kb-types');
  const search = p.locator('#main').getByRole('button',{name:/查單字和句子/});
  assert.ok(await search.isVisible(),'辭典頁內有查字入口');
  await search.click(); await visible(p,'.lk-q');
  const q=p.getByRole('searchbox',{name:/中文或日文/});
  assert.ok(await q.isVisible()); await byName(p,/^車站$/).click();
  assert.equal(await q.inputValue(),'車站'); await p.waitForFunction(()=>document.getElementById('lk-box').innerText.includes('駅'));
  await p.click('.lk-x'); assert.equal(await q.inputValue(),'');
  await q.fill('ありがとう'); await q.press('Enter'); await p.waitForFunction(()=>document.getElementById('lk-box').innerText.includes('謝謝'));
  await p.click('#backBtn'); await visible(p,'.kb-types');
  assert.ok(!(await p.locator('[data-lk]').first().isVisible()));
  await byName(p,/篩選/).click(); await visible(p,'.kb-fp'); await visible(p,'[data-lk]');
  await p.click('[data-lk=no]'); assert.ok(await p.locator('[data-lk=no][aria-pressed=true]').count());
  await p.click('.kb-fbtn'); assert.match(await p.locator('.kb-fbtn').innerText(),/還不會/);
});
test('pages | 我的先看到今天的進度，再展開月曆和詳細紀錄', async p => {
  await home(p); await p.click('#nvMe'); await visible(p,'.route-me > *');
  assert.match(await textOf(p), /今天還沒練習/);
  assert.equal(await p.locator('#my-wk:visible').count(),0);
  await p.locator('summary').filter({hasText:/學習紀錄/}).click(); await visible(p,'#my-wk');
  await p.selectOption('#my-wk','3'); await visible(p,'#my-wk');
  assert.equal(await p.evaluate(()=>App.state.weekDays),3);
  await p.click('#nvMe'); await visible(p,'.st-index');
  assert.match(await textOf(p), /每天練習時間/);
});
test('pages | 影音三個分頁的新增按鈕都看得懂', async p => {
  await home(p); await tab(p,'影音'); await visible(p,'.mbar');
  for(const [k,label] of [['videos','影片'],['songs','歌曲'],['read','文章']]) {
    await p.click('[data-media='+k+']');
    await visible(p,'.mbar [data-media='+k+'][aria-current=page]');
    assert.match(await p.locator('.mbar').innerText(),new RegExp('加入'+label));
  }
});
test('access | 旅遊手冊可點整句放大並用中文按鈕關閉', async p => {
  await byName(p,/旅行常用句/).click(); await visible(p,'.pb-row');
  const row=p.locator('.pb-row').first();
  assert.match(await row.innerText(),/聽發音/);
  assert.match(await row.innerText(),/放大/);
  assert.ok(await row.locator('[data-track]').evaluate(e=>parseFloat(getComputedStyle(e).fontSize)>=14));
  const jp=await row.locator('.jp').innerText();
  await row.locator('.zh').click(); await visible(p,'.pb-full');
  assert.equal(await p.locator('.pb-full .big').innerText(), jp);
  assert.match(await p.locator('.pb-full .x').innerText(),/關閉/);
  await p.click('.pb-full .x'); await p.locator('.pb-full').waitFor({state:'detached'});
  await row.locator('.pb-show').click(); await visible(p,'.pb-full .pb-fsay');
  await p.keyboard.press('Escape'); await p.locator('.pb-full').waitFor({state:'detached'});
  assert.equal(await p.evaluate(()=>App.profile().placed),false);
});
test('access | 小螢幕特大字點求助，撥號選項直接可見，測試不撥號',async p=>{
  await resize(p,320,568);await p.evaluate(()=>App.setTheme('dark',null,'xl'));
  await p.click('#nvSos'); await visible(p,'.pb-tel');
  const phones=p.locator('.pb-call'); assert.equal(await phones.count(),2);
  for (const call of await phones.all()) {
    const b=await call.boundingBox();
    assert.ok(b.x>=0 && b.x+b.width<=321 && b.y+b.height<=500,'緊急電話選項完整露出 '+JSON.stringify(b));
  }
  for(const btn of await p.locator('.pb-cats button,.pb-row:first-of-type .pb-act button').all()){
    const b=await btn.boundingBox(); if (b) assert.ok(b.width>=43 && b.height>=43, '手冊按鈕足夠大');
  }
});
test('access | 初學時按稍後再看，重看後有清楚的小測驗按鈕',async p=>{
  await start(p);await p.locator('.ac-dock button').filter({hasText:'稍後再看'}).click();
  for(const c of ['い','う']){
    await p.waitForFunction(a=>document.querySelector('.ac-card .ac-jp')?.textContent===a,c);
    await p.click('.ac-dock .primary');
  }
  await visible(p,'#acNext');
  assert.equal(await p.locator('.ac-card .ac-jp').first().innerText(),'あ');
  assert.match(await p.locator('#acNext').innerText(), /小測驗/);
  await p.click('#acNext');await visible(p,'.ac-opts');
});
test('access | 五十音表保留六欄的可點空間，字和行首都好按',async p=>{
  await resize(p,320,568);await p.evaluate(()=>App.setTheme('dark',null,'xl'));await home(p,'zero',['kana']);
  await tab(p,'課程');await visible(p,'.kt-row');
  for(const b of await p.locator('.kt-g button').all()){
    const a=await b.boundingBox();
    assert.ok(a.width>=43&&a.x>=0&&a.x+a.width<=321,'按鈕尺寸 '+JSON.stringify(a));
  }
});
test('simple | 首頁只先給下一步、複習和查字，更多功能可打開',async p=>{
  await home(p,'zero',['kana']);
  assert.equal(await p.locator('[data-theme-sc]:visible').count(),0,'主題卡預設收起');
  assert.equal(await p.locator('.journey-tools [data-open]:visible').count(),0);
  await p.locator('.easy-more summary').first().click();
  await visible(p,'[data-theme-sc]'); await visible(p,'.journey-tools [data-open]');
  await p.click('#hm-edit');await visible(p,'.hm-edp');
  await p.click('#hm-edit');await visible(p,'#hm-main');
});
test('simple | 字典放大時只先選單字或文法，其他六類可以展開',async p=>{
  await resize(p,320,568);await p.evaluate(()=>App.setTheme('dark',null,'xl'));await home(p);await tab(p,'辭典');
  await visible(p,'.kb-types');
  assert.equal(await p.locator('.kb-types [data-type]:visible').count(),2);
  const more=p.getByRole('button',{name:'更多分類'});
  await more.click();assert.equal(await p.locator('.kb-types [data-type]:visible').count(),8);
  await p.click('[data-type=conj]');await visible(p,'.kb-types [data-type=conj][aria-current=page]');
  await p.click('[data-type=word]');await visible(p,'.kb-types [data-type=word][aria-current=page]');
  await p.click('.kb-fbtn');await visible(p,'.kb-fg');
  assert.ok(await p.locator('.kb-fg').evaluate(e=>e.getBoundingClientRect().y<innerHeight-140),'開啟篩選後能直接看到內容');
});
test('simple | 程度代號有白話說明，課程提供下一個可點的動作',async p=>{
  await home(p,'n5',['exam']);await tab(p,'課程');await p.click('[data-ct=exam]');
  await visible(p,'.cov');assert.match(await textOf(p), /初級|入門|最基礎/);
  await p.click('[data-ct=grammar]');await visible(p,'.gl-list');
  assert.match(await textOf(p),/初級|入門|最基礎/);
  await p.click('[data-ct=work]');await visible(p,'[data-bz]');
  assert.match(await textOf(p),/先.*單字|先.*主題/);
});
test('simple | 小手機選課程不必拉到最底才看到開始按鈕',async p=>{
  await resize(p,320,568);await p.click('#ob-choose');await visible(p,'#ob-go');
  const b=p.locator('#ob-go');
  for(const mode of ['pre','exam','work','trip','song','kana']){
    await p.click('[data-mode='+mode+']');
    const rect=await b.boundingBox(); assert.ok(rect.y+rect.height<=568,'按鈕在畫面內 '+mode);
  }
  await b.click(); await visible(p,'.kt-g');
});
test('simple | 練習中可直接求助，返回繼續且不重複記分',async p=>{
  await start(p); await p.click('.ac-dock .primary');
  await p.waitForFunction(()=>document.querySelector('.ac-card .ac-jp')?.textContent==='い');
  const before=await p.evaluate(()=>JSON.stringify(App.state.learn));
  await p.click('#nvSos'); await visible(p,'.pb-tel'); await p.click('#backBtn');
  await visible(p,'.ac-card .ac-jp');assert.equal(await p.locator('.ac-card .ac-jp').first().textContent(),'い');
  assert.equal(await p.evaluate(()=>JSON.stringify(App.state.learn)),before);
});
// 測試執行器
const only = process.argv[2] || '';
const selected = cases.filter(c => !only || c.name.startsWith(only));
assert.ok(selected.length, '沒有選到任何測試');
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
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
      const p = await ctx.newPage(); p.setDefaultTimeout(8000);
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
