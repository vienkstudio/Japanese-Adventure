import assert from 'node:assert/strict';
import { test, byName, visible, start, home, textOf, resize, fits, tab, runCases } from './ui-fixture.mjs';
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
  assert.match(action, /上課|複習/);
  await p.waitForFunction(()=>/第 1 課/.test(document.querySelector('#main').innerText));
  await tab(p,'查詢'); await visible(p, 'input.lk-q'); await tab(p,'首頁'); await visible(p, '#hm-main');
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
    await p.evaluate(()=>App.go('lookup',{focus:1})); await visible(p, '.lk-q');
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
  {const px=await nav.evaluate(b=>parseFloat(getComputedStyle(b).fontSize));assert.ok(px>=15,'底列字級 '+px);}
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
test('pages | 課程說明第一步、五十音可發音，旅遊可開手冊', async p => {
  await home(p,'zero',['kana']); await tab(p,'課程');
  await visible(p,'[data-ct=kana]'); await p.click('[data-ct=kana]');
  await visible(p,'[data-go=kana-quiz]');
  assert.match(await textOf(p),/點.*聽.*發音/);
  assert.match(await p.locator('.pa .ls-plan').innerText(),/五個母音[\s\S]*開始上課/);
  await p.click('[data-ct=travel]'); await visible(p,'[data-pbc]');
  assert.match(await textOf(p),/放大.*看/);
  await p.click('[data-pbc=must]'); await visible(p,'.route-phrasebook > *');
});
test('pages | 沒有複習資料時，從練習或複習都能開始上課', async p => {
  await home(p,'zero',['kana']); await tab(p,'練習'); await visible(p,'[data-rv]');
  assert.match(await p.locator('[data-rv]').innerText(),/接著上課/);
  assert.equal(await p.locator('[data-dr]').count(),9);
  await p.click('[data-rv]'); await visible(p,'.ls-teach'); assert.match(await textOf(p),/あ/);
  await p.click('#backBtn'); await visible(p,'[data-rv]');
  await p.click('[data-play-now=review]'); await visible(p,'#rvLearn');
  assert.match(await p.locator('#rvLearn').innerText(),/接著上課/);
  await p.click('#rvLearn'); await visible(p,'.ls-teach');
});
test('pages | 辭典可直接查中文、使用範例、清除、返回與展開篩選', async p => {
  await home(p); await tab(p,'查詢'); await visible(p,'.lk-q');
  assert.deepEqual((await p.locator('[data-query]').allTextContents()),['查字','辭典','旅遊手冊']);
  const q=p.getByRole('searchbox',{name:/中文或日文/});
  assert.ok(await q.isVisible()); await byName(p,/^車站$/).click();
  assert.equal(await q.inputValue(),'車站'); await p.waitForFunction(()=>document.getElementById('lk-box').innerText.includes('駅'));
  await p.click('.lk-x'); assert.equal(await q.inputValue(),'');
  await q.fill('ありがとう'); await q.press('Enter'); await p.waitForFunction(()=>document.getElementById('lk-box').innerText.includes('謝謝'));
  await p.click('[data-query=phrasebook]'); await visible(p,'.pb-row');
  await p.click('[data-query=kb]'); await visible(p,'.kb-types');
  assert.ok(!(await p.locator('[data-lk]').first().isVisible()));
  await byName(p,/篩選/).click(); await visible(p,'.kb-fp'); await visible(p,'[data-lk]');
  await p.click('[data-lk=no]'); assert.ok(await p.locator('[data-lk=no][aria-pressed=true]').count());
  await p.click('.kb-fbtn'); assert.match(await p.locator('.kb-fbtn').innerText(),/還不會/);
});
test('pages | 我的先看到今天的進度，再展開月曆和詳細紀錄', async p => {
  await home(p); await p.click('#nvMe'); await visible(p,'.route-me .easy-next h2');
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
test('simple | 首頁只先給下一步、新聞和進度，更多功能可打開',async p=>{
  await home(p,'zero',['kana']);
  assert.equal(await p.locator('[data-theme-sc]:visible').count(),0,'主題卡預設收起');
  assert.equal(await p.locator('.journey-tools [data-open]:visible').count(),0);
  await p.locator('.easy-more summary').first().click();
  await visible(p,'[data-theme-sc]'); await visible(p,'.journey-tools [data-open]');
  await p.click('#hm-edit');await visible(p,'.hm-edp');
  await p.click('#hm-edit');await visible(p,'#hm-main');
});
test('simple | 辭典放大時只先選單字或文法，其他六類可以展開',async p=>{
  await resize(p,320,568);await p.evaluate(()=>App.setTheme('dark',null,'xl'));await home(p);await tab(p,'查詢');await p.click('[data-query=kb]');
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
  await p.click('[data-ct=work]');await visible(p,'.ls-lead[data-subject=work]');
  // 不靠一段操作說明，直接驗證課程表與「開始上課」的結果。
  assert.match(await p.locator('.ls-plan').innerText(),/自我介紹|名片/);
  assert.ok(await p.locator('[data-lesson-id]:visible').count()>=24);assert.equal(await p.locator('[data-u]').count(),0,'只有一份課程表');
  await p.click('#ls-start');await visible(p,'.ls-teach');
  assert.match(await textOf(p),/名片|名刺/);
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
test('levels | 文法五級不用左右滑，日檢級別和進度不壓在圖上',async p=>{
  await resize(p,320,568);await p.evaluate(()=>App.setTheme('dark',null,'xl'));await home(p,'n5',['exam']);
  await p.evaluate(()=>App.go('path',{tab:'grammar'}));await visible(p,'.gl-list [data-glv="N1"]');
  const tabs=await p.locator('.gl-list [data-glv]').evaluateAll(xs=>xs.map(x=>{const b=x.getBoundingClientRect();return b.width>=44 && b.height>=44 && b.left>=0 && b.right<=innerWidth}));
  assert.deepEqual(tabs,[true,true,true,true,true]);await p.click('[data-glv="N1"]');
  await p.evaluate(()=>App.go('path',{tab:'exam'}));await visible(p,'.cov');
  assert.ok(await p.locator('.cov').first().evaluate(x=>{
    const img=x.querySelector('svg').getBoundingClientRect(),t=x.querySelector('div').getBoundingClientRect(),z=x.getBoundingClientRect();
    return (img.right<=t.left+1||img.bottom<=t.top+1||img.left>=t.right-1) && t.bottom<=z.bottom+1;
  }));
});
test('levels | 特大字的刷新按鈕完整顯示，平板的今日短文標題不裁掉',async p=>{
  await resize(p,320,568);await p.evaluate(()=>App.setTheme('dark',null,'xl'));await home(p,'n5',['fun']);
  await p.evaluate(()=>App.go('songs'));await visible(p,'#sgRefresh');
  assert.ok(await p.locator('#sgRefresh').evaluate(b=>b.getBoundingClientRect().width>=80 && b.getBoundingClientRect().height>=44));
  await resize(p,768,880);await p.evaluate(()=>App.go('read'));await visible(p,'.mhero');
  assert.ok(await p.locator('.mhero').first().evaluate(b=>b.scrollHeight<=b.clientHeight+2));
});
await runCases();
