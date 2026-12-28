// 受控的日文維基百科回應，內容為測試自編。每輪開新瀏覽器，不讀取外部新聞或使用者資料。
import assert from 'node:assert/strict';
import {test,home,visible,resize,fits,tab,textOf,runCases} from './ui-fixture.mjs';
const api='https://ja.wikipedia.org/w/api.php**';
const doc=(day,items)=>'<h3>'+day.replace(/(\d+)-(\d+)-(\d+)/,'$1年$2月$3日')+'</h3><ul>'+items.map(s=>'<li>'+s+' - 編集部</li>').join('')+'</ul>';
const mock=async(p,options={})=>{
 const today=await p.evaluate(()=>App.today());
 const rows=options.rows||[
   '（交通）東京の駅で、新しい電車が公開された。来月から運転を始める。',
   '（文化）京都で日本の文化についての展示会が始まった。',
   '（スポーツ）駅前の広場でサッカーの試合が行われた。',
   '（科学）新しい星を発見。'
 ];
 const log={requests:0,online:true};
 await p.route(api,async r=>{
   log.requests++;
   if(options.delay)await new Promise(res=>setTimeout(res,options.delay));
   if(!log.online)return r.abort();
   const html=doc(today,rows);
   return r.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'*'},json:{parse:{title:'Portal:最近の出来事',text:html}}});
 });
 return log;
};
const open=async p=>{
 await p.click('#hm-news');
 await visible(p,'.dn-brief [data-news-word]');
 await visible(p,'.dn-example [data-word]');
};
const snapshot=p=>p.evaluate(()=>[App.state.xp,JSON.stringify(App.state.cleared),Object.values(App.state.learn||{}).reduce((n,e)=>n+(e.reps||0),0)]);
test('daily | 首頁一鍵開新聞、聽重點、點單字存原句，閱讀與收藏不加分',async p=>{
 const log=await mock(p);await home(p,'zero',['kana']);
 const before=await snapshot(p);
 await p.waitForFunction(()=>window.DailyNews?.peek()?.items?.length);
 await open(p);
 assert.equal(log.requests,1,'預先下載後不用再等一次');
 const box=p.locator('.dn-brief');
 assert.match(await box.innerText(),/交通/);
 assert.match(await box.innerText(),/CC BY-SA 4.0/);
 assert.ok((await box.locator('[data-news-word]').count())>=2);
 assert.equal(await box.locator('.dn-story rt').count()>0,true);
 const jp=await box.locator('.dn-story').evaluate(el=>{const c=el.cloneNode(true);c.querySelectorAll('rt').forEach(n=>n.remove());return c.textContent.trim()});
 assert.equal(jp,'東京の駅で、新しい電車が公開された。','重點保留完整原句');
 await p.evaluate(()=>{window.spoken=[];App.speak=s=>spoken.push(s)});
 await p.click('[data-news-say="story"]');await p.click('[data-news-say="example"]');
 assert.equal(await p.evaluate(()=>spoken[0]),jp);
 assert.equal(await p.evaluate(()=>spoken.length),2);
 const word=box.locator('[data-news-word]').filter({hasText:'電車'});
 await word.click();await visible(p,'.wc-detail');
 assert.match(await p.locator('.wc-detail').innerText(),/でんしゃ/);
 await p.click('[data-card-save]');await visible(p,'[data-card-deck]');
 await p.getByRole('button',{name:'繼續學習',exact:true}).click();
 const card=await p.evaluate(()=>Learn.savedCards()[0]);
 assert.equal(card.jp,'電車');assert.equal(card.ex,jp);
 await box.locator('.dn-story [data-word]').filter({hasText:'電車'}).first().click();
 await visible(p,'[data-card-deck]');await p.getByRole('button',{name:'繼續學習',exact:true}).click();
 assert.equal(await p.evaluate(()=>Learn.savedCards().length),1);
 assert.deepEqual(await snapshot(p),before);
 await p.click('[data-news-next]');await visible(p,'.dn-grammar');
 assert.match(await box.locator('.dn-grammar').innerText(),/について/);
 assert.match(await box.locator('.dn-grammar').innerText(),/關於/);
 assert.ok(await box.locator('.dn-example .dn-zh').innerText());
 await box.locator('.dn-example [data-word]').first().click();await visible(p,'.wc-detail');
 await p.getByRole('button',{name:'繼續學習',exact:true}).click();
 await p.click('[data-news-prev]');await visible(p,'.dn-brief [data-news-word]');
 assert.match(await box.innerText(),/電車/);await p.click('#backBtn');await visible(p,'#hm-main');
});
test('fresh | 新使用者能看新聞再回到第一課，沒有網路也能讀先前內容、換則和更新',async p=>{
 const log=await mock(p);
 await p.click('#ob-news');await visible(p,'.dn-brief [data-news-word]');
 await p.click('#backBtn');await visible(p,'#ob-first');
 assert.equal(await p.evaluate(()=>App.profile().placed),false);
 await home(p);await p.reload();await visible(p,'#hm-news');
 await p.evaluate(()=>Object.defineProperty(navigator,'onLine',{value:false,configurable:true}));
 log.online=false;await open(p);
 assert.match(await textOf(p),/離線|上次下載/);
 assert.equal(log.requests,1);
 await p.click('[data-news-next]');await visible(p,'.dn-grammar');
 await p.evaluate(()=>delete navigator.onLine);log.online=true;
 await p.click('#rdNewsRe');await p.waitForFunction(()=>!!document.querySelector('.dn-brief')&&!document.querySelector('.dn-stale'));
 assert.equal(log.requests,2);
});
test('empty | 來源無回應可重試或改讀短文，不能把練習冒充新聞',async p=>{
 const log=await mock(p);log.online=false;
 await home(p);await p.click('#hm-news');
 await visible(p,'[data-news-retry]');assert.equal(await p.locator('.dn-brief').count(),0);
 await p.click('[data-news-short]');await visible(p,'.rd-art');await p.click('#backBtn');
 await visible(p,'[data-news-retry]');log.online=true;await p.click('[data-news-retry]');
 await visible(p,'.dn-story');assert.match(await textOf(p),/交通/);
 log.online=false;await p.click('#rdNewsRe');await visible(p,'.dn-stale');await visible(p,'[data-news-word]');
});
test('reader | 原本文章與新聞仍能切換，來源日期正確，不能插入 HTML',async p=>{
 await mock(p,{rows:['（交通）新しい電車が駅に到着した。','（文化）市は映画館を開いた。','（教育）学校で図書館の利用について発表した。','（経済）会社が新しい計画を発表した。','（社会）新しい本を発売した。','（生活）「&lt;img src=x onerror=alert(1)&gt;」という作品が展示された。']});
 await home(p);await p.evaluate(()=>App.go('read',{sec:'art'}));await visible(p,'[data-rdsec]');
 await p.selectOption('[data-rdsec]','news');await visible(p,'.dn-grammar');
 assert.equal(await p.locator('.dn-date').first().getAttribute('datetime'),await p.evaluate(()=>App.today()));
 await p.click('[data-news-list] summary');await visible(p,'#rdNews [data-n]');
 assert.equal(await p.locator('#rdNews [data-n]').count(),6,'精簡標題也能保留');
 assert.equal(await p.locator('.rd-news img,.rd-news [onerror]').count(),0);
 await p.click('#rdNews [data-n="0"]');await visible(p,'.rd-art');
 await p.click('#backBtn');await visible(p,'[data-rdsec]');await p.selectOption('[data-rdsec]','art');
 assert.equal(await p.locator('.dn-brief:visible').count(),0);
});
test('switch | 資料回來前換頁不跳回，手機大字、桌機與切換題目無橫溢',async p=>{
 await mock(p,{delay:600});await home(p);await p.click('#hm-news');await visible(p,'#rdNewsH');
 await tab(p,'首頁');await visible(p,'#hm-main');await p.waitForTimeout(700);await visible(p,'#hm-main');
 await open(p);
 for(const [w,h,size,mode] of [[320,568,'xl','dark'],[375,740,'xl','light'],[390,844,'m','light'],[768,1024,'l','dark'],[1280,860,'m','light']]){
   await resize(p,w,h);await p.evaluate(([mode,size])=>App.setTheme(mode,null,size),[mode,size]);
   await visible(p,'.dn-brief [data-news-word]');await fits(p,'新聞 '+w);
   const cut=await p.locator('.dn-brief button:not([data-word]),#rdNewsRe').evaluateAll(bs=>bs.filter(b=>{
     const r=b.getBoundingClientRect();return r.height<43||r.width<43||r.left<0||r.right>innerWidth+1||b.scrollWidth>b.clientWidth+2;
   }).map(b=>[b.innerText,b.offsetWidth,b.offsetHeight]));
   assert.deepEqual(cut,[],w+' 新聞按鈕');
   await p.click('[data-news-next]');await visible(p,'.dn-brief [data-news-word]');
 }
});
test('type | 手機預設標題 20、內文 16，手指仍有足夠的點按空間',async p=>{
 await resize(p,390,844);
 const sizes=async()=>p.evaluate(()=>['.easy-copy h1','.easy-copy p','.easy-start','.easy-rows b'].map(sel=>parseFloat(getComputedStyle(document.querySelector(sel)).fontSize)));
 assert.deepEqual(await sizes(),[20,16,17,16]);
 await home(p);assert.deepEqual(await sizes(),[20,16,17,16]);
 const row=p.locator('#hm-news');
 assert.ok((await row.boundingBox()).height>=44);
 await p.click('#nvSize');
 await p.waitForFunction(()=>parseFloat(getComputedStyle(document.querySelector('.easy-copy p')).fontSize)>=20);
 const big=await sizes();
 assert.ok(big[0]>=25&&big[1]>=20);
 await p.click('#nvSize');
 await p.waitForFunction(()=>getComputedStyle(document.querySelector('.easy-copy p')).fontSize==='16px');
 assert.deepEqual(await sizes(),[20,16,17,16]);
});
test('type | 每日新聞循標準字級，不在文字上重複放大',async p=>{
 await resize(p,390,844);await mock(p);await home(p);await open(p);
 const sizes=()=>p.evaluate(()=>['.dn-story [data-word]','.dn-terms b','.dn-example [data-word]','.dn-brief rt'].map(sel=>parseFloat(getComputedStyle(document.querySelector(sel)).fontSize)));
 assert.deepEqual(await sizes(),[16,16,16,13]);
 await p.evaluate(()=>App.setTheme('dark',null,'xl'));
 // 切換會在下一幀套用，讀到新尺寸後再驗每層字級。
 await p.waitForFunction(()=>getComputedStyle(document.querySelector('.dn-terms b')).fontSize==='24px');
 assert.deepEqual(await sizes(),[24,24,24,19.5]);
 await fits(p,'特大新聞');
});
test('context | 報導與生活例句學同一個動作，複合詞能整個加到字卡',async p=>{
 await mock(p,{rows:['（政治）文部科学大臣が辞表を提出。','（スポーツ）地元のチームが初優勝。']});
 await home(p);await open(p);
 const both=await p.evaluate(()=>DailyNews.peek().items.map(n=>{
   const a=NewsLesson.analyse(n);
   return [a.text,a.terms.map(t=>t.jp),a.grammar?.ex[0],a.grammar?.match,a.grammar?.ex[1]];
 }));
 for(const [jp,words,ex,frag,zh] of both){
   const k=jp.includes('提出')?'提出':'初優勝';
   assert.equal(frag,k);assert.ok(ex.includes(k),ex);assert.ok(zh);
   assert.ok(words.includes(k));
   if(k==='提出'){
     assert.ok(words.includes('辞表')&&words.includes('文部科学大臣'));
     assert.ok(!words.includes('科学'));
   }
 }
 if(!await p.locator('.dn-story').getByRole('button',{name:'辞表，看單字'}).count())await p.click('[data-news-next]');
 assert.match(await p.locator('.dn-lead').innerText(),/提出辭呈/);
 await p.locator('.dn-story').getByRole('button',{name:'辞表，看單字'}).click();
 await visible(p,'[data-card-save]');await p.click('[data-card-save]');await visible(p,'[data-card-deck]');
 const card=await p.evaluate(()=>Learn.savedCards()[0]);
 assert.equal(card.jp,'辞表');assert.equal(card.kana,'じひょう');assert.match(card.zh,/辭呈/);
 assert.equal(card.ex,'文部科学大臣が辞表を提出。');
});
test('examples | 新聞動作和口語教材逐句對應，推測和否定不能說成事實',async p=>{
 await mock(p);await home(p);await open(p);
 const bad=await p.evaluate(()=>{
   const report=[];
   const read=title=>NewsLesson.analyse({title,day:App.today()});
   for(const [word,kana,,jp,zh] of NEWS_PRACTICE.actions){
     const a=read('きょう、'+word+'。');
     if(a.grammar?.ex[0]!==jp||a.grammar?.ex[1]!==zh||!a.terms.some(t=>t.jp===word&&t.kana===kana))report.push(word);
   }
   for(const [phrase,zh] of NEWS_PRACTICE.points)if(read('きょう、'+phrase+'。').point!==zh)report.push(phrase);
   if(read('辞表を提出しなかった。').point||read('新しい駅が開業する予定。').point)report.push('不可省略否定或預定');
   return report;
 });
 assert.deepEqual(bad,[]);
});
test('cache | 慢網先讀快取，有新一批後由讀者自己切換，不打斷現有報導',async p=>{
 let again,requests=0;const hold=new Promise(res=>{again=res});
 const today=await p.evaluate(()=>App.today());
 await p.route(api,async r=>{
   requests++;await hold;
   return r.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'*'},json:{parse:{title:'Portal:最近の出来事',text:doc(today,['（交通）新しい駅が開業。'])}}});
 });
 await p.evaluate(day=>{
   const link='https://ja.wikipedia.org/wiki/Portal:最近の出来事';
   localStorage.setItem('jpq.daily-news.v1',JSON.stringify({at:Date.now()-86400000,items:[{day,title:'代表チームが初優勝。',link,src:'スポーツ'}]}));
 },today);
 try{
   await p.click('#ob-news');await p.locator('.dn-story').waitFor({state:'visible',timeout:7500});
   assert.match(await textOf(p),/初優勝/);
 }finally{again()}
 await p.locator('#rdNewsRe[data-ready]').waitFor({state:'visible',timeout:5000});
 assert.match(await textOf(p),/初優勝/);
 await p.click('#rdNewsRe');await visible(p,'.dn-story');assert.match(await p.locator('.dn-story').innerText(),/開業/);
 assert.equal(requests,1);
 assert.equal(await p.locator('.dn-stale').count(),0);
 await p.evaluate(()=>Object.defineProperty(navigator,'onLine',{value:false,configurable:true}));
 const before=requests;
 const docResult=await p.evaluate(()=>LinkImport.newsDoc({...DailyNews.peek().items[0],rel:[{t:'駅',href:'https://ja.wikipedia.org/wiki/駅'}]}));
 assert.match(docResult.text,/開業/);assert.equal(requests,before,'離線只讀既有摘要');
});
test('article | 新聞詳情沿用完整字詞、讀音、羅馬字及字卡',async p=>{
 await mock(p,{rows:['（政治）文部科学大臣が辞表を提出。']});await home(p);await open(p);
 await p.click('[data-news-article]');await visible(p,'.rd-art .rd-body .rd-w');
 const read=()=>p.locator('.rd-body .rd-w').evaluateAll(els=>els.map(e=>{
   const r=e.querySelector('.rd-s').cloneNode(true);r.querySelectorAll('rt').forEach(rt=>rt.remove());
   return [r.textContent,e.querySelector('rt')?.textContent,e.querySelector('.rd-ro')?.textContent];
 }));
 const words=await read();
 assert.ok(words.some(([jp,kana])=>jp==='文部科学大臣'&&kana==='もんぶかがくだいじん'),JSON.stringify(words));
 assert.ok(words.some(([jp,kana,ro])=>jp==='辞表'&&kana==='じひょう'&&ro));
 await p.locator('.rd-body .rd-w').filter({hasText:'辞表'}).first().click();
 await visible(p,'.rd-mean');assert.match(await p.locator('.rd-mean').first().innerText(),/辭呈/);
});
test('fold | 短篇標準字在 390 × 844 第一屏能直接操作下方按鈕',async p=>{
 await resize(p,390,844);await mock(p,{rows:['（政治）文部科学大臣が辞表を提出。','（政治）市長が辞任。']});await home(p);await open(p);
 const [bottom,top]=await p.evaluate(()=>[document.querySelector('.dn-actions').getBoundingClientRect().bottom,document.querySelector('#nav').getBoundingClientRect().top]);
 assert.ok(bottom+4<=top,'按鈕下緣 '+bottom+' 導覽列上緣 '+top);
});
await runCases();
