import assert from 'node:assert/strict';
import {test,visible,home,textOf,resize,fits,tab,runCases} from './ui-fixture.mjs';

const hop=async(p,k)=>{await p.click('[data-hop="'+k+'"]');};
const saved=p=>p.evaluate(()=>Learn.savedCards().map(x=>x.jp));
test('route | 從首頁進地圖、遊戲、工具、五十音，少走選單，不把每次換頁塞進返回歷史',async p=>{
  await home(p,'zero',['kana']);await resize(p,320,660);
  await visible(p,'.study-hops');const before=await p.evaluate(()=>history.length);
  for(const [k,sel] of [['map','#jp-mapbox'],['games','#gm-chain'],['tools','#lkQuery'],['kana','#ls-start']]){
    await hop(p,k);await visible(p,sel);await fits(p,k);
    assert.equal(await p.locator('.study-hops').count(),1);
    assert.equal(await p.locator('.study-hops button').count(),4);
    for(const b of await p.locator('.study-hops button').all())assert.ok((await b.boundingBox()).height>=44);
  }
  assert.ok(await p.evaluate(()=>history.length)<=before+2);
  await p.goBack();await visible(p,'#hm-main');
  await tab(p,'練習');await visible(p,'[data-rv]');await hop(p,'map');await visible(p,'#jp-next');
  await p.click('#jp-chat');await visible(p,'.ct-line');await p.click('#backBtn');await visible(p,'#jp-mapbox');
  await p.click('#jp-teach');await visible(p,'.ls-teach');assert.match(await textOf(p),/便利商店/);
});
test('range | 選片假名後，能直接手寫、存字卡、上該行的課，再回到同一個字',async p=>{
  await home(p,'zero',['kana']);await p.evaluate(()=>App.go('path',{tab:'kana'}));await visible(p,'.kt');
  await hop(p,'kana');await p.click('[data-ksc="k"]');await p.click('.kt-c[data-ks="か"]');
  await visible(p,'.kt-st [data-kt-write]');await p.click('[data-kt-write]');await visible(p,'.ls-wh b');
  assert.equal(await p.locator('.ls-wh b').innerText(),'カ');await p.click('[data-nx]');
  await visible(p,'.kt-st');assert.equal(await p.locator('.kt-c.say .g').innerText(),'カ');
  await p.click('.kt-st [data-card-id]');assert.ok((await saved(p))[0].includes('カ'));
  await p.click('[data-kt-course]');await visible(p,'.ls-term');
  assert.match(await p.locator('.ls-term').innerText(),/か[\s\S]*カ/);
  await p.click('#ls-next');await p.click('#ls-cards');await visible(p,'#cCard');
  await p.click('[data-resume-lesson]');await visible(p,'.ls-term');assert.match(await p.locator('.ls-term').innerText(),/き/);
  await p.click('#backBtn');await visible(p,'.kt-st');await fits(p,'課後五十音表');
});
test('cards | 店員的單字可直接在遊戲出題，從工具、地圖和字卡都能回到未完的旅遊課',async p=>{
  await home(p);await p.evaluate(()=>App.go('path',{tab:'travel'}));await visible(p,'#ls-start');await p.click('#ls-start');
  await visible(p,'.ls-prompt [data-word]');await p.locator('.ls-prompt [data-word]').filter({hasText:'温'}).first().click();
  await p.click('[data-card-save]');await p.keyboard.press('Escape');await p.click('#ls-next');
  await p.click('#ls-list');await visible(p,'.ls-lead');await tab(p,'練習');await visible(p,'[data-rv]');
  await hop(p,'tools');await visible(p,'#lkQuery');await p.click('[data-open-saved]');await visible(p,'#cCard');
  assert.equal(await p.inputValue('#deck-picker'),'saved');await p.click('#backBtn');await visible(p,'#lkQuery');
  await hop(p,'games');await visible(p,'#gm-cards');
  assert.match(await p.locator('#gm-cards').innerText(),/1/);
  await p.click('#gm-cards');await visible(p,'.ac-opts button');assert.match(await textOf(p),/加熱/);
  await p.locator('.ac-opts button').filter({hasText:'温める'}).first().click();await visible(p,'.ac-opts button.ok');
  assert.deepEqual(await saved(p),['温める']);
  await p.evaluate(()=>App.go('play'));await visible(p,'#jp-mapbox');await p.click('[data-resume-lesson]');
  await visible(p,'.ls-teach');assert.match(await textOf(p),/不用，這樣就好/);
});
test('world | 地圖店員開口時可以點字，按字不會代替玩家購物或送出回答',async p=>{
  await home(p,'zero',['kana']);await p.evaluate(()=>App.go('play'));await visible(p,'#jp-next');
  await p.click('#jp-next');await visible(p,'#wd-quick');
  const prev=await p.evaluate(()=>JSON.stringify([App.state.xp,App.state.world.stamps,App.state.world.qn]));
  await p.locator('.wd-bub [data-word]').first().click();await visible(p,'.wc-detail');
  await p.click('[data-card-save]');await visible(p,'[data-card-deck]');await p.keyboard.press('Escape');
  assert.equal((await saved(p)).length,1);
  assert.equal(await p.evaluate(()=>JSON.stringify([App.state.xp,App.state.world.stamps,App.state.world.qn])),prev);
});
test('speed | 日檢課程在背景整理例句，快速換頁不會跳回去',async p=>{
  await home(p,'n5',['exam']);let workers=0;
  p.on('worker',w=>{if(w.url().includes('study-worker'))workers++;});
  await p.evaluate(()=>{App.go('path',{tab:'exam'});});
  await visible(p,'#ls-start');await p.click('#ls-start');await visible(p,'.ls-teach');
  await p.click('#ls-list');await visible(p,'.ls-lead');
  await tab(p,'練習');await visible(p,'[data-rv]');await hop(p,'games');await visible(p,'#gm-chain');
  await p.evaluate(()=>Path.examNeed('N5'));
  assert.equal(workers,1);assert.equal(await p.evaluate(()=>typeof window.JPText?.tokenize),'undefined');
  assert.equal(await p.locator('#gm-chain').isVisible(),true);
});
test('network | 地圖資源能同時下載，下載中換頁的結果由最後一次點選決定',async p=>{
  await home(p,'zero',['kana']);
  let first=0,seen=new Set(),burst=0;
  await p.route(/\/(?:world-art|shop-scene|world-quest|world|loan|scenes-1|scenes-2|scene-ext|phrase)\.js$/,async r=>{
    seen.add(r.request().url());
    if(!first){first=Date.now();await new Promise(ok=>setTimeout(ok,350));burst=seen.size;}
    await r.continue().catch(()=>{});
  });
  await p.evaluate(()=>App.go('play'));await visible(p,'#jp-mapbox');
  assert.ok(burst>=3,'第一個檔案還在下載時，同時有 '+burst+' 個檔案在讀取');
  await p.evaluate(()=>{App.go('lookup');App.go('path',{tab:'work'});App.go('games');});
  await visible(p,'#gm-chain');await p.waitForLoadState('networkidle');await visible(p,'#gm-chain');
});
test('usability | 一進地圖可選地區，東京進入後能回地圖，旅程紀錄不會把整句排入單字複習',async p=>{
  await home(p,'zero',['kana']);
  await p.evaluate(()=>App.go('play'));await visible(p,'#jp-mapbox');
  const pos=await p.locator('#jp-mapbox').boundingBox();
  assert.ok(pos.y+pos.height<=p.viewportSize().height-62,'不用往下捲才能看到日本地圖 '+JSON.stringify(pos));
  await p.click('.jp-node[data-r="tokyo"]');await visible(p,'#wd');await p.click('#backBtn');await visible(p,'#jp-mapbox');
  assert.equal(await p.evaluate(()=>Object.keys(App.state.learn||{}).filter(id=>id.startsWith('p:')).length),0);
});
test('paint | 舊日檢入口在例句引擎還沒準備好時已可進入，例句稍後能使用',async p=>{
  await home(p,'n5',['exam']);
  let release;const ready=new Promise(r=>{release=r;});
  await p.route('**/js/study-worker.js',async route=>{await ready;await route.continue().catch(()=>{});});
  try{
    await p.evaluate(()=>App.go('path-unit',{id:'n5-u1'}));
    await p.locator('#pa-start').waitFor({state:'visible',timeout:3000});
  }finally{release();}
  await p.evaluate(()=>Path.examNeed('N5'));
  assert.ok(await p.evaluate(()=>Path.unit('n5-u1').items.some(it=>it.type==='vocab'&&it.ex?.length)));
  await p.click('#pa-start');await visible(p,'.ac-card');
});
test('pair | 五十音和遊戲共用本課，平片假名配對能續玩、回原字，只領一次活動獎勵',async p=>{
  await home(p,'zero',['kana']);await hop(p,'kana');await visible(p,'#ls-start');
  await p.click('#ls-start');await visible(p,'.ls-teach');await p.click('#ls-next');await p.click('#ls-next');
  const read=()=>p.locator('.ls-teach .ls-term').innerText(),original=await read();
  const before=await p.evaluate(()=>[App.state.lessons.progress['kana-k1'].i,Learn.dueCount(),Partner.status().total]);
  assert.equal(await p.locator('#ls-match').count(),1);
  await p.click('#ls-match');await visible(p,'.ls-match');await resize(p,320,640);await fits(p,'本課配對');
  const left=p.locator('[data-pair-left]'),right=p.locator('[data-pair-right]');
  assert.equal(await left.count(),3);
  const mapping={あ:'ア',い:'イ',う:'ウ',え:'エ',お:'オ'};
  const pick=async i=>{
    const x=await left.nth(i).getAttribute('data-pair-left');
    const a=await left.nth(i).locator('span').innerText();
    const b=right.and(p.locator('[data-pair-right="'+x+'"]'));
    assert.equal(await b.locator('span').innerText(),mapping[a]);await left.nth(i).click();await b.click();
  };
  const id=await left.first().getAttribute('data-pair-left');
  await left.first().click();await p.locator('[data-pair-right]:not([data-pair-right="'+id+'"])').first().click();
  assert.match(await p.locator('.ls-m-note').innerText(),/再試/);assert.equal(await p.locator('.ls-hit').count(),0);
  await pick(0);assert.equal(await p.locator('.ls-hit').count(),2);
  await p.reload();await visible(p,'.ls-match');assert.equal(await p.locator('.ls-hit').count(),2);
  await p.click('#lm-back');await visible(p,'.ls-teach');assert.equal(await read(),original);
  await p.click('#ls-list');await visible(p,'.ls-lead');await hop(p,'games');await visible(p,'#gm-match');
  await p.click('#gm-match');await visible(p,'.ls-match');assert.equal(await p.locator('.ls-hit').count(),2);
  await pick(1);await pick(2);await visible(p,'#lm-again');assert.match(await textOf(p),/配對完成/);
  const get=()=>p.evaluate(()=>[App.state.lessons.progress['kana-k1'].i,Learn.dueCount(),Partner.status().total]);
  assert.deepEqual(await get(),[before[0],before[1],before[2]+1]);
  const gained=await p.evaluate(()=>App.state.xp);await p.reload();await visible(p,'#lm-again');
  await p.click('#lm-again');for(let i=0;i<3;i++)await pick(i);
  assert.equal(await p.evaluate(()=>App.state.xp),gained);await p.click('#lm-back');await visible(p,'.ls-teach');
  assert.equal(await read(),original);assert.deepEqual(await get(),[before[0],before[1],before[2]+1]);
});
test('bridge | 旅遊課帶到同類店家的地圖，進店、對話和點字後仍可回原課',async p=>{
  await home(p,'n5',['travel']);
  await p.evaluate(()=>App.go('lesson',{id:'tr-ramen',tab:'travel',lv:'N5'}));await visible(p,'.ls-teach');
  await p.click('#ls-next');const before=await p.locator('.ls-term').innerText();
  assert.equal(await p.locator('#ls-map').count(),1);await p.click('#ls-map');
  await visible(p,'#jp-teach');assert.match(await p.locator('.jp-learn').innerText(),/拉麵/);
  await p.click('#jp-chat');await visible(p,'.ct-line');assert.match(await textOf(p),/拉麵/);
  await p.click('#backBtn');await visible(p,'#jp-mapbox');await p.click('#jp-next');await visible(p,'#wd-sinfo');
  assert.equal(await p.evaluate(()=>App.state.world.at.s),'yokohama-ramen');
  await p.click('.wd-bub [data-word]');await visible(p,'.wc-detail');await p.keyboard.press('Escape');
  await p.click('#backBtn');await visible(p,'#jp-mapbox');await p.click('[data-resume-lesson]');
  await visible(p,'.ls-teach');assert.equal(await p.locator('.ls-term').innerText(),before);
  const bad=await p.evaluate(()=>Path.PACKS.filter(pack=>!WORLD.regions.some(r=>r.shops.some(([,s])=>s===Path.shopFor(pack)))).map(x=>x.id));
  assert.deepEqual(bad,[]);
});
test('pairAll | 每一科配對均用當課教材，句子能點詞，不重複選項、不把句子當單字',async p=>{
  await home(p,'n5',['exam']);
  for(const [tab,id,lv] of [['travel','tr-konbini','N5'],['grammar','n5-1','N5'],['exam','n1-u1','N1'],['work','bz-intro-1','N4']]){
    await p.evaluate(([tab,id,lv])=>App.go('lesson',{tab,id,lv,match:true}),[tab,id,lv]);
    await visible(p,'.ls-room');assert.equal(await p.locator('.ls-match').count(),1,tab);
    const pts=await p.locator('[data-pair-left]').evaluateAll(bs=>bs.map(b=>b.dataset.pairLeft));
    assert.ok(pts.length>=2);
    const texts=await p.locator('[data-pair-right] span').allTextContents();
    assert.equal(new Set(texts).size,pts.length);
    for(const k of pts){await p.click('[data-pair-right="'+k+'"]');await p.click('[data-pair-left="'+k+'"]');}
    await visible(p,'#lm-again');await fits(p,'完成配對 '+tab);
    if(tab==='travel'){
      await p.click('.ls-m-recap [data-word]');await visible(p,'.wc-detail');await p.click('[data-card-save]');await p.keyboard.press('Escape');
      assert.equal(await p.evaluate(()=>Learn.savedCards().length),1);assert.equal(await p.evaluate(()=>Object.keys(App.state.learn).some(k=>k.startsWith('p:'))),false);
    }
    assert.equal(await p.evaluate(id=>App.isCleared('lesson:'+id),id),false);
  }
});
test('mapMobile | 小螢幕大字有上次進度時，五個地區都能直接點，不被底部導覽或定位符蓋到',async p=>{
  await home(p,'zero',['kana']);await resize(p,320,640);
  await p.evaluate(()=>{App.setTheme('dark',null,'xl');App.go('lesson',{id:'tr-konbini',tab:'travel',lv:'N5'});});
  await visible(p,'.ls-teach');await p.click('#ls-map');await visible(p,'#jp-next');await p.click('#jp-next');await visible(p,'#wd-sinfo');
  await p.click('#backBtn');await visible(p,'.jp-node.here');
  for(const [w,h] of [[320,640],[360,688],[375,740],[375,780],[390,844],[414,780],[414,816],[430,900]]){
    await resize(p,w,h);
    // 從店家返回會復原上次捲動。驗收本文第一屏，以頁首為準。
    await p.evaluate(()=>window.scrollTo(0,0));
    const all=await p.locator('.jp-node').evaluateAll(nodes=>nodes.map(n=>{
      const b=n.getBoundingClientRect(),nav=document.querySelector('#nav').getBoundingClientRect();
      const hit=document.elementFromPoint(b.left+b.width/2,b.bottom-4);
      return [n.dataset.r,b.bottom<=nav.top,n.scrollWidth<=n.clientWidth+2,n.contains(hit)];
    }));
    assert.equal(all.length,5);
    assert.deepEqual(all.filter(r=>!r.slice(1).every(Boolean)),[],w+'x'+h+' '+JSON.stringify(all));
  }
});
test('direct | 地圖點詞、重聽與問路分開。按「直接問」就看見店員回答，無需重排或闖關',async p=>{
  await home(p,'zero',['kana']);await resize(p,320,660);
  await p.evaluate(()=>{App.setTheme('dark','mono','xl');App.go('play',{r:'tokyo',d:'ueno',s:'ueno-konbini'});});
  await visible(p,'#wd-quick');
  const state=()=>p.evaluate(()=>JSON.stringify([App.state.xp,App.state.world.stamps,App.state.world.qn,App.state.world.cards]));
  const prev=await state();
  assert.equal(await p.locator('.wd-quick button button').count(),0);
  assert.equal(await p.locator('#wd-quick').textContent(),'直接問');
  await visible(p,'.wd-quick [data-word]');
  const line=await p.locator('.wd-quick .wc-line').evaluate(el=>{const d=el.cloneNode(true);d.querySelectorAll('rt,rp').forEach(n=>n.remove());return d.textContent;});
  await p.locator('.wd-quick [data-word]').first().click();await visible(p,'.wc-detail');
  assert.ok((await p.locator('.wc-detail blockquote').textContent()).includes(line));
  await p.click('[data-card-save]');await visible(p,'[data-card-deck]');await p.keyboard.press('Escape');
  await p.click('#wd-quick-hear');assert.equal(await state(),prev);
  await p.click('#wd-quick');await visible(p,'#wd-ok');await visible(p,'.wd-bub [data-word]');
  assert.equal(await p.locator('.wd-build').count(),0);
  assert.equal(await p.evaluate(()=>Object.keys(App.state.learn||{}).filter(id=>id.startsWith('p:')).length),0);
  await p.locator('.wd-bub [data-word]').first().click();await visible(p,'.wc-detail');await p.keyboard.press('Escape');
  await p.click('#wd-ok');await visible(p,'#wd-quick');
  const next=JSON.parse(await state()),pre=JSON.parse(prev);
  assert.deepEqual([next[0],next[1],next[3]],[pre[0],pre[1],pre[3]]);
  assert.equal(next[2]['ueno-konbini'],(pre[2]['ueno-konbini']||0)+1);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
});
test('direct | 自選組句仍有答錯提示和重試，答錯不會把問句放進字卡或排入複習',async p=>{
  await home(p,'zero',['kana']);await p.evaluate(()=>App.go('play',{r:'tokyo',d:'ueno',s:'ueno-konbini'}));
  await visible(p,'#wd-quick');await p.click('#wd-quick-build');await visible(p,'.wd-build');
  await p.locator('.wd-bank button').filter({hasText:'いくらですか'}).click();
  while(await p.locator('.wd-bank button').count())await p.locator('.wd-bank button').first().click();
  await p.click('#wd-say');await visible(p,'.wd-fb.ng');
  assert.deepEqual(await p.evaluate(()=>Object.keys(App.state.learn||{}).filter(id=>id.startsWith('p:'))),[]);
  assert.equal((await saved(p)).length,0);
  await p.click('#wd-clr');assert.ok(await p.locator('.wd-bank button').count()>=3);
});
test('switch | 慢下載時四個捷徑仍能按，重新選擇後保留最後一頁，返回一次回到首頁',async p=>{
  await home(p,'zero',['kana']);await resize(p,320,640);
  let release;
  const gate=new Promise(ok=>{release=ok;});
  await p.route(/\/(?:world-quest|games|lookup)\.js$/,async r=>{
    await gate;await r.continue().catch(()=>{});
  });
  const before=await p.evaluate(()=>history.length);
  try{
    for(const [key,title] of [['map','地圖'],['games','遊戲'],['tools','工具']]){
      await hop(p,key);
      await p.locator('[data-hop="'+key+'"][disabled]').waitFor({state:'visible',timeout:1500});
      assert.equal(await p.locator('[data-hop]').count(),4);
      assert.match(await p.locator('#main [role="status"]').first().innerText(),new RegExp(title));
      await fits(p,'等待'+title);
    }
    await hop(p,'kana');await visible(p,'#ls-start');
    const pos=await p.locator('[data-hop="map"]').boundingBox();
    assert.ok(pos.y<135,'捷徑位置應固定在上方 '+pos.y);
    assert.equal(await p.locator('[data-hop]').count(),4);
    await hop(p,'kana');await visible(p,'.kt-c');
    const top=await p.locator('#top').boundingBox();
    const title=await p.getByRole('heading',{name:'五十音表',exact:true}).boundingBox();
    const bottom=await p.locator('#nav').boundingBox();
    const first=await p.locator('.kt-c').first().boundingBox();
    assert.ok(title.y>=top.y+top.height-1&&title.y<135,'標題在頁首下方 '+title.y);
    assert.ok(first.y>title.y&&first.y+first.height<bottom.y,'第一列完全可見 '+first.y);
  }finally{release();}
  await p.waitForLoadState('networkidle');await visible(p,'.kt');
  assert.ok(await p.evaluate(()=>history.length)<=before+1);
  await p.goBack();await visible(p,'#hm-main');
});
test('switchKana | 兩份假名教材和課程程式一起下載，教材慢時能直接切到遊戲',async p=>{
  await home(p,'zero',['kana']);let release;
  const gate=new Promise(ok=>{release=ok;}),seen=new Set();
  await p.route(/\/(?:kana-data|kana-lesson|lesson-room)\.js$/,async r=>{
    seen.add(new URL(r.request().url()).pathname.split('/').pop());
    await gate;await r.continue().catch(()=>{});
  });
  try{
    await hop(p,'kana');
    await p.locator('[data-hop="kana"][disabled]').waitFor({state:'visible',timeout:1800});
    for(let i=0;i<30&&seen.size!==3;i++) await p.waitForTimeout(50);
    assert.equal(seen.size,3,[...seen].join(','));
    await hop(p,'games');await visible(p,'#gm-chain');
  }finally{release();}
  await p.waitForLoadState('networkidle');await visible(p,'#gm-chain');
  await hop(p,'kana');await visible(p,'.kt-c');
});
test('switchError | 載入失敗也可直接選另一頁，稍後再進原頁能恢復',async p=>{
  await home(p,'zero',['kana']);const fail=r=>r.abort();
  await p.route('**/js/world-quest.js',fail);
  await hop(p,'map');await visible(p,'[data-load-retry]');
  assert.equal(await p.locator('[data-hop]').count(),4);
  await p.unroute('**/js/world-quest.js',fail);
  await hop(p,'tools');await visible(p,'#lkQuery');
  await hop(p,'map');await visible(p,'#jp-mapbox');await fits(p,'再次開啟');
});
test('switchResume | 上了一半的旅遊課，從五十音捷徑也能回到原來那句',async p=>{
  await home(p);await p.evaluate(()=>App.go('path',{tab:'travel'}));await p.click('#ls-start');
  await visible(p,'.ls-prompt');await p.click('#ls-next');
  assert.match(await textOf(p),/不用，這樣就好/);
  await p.click('#ls-list');await visible(p,'.ls-lead');await tab(p,'練習');
  await hop(p,'kana');await visible(p,'.kt-c');
  const back=p.locator('[data-resume-lesson]');
  assert.equal(await back.count(),1);
  assert.match(await back.innerText(),/便利商店/);
  await back.click();await visible(p,'.ls-prompt');assert.match(await textOf(p),/不用，這樣就好/);
});
test('switchText | 放大字體後仍可同時看到「五十音表」標題和第一列，不必微調捲軸',async p=>{
  await home(p,'zero',['kana']);await resize(p,320,640);
  await p.evaluate(()=>document.documentElement.style.fontSize='24px');
  await hop(p,'kana');await visible(p,'.kt-c');
  await hop(p,'kana');
    const top=await p.locator('#top').boundingBox();
  const title=await p.getByRole('heading',{name:'五十音表',exact:true}).boundingBox();
  const bottom=await p.locator('#nav').boundingBox();
  const first=await p.locator('.kt-c').first().boundingBox();
  assert.ok(title.y>=top.y+top.height-1&&title.y<135,'標題在頁首下方 '+title.y);
  assert.ok(first.y>title.y&&first.y+first.height<bottom.y,'第一列完全可見 '+first.y);
});
test('largeJump | 320 寬放大字時，四個常用頁面可看完整回課名稱，假名上課按鈕在首屏',async p=>{
  await home(p,'zero',['kana']);await resize(p,320,640);
  await p.evaluate(()=>{App.setTheme('dark',null,'xl');App.go('lesson',{id:'tr-konbini',tab:'travel',lv:'N5'});});
  await visible(p,'.ls-teach');await p.evaluate(()=>App.go('home'));
  const errors=[];
  for(const [key,s] of [['games','#gm-chain'],['tools','#lkQuery'],['map','#jp-mapbox'],['kana','#ls-start']]){
    await hop(p,key);await visible(p,s);
    const title=p.locator('[data-resume-lesson] span').first();
    assert.equal(await title.innerText(),'便利商店');
    if(await title.evaluate(x=>x.scrollWidth>x.clientWidth+1||x.scrollHeight>x.clientHeight+1))errors.push(key+' 回課名稱顯示不完整');
    const b=await p.locator('[data-resume-lesson]').boundingBox();
    assert.ok(b.height>=44);
  }
  const start=await p.locator('#ls-start').boundingBox(),nav=await p.locator('#nav').boundingBox();
  if(start.y+start.height>nav.y||start.height<48)errors.push('上課按鈕底部 '+(start.y+start.height)+'，底部導覽 '+nav.y);
  assert.deepEqual(errors,[]);
  await p.click('#ls-start');await visible(p,'.ls-term');
});
test('largeJump | 長課名在窄螢幕顯示科目、級數與課次，寬版保留全名，重開仍能回到正確的課',async p=>{
  await home(p,'n5',['exam']);await resize(p,320,640);
  await p.evaluate(()=>{App.setTheme('dark',null,'xl');App.go('lesson',{id:'n5-u18',tab:'exam',lv:'N5'});});
  await visible(p,'.ls-teach');const lesson=await p.locator('.ls-top h1').innerText();
  assert.match(lesson,/かった/);await p.reload();await visible(p,'.ls-teach');
  await p.evaluate(()=>App.go('home'));await hop(p,'kana');await visible(p,'#ls-start');
  const b=p.locator('[data-resume-lesson]');
  assert.match(await b.innerText(),/N5\s*日檢\s*第\s*18\s*課/);
  const start=await p.locator('#ls-start').boundingBox(),nav=await p.locator('#nav').boundingBox();
  assert.ok(start.y+start.height<=nav.y,'主按鈕必須在導覽列上方');
  await resize(p,1280,790);assert.match(await b.innerText(),/かった/);
  await resize(p,320,640);await b.click();await visible(p,'.ls-teach');
  assert.equal(await p.locator('.ls-top h1').innerText(),lesson);
  assert.equal(await p.evaluate(()=>App.state.lessons.live.id),'n5-u18');
});
await runCases();
