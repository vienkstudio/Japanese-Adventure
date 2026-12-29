import assert from 'node:assert/strict';
import { test, visible, home, textOf, resize, fits, tab, runCases } from './ui-fixture.mjs';

const round=p=>p.evaluate(()=>App.state.crossword.round);
const active=p=>p.evaluate(()=>{
  const r=App.state.crossword.round,e=r.entries[r.at];
  const ids=KanaCrossword.cells({size:Math.sqrt(r.letters.length)},e);
  return {ids,key:e.key,at:r.at,cursor:r.cursor};
});
const records=p=>p.evaluate(()=>Object.values(App.state.learn).filter(e=>e.src==='crossword').map(e=>[e.g,e.reps,e.lapses]));
async function open(p,lv='zero',from='games'){
  await home(p,lv,lv==='zero'?['kana']:['exam']);
  if(from==='games'){await p.evaluate(()=>App.go('games'));await visible(p,'#gm-chain');}
  else {await tab(p,'練習');await visible(p,'[data-rv]');}
  const button=from==='games'?'#gm-crossword':'[data-play-now="crossword"]';
  assert.equal(await p.locator(button).count(),1,'直接進入填字');
  await p.click(button);await visible(p,'.cw-board');
}
async function type(p,value){
  if(!await p.locator('#cw-input').isVisible())await p.click('#cw-keyboard');
  await p.fill('#cw-input',value);await p.press('#cw-input','Enter');
}
test('grid | 點假名共用交叉格，輸入平片假名，結算、加入字卡、重開與再玩',async p=>{
  await open(p);
  assert.equal(await p.locator('[data-cw-clue]').count(),3);
  assert.ok(await p.evaluate(()=>NAV.search('填字').top.some(t=>t.route==='crossword'||t.name.includes('填字'))));
  const r=await round(p),entry=await active(p);
  const first=p.locator('[data-cw-cell="'+entry.cursor+'"]');
  await p.click('[data-cw-script="kata"]');
  for(const c of entry.key)await p.click('[data-cw-key="'+c+'"]');
  assert.match(await first.innerText(),/[ァ-ヶ]/);
  await p.click('#cw-check');
  const r2=await round(p);assert.equal(r2.solved[entry.at],true);
  assert.equal(r2.grades[entry.at],2);
  const next=await active(p),intersection=entry.ids.find(id=>next.ids.includes(id));
  assert.ok(Number.isInteger(intersection));
  assert.equal(r2.letters[intersection],entry.key[entry.ids.indexOf(intersection)]);
  assert.notEqual(next.cursor,intersection);
  const kata=await p.evaluate(s=>KanaChain.kata(s),next.key);
  await type(p,kata);assert.equal((await round(p)).solved[next.at],true);
  await type(p,(await active(p)).key);await visible(p,'.cw-result');
  assert.equal(await p.locator('[data-cw-word]').count(),3);
  assert.deepEqual(await records(p),[[2,1,0],[2,1,0],[2,1,0]]);
  const score=p=>p.evaluate(()=>[App.state.xp,App.state.cleared['crossword:zero'],Partner.status().answered]);
  const before=await score(p);assert.ok(before[0]>0);assert.equal(before[1],3);assert.equal(before[2],3);
  await p.reload();await visible(p,'.cw-result');assert.deepEqual(await score(p),before);
  await p.click('[data-cw-word="0"]');await visible(p,'[data-card-save]');await p.click('[data-card-save]');
  assert.equal(await p.evaluate(()=>Learn.savedCards().length),1);
  await p.reload();await visible(p,'.cw-result');await p.click('#cw-again');await visible(p,'.cw-board');
  assert.notDeepEqual((await round(p)).entries,r.entries);assert.deepEqual(await score(p),before);
});
test('resume | 不完整不算錯，錯字只記一次；續玩、刪除、提示與交叉格保護',async p=>{
  await open(p,'n5','practice');
  const first=await active(p);await p.click('#cw-check');assert.deepEqual(await records(p),[]);
  await type(p,'漢字');assert.deepEqual(await records(p),[]);
  await type(p,'ん'.repeat(first.key.length+1));assert.deepEqual(await records(p),[]);
  await type(p,'ん'.repeat(first.key.length));assert.deepEqual(await records(p),[[0,1,1]]);
  assert.match(await p.locator('.cw-status').innerText(),/再試|再想|不對|重填/);
  await p.click('#cw-check');assert.deepEqual(await records(p),[[0,1,1]]);
  await type(p,first.key);assert.deepEqual(await records(p),[[0,1,1]]);
  const next=await active(p),shared=next.ids.find(c=>first.ids.includes(c));
  await p.click('[data-cw-cell="'+shared+'"]');await p.click('#cw-erase');
  const before=(await round(p)).letters[shared];assert.ok(before);
  await p.click('#cw-hint');
  const r=await round(p);assert.equal(r.hints.length,1);assert.notEqual(r.hints[0],shared);
  assert.equal(r.letters[shared],before);assert.deepEqual(await records(p),[[0,1,1]]);
  await p.click('#backBtn');await visible(p,'[data-play-now="crossword"]');
  await p.click('[data-play-now="crossword"]');await visible(p,'.cw-board');
  assert.deepEqual(await round(p),r);
  await p.reload();await visible(p,'.cw-board');assert.deepEqual(await round(p),r);
  await type(p,next.key);assert.deepEqual(await records(p),[[0,1,1],[1,1,0]]);
  assert.equal(await p.evaluate(()=>Partner.status().answered),0);
  assert.equal((await round(p)).letters[shared],before);
});
test('small | 最窄大字有六題、任選提示、交叉點換方向，深淺色都能看清',async p=>{
  await resize(p,320,568);await p.evaluate(()=>App.setTheme('dark',null,'xl'));await open(p,'n1');
  const r=await round(p);assert.equal(r.entries.length,6);
  const first=await active(p);await p.click('[data-cw-clue="1"]');
  const next=await active(p);assert.equal(next.at,1);
  const cross=next.ids.find(n=>first.ids.includes(n));
  await p.click('[data-cw-cell="'+cross+'"]');assert.equal((await active(p)).at,0);
  await p.click('[data-cw-key="'+first.key[first.ids.indexOf(cross)]+'"]');
  assert.ok((await round(p)).letters[cross]);
  await p.click('#cw-erase');assert.equal((await round(p)).letters[cross],'');
  for(const width of [320,375,390,428,768,1280]){
    await resize(p,width,Math.max(568,width*2));await fits(p,'填字 '+width);
    const bad=await p.locator('.cw button').evaluateAll(bs=>bs.filter(b=>{
      const {width:w,height:h}=b.getBoundingClientRect();
      return w&&h&&(w<43||h<43||b.scrollWidth>b.clientWidth+2||!b.innerText.trim()&&!b.getAttribute('aria-label'));
    }).map(b=>[b.outerHTML.slice(0,80),b.offsetWidth,b.offsetHeight]));
    assert.deepEqual(bad,[]);
  }
  await p.evaluate(()=>App.setTheme('light',null,'m'));await fits(p,'一般字體');
});
test('use | 換程度、壞存檔和未載完就離開，保留原學習紀錄與接龍',async p=>{
  let pass;const gate=new Promise(resolve=>pass=resolve);
  await p.route('**/mind/lex-n3.js*',async route=>{await gate;await route.continue();});
  const loading=p.waitForRequest('**/mind/lex-n3.js*');
  await home(p,'n3',['exam']);
  await p.evaluate(()=>{App.state.chain={marker:'keep'};App.state.crossword={round:{entries:[null]}};App.save();});
  await p.evaluate(()=>App.go('crossword'));await loading;
  await p.evaluate(()=>App.go('games'));await visible(p,'#gm-chain');pass();
  await p.waitForFunction(()=>window.MIND?.lex?.N3?.length);
  assert.ok(await p.locator('#gm-chain').isVisible());
  await p.click('#gm-crossword');await visible(p,'.cw-board');assert.equal((await round(p)).lv,'n3');
  await home(p,'zero',['kana']);await p.evaluate(()=>App.go('crossword'));await visible(p,'.cw-board');
  assert.equal((await round(p)).entries.length,3);assert.equal(await p.evaluate(()=>App.state.chain.marker),'keep');
});
test('brief | 地圖與遊戲入口直接操作，保留店名、印章數、對話和回課',async p=>{
  await home(p,'zero',['kana']);await p.evaluate(()=>App.go('play'));await visible(p,'#jp-next');
  const page=await textOf(p);assert.doesNotMatch(page,/點一個地區|點路面移動|已走訪|進去逛逛|練習便利商店日文/);
  assert.match(await p.locator('#jp-next').innerText(),/便利商店/);
  assert.match(await p.locator('#jp-gs').innerText(),/0\s*／\s*49/);
  await p.click('#jp-walk');await visible(p,'#wd-bar');
  assert.doesNotMatch(await textOf(p),/走過去、走進去|點這裡看清單/);
  await p.click('#wd-bar');await visible(p,'#wd [data-s]');await p.locator('#wd [data-s]').first().click();await visible(p,'#wd-sinfo');
  assert.doesNotMatch(await textOf(p),/逛貨架，放進籃子|自己組句子開口問/);
  await p.evaluate(()=>App.go('games'));await visible(p,'#gm-crossword');
  assert.equal(await p.locator('.gm-play-card').count(),2);
  assert.doesNotMatch(await textOf(p),/看中文，拼出假名|選 3 句日文|進階任務/);
  await p.click('#gm-chain');await visible(p,'.chain-picks');assert.doesNotMatch(await textOf(p),/下面的日文都以|選好後，試著/);
});
test('compact | 320 × 568 六行大字可直接按確認，手機打字離開後能續填',async p=>{
  await resize(p,320,568);await p.evaluate(()=>App.setTheme('dark',null,'xl'));await open(p,'n1');
  await p.evaluate(()=>{
    const bank=KanaCrossword.build('n1',MIND.lex,Learn,0);
    let seed=83;
    for(let i=0;i<50;i++){
      const r=KanaCrossword.begin(bank,{},[],()=>((seed=seed*16807%2147483647)/2147483647));
      if(r.entries.some(e=>e.down&&e.key.length+e.y===6)){
        App.state.crossword={round:r};App.save();return;
      }
    }
    throw new Error('找不到六行題組');
  });
  await p.reload();await visible(p,'.cw-board');await p.evaluate(()=>window.scrollTo(0,0));
  const geometry=()=>p.evaluate(()=>{
    const box=document.querySelector('#cw-check').getBoundingClientRect();
    return [Math.round(box.bottom),Math.round(document.querySelector('#nav').getBoundingClientRect().top),document.elementFromPoint(box.x+4,box.bottom-7)?.id];
  });
  const [bottom,nav,id]=await geometry();assert.ok(bottom<=nav&&id==='cw-check','確認按鈕 '+[bottom,nav,id]);
  const first=await active(p);await p.click('#cw-keyboard');
  await p.fill('#cw-input',first.key[0]);await p.reload();await visible(p,'.cw-board');
  assert.equal(await p.locator('#cw-input').inputValue(),first.key[0]);assert.ok(await p.locator('#cw-input').isVisible());
  assert.equal((await round(p)).letters[first.ids[0]],first.key[0]);
  await p.click('#cw-erase');assert.equal((await round(p)).letters[first.ids[0]],'');
  await type(p,first.key);assert.ok((await round(p)).solved[0]);assert.equal((await records(p)).length,1);
});
test('short | 首頁、課程、練習與工具去掉重複操作語，日文教學與按鈕保留',async p=>{
  await home(p,'zero',['kana']);
  assert.doesNotMatch(await textOf(p),/用中文或日文查意思|練過的字會自動放在這裡|最後做小測驗/);
  await tab(p,'課程');await visible(p,'#ls-start');
  assert.match(await textOf(p),/五個母音/);assert.doesNotMatch(await textOf(p),/讀五十音講義，從最基本|聽音選字、照著寫、列印練習紙|平假名、片假名翻卡/);
  await p.click('[data-ct="travel"]');await visible(p,'[data-pbc=must]');
  assert.doesNotMatch(await textOf(p),/選一個場合|回 3 句就完成/);
  await tab(p,'練習');await visible(p,'[data-rv]');assert.doesNotMatch(await textOf(p),/選一個中文意思，再填|看一個字，翻面|聽一句，照著說一句/);
  await tab(p,'查詢');await visible(p,'#lkQuery');
  assert.doesNotMatch(await textOf(p),/試試看/);assert.ok(await p.locator('[data-example="車站"]').isVisible());
});
test('outline | 講義列表留章名，開啟才讀解說，必要的人工審核提醒保留',async p=>{
  await home(p,'n5',['exam']);await p.evaluate(()=>App.go('path',{tab:'grammar',lv:'N5'}));
  await visible(p,'[data-gl-all]');const plan=p.locator('.ls-plan p');
  const aim=await plan.innerText();
  assert.ok(aim.length>0);assert.ok(!(await p.locator('.ls-pick').innerText()).includes(aim));
  assert.match(await textOf(p),/人工審核/);assert.doesNotMatch(await textOf(p),/先看用法和例句，再做小測驗/);
  await p.click('[data-gl-all]');await visible(p,'.gl-list [data-gc]');assert.match(await textOf(p),/人工審核/);
  await p.locator('.gl-list [data-gc]').first().click();await visible(p,'.gl-sum');
  assert.equal(await p.locator('.gl-sum').innerText(),aim);
  await p.evaluate(()=>App.go('review'));await visible(p,'#rvLearn');
  assert.doesNotMatch(await textOf(p),/先學幾個字|自動放在這裡/);
});
test('edge | 半形片假名、片假名外來語、剩餘格輸入與交叉格改錯',async p=>{
  await home(p,'zero',['kana']);
  await p.evaluate(async()=>{
    await Home.need('crossword');
    await App.loadScript('data/mind/lex-n5.js');
    const bank=KanaCrossword.build('zero',MIND.lex,Learn,0),w=bank.by.get('ぱん');
    if(!w||!w.kana)throw Error('找不到教材中的麵包');
    Learn.saveCard({...w,type:'vocab',source:'自選'});
    App.go('crossword');
  });
  await visible(p,'.cw-board');assert.equal((await active(p)).key,'ぱん');
  assert.equal(await p.locator('[data-cw-script=kata]').getAttribute('aria-pressed'),'true');
  await type(p,'ﾊﾟﾝ');assert.deepEqual(await records(p),[[2,1,0]]);
  const next=await active(p);
  const before=await round(p);const shared=next.ids.find(n=>before.letters[n]);
  assert.ok(Number.isInteger(shared));
  const bad=next.ids.map((n,j)=>n===shared?'あ':next.key[j]).join('');
  await type(p,bad);assert.match(await p.locator('.cw-status').innerText(),/交叉格/);
  assert.deepEqual(await records(p),[[2,1,0]]);
  assert.equal((await round(p)).letters[shared],before.letters[shared]);
  const free=next.ids.map((n,j)=>n===shared?'':next.key[j]).join('');
  await type(p,free);assert.equal((await round(p)).solved[next.at],true);
  assert.equal(await p.evaluate(()=>Learn.savedCards().length),1);
});
test('deck | 我的字卡和教材字卡可分別開啟，保留自己的收藏',async p=>{
  await home(p,'zero',['kana']);
  await p.evaluate(()=>Learn.saveCard({jp:'学校',kana:'がっこう',zh:'學校',source:'課程',type:'vocab'}));
  await tab(p,'練習');await visible(p,'[data-saved-deck]');
  const kana=p.locator('[data-dr]').filter({hasText:'平假名字卡'});
  assert.equal(await kana.count(),1);await kana.click();await visible(p,'#cCard');
  assert.equal(await p.locator('#deck-picker').inputValue(),'hira');assert.match(await p.locator('#cCard').innerText(),/あ/);
  await p.click('#backBtn');await visible(p,'[data-saved-deck]');await p.click('[data-saved-deck]');
  await visible(p,'#cCard');assert.match(await p.locator('#cCard').innerText(),/学校/);
  await home(p,'n5',['travel']);await tab(p,'練習');await visible(p,'[data-rv]');
  const scenes=p.locator('[data-dr]').filter({hasText:'場景字卡'});
  assert.equal(await scenes.count(),1);await scenes.click();await visible(p,'#cCard');
  assert.equal(await p.locator('#deck-picker').inputValue(),'word');
  assert.equal(await p.evaluate(()=>Learn.savedCards().length),1);
});
test('mapHeight | 從課程進地圖，放大字仍可進店，常見手機的店員對話和課程在第一屏',async p=>{
  await home(p,'zero',['kana']);
  await p.evaluate(()=>App.go('lesson',{id:'tr-konbini',tab:'travel',lv:'N5'}));
  await visible(p,'.ls-teach');await p.click('#ls-map');await visible(p,'#jp-next');await visible(p,'.resume-lesson');
  for(const [width,height,size] of [[375,740,'xl'],[375,740,'m'],[390,844,'xl'],[414,816,'m'],[320,640,'xl'],[320,568,'xl']]){
    await resize(p,width,height);
    await p.evaluate(s=>{App.setTheme('light',null,s);window.scrollTo(0,0)},size);
    await p.waitForTimeout(350);
    const issues=await p.evaluate(()=>{
      const nav=document.querySelector('#nav').getBoundingClientRect().top;
      const buttons=[...document.querySelectorAll('.jp-node'),document.querySelector('#jp-next')];
      if(innerHeight>=640)buttons.push(...['#jp-walk','#jp-gs','#jp-teach','#jp-chat'].map(k=>document.querySelector(k)));
      return buttons.filter(b=>{
        const box=b.getBoundingClientRect();
        const hit=document.elementFromPoint(box.x+box.width/2,box.y+box.height/2);
        return box.bottom>nav+1||box.height<44||!b.contains(hit);
      }).map(b=>b.textContent.trim());
    });
    assert.deepEqual(issues,[],width+' × '+height+' '+size);
    await fits(p,'地圖 '+width+' × '+height);
  }
});
await runCases();
