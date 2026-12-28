// 本課配對。只從目前單元取題，與上課作答、單字到期日分開。
(function(){
  'use strict';
  const esc=App.esc;
  function choose(u,at=0){
    const rows=u.items||[],n=rows.length,start=Math.min(Math.max(at-2,0),Math.max(n-3,0));
    const selected=[],a=new Set(),b=new Set();
    for(let j=0;j<n&&selected.length<3;j++){
      const i=(start+j)%n,it=rows[i];
      const [left,right]=it.type==='kana'?it.jp.split('・'):[it.zh,it.jp];
      if(!left||!right||a.has(left)||b.has(right)||left==='（自填）')continue;
      a.add(left);b.add(right);selected.push(i);
    }
    return selected;
  }
  function render(el,u,params,state){
    const kana=u.tab==='kana',head=kana?'把相同讀音配成一對':'幫日文找到中文意思';
    const ids=u.items.map(it=>it.id);
    const previous=state.match;
    const toLesson=()=>{
      const finished=!state.progress[u.id]&&App.isCleared('lesson:'+u.id);
      return App.backTo('lesson',{...Lessons.params(u),...(finished?{finished:true,misses:state.last?.id===u.id?state.last.misses||[]:[]}:{} )});
    };
    const valid=previous?.id===u.id&&Array.isArray(previous.items)&&Array.isArray(previous.right)&&Array.isArray(previous.hits)
      &&previous.items.length>=2&&previous.items.length<=3&&previous.items.every(Number.isInteger)
      &&new Set(previous.items).size===previous.items.length
      &&previous.right.length===previous.items.length&&new Set(previous.right).size===previous.items.length
      &&previous.right.every(i=>previous.items.includes(i))
      &&previous.items.every((i,k)=>ids[i]&&ids[i]===previous.keys?.[k]);
    let round=valid?previous:null;
    let picked=null;
    function fresh(anchor){
      const items=choose(u,anchor);
      if(items.length<2)return toLesson();
      const right=App.shuffle(items.slice());
      if(right.every((v,i)=>v===items[i]))right.push(right.shift());
      round=state.match={id:u.id,items,right,keys:items.map(i=>ids[i]),hits:[]};
      App.save();picked=null;paint();
    }
    const button=(side,i)=>{
      const it=u.items[i],left=side==='left';
      const lang=kana||!left?'ja':'zh-Hant';
      const word=kana?it.jp.split('・')[left?0:1]:left?it.zh:it.jp;
      const jp=!kana&&!left&&it.type==='vocab'?App.ruby(word,it.kana):esc(word);
      return `<button type="button" lang="${lang}" data-pair-${side}="${i}" aria-pressed="false"><span>${jp}</span></button>`;
    };
    function paint(){
      el.innerHTML=`<section class="ls-room ls-match">
        <div class="ls-kicker"><span>${esc(u.title)}</span><span class="ls-m-count"></span></div>
        <h1>${head}</h1>
        <p class="ls-m-note" role="status" aria-live="polite"></p>
        <div class="ls-pairs${kana?' ls-m-kana':''}">
          <strong>${kana?'平假名':'中文'}</strong><strong>${kana?'片假名':'日文'}</strong>
          ${round.items.map((i,k)=>button('left',i)+button('right',round.right[k])).join('')}
        </div>
        <div class="ls-m-result"></div>
        <button class="btn block" type="button" id="lm-back">回到這一課</button>
        <div class="ls-m-recap"></div>
      </section>`;
      const box=el.firstElementChild;
      const info=box.querySelector('.ls-m-note'),group=box.querySelector('.ls-pairs');
      const keys=Array.from(group.querySelectorAll('button'));
      const number=b=>Number(b.dataset.pairLeft??b.dataset.pairRight);
      const sync=()=>{
        for(const b of keys){
          const hit=round.hits.includes(number(b));
          b.classList.toggle('ls-hit',hit);b.disabled=hit;
          b.setAttribute('aria-pressed',String(b===picked));
        }
        box.querySelector('.ls-m-count').textContent=round.hits.length+' / '+round.items.length+' 對';
      };
      function end(gain=0){
        info.textContent='配對完成！'+(gain?'獲得 '+gain+' 點經驗。':'');
        group.hidden=true;
        const result=box.querySelector('.ls-m-result');
        result.innerHTML='<button class="btn block" type="button" id="lm-again">再玩一次</button>';
        box.querySelector('#lm-back').classList.add('primary');
        result.querySelector('#lm-again').onclick=()=>fresh((round.items.at(-1)+3)%ids.length);
        const recap=box.querySelector('.ls-m-recap');
        recap.innerHTML='<h2>再看一遍</h2>'+round.items.map(i=>{
          const it=u.items[i], direct=it.type==='vocab'||it.type==='kana';
          const term=direct?`<button data-lm-word="${i}" type="button">${it.type==='kana'?esc(it.jp):App.ruby(it.jp,it.kana)}</button>`:
            it.type==='phrase'?WordCards.line(it,u.title):esc(it.jp);
          return `<div><b lang="ja">${term}</b><p>${esc(it.zh)}</p>${it.type==='grammar'&&it.ex?.[0]?WordCards.line(it.ex[0],u.title):''}</div>`;
        }).join('');
        WordCards.bind(recap);
        recap.querySelectorAll('[data-lm-word]').forEach(b=>b.onclick=()=>{
          const it=u.items[+b.dataset.lmWord];
          WordCards.show({...it,jp:it.type==='kana'?it.kana:it.jp,source:u.title});
        });
        window.scrollTo(0,0);info.tabIndex=-1;info.focus({preventScroll:true});
      }
      box.querySelector('#lm-back').onclick=toLesson;
      const help=kana?'先點平假名，再點右邊的片假名。':'先點中文，再點右邊的日文。';
      info.textContent=help;
      keys.forEach(b=>b.onclick=()=>{
        if(!box.isConnected||state!==App.state.lessons||state.match!==round||b.disabled)return;
        if(!picked||b.hasAttribute('data-pair-left')===picked.hasAttribute('data-pair-left')){
          picked=picked===b?null:b;
          info.textContent=picked?'再點'+(b.hasAttribute('data-pair-left')?'右':'左')+'邊相配的字。':help;
          sync();return;
        }
        const i=number(b),ok=i===number(picked);
        picked=null;
        if(!ok){info.textContent='再試一次，找出相配的兩張。';sync();return;}
        round.hits.push(i);sync();
        const done=round.hits.length===round.items.length;
        const id='lesson-match:'+u.id;
        const gain=done&&!App.isCleared(id)?App.reward(id,1,'本課配對').gained:0;
        App.save();
        if(done)return end(gain);
        info.textContent='答對了！還有 '+(round.items.length-round.hits.length)+' 對。';
        keys.find(x=>!x.disabled)?.focus({preventScroll:true});
      });
      sync();window.scrollTo(0,0);
      if(round.hits.length===round.items.length)end();
    }
    if(!round)return fresh(params.anchor||0);
    round.hits=[...new Set(round.hits.filter(i=>round.items.includes(i)))];
    paint();
  }
  window.LessonMatch={choose,render};
})();
