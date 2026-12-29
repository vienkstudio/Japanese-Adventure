// 真實課程、查字與記錄整合。執行 node tools/test-lessons.mjs
import assert from 'node:assert/strict';
import {test,visible,home,textOf,resize,fits,tab,runCases} from './ui-fixture.mjs';
async function open(p,tab='kana',lv='zero'){
  await home(p,lv,[tab]);
  await p.evaluate(t=>App.go('path',{tab:t}),tab);
  await visible(p,'.ls-lead');
}
const read=p=>p.locator('.ls-teach .ls-term').innerText();
const advance=async(p,n)=>{for(let k=0;k<n;k++)await p.click('#ls-next');};
const answer=async (p,value)=>{
  const set=p.locator('.ls-options button');
  const i=(await set.allTextContents()).indexOf(value);
  assert.ok(i>=0,value+' 不在選項裡');
  await set.nth(i).click();
};
test('first | 初學者看到明確的目標、教學、發音、實例與可保存的字',async p=>{
  await open(p);await resize(p,320,660);
  assert.match(await p.locator('.ls-lead').innerText(),/第 1 課/);
  assert.match(await p.locator('.ls-lead').innerText(),/五個母音/);
  assert.equal(await p.locator('[data-lesson-id]').count(),16);
  const b=await p.locator('#ls-start').boundingBox();assert.ok(b.y+b.height<600&&b.height>=46);
  await p.click('#ls-start');await visible(p,'.ls-teach');
  assert.match(await read(p),/あ[\s\S]*ア/);assert.match(await textOf(p),/張.*嘴/);
  assert.match(await textOf(p),/平假名/);assert.match(await textOf(p),/片假名/);
  assert.match(await textOf(p),/あさ/);assert.match(await textOf(p),/早上/);
  await visible(p,'[data-ls-listen]');await fits(p,'五十音第一課');
  assert.equal(await p.evaluate(()=>Learn.get('kana:あ')?.reps||0),0);
  await p.click('[data-ls-example]');await p.click('[data-card-save]');await p.keyboard.press('Escape');
  assert.equal(await p.evaluate(()=>Learn.savedCards()[0].jp),'朝');
  await p.click('#ls-next');assert.match(await read(p),/い/);
  await p.click('#ls-prev');assert.match(await read(p),/あ/);
  await advance(p,2);assert.match(await read(p),/う/);
  await p.reload();await visible(p,'.ls-teach');assert.match(await read(p),/う/);
  await p.goto(new URL('?reopen=1',p.url()).href);await visible(p,'#hm-main');
  assert.match(await p.locator('#hm-main').innerText(),/繼續上課/);
  await p.click('#hm-main');await visible(p,'.ls-teach');assert.match(await read(p),/う/);
  await p.click('#backBtn');await visible(p,'#hm-main');await tab(p,'課程');await visible(p,'#ls-start');
  assert.match(await p.locator('#ls-start').innerText(),/繼續/);
  await p.click('#ls-start');await visible(p,'.ls-teach');assert.match(await read(p),/う/);
});
test('quiz | 答錯須再試、正解不重複記分、過關能接下一課',async p=>{
  await open(p);await p.click('#ls-start');await visible(p,'.ls-teach');await advance(p,5);
  await visible(p,'.ls-options');assert.equal(await p.locator('.ls-options button').count(),3);
  const options=p.locator('.ls-options button');
  const wrong=(await options.allTextContents()).find(x=>x!=='あ');
  await answer(p,wrong);await visible(p,'.ls-no');assert.equal(await p.locator('#ls-next').count(),0);
  assert.equal(await p.evaluate(()=>Learn.get('kana:あ').lapses),1);
  await p.click('#ls-retry');await answer(p,'あ');await visible(p,'.ls-yes');
  const n=await p.evaluate(()=>Learn.get('kana:あ').reps);
  await p.reload();await visible(p,'.ls-yes');
  await p.goto(new URL('?reopen=1',p.url()).href);await visible(p,'#hm-main');
  await p.click('#hm-main');await visible(p,'.ls-yes');
  assert.equal(await p.evaluate(()=>Learn.get('kana:あ').reps),n);
  await p.click('#ls-next');
  for(const h of 'いうえお'){await answer(p,h);await p.click('#ls-next');}
  await visible(p,'.ls-end');assert.match(await textOf(p),/5.*5/);assert.match(await textOf(p),/か行/);
  const xp=await p.evaluate(()=>App.state.xp);assert.ok(xp>=10);assert.ok(await p.evaluate(()=>App.isCleared('lesson:kana-k1')));
  await p.click('#ls-again');await advance(p,5);
  for(const h of 'あいうえお'){await answer(p,h);await p.click('#ls-next');}
  await visible(p,'.ls-end');assert.equal(await p.evaluate(()=>App.state.xp),xp);
  await p.click('#ls-follow');await visible(p,'.ls-teach');assert.match(await read(p),/か/);
  await p.click('#backBtn');await visible(p,'#hm-main');
  assert.match(await p.locator('#hm-main').innerText(),/繼續上課/);
  await p.click('#hm-main');await visible(p,'.ls-teach');assert.match(await read(p),/か/);
  await p.click('#ls-list');await visible(p,'.ls-lead');assert.match(await p.locator('.ls-lead').innerText(),/第 2 課/);
});
test('choices | 旅遊、日檢、商務、文法各有教材和練習，可進入商店、查字和續課',async p=>{
  await open(p,'travel','n5');
  for(const [key,expect] of [['travel',/便利商店/],['exam',/は/],['work',/名刺/],['grammar',/は/]]){
    if(key!=='travel'){await p.click('[data-ct="'+key+'"]');await visible(p,'.ls-lead[data-subject="'+key+'"]');}
    await p.click('#ls-start');await visible(p,'.ls-teach');
    assert.match(await textOf(p),expect);await fits(p,'上課 '+key);
    if(key==='travel'){
      await p.click('.ls-teach [data-word]');await visible(p,'.wc-detail');
      await p.click('[data-card-save]');await p.keyboard.press('Escape');
      await p.click('#ls-context');await visible(p,'.ct-line');await p.click('#backBtn');await visible(p,'.ls-teach');
      assert.equal(await p.evaluate(()=>Learn.savedCards().length),1);
    }
    if(key==='exam'||key==='grammar'){
      assert.match(await textOf(p),/主題/);await visible(p,'.ls-teach [data-word]');
      await p.locator('.ls-teach [data-word]').filter({hasText:'学生'}).first().click();
      await visible(p,'.wc-detail');assert.match(await p.locator('.wc-detail').innerText(),/學生/);await p.keyboard.press('Escape');
    }
    if(key==='work')assert.match(await textOf(p),/名片/);
    await p.click('#ls-list');await visible(p,'.ls-lead');
  }
});
test('coverage | 每個程度與每一課都能教學和出題，含五十音、旅遊、職場與 727 條文法',async p=>{
  await open(p);const info=await p.evaluate(async()=>{
    const counts={},bad=[],ids=new Set();let grammar=0,total=0;
    for(const tab of ['kana','travel','work','grammar','exam']){
      const levels=['exam','grammar'].includes(tab)?['N5','N4','N3','N2','N1']:['N5'];
      counts[tab]=0;
      for(const lv of levels){
        const list=await Lessons.catalogue(tab,lv);
        if(!list.length)bad.push(tab+lv);
        for(const row of list){
          counts[tab]++;
          const unit=Lessons.build(row);
          if(!unit||!unit.items.length||!row.aim||ids.has(row.id)){bad.push(row.id);continue;}
          ids.add(row.id);
          if(tab==='grammar')grammar+=unit.items.length;
          for(const item of unit.items){
            total++;
            if(!item.zh||!item.jp||!item.id||tab==='kana'&&!item.sample)bad.push([row.id,item.jp]);
          }
          for(let i=0;i<unit.items.length;i++){
            const q=Lessons.question(unit,i);
            if(!q?.ask||!q.answer||q.options.length<2||new Set(q.options).size!==q.options.length||
              !q.options.includes(q.answer)||q.options.some(x=>!x?.trim()))bad.push([row.id,i,q]);
          }
        }
      }
    }
    return {counts,bad:bad.slice(0,10),grammar,total};
  });
  console.log(JSON.stringify(info));assert.deepEqual(info.bad,[]);
  assert.deepEqual([info.counts.kana,info.counts.travel,info.counts.work,info.counts.grammar,info.grammar],[16,14,32,66,727]);
  assert.ok(info.counts.exam>=900);assert.ok(info.total>9000);
});
test('access | 大字手機的下一步不被導覽蓋住，手寫使用課內字，回課保留原字',async p=>{
  await open(p);await p.click('#ls-start');await visible(p,'.ls-teach');await advance(p,2);
  await p.click('#ls-context');await visible(p,'.ls-wh b');assert.equal(await p.locator('.ls-wh b').textContent(),'う');
  await p.click('[data-nx]');assert.equal(await p.locator('.ls-wh b').textContent(),'ウ');
  await p.click('[data-nx]');await visible(p,'.ls-teach');assert.match(await read(p),/う/);
  await resize(p,320,635);
  await p.evaluate(()=>{App.state.ui.fs='xl';App.setTheme('dark');App.go('lesson',{tab:'grammar',id:'n5-1',lv:'N5'});});
  await visible(p,'.ls-teach');await fits(p,'320 文法大字');
  const checks=await p.evaluate(()=>{
    const b=document.getElementById('ls-next'), r=b.getBoundingClientRect();
    const t=document.querySelector('[data-ls-listen]');
    return [r.bottom<=innerHeight&&r.top>0,b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),parseFloat(getComputedStyle(t).fontSize)>=16,t.offsetHeight>=44];
  });
  assert.deepEqual(checks,[true,true,true,true]);
  await p.click('#ls-next');await visible(p,'.ls-teach');await fits(p,'320 第二個文法大字');
});
test('intro | 第一課示範發音和例字，存卡不換題，認完あいう後銜接えお，再完成同一行',async p=>{
  await p.click('#ob-first');await visible(p,'.ac-card .ac-jp');
  assert.match(await textOf(p),/張.*嘴/);assert.match(await textOf(p),/片假名/);
  await p.click('[data-kana-sample]');await visible(p,'[data-card-save]');await p.click('[data-card-save]');
  await p.keyboard.press('Escape');assert.deepEqual(await p.evaluate(()=>Learn.savedCards().map(c=>c.jp)),['朝']);
  for(const c of 'あいう'){
    await p.waitForFunction(k=>document.querySelector('.ac-card .ac-jp')?.textContent===k,c);
    await p.click('.ac-dock .primary');
  }
  for(const correct of ['a','i','u']){
    await visible(p,'.ac-opts button:not(:disabled)');
    const opts=p.locator('.ac-opts button'),i=(await opts.allTextContents()).findIndex(s=>s.trim()===correct);
    assert.ok(i>=0);await opts.nth(i).click();await p.click('.ac-fb .ac-go');
  }
  await visible(p,'#tdApply');assert.doesNotMatch(await textOf(p),/完成 0 項活動/);
  assert.match(await p.locator('.td-end h1').innerText(),/あ.*い.*う/);assert.match(await p.locator('#tdApply').innerText(),/え.*お/);
  await p.click('#tdApply');await visible(p,'.ls-teach');assert.match(await read(p),/え/);
  await advance(p,2);for(const h of 'あいうえお'){await answer(p,h);await p.click('#ls-next');}
  await visible(p,'.ls-end');assert.equal(await p.evaluate(()=>App.state.today.tracks['zero:kana'].applied),1);
  const xp=await p.evaluate(()=>App.state.xp);await p.reload();await visible(p,'.ls-end');
  assert.equal(await p.evaluate(()=>App.state.xp),xp);await p.click('#ls-follow');await visible(p,'.ls-teach');
  assert.match(await read(p),/か/);
});
test('examples | 文法講義和日用句卡都可挑出單字，按詞不翻面、不算答題',async p=>{
  await home(p);await p.evaluate(()=>App.go('glesson',{c:'n5-1'}));await visible(p,'.gl-ex [data-word]');
  await p.locator('.gl-ex [data-word]').filter({hasText:'学生'}).first().click();await p.click('[data-card-save]');await p.keyboard.press('Escape');
  await p.evaluate(()=>App.go('act',{type:'flashcard',items:[{id:'p:袋はいりません',jp:'袋はいりません',zh:'不用袋子',kana:'ふくろはいりません',type:'phrase'}],params:{teachOnly:true}}));
  await visible(p,'.ac-card [data-word]');await p.locator('.ac-card [data-word]').filter({hasText:'袋'}).first().click();
  await p.click('[data-card-save]');await p.keyboard.press('Escape');await visible(p,'.ac-card [data-word]');
  assert.deepEqual(await p.evaluate(()=>Learn.savedCards().map(c=>c.jp).sort()),['学生','袋']);
  assert.equal(await p.evaluate(()=>Learn.get('p:袋はいりません')?.reps||0),0);
});
test('level | 瀏覽日檢或文法不同級數、重開再回課表，不更改原有程度',async p=>{
  await open(p,'exam','zero');await resize(p,320,650);
  const lv=await p.evaluate(()=>App.profile().lv);
  assert.equal(await p.locator('[data-elv]').count(),5);
  await p.click('[data-elv="N3"]');await visible(p,'[data-elv="N3"][aria-current]');
  assert.match(await p.locator('.ls-plan').innerText(),/N3/);await fits(p,'日檢選課');
  await p.click('#ls-start');await visible(p,'.ls-teach');assert.match(await p.locator('.ls-top').innerText(),/N3/);
  await p.reload();await visible(p,'.ls-teach');await p.click('#ls-list');
  await visible(p,'[data-elv="N3"][aria-current]');assert.match(await p.locator('.ls-plan').innerText(),/繼續/);
  await p.click('[data-ct="grammar"]');await visible(p,'[data-glv="N2"]');await p.click('[data-glv="N2"]');
  await p.click('#ls-start');await visible(p,'.ls-teach');await p.reload();await visible(p,'.ls-teach');
  await p.click('#ls-list');await visible(p,'.ls-plan');assert.match(await p.locator('.ls-plan').innerText(),/N2/);
  assert.equal(await p.evaluate(()=>App.profile().lv),lv);
  const row=await p.evaluate(async()=>(await Lessons.catalogue('exam','N5')).find(r=>r.id==='n5-u45'));
  assert.match(row.aim,/寵物|房間/);assert.doesNotMatch(row.aim,/這課學「8 個單字」/);
});
test('kanaMode | 片假名也能獨立測驗，存檔、重新整理都保留題目，能切回平假名',async p=>{
  await open(p);await p.click('#ls-start');await visible(p,'.ls-teach');await advance(p,5);
  await visible(p,'.ls-options');assert.equal(await p.locator('#ls-script').count(),1);
  await p.click('#ls-script');await p.reload();await visible(p,'.ls-options');
  assert.match(await p.locator('.ls-check h2').innerText(),/片假名/);
  assert.ok((await p.locator('.ls-options button').allTextContents()).every(v=>/^[ァ-ヶ]+$/.test(v)));
  await answer(p,'ア');await visible(p,'.ls-yes');assert.equal(await p.locator('#ls-script').count(),0);
  await p.click('#ls-next');await answer(p,'イ');await p.click('#ls-next');
  await p.click('#ls-script');await answer(p,'う');await visible(p,'.ls-yes');
  assert.equal(await p.evaluate(()=>Learn.get('kana:あ').reps),1);
  const bad=await p.evaluate(async()=>{
    const list=await Lessons.catalogue('kana','N5'),bad=[];
    for(const r of list){const u=Lessons.build(r);u.items.forEach((it,i)=>{
      const q=Lessons.question(u,i,'kata');
      if(q.answer!==it.jp.split('・')[1]||q.options.length!==3||!q.options.every(v=>/^[ァ-ヶ]+$/.test(v)))bad.push(it.jp);
    });}
    return bad;
  });assert.deepEqual(bad,[]);
});
test('apply | N5 全部句型有情境填空和原因，答錯可看解釋與完整例句、點單字再試',async p=>{
  await open(p,'exam','n5');await p.click('#ls-start');await visible(p,'.ls-teach');await advance(p,2);
  await visible(p,'.ls-options');const prompt=await p.locator('.ls-check').innerText();
  assert.match(prompt,/（　）|（ ）/);assert.doesNotMatch(prompt,/わたしは学生です。/);
  const wrong=(await p.locator('.ls-options button').allTextContents()).find(x=>x!=='は');
  await answer(p,wrong);await visible(p,'.ls-no');await visible(p,'.ls-no [data-word]');
  assert.match(await p.locator('.ls-no').innerText(),/主題|介紹/);
  await p.locator('.ls-no [data-word]').first().click();await visible(p,'.wc-detail');await p.keyboard.press('Escape');
  await p.click('#ls-retry');await answer(p,'は');await p.click('#ls-next');await answer(p,'です');
  await visible(p,'.ls-yes');await p.click('#ls-next');await visible(p,'[data-ls-item]');
  const report=await p.evaluate(async()=>{
    const result={};
    for(const tab of ['exam','grammar']){
      let n=0;const bad=[];
      for(const r of await Lessons.catalogue(tab,'N5')){
        const u=Lessons.build(r);
        u.items.forEach((it,i)=>{
          if(it.type!=='grammar')return;
          n++;const q=Lessons.question(u,i);
          if(!q.explain||!q.solved||q.cue.replace('（　）',q.answer)!==q.solved.jp||!q.solved.zh||
            !q.options.includes(q.answer)||new Set(q.options).size!==3)bad.push(it.jp);
        });
      }
      result[tab]=[n,bad];
    }
    return result;
  });
  assert.deepEqual(report,{exam:[88,[]],grammar:[88,[]]});
});
test('lessonDaily | 教室答題也算進今日目標，答錯、重開和改看另一科不重複計算',async p=>{
  await open(p,'exam','n5');await p.click('#ls-start');await visible(p,'.ls-teach');await advance(p,2);
  const score=()=>p.evaluate(()=>[Partner.status().answered,Game.prog('ok'),Learn.dueCount()]);
  const wrong=(await p.locator('.ls-options button').allTextContents()).find(x=>x!=='は');
  await answer(p,wrong);assert.deepEqual((await score()).slice(0,2),[0,0]);
  await p.click('#ls-retry');await answer(p,'は');assert.deepEqual((await score()).slice(0,2),[1,1]);
  await p.reload();await visible(p,'.ls-yes');assert.deepEqual((await score()).slice(0,2),[1,1]);
  await p.evaluate(()=>App.go('lesson',{tab:'grammar',id:'n5-1',lv:'N5'}));await visible(p,'.ls-teach');
  await advance(p,3);await answer(p,'は');assert.deepEqual((await score()).slice(0,2),[1,1]);
  const due=(await score())[2];
  await p.evaluate(()=>App.go('lesson',{tab:'travel',id:'tr-konbini',lv:'N5'}));await visible(p,'.ls-teach');
  await advance(p,2);await answer(p,'はい、お願いします。');assert.deepEqual(await score(),[2,2,due]);
  assert.equal(await p.evaluate(()=>Object.keys(App.state.learn).some(k=>k.startsWith('p:'))),false);
});
test('context | N5 與商務每一詞都有雙語例句，考題採用相同例句，目標詞保留活用前的讀音',async p=>{
  await open(p,'exam','n5');
  const report=await p.evaluate(async()=>{
    const total={},errors=[];
    for(const tab of ['exam','work']){
      let count=0;
      for(const row of await Lessons.catalogue(tab,'N5')){
        const unit=Lessons.build(row);
        for(const [i,it] of unit.items.entries()){
          if(it.type!=='vocab')continue;
          const e=it.ex?.[0],focus=e?.focus,q=Lessons.question(unit,i);
          if(!e?.jp||!e.zh||!focus||focus.jp!==it.jp||focus.kana!==it.kana||!focus.voice||
            !focus.s||e.jp.slice(focus.at,focus.at+focus.s.length)!==focus.s||q.context?.jp!==e.jp){
            errors.push(row.id+' '+it.jp);continue;
          }
          count++;
        }
      }
      total[tab]=count;
    }
    return {total,missing:errors.length,examples:errors.slice(0,5)};
  });
  assert.deepEqual(report,{total:{exam:733,work:160},missing:0,examples:[]});
});
test('context | 商務名片例句，點選後直接收藏，練習時不洩漏中文，答完可翻回原句',async p=>{
  await open(p,'work','n4');await p.click('#ls-start');await visible(p,'.ls-example');
  assert.match(await p.locator('.ls-coach').innerText(),/名片/);
  await visible(p,'.ls-example .wc-focus');
  await p.click('.ls-example .wc-focus');await visible(p,'.wc-detail');await p.click('[data-card-save]');
  await visible(p,'[data-card-deck]');await p.keyboard.press('Escape');
  const card=await p.evaluate(()=>Learn.savedCards()[0]);
  assert.equal(card.jp,'名刺');assert.equal(card.kana,'めいし');assert.equal(card.ex,'こちらが私の名刺です。');
  await advance(p,5);await visible(p,'.ls-check');
  assert.match(await p.locator('.ls-check').innerText(),/こちらが/);
  assert.doesNotMatch(await p.locator('.ls-check').innerText(),/這是我的名片/);
  await answer(p,'名片');await visible(p,'.ls-yes .wc-focus');
  assert.match(await p.locator('.ls-yes').innerText(),/這是我的名片/);
  await p.click('.ls-yes .wc-focus');await visible(p,'[data-card-deck]');
  assert.equal(await p.evaluate(()=>Learn.savedCards().length),1);
});
test('context | 從會面例句點「会います」，卡片存「会う」，保留例句和讀音，重新開課不移位',async p=>{
  await open(p,'exam','n5');await p.click('#ls-start');await visible(p,'.ls-teach');
  await advance(p,2);await answer(p,'は');await advance(p,1);await answer(p,'です');await advance(p,1);
  await visible(p,'.ls-example .wc-focus');
  const extract=()=>p.locator('.ls-example .wc-focus').evaluate(el=>{const d=el.cloneNode(true);d.querySelectorAll('rt,rp').forEach(x=>x.remove());return d.textContent;});
  assert.equal(await extract(),'会います');
  await p.click('.ls-example .wc-focus');await visible(p,'.wc-detail');
  await p.click('[data-card-save]');await visible(p,'[data-card-deck]');await p.keyboard.press('Escape');
  const word=await p.evaluate(()=>Learn.savedCards()[0]);
  assert.deepEqual([word.jp,word.kana,word.exw],['会う','あう','会います']);
  assert.match(word.ex,/会います/);assert.match(word.exz,/見面/);
  await p.reload();await visible(p,'.ls-example .wc-focus');assert.equal(await extract(),'会います');
});
test('oneProgress | 上完旅遊第一課，首頁、課程、店員對話都算完成；句中單字隔天複習，整句不排',async p=>{
  await home(p,'n4',['travel']);
  await p.waitForFunction(()=>/便利商店/.test(document.querySelector('#main').innerText));
  await p.click('#hm-main');await visible(p,'.ls-teach');
  for(let i=0;i<60&&!await p.locator('.ls-end').count();i++){
    if(await p.locator('.ls-options button:not(:disabled)').count()&&!await p.locator('#ls-next,#ls-retry').count()){
      const b=p.locator('.ls-options button:not(:disabled)');await b.nth(i%await b.count()).click();
    }else await p.locator('#ls-next,#ls-retry').first().click();
  }
  await visible(p,'.ls-end');
  await p.waitForFunction(()=>Object.values(App.state.learn||{}).some(e=>e.src==='lesson'&&e.due>Date.now()));
  const learned=await p.evaluate(()=>Object.keys(App.state.learn));
  assert.ok(learned.filter(k=>k.startsWith('v:')).length>=3,learned.join());assert.equal(learned.some(k=>k.startsWith('p:')),false);
  await p.evaluate(()=>App.go('home'));await visible(p,'#hm-main');
  await p.waitForFunction(()=>/餐廳[\s\S]*第 2 課 · 已完成 1／14/.test(document.querySelector('#main').innerText));
  await tab(p,'課程');await visible(p,'.ls-lead');assert.match(await p.locator('.ls-plan').innerText(),/第 2 課[\s\S]*餐廳/);
  // 反過來：在店員對話完成拉麵店，課程表也打勾
  await p.evaluate(()=>{App.reward('counter:ramen',1,'對話');App.go('home');App.go('path',{tab:'travel'});});await visible(p,'.ls-lead');
  assert.equal(await p.evaluate(()=>Learn.lessonDone('tr-ramen')),true);
  assert.match(await p.locator('.ls-plan').innerText(),/2\s*\/\s*14/);
});
await runCases();
