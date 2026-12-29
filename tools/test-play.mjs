import assert from 'node:assert/strict';
import { test, byName, visible, start, home, textOf, resize, fits, tab, runCases } from './ui-fixture.mjs';
async function openChain(p,lv='zero') {
  await home(p,lv,lv==='zero'?['kana']:['exam']);await tab(p,'練習');await visible(p,'[data-rv]');
  const chain=byName(p,/日語接龍/);assert.ok(await chain.isVisible(),'練習頁可以直接玩日語接龍');
  await chain.click();await visible(p,'.chain-picks button');
}
test('chain | 中文提示、日文輸入、點假名、接字和結果都能完成', async p=>{
  await openChain(p);assert.match(await textOf(p),/ねこ|ね\s*こ/);
  assert.equal(await p.locator('.chain-picks button').count(),2);
  const step=async()=>p.evaluate(()=>App.state.chain.round);
  for(let i=0;i<3;i++){
    const r=await step(), key=r.options[0];assert.equal(key[0],await p.evaluate(r=>KanaChain.tail(r.played.at(-1)||r.seed),r));
    await p.locator('.chain-picks button').first().click();
    await visible(p,'.chain-input');
    if(i===0){
      await p.click('[data-script=kata]');
      const reading=await p.evaluate(x=>KanaChain.kata(x),key);
      for(const c of reading)await p.locator('.chain-pad button').filter({hasText:new RegExp('^'+c+'$')}).first().click();
      assert.equal(await p.locator('.chain-input').inputValue(),reading);
    }else await p.locator('.chain-input').fill(key);
    await p.click('#chain-check');await visible(p,'#chain-next');
    assert.match(await textOf(p),/答對/);await p.click('#chain-next');
    if(i<2) await visible(p,'.chain-picks button');
  }
  await visible(p,'.chain-result');assert.match(await textOf(p),/3.*3|全對/);
  const xp=await p.evaluate(()=>App.state.xp);assert.ok(xp>0);
  await p.reload();await visible(p,'.chain-result');
  assert.equal(await p.evaluate(()=>App.state.xp),xp,'重看結果不重複計分');
  await p.click('#chain-again');await visible(p,'.chain-picks button');
});
test('chain | 空白和漢字不扣分，答錯後可看答案，重開也只記一筆',async p=>{
  await openChain(p,'n3');const r=await p.evaluate(()=>App.state.chain.round);
  assert.ok(r.options.length>=2 && r.options.length<=4);await p.locator('.chain-picks button').first().click();await visible(p,'.chain-input');
  const answer=r.options[0];
  const records=()=>p.evaluate(()=>Object.values(App.state.learn).filter(e=>e.src==='chain').map(e=>[e.reps,e.lapses]));
  await p.fill('.chain-input','漢字');await p.click('#chain-check');assert.deepEqual(await records(),[]);
  await p.fill('.chain-input','ああああああああ');await p.click('#chain-check');assert.deepEqual(await records(),[[1,1]]);
  await p.reload();await visible(p,'.chain-input');
  await p.click('#chain-answer');await visible(p,'.chain-help');
  await p.fill('.chain-input',answer);await p.press('.chain-input','Enter');await visible(p,'#chain-next');
  assert.deepEqual(await records(),[[1,1]]);await p.click('#chain-next');await visible(p,'.chain-picks button');
  assert.equal((await p.evaluate(()=>App.state.chain.round.played))[0],answer);
});
test('chain | 遊戲選單有接龍，回來後可接續，窄螢幕大字仍可操作',async p=>{
  await resize(p,320,568);await p.evaluate(()=>App.setTheme('dark',null,'xl'));await home(p);
  await p.evaluate(()=>App.go('games'));await visible(p,'.gm');
  await byName(p,/日語接龍/).click();await visible(p,'.chain-picks button');await fits(p,'接龍');
  await p.locator('.chain-picks button').first().click();await visible(p,'.chain-input');
  await p.locator('.chain-pad button').first().click();
  const value=await p.locator('.chain-input').inputValue();await p.click('#backBtn');await visible(p,'.gm');
  await byName(p,/日語接龍/).click();await visible(p,'.chain-input');
  assert.equal(await p.locator('.chain-input').inputValue(),value);await fits(p,'填假名');
});
async function counter(p,id='konbini'){
  await home(p);await tab(p,'練習');await visible(p,'[data-rv]');
  const b=byName(p,/選地點對話/);assert.ok(await b.isVisible(),'練習可以直接和店員對話');await b.click();
  await visible(p,'.counter-menu');await p.click('[data-shop="'+id+'"]');await visible(p,'.counter-choices');
}
const reply=async(p,i)=>p.click('[data-reply="'+i+'"]');
test('counter | 不用走地圖。便當加熱、要袋子、現金找零、重聽和收藏單字', async p=>{
  await counter(p);assert.match(await textOf(p),/加熱/);
  await p.evaluate(()=>{window.listened=[];App.speak=(text,rate)=>window.listened.push({text,rate});});
  await p.click('#counter-slow');assert.ok(await p.evaluate(()=>window.listened[0].rate<0.9));
  await p.click('[data-listen="0"]');assert.match(await p.evaluate(()=>window.listened[1].text),/はい/);
  await reply(p,0);assert.match(await textOf(p),/加熱.*袋/s);await reply(p,0);assert.match(await textOf(p),/523/);
  await reply(p,0);await visible(p,'.counter-result');assert.match(await textOf(p),/477/);
  const xp=await p.evaluate(()=>App.state.xp);assert.ok(xp>0);
  await p.reload();await visible(p,'.counter-result');assert.equal(await p.evaluate(()=>App.state.xp),xp);
  await p.click('.counter-history summary');await visible(p,'.counter-history [data-word]');
  assert.equal(await p.locator('.counter-history .ct-review').count(),7);
  assert.equal(await p.locator('.counter-history [data-track^="phrase:"]').count(),0);
  await p.locator('.counter-history [data-word]').first().click();await p.click('[data-card-save]');
  assert.equal(await p.evaluate(()=>Learn.savedCards().length),1);await p.keyboard.press('Escape');
  await p.click('#counter-again');await visible(p,'.counter-choices');assert.match(await textOf(p),/加熱/);
});
test('counter | 中途重開、上一句、不要袋子刷卡，尊重選擇沒有對錯',async p=>{
  await counter(p);await reply(p,1);await p.reload();await visible(p,'.counter-choices');
  assert.match(await textOf(p),/袋/);await reply(p,0);await p.click('#counter-undo');await reply(p,1);
  assert.match(await textOf(p),/520/);await reply(p,1);await visible(p,'.counter-result');
  assert.doesNotMatch(await textOf(p),/答錯|找您|477/);
  await p.click('#counter-other');await visible(p,'.counter-menu');assert.equal(await p.locator('[data-shop]').count(),14);
});
test('counter | 旅遊課和練習都通到同一個選地點畫面，地圖也是選地點',async p=>{
  await resize(p,320,568);await p.evaluate(()=>App.setTheme('dark',null,'xl'));await home(p);
  await p.evaluate(()=>App.go('path',{tab:'travel'}));await visible(p,'[data-go="counter"]');
  await p.click('[data-go="counter"]');await visible(p,'.counter-menu');await visible(p,'#counter-map');
  await p.click('[data-shop="konbini"]');await visible(p,'.counter-choices');await fits(p,'櫃台');
  for(let i=0;i<3;i++)await reply(p,i%2);
  await visible(p,'.counter-result');await fits(p,'會話結束');
  await p.evaluate(()=>App.go('counter'));await visible(p,'#counter-map');
  await p.click('#counter-map');await visible(p,'#jp-mapbox');
});
test('growth | 只有真實成果和任務，沒有換裝，舊進度仍可讀取',async p=>{
  assert.equal(await p.locator('[data-partner]').count(),0);
  await start(p);
  for(let i=0;i<3;i++){await visible(p,'.ac-card .ac-jp');await p.click('.ac-dock .primary')}
  assert.equal(await p.evaluate(()=>Partner.status().total),0,'看字卡沒有答題獎勵');
  for(const letter of ['a','i','u']){
    await p.locator('.ac-opts button:not(:disabled)').filter({hasText:new RegExp('^'+letter+'$')}).click();await p.click('.ac-go');
  }
  await visible(p,'#tdHome');await visible(p,'[data-partner]');
  assert.match(await p.locator('[data-partner]').innerText(),/答對 3/);
  await p.click('#tdHome');await visible(p,'#hm-main');await p.click('#hm-me');await visible(p,'.study-totals');
  const total=await p.evaluate(()=>{App.state.growth.wear=5; App.state.growth.newItem=6;App.save();return Partner.status().total;});
  await p.reload();await visible(p,'.study-totals');
  assert.equal(await p.evaluate(()=>Partner.status().total),total);
  assert.equal(await p.locator('[data-wear],.buddy-art,.buddy-looks,.buddy-auto').count(),0);
  assert.doesNotMatch(await textOf(p),/富士爪|造型|換裝|新芽|櫻花|圍巾|皇冠/);
  assert.match(await textOf(p),/今天答對|答對 3/);
  await p.evaluate(()=>App.go('partner'));await visible(p,'.route-me .study-totals');
});
test('growth | 同一天重練同一份對話只算一次，答錯、收藏與自評不會長大', async p=>{
  await counter(p,'cafe');for(let i=0;i<3;i++)await reply(p,1);await visible(p,'.counter-result [data-partner]');
  assert.equal(await p.evaluate(()=>Partner.status().today),1);await p.click('#counter-again');
  for(let i=0;i<3;i++)await reply(p,0);
  assert.equal(await p.evaluate(()=>Partner.status().today),1);
  await p.evaluate(()=>{Learn.star('v:練習',true);Learn.record('v:水',2,{self:true});Learn.record('v:空',0);});
  assert.equal(await p.evaluate(()=>Partner.status().today),1);
  await p.evaluate(()=>Learn.record('v:水',2));await p.reload();await visible(p,'.counter-result');
  assert.equal(await p.evaluate(()=>Partner.status().today),2);
  await resize(p,320,568);await p.evaluate(()=>App.setTheme('dark',null,'xl'));await p.click('[data-partner]');await visible(p,'.route-me .study-totals');await fits(p,'大字學習成果');
});
test('growth | 接龍作答和完成遊戲都會累積，沒有新增貨幣', async p=>{
  await openChain(p);for(let i=0;i<3;i++){
    await p.locator('.chain-picks button').first().click();
    await p.fill('.chain-input',await p.evaluate(()=>App.state.chain.round.selected));await p.click('#chain-check');await p.click('#chain-next');
  }
  await visible(p,'.chain-result [data-partner]');assert.equal(await p.evaluate(()=>Partner.status().today),4);
  assert.match(await p.locator('[data-partner]').innerText(),/答對 3/);
});
test('easyPlay | 大字時圖和字分開，作答時不擋按鍵，上方仍能返回和求助',async p=>{
  await resize(p,320,568);await p.evaluate(()=>App.setTheme('dark',null,'xl'));await home(p,'zero',['kana']);
  await p.evaluate(()=>App.go('games'));await visible(p,'#gm-crossword');
  for(const slot of ['#gm-chain','#gm-crossword']){
    assert.ok(await p.locator(slot).evaluate(b=>{
      const img=b.querySelector('svg').getBoundingClientRect(), t=b.querySelector('b').getBoundingClientRect();
      return img.right<=t.left+1 && b.scrollHeight<=b.clientHeight+1 && b.scrollWidth<=b.clientWidth+1;
    }),'文字不能壓在背景圖上 '+slot);
  }
  await p.click('#gm-chain');await visible(p,'.chain-picks');await p.locator('.chain-picks button').first().click();
  await visible(p,'.chain-pad');await visible(p,'#backBtn');await visible(p,'#nvSos');assert.equal(await p.locator('#nav').isVisible(),false);
  assert.ok(await p.locator('.chain-pad').evaluate(x=>x.getBoundingClientRect().bottom<=innerHeight));
  await p.fill('.chain-input','こ');await p.click('#chain-check');
  assert.equal(await p.evaluate(()=>App.state.chain.round.miss),false,'字數還不夠只提示');
  assert.match(await textOf(p),/還差/);
  await p.click('#backBtn');await visible(p,'#gm-crossword');await visible(p,'#nav');
  await p.evaluate(()=>App.go('counter'));await p.click('[data-shop=konbini]');await visible(p,'.counter-choices');
  assert.equal(await p.locator('#nav').isVisible(),false);await visible(p,'#backBtn');await visible(p,'#nvSos');
});
test('book | 對話結束後能再看自己選的三句並從中選一個字加入字卡，換答案時保留上一份完整記錄',async p=>{
  await counter(p);for(let i=0;i<3;i++)await reply(p,1);
  await p.click('#counter-again');await reply(p,0);await p.click('#backBtn');await visible(p,'.counter-menu');
  const xp=await p.evaluate(()=>App.state.xp), growth=await p.evaluate(()=>Partner.status().total);
  await p.click('#counter-book');await visible(p,'.counter-book');
  assert.match(await textOf(p),/袋は|不用袋子/);assert.match(await textOf(p),/刷卡/);
  assert.equal(await p.locator('.counter-book [data-replay]').count(),3);
  await p.locator('.counter-book [data-word]').first().click();
  await p.click('[data-card-save]');await visible(p,'[data-card-deck]');await p.keyboard.press('Escape');
  const saved=await p.evaluate(()=>Learn.savedCards());
  assert.equal(saved.length,1);assert.ok(saved[0].ex.includes(saved[0].exw));assert.notEqual(saved[0].jp,saved[0].ex);
  assert.equal(await p.evaluate(()=>App.state.xp),xp);assert.equal(await p.evaluate(()=>Partner.status().total),growth);
  await p.click('[data-practice="konbini"]');await visible(p,'.counter-choices');assert.match(await textOf(p),/袋/);
});
test('book | 舊印章可直接複習該店的句子，也能回地圖重訪',async p=>{
  await home(p);
  await p.evaluate(()=>{
    App.state.world={stamps:{'ueno-konbini':{r:'tokyo',n:'上野便利商店',i:'🏪'}},cards:{
      'お願いします。':{jp:'お願いします。',kana:'おねがいします。',zh:'麻煩您了。',s:'ueno-konbini'},
      'はい。':{jp:'はい。',kana:'はい。',zh:'好的。',s:'ueno-station'}
    }};App.save();App.go('play');
  });
  await visible(p,'#jp-gs');await p.click('#jp-gs');await visible(p,'[data-stamp-review="ueno-konbini"]');
  await p.click('[data-stamp-review="ueno-konbini"]');await visible(p,'.counter-book');
  assert.match(await textOf(p),/麻煩您了/);assert.doesNotMatch(await textOf(p),/好的。/);
  await p.click('[data-revisit]');await p.waitForSelector('#main.route-play');
  assert.equal(await p.evaluate(()=>App.state.world.stamps['ueno-konbini'].n),'上野便利商店');
});
test('daily | 有到期的字先複習，複習完直接接課程的下一課，不另外教課程外的新字',async p=>{
  await home(p,'n5',['travel']);
  await p.evaluate(()=>{
    for(const [jp,kana,zh] of [['駅','えき','車站'],['水','みず','水'],['袋','ふくろ','袋子']]){
      Learn.record('v:'+jp,2,{src:'test',type:'vocab',item:{id:'v:'+jp,jp,kana,zh,type:'vocab',lv:'N5'}});
      App.state.learn['v:'+jp].due=Date.now()-1000;
    }
    App.save();App.render();
  });
  assert.match(await p.innerText('#hm-main'),/開始複習/);assert.match(await textOf(p),/先複習 3 個字/);
  assert.equal(await p.locator('#hm-review').count(),0,'主按鈕已經是複習，不再列一次');
  const known=await p.evaluate(()=>Object.keys(App.state.learn).length);
  await p.click('#hm-main');
  const next=p.locator('.ac-dock .primary:visible,.ac-opts button:not(:disabled):visible,.ac-fb .ac-go:visible,#tdApply:visible').first();
  for(let i=0;i<40;i++){
    await next.waitFor({state:'visible'});
    if(await p.locator('#tdApply').isVisible())break;
    await next.click();
  }
  await visible(p,'#tdApply');assert.match(await textOf(p),/複習完了/);assert.match(await p.innerText('#tdApply'),/接著上課：便利商店/);
  assert.equal(await p.evaluate(()=>Object.keys(App.state.learn).length),known);
  await p.click('#tdHome');await visible(p,'#hm-main');assert.match(await p.innerText('#hm-main'),/上課/);
  await p.click('#hm-main');await visible(p,'.ls-teach');assert.match(await textOf(p),/便利商店/);
});
test('voice | 這台裝置沒有日文語音時仍可用文字答題，沒有聽到不算提示',async p=>{
  await openChain(p);
  await p.evaluate(()=>{
    App.setClip({clip:'off'});
    Object.defineProperty(window,'speechSynthesis',{value:undefined,configurable:true});
  });
  await p.locator('.chain-picks button').first().click();await p.click('#chain-hear');
  assert.equal(await p.evaluate(()=>App.state.chain.round.hint),false);
  await visible(p,'.chain .ac-voice');await p.fill('.chain-input',await p.evaluate(()=>App.state.chain.round.selected));
  await p.click('#chain-check');await visible(p,'#chain-next');assert.match(await textOf(p),/答對/);
  await p.evaluate(()=>App.go('counter',{id:'hotel'}));await visible(p,'.counter-choices');await p.click('#counter-slow');
  await visible(p,'.counter .ac-voice');await reply(p,1);await visible(p,'.counter-choices');assert.match(await textOf(p),/行李/);
});
test('voice | 用讀音協助接龍會列為練習，不當成自己記住',async p=>{
  await openChain(p);await p.locator('.chain-picks button').first().click();
  await p.evaluate(()=>{App.speak=(s,rate,o)=>o?.onEnd?.(true);});await p.click('#chain-hear');
  assert.equal(await p.evaluate(()=>App.state.chain.round.hint),true);
  await p.fill('.chain-input',await p.evaluate(()=>App.state.chain.round.selected));await p.click('#chain-check');await visible(p,'#chain-next');
  assert.equal(await p.evaluate(()=>Object.values(App.state.learn).find(e=>e.src==='chain').c),0);
  assert.equal(await p.evaluate(()=>Partner.status().today),0);
});
test('compact | 手機放大字後，更多學習內容不會縮到畫面右半邊',async p=>{
  await resize(p,320,568);await p.evaluate(()=>App.setTheme('dark',null,'xl'));
  await home(p,'zero',['kana']);await p.click('.hm-more summary');await visible(p,'.hm-more .tiles button');
  const area=await p.locator('.hm-more').boundingBox();
  const tiles=await p.locator('.hm-more .tiles').boundingBox();
  assert.ok(tiles.width>area.width*.9,'主題區使用整個寬度');
  const b=await p.locator('.hm-more .tiles button').first().boundingBox();
  assert.ok(b.width>76 && b.height>=44,'文字至少容得下兩三個字');
});
test('goals | 每日獎勵與達標一起入帳，立刻關掉再開也不會漏領或多領',async p=>{
  await home(p,'zero',['kana']);
  const grant=async()=>p.evaluate(()=>{
    for(const m of Game.DAILY)Game.bump(m.id==='quests'?'clear':m.id,m.goal);
    return { xp:App.state.xp, rewards:App.state.log.filter(x=>/每日任務|全勤獎勵/.test(x.reason)).length };
  });
  assert.deepEqual(await grant(),{xp:90,rewards:4});
  await p.reload();await visible(p,'#hm-main');assert.deepEqual(await grant(),{xp:90,rewards:4});
  await p.click('#hm-me');await visible(p,'.buddy-today');assert.match(await p.innerText('.buddy-today summary'),/3／3/);
  await p.click('.buddy-today summary');assert.match(await p.innerText('.buddy-today'),/全勤|全部達成/);
});
test('goals | 看字卡不算答對，小測驗與複習真的作答才記每日進度',async p=>{
  await start(p);
  for(let i=0;i<3;i++){await visible(p,'.ac-card .ac-jp');await p.click('.ac-dock .primary');}
  assert.equal(await p.evaluate(()=>Game.prog('ok')),0);
  for(const letter of ['a','i','u']){
    await p.locator('.ac-opts button:not(:disabled)').filter({hasText:new RegExp('^'+letter+'$')}).click();await p.click('.ac-go');
  }
  await visible(p,'#tdHome');assert.equal(await p.evaluate(()=>Game.prog('ok')),3);
  assert.equal(await p.evaluate(()=>Game.prog('review')),0);
  await p.click('#tdHome');await p.evaluate(()=>App.go('review'));await visible(p,'#rvGo');
  await p.click('#rvGo');
  const answer=p.locator('.ac-opts button:not(:disabled),.ac-dock .primary').first();
  await answer.waitFor({state:'visible'});assert.equal(await p.evaluate(()=>Game.prog('review')),0);
  await answer.click();
  assert.equal(await p.evaluate(()=>Game.prog('review')),1);
});
test('trial | 第一次打開就能試玩，不必選級別或先完成課程',async p=>{
  await visible(p,'#ob-first');const open=byName(p,/試玩日語遊戲/);assert.ok(await open.isVisible());
  await open.click();await visible(p,'#gm-chain');await p.click('#gm-chain');await visible(p,'.chain-picks');
  assert.equal(await p.evaluate(()=>App.state.chain.round.goal),3);
  await p.click('#backBtn');await visible(p,'#gm-crossword');await p.evaluate(()=>App.go('counter'));await visible(p,'.counter-menu');
  await p.click('[data-shop=cafe]');await reply(p,0);await reply(p,0);await reply(p,1);await visible(p,'.counter-result');
  await p.evaluate(()=>App.go('home'));await visible(p,'#ob-first');
  assert.equal(await p.evaluate(()=>App.profile().placed),false,'試玩不代選程度');
  await start(p);await visible(p,'.ac-card');assert.ok(await p.evaluate(()=>App.isCleared('counter:cafe')));
});
test('trial | 還原舊進度時保留收藏、對話、接龍、答題成果與歷史獎勵',async p=>{
  await counter(p);for(let i=0;i<3;i++)await reply(p,0);await visible(p,'.counter-result');
  await p.click('.counter-history summary');await p.locator('.counter-history [data-word]').first().click();await p.click('[data-card-save]');await p.keyboard.press('Escape');
  await p.evaluate(()=>App.go('chain'));await visible(p,'.chain-picks');await p.locator('.chain-picks button').first().click();
  await p.locator('.chain-pad button').first().click();
  const info=()=>p.evaluate(()=>JSON.stringify([App.state.chain,App.state.counter,App.state.growth,App.state.xp,App.state.cleared,Object.keys(App.state.learn)]));
  const startState=await info();
  await p.evaluate(()=>{const data=JSON.parse(JSON.stringify(App.state));App.loadState(data)});
  await visible(p,'.chain-input');assert.equal(await info(),startState);
  await p.evaluate(()=>App.go('counter',{book:true}));await visible(p,'.counter-book');await fits(p,'還原後對話本');
});
test('book | 地圖完成購物立即留下印章、成長及每日獎勵，重複買不重發',async p=>{
  await home(p);await p.evaluate(()=>App.go('play',{r:'tokyo',d:'ueno',s:'ueno-konbini'}));
  await p.waitForFunction(()=>window.World?.X?.S?.id==='ueno-konbini');
  const counts=await p.evaluate(()=>{
    const read=()=>[Partner.status().today,App.state.xp||0,!!App.state.world.stamps['ueno-konbini']];
    const before=read();
    World.Q.on('bought',{items:[]});const done=read();
    World.Q.on('bought',{items:[]});
    return [before,done,read()];
  });
  assert.equal(counts[0][2],false);
  assert.deepEqual(counts[1],[counts[0][0]+1,counts[0][1]+35,true]);
  assert.deepEqual(counts[2],counts[1]);
  await p.reload();await p.waitForSelector('#main.route-play');
  assert.deepEqual(await p.evaluate(()=>[Partner.status().today,App.state.xp,!!App.state.world.stamps['ueno-konbini']]),counts[1]);
});
test('book | 地圖商店的中文和羅馬字在淺灰底上仍清楚',async p=>{
  await home(p,'zero',['kana']);
  await p.evaluate(()=>{App.setTheme('light','mono','m');App.go('play',{r:'tokyo',d:'ueno',s:'ueno-konbini'})});
  await visible(p,'.wd-quick small');await visible(p,'.wd-quick i');
  const measures=await p.evaluate(()=>[...document.querySelectorAll('.wd-quick small,.wd-quick i')].map(el=>{
    const text=getComputedStyle(el),bg=getComputedStyle(el.closest('.wd-quick')).backgroundColor;
    function brightness(color) {
      const rgb=color.match(/[\d.]+/g).slice(0,3).map(x=>Number(x)/(color.startsWith('color(srgb')?1:255));
      return rgb.map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4).reduce((a,c,i)=>a+c*[.2126,.7152,.0722][i],0);
    }
    const a=brightness(text.color),b=brightness(bg);
    return [(Math.max(a,b)+.05)/(Math.min(a,b)+.05),parseFloat(text.fontSize)];
  }));
  assert.ok(measures.every(([ratio,size])=>ratio>=4.5&&size>=14),JSON.stringify(measures));
});
test('chainCard | 接龍解答點字收藏，不會誤聽發音、重複計分或提前換題',async p=>{
  await openChain(p);await p.locator('.chain-picks button').first().click();await visible(p,'.chain-input');
  await p.fill('.chain-input',await p.evaluate(()=>App.state.chain.round.selected));
  await p.click('#chain-check');await visible(p,'#chain-next');
  const before=await p.evaluate(()=>[App.state.chain.round.played.slice(),App.state.xp]);
  await p.evaluate(()=>{window.voiceCalls=0;App.speak=()=>window.voiceCalls++;});
  await p.click('.chain-word');assert.equal(await p.evaluate(()=>voiceCalls),0);
  await visible(p,'.wc-detail');await p.click('[data-card-save]');await p.keyboard.press('Escape');
  await p.click('#chain-repeat');assert.equal(await p.evaluate(()=>voiceCalls),1);
  assert.equal(await p.evaluate(()=>Learn.savedCards().length),1);
  assert.deepEqual(await p.evaluate(()=>[App.state.chain.round.played.slice(),App.state.xp]),before);
  await p.click('#chain-next');await visible(p,'.chain-picks');
});
test('noOutfit | 設定與旅程印章帳都不再引導更換頭像，重開仍保留舊資料',async p=>{
  await home(p);await p.evaluate(()=>{
    Object.assign(App.state,{avatar:'🐈',avatarsOwned:['🐈'],growth:{day:App.today(),total:22,wear:'gold',keys:[]}});
    App.save();App.go('settings');
  });
  await visible(p,'.st-index');assert.equal(await p.locator('#st-av').count(),0);
  assert.doesNotMatch(await textOf(p),/換頭像|造型|換裝|頭像/);
  await p.evaluate(()=>App.go('play'));await visible(p,'#jp-gs');await p.click('#jp-gs');await visible(p,'.modal');
  assert.doesNotMatch(await p.locator('.modal').innerText(),/換頭像|造型|換裝|頭像/);
  await p.keyboard.press('Escape');await p.reload();await visible(p,'#jp-gs');
  const old=await p.evaluate(()=>[App.state.avatar,App.state.avatarsOwned,App.state.growth.wear,Partner.status().total,!!Game.pickAvatar]);
  assert.deepEqual(old,['🐈',['🐈'],'gold',22,false]);
});
await runCases();
