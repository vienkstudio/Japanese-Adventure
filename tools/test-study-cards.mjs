// 單字卡與複習分開。檢查 DOM 互動、還原、禮貌形、原句、同形異音及 XSS。
import assert from 'node:assert/strict';
import { test, visible, home, runCases, textOf, tab, fits, resize } from './ui-fixture.mjs';

test('state | 加卡不動成績，取消收藏也保留舊資料', async p=>{
  await home(p,'n3',['exam']);
  const out=await p.evaluate(async()=>{
    for(const l of ['n5','n4','n3','n2','n1']) await App.loadScript('data/mind/lex-'+l+'.js');
    const w={jp:'開く',kana:'あく',zh:'開',ex:'ドアが開く。',exz:'門開了。',source:'旅行'};
    const id=Learn.vid(w.jp,w.kana);
    Learn.record(id,3,{item:w}); Learn.fav(id,true);
    const snapshot=()=>JSON.stringify([Learn.status(id),Learn.get(id).due,Learn.get(id).stab,Learn.get(id).reps,Learn.get(id).fav,Learn.dueCount(),Partner.status().total,App.state.xp]);
    const before=snapshot();
    Learn.saveCard(w);Learn.saveCard(w);
    Learn.saveCard({...w,kana:'ひらく',zh:'打開',ex:'本を開く。',exz:'翻開書。'});
    const words=Learn.savedCards().map(x=>[x.id,x.ex]);
    const no=Learn.saveCard({type:'phrase',id:'p:整句',jp:'本を開く。',zh:'翻開書。'});
    const saved=snapshot(); Learn.removeCard(id);
    return {words,no:!!no,saved,before,end:snapshot(),left:Learn.savedCards().length};
  });
  assert.equal(out.no,false);assert.equal(out.before,out.saved);assert.equal(out.end,out.before);
  assert.equal(out.words.length,2);assert.equal(out.left,1);
  assert.equal(new Set(out.words.map(r=>r[0])).size,2);
  assert.deepEqual(out.words.map(r=>r[1]).sort(),['ドアが開く。','本を開く。'].sort());
});
test('word | 回話前直接點詞，保留詞形和語境，不代替使用者回話', async p=>{
  await home(p);await p.evaluate(()=>App.go('counter',{id:'konbini'}));
  await visible(p,'.ct-line');assert.match(await textOf(p),/點.*單字/);
  await visible(p,'.ct-line [data-word]');
  await p.locator('.ct-line [data-word]').filter({hasText:'温'}).first().click();
  await visible(p,'[data-card-save]');assert.match(await p.locator('.wc-detail').innerText(),/加熱/);
  await p.click('[data-card-save]');await visible(p,'[data-card-deck]');
  assert.match(await p.locator('.wc-detail').innerText(),/已加入/);
  const after=await p.evaluate(()=>({cards:Learn.savedCards(),ans:App.state.counter.runs.konbini||[],due:Learn.dueCount(),total:Partner.status().total}));
  assert.deepEqual(after.ans,[]);assert.equal(after.cards.length,1);assert.equal(after.due,0);assert.equal(after.total,0);
  assert.equal(after.cards[0].jp,'温める');assert.equal(after.cards[0].kana,'あたためる');
  assert.equal(after.cards[0].ex,'お弁当は温めますか。');assert.match(after.cards[0].exz,/便當/);
  await p.click('[data-card-deck]');await visible(p,'#cCard');assert.equal(await p.inputValue('#deck-picker'),'saved');
  await p.click('#cCard');assert.match(await p.locator('#cCard .c-back').innerText(),/加熱/);
  assert.match(await p.locator('#cCard .c-ex').innerText(),/お弁当は温めますか。/);
  await p.reload();await visible(p,'#cCard');assert.equal(await p.inputValue('#deck-picker'),'saved');
  await p.click('#backBtn');await visible(p,'.ct-line [data-word]');
  await p.locator('.counter-choices [data-word]').first().click();
  await visible(p,'.wc-detail');await p.keyboard.press('Escape');
  assert.equal(await p.evaluate(()=>App.state.counter.runs.konbini?.length||0),0);
  await p.click('[data-reply="0"]');await visible(p,'#counter-undo');
  await p.locator('.ct-line [data-word]').filter({hasText:'袋'}).first().click();
  await p.click('[data-card-save]');await p.keyboard.press('Escape');
  assert.equal(await p.evaluate(()=>Learn.savedCards().length),2);
  await p.click('[data-reply="0"]');await p.click('[data-reply="0"]');await visible(p,'.counter-result');
  assert.equal(await p.locator('.counter-result [data-track^="phrase:"]').count(),0);
  assert.doesNotMatch(await textOf(p),/加入複習/);
  await p.evaluate(()=>App.go('counter',{book:true}));await visible(p,'.counter-book [data-word]');
  await p.locator('.counter-book [data-word]').first().click();await visible(p,'.wc-detail');
  await p.keyboard.press('Escape');await tab(p,'練習');await visible(p,'[data-saved-deck]');
  await p.click('[data-saved-deck]');await visible(p,'#cCard');
  assert.equal(await p.inputValue('#deck-picker'),'saved');
  await resize(p,320,568);await p.evaluate(()=>App.setTheme('dark',null,'xl'));await fits(p,'我的字卡');
  await p.click('[data-card-remove]');await p.locator('.modal-btns button.primary').click();
  assert.equal(await p.evaluate(()=>Learn.savedCards().length),1);
});
test('phrase | 手冊保留大字顯示，點日文另存單字，重複點不重複收藏',async p=>{
  await home(p);await p.evaluate(()=>App.go('phrasebook',{cat:'must'}));
  await visible(p,'.pb-row [data-word]');
  const b=p.locator('.pb-row [data-word]').first();
  await b.click();await visible(p,'[data-card-save]');await p.click('[data-card-save]');
  await visible(p,'[data-card-deck]');await p.keyboard.press('Escape');
  await b.click();await visible(p,'[data-card-deck]');await p.keyboard.press('Escape');
  assert.equal(await p.evaluate(()=>Learn.savedCards().length),1);
  assert.equal(await p.locator('.pb-full').count(),0);
  await p.locator('.pb-row .pb-show').first().click();await visible(p,'.pb-full');await p.keyboard.press('Escape');
  assert.equal(await p.evaluate(()=>Learn.dueCount()),0);
});
test('safe | 外來內容只顯示文字，舊句卡不會被轉換或刪除',async p=>{
  await home(p);await p.evaluate(()=>{
    App.state.world={cards:{one:{jp:'袋をください。',zh:'請給我袋子。',kana:'ふくろをください'}}};
    Learn.saveCard({jp:'<b>犬</b>',kana:'いぬ',zh:'狗',ex:'<img src=x onerror=alert(1)>',exz:'範例'});
    App.go('cards',{deck:'saved'});
  });
  await visible(p,'#cCard');
  assert.equal(await p.locator('#cCard .c-ex img').count(),0);assert.equal(await p.locator('#cCard .c-jp b').count(),0);
  await p.selectOption('#deck-picker','sent');await visible(p,'#cCard');
  assert.match(await p.locator('#cCard').innerText(),/袋をください/);
});
test('dialogue | 14 種店家每句都能立刻點字，沒有漏字或空白詞義',async p=>{
  await home(p);await p.evaluate(()=>App.go('counter',{id:'konbini'}));await visible(p,'.ct-line');
  const {count,lines,missing,uncached}=await p.evaluate(async()=>{
    const all=new Map(),missing=[],uncached=[];
    const hira=t=>String(t).replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96)).replace(/[^ぁ-んー]/g,'');
    for(const s of CounterTalk.list){
      function read(a){
        const turn=CounterTalk.at(s.id,a);all.set(turn.jp,turn.kana);
        turn.choices.forEach((v,i)=>{all.set(v.jp,v.kana);read([...a,i]);});
      }
      read([]);
    }
    for(const [l,kana] of all){
      const words=await WordCards.tokens(l);
      if(!window.CounterTerms?.has(l))uncached.push(l);
      if(hira(words.map(t=>t.voice||t.s).join(''))!==hira(kana))missing.push('讀音 '+l);
      if(words.map(w=>w.s).join('')!==l||words.every(w=>w.plain))missing.push(l);
      for(const t of words)if(!t.plain&&(!t.zh||!t.kana||!t.jp))missing.push(t.s);
    }
    return {count:CounterTalk.list.length,lines:all.size,missing:[...new Set(missing)],uncached:uncached.length};
  });
  assert.equal(count,14);assert.ok(lines>=182);assert.deepEqual(missing,[]);assert.equal(uncached,0);
});
test('pending | 分詞還在準備時按「学生」，字典就緒後開同一個詞，不漏掉第一次點擊',async p=>{
  await home(p,'zero',['kana']);
  await p.evaluate(()=>{
    const send=Worker.prototype.postMessage,queue=[];
    Worker.prototype.postMessage=function(msg,...rest){
      if(msg?.lines?.includes('わたしは学生です。'))queue.push(()=>send.call(this,msg,...rest));
      else send.call(this,msg,...rest);
    };
    window.releaseWord=()=>{Worker.prototype.postMessage=send;queue.forEach(f=>f());};
    App.go('lesson',{tab:'exam',lv:'N5',id:'n5-u1'});
  });
  await visible(p,'.ls-example .wc-line');
  const pt=await p.locator('.ls-example .wc-line').first().evaluate(el=>{
    const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
    while(w.nextNode()){
      const t=w.currentNode,i=t.nodeValue.indexOf('学');if(i<0)continue;
      const r=document.createRange();r.setStart(t,i);r.setEnd(t,i+1);
      const b=r.getBoundingClientRect();return {x:b.left+b.width*.35,y:b.top+b.height*.5};
    }
  });
  await p.mouse.click(pt.x,pt.y);
  assert.equal(await p.locator('.wc-line[aria-busy=true]').count(),1);
  await p.evaluate(()=>releaseWord());await visible(p,'.wc-detail');assert.match(await p.locator('.wc-detail').innerText(),/學生/);
  await p.click('[data-card-save]');await p.keyboard.press('Escape');
  assert.deepEqual(await p.evaluate(()=>Learn.savedCards().map(x=>x.jp)),['学生']);
  assert.equal(await p.evaluate(()=>App.state.lessons.progress['n5-u1'].i),0);
});
test('workWords | 商務對話、學習卡和回答可點詞，不誤選選項或切換步驟',async p=>{
  await home(p,'n4',['work']);await p.evaluate(()=>App.go('biz-unit',{id:'intro',sec:'dlg'}));
  await visible(p,'.bz-intro');await p.click('.bz-run [data-next]');await visible(p,'.bz-dlg');
  const choices=await p.locator('[data-opt]').count();assert.ok(choices>1);
  await p.locator('[data-opt]').first().click();await visible(p,'.bz-fb');
  assert.equal(await p.locator('.bz-fb .wc-line').count(),1);
  await visible(p,'.bz-fb [data-word]');const before=await p.locator('.bz-count').innerText();
  const b=p.locator('.bz-fb [data-word]').first();await b.click();await visible(p,'.wc-detail');
  if(await p.locator('.wc-detail input').count())await p.fill('.wc-detail input','自訂詞義');
  await p.click('[data-card-save]');await p.keyboard.press('Escape');
  assert.equal(await p.locator('.bz-count').innerText(),before);
  assert.equal(await p.locator('[data-opt]').count(),choices);assert.equal(await p.locator('button button').count(),0);
  assert.equal(await p.evaluate(()=>Learn.savedCards().length),1);
  await p.evaluate(()=>App.go('biz-unit',{id:'phone',sec:0}));await visible(p,'.bz-flash');
  await p.click('.bz-flash [data-biz-word]');await visible(p,'.wc-detail');await p.keyboard.press('Escape');
  await visible(p,'.bz-flash [data-card-id]');
});
test('articleCards | 文章只批次儲存單字，舊成績、錯題和到期筆數都不改',async p=>{
  await home(p,'n5',['exam']);await p.evaluate(()=>App.go('read-article',{today:true}));
  await visible(p,'[data-all="v"]');
  assert.match(await p.locator('[data-all="v"]').innerText(),/字卡/);
  assert.equal(await p.locator('[data-all="p"]').count(),0);
  const before=await p.evaluate(()=>[App.state.xp,Learn.dueCount()]);
  await p.click('[data-all="v"]');
  const saved=await p.evaluate(()=>Learn.savedCards().map(it=>it.id));
  assert.ok(saved.length>0&&saved.every(id=>id.startsWith('v:')));
  assert.equal(await p.locator('.rd-li [data-card-id].on').count()>0,true);
  await p.click('[data-all="v"]');assert.deepEqual(await p.evaluate(()=>Learn.savedCards().map(it=>it.id)),saved);
  await p.reload();await visible(p,'[data-all="v"]');
  assert.deepEqual(await p.evaluate(()=>[App.state.xp,Learn.dueCount()]),before);
  assert.deepEqual(await p.evaluate(()=>Learn.savedCards().map(it=>it.id)),saved);
});
test('lookCard | 工具用「水」查字、存卡、翻面，再回查詢不會清除原字',async p=>{
  await home(p,'zero',['kana']);await p.click('[data-hop=tools]');await visible(p,'#lkQuery');
  await p.click('[data-example="水"]');await visible(p,'.lk-w[data-kw]');
  await p.locator('.lk-w[data-kw]').filter({hasText:'水'}).first().click();await visible(p,'.wh-act [data-card-id]');
  await p.click('.wh-act [data-card-id]');await p.keyboard.press('Escape');
  await p.click('[data-open-saved]');await visible(p,'#cCard');await p.click('#cCard');
  assert.match(await p.locator('#cCard').innerText(),/水/);await p.click('#backBtn');await visible(p,'#lkQuery');
  assert.equal(await p.locator('#lkQuery').inputValue(),'水');
  assert.equal(await p.evaluate(()=>Learn.savedCards().length),1);
});
test('cardHeight | 翻面後能看完原句，也能在第一屏按到要學、會了和發音',async p=>{
  await home(p,'zero',['kana']);
  await p.evaluate(()=>App.go('lesson',{tab:'travel',id:'tr-konbini',lv:'N5'}));await visible(p,'.ls-prompt [data-word]');
  await p.locator('.ls-prompt [data-word]').filter({hasText:'温'}).first().click();await p.click('[data-card-save]');
  await p.click('[data-card-deck]');await visible(p,'#cCard');await p.click('#cCard');
  await p.waitForFunction(()=>document.querySelector('#cCard').getAttribute('aria-pressed')==='true');
  const bad=[];
  for(const [w,h,size] of [[375,740,'m'],[390,844,'m'],[414,816,'l'],[320,640,'xl'],[375,740,'xl']]){
    await resize(p,w,h);await p.evaluate(s=>{App.setTheme('light',null,s);window.scrollTo(0,0);},size);
    await visible(p,'#cYes');
    await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
    const ok=await p.evaluate(()=>{
      const bottom=document.querySelector('#nav').getBoundingClientRect().top;
      const data=['#cNo','#cYes','#cSay'].map(id=>{
        const x=document.querySelector(id),b=x.getBoundingClientRect();
        const hit=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);
        return b.bottom<=bottom+1&&b.top>=0&&x.contains(hit);
      });
      const ex=document.querySelector('#cCard .c-back .c-ex').getBoundingClientRect();
      return {data,ex:ex.bottom<=document.querySelector('#cNo').getBoundingClientRect().top+1,
        nav:Math.round(bottom),buttons:Math.round(document.querySelector('#cYes').getBoundingClientRect().bottom)};
    });
    if(!ok.ex||!ok.data.every(Boolean))bad.push([w,ok]);
  }
  assert.deepEqual(bad,[],JSON.stringify(bad));
});

// 用自編的日常短句，不下載影片或聲音，也不啟動播放。
async function mediaFixture(p,kind){
  await home(p,'n5',['exam']);
  await p.evaluate(async kind=>{
    const group=kind==='group',song=kind==='text',route=song?'song':'video';
    await Home.need(route);
    const id=song?'mytest':group?'v:localonly':'vf:mine';
    const lines=group?[]:[{jp:'学生は公園で水を飲みます。',zh:'學生在公園喝水。',t:0},{jp:'学校の前に駅があります。',zh:'學校前面有車站。',t:3}];
    if(group){
      await App.loadScript('data/video-words.js');
      window.VIDEOS=[['localonly','mine','N5',9,'上學','上學','測試','ja',[1,0,0,0,0]]];
      window.VIDEO_WORDS={localonly:[['学校','がっこう',[1],'學校'],['水','みず',[2],'水'],['水を飲む','みずをのむ',[3],'~喝水']]};
      window.VIDEO_GRAM={localonly:[]};
    }
    await Songs.put({id,title:'我的例句',by:'',src:{type:'tts'},lines,...(song?{}:{cat:'mine'})});
    App.go(route,{id,tab:'word'});
  },kind);
}
const learning=p=>p.evaluate(()=>({xp:App.state.xp,due:Learn.dueCount(),
  reviews:Object.entries(App.state.learn||{}).filter(([id,it])=>it.star||it.reps||/^(p|g):/.test(id)).map(([id])=>id).sort()}));
for(const kind of ['text','sub','group'])test('media | '+({text:'自備文字',sub:'自備字幕',group:'分組單字'})[kind]+'只批次收藏單字，保留舊卡，不改答題與複習',async p=>{
  await mediaFixture(p,kind);
  const sel=kind==='text'?'.sg-vocab [data-all="v"]':kind==='sub'?'.sg-vocab [data-all]':'[data-vadd]';
  if(kind==='text'){await visible(p,'.sg-vocab summary');await p.click('.sg-vocab summary');}
  await visible(p,sel);
  if(kind==='group'){
    await p.selectOption('[data-vf]','ph');
    assert.equal(await p.locator(sel).isVisible(),false,'只有片語時沒有批次加入整句');
    await p.selectOption('[data-vf]','all');
  }
  const before=await learning(p);
  await p.click(sel);
  assert.deepEqual(await learning(p),before);
  assert.match(await p.locator(sel).innerText(),/字卡/);
  const rows=await p.evaluate(()=>Learn.savedCards().map(it=>[it.id,it.jp,it.ex]));
  assert.ok(rows.length>=2&&rows.every(([id])=>id.startsWith('v:')),JSON.stringify(rows));
  assert.ok(rows.some(([,jp,ex])=>jp==='学校'&&(kind==='group'||ex?.includes('学校'))));
  assert.equal(await p.locator('#main [data-card-id].on').count()>=2,true);
  if(kind==='group')assert.deepEqual(rows.map(r=>r[1]).sort(),['学校','水']);
  await p.click(sel);
  assert.deepEqual(await learning(p),before);
  assert.deepEqual(await p.evaluate(()=>Learn.savedCards().map(it=>[it.id,it.jp,it.ex])),rows);
});

for(const kind of ['article','text','sub','group'])test('tapMedia | 點詞表裡的日文可開卡片再決定是否保存 '+kind,async p=>{
  await resize(p,320,640);
  if(kind==='article'){
    await home(p,'n5',['exam']);await p.evaluate(()=>App.go('read-article',{today:true}));
    await visible(p,'[data-all="v"]');
  }else{
    await mediaFixture(p,kind);
    if(kind==='text'){await visible(p,'.sg-vocab summary');await p.click('.sg-vocab summary');}
    await visible(p,kind==='group'?'[data-vadd]':'.sg-vocab [data-all]');
  }
  const sel=kind==='group'?'.vd-list':kind==='article'?'.rd-li':'.sg-vocab';
  const links=p.locator(sel+' [data-reader-term]');
  assert.ok(await links.count()>0,'單字本身要可以按');
  const word=kind==='article'?links.first():links.filter({hasText:'学校'}).first();
  const original=await learning(p);
  await word.click();await visible(p,'.wc-detail');if(kind!=='group')await visible(p,'.wc-detail blockquote');
  assert.deepEqual(await p.evaluate(()=>Learn.savedCards().map(it=>it.jp)),[]);
  await p.keyboard.press('Escape');await word.focus();await word.press('Enter');
  await p.click('[data-card-save]');await visible(p,'[data-card-deck]');
  await p.keyboard.press('Escape');
  const saved=await p.evaluate(()=>Learn.savedCards().map(it=>it.jp));
  assert.equal(saved.length,1);if(kind!=='article')assert.deepEqual(saved,['学校']);
  assert.deepEqual(await learning(p),original);await fits(p,kind+'單字表');
});
test('tapMedia | 超過 30 個詞可以取消，重複、片語、句子與文法都不算單字',async p=>{
  await home(p);await p.evaluate(async()=>{
    await Home.need('song');await App.loadScript('data/course-practice.js');
    const list=COURSE_PRACTICE.beginner.slice(0,31).map(([jp,kana,ex])=>App.wordItem({jp,kana,zh:'中文',ex},'測試用詞表','word'));
    window.addExamples=()=>Songs.addAll({root:document.querySelector('#main'),tokens:[]},[...list,list[1],
      {id:'g:01',type:'grammar',jp:'ます',zh:'禮貌形'},
      {id:'p:水を飲む',type:'phrase',jp:'水を飲む',zh:'喝水'},
      {id:'p:水を飲みます。',type:'sentence',jp:'水を飲みます。',zh:'喝水'}]);
    window.addExamples();
  });
  await visible(p,'.modal');assert.match(await p.locator('.modal').innerText(),/31 張單字卡/);
  await p.locator('.modal-btns button').first().click();assert.equal(await p.evaluate(()=>Learn.savedCards().length),0);
  const before=await learning(p);await p.evaluate(()=>window.addExamples());await p.click('.modal-btns .primary');
  assert.equal(await p.evaluate(()=>Learn.savedCards().length),31);assert.deepEqual(await learning(p),before);
});

for(const kind of ['article','text','sub','group'])test('largeTerms | 窄螢幕大字能讀完整加卡操作 '+kind,async p=>{
  await resize(p,320,640);await p.evaluate(()=>App.setTheme('dark',null,'xl'));
  if(kind==='article'){
    await home(p,'n5',['exam']);await p.evaluate(()=>App.go('read-article',{today:true}));
  }else{
    await mediaFixture(p,kind);
    if(kind==='text'){await visible(p,'.sg-vocab summary');await p.click('.sg-vocab summary');}
  }
  const sel=kind==='group'?'[data-vadd]':kind==='sub'?'.sg-vocab [data-all]':'[data-all="v"]';
  await visible(p,sel);
  const buttons=p.locator('.rd-sech button,.sf-w .track-btn,.rd-li .track-btn');
  const check=async()=>{
    const bad=await buttons.evaluateAll(nodes=>nodes.filter(b=>b.offsetWidth>0).flatMap(b=>{
      const r=b.getBoundingClientRect(),before=getComputedStyle(b,'::before').content;
      return r.width<44||r.height<44||r.height>70||b.scrollWidth>r.width+2||
        (b.classList.contains('track-btn')&&(!['none','normal','""'].includes(before)||parseFloat(getComputedStyle(b).fontSize)<15))?
        [[b.textContent.slice(0,12),Math.round(r.width),Math.round(r.height),before]]:[];
    }));
    assert.deepEqual(bad,[],JSON.stringify(bad.slice(0,4)));
  };
  await check();await p.click(sel);await check();
  await fits(p,kind);
});
await runCases();