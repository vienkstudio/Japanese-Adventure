// 一次只教一件事，每學一小段就練習。只記錄實際作答，回到頁面不再評分。
(function(){
  'use strict';
  const L=Lessons, esc=App.esc;
  const button=(id,t,cls='',attrs='')=>`<button type="button" id="ls-${id}" class="btn ${cls}" ${attrs}>${t}</button>`;
  const listen=(t,txt='聽發音')=>t?`<button type="button" class="ls-listen" data-ls-listen="${esc(t)}">${App.ico('speaker')}${txt}</button>`:'';
  const from=u=>L.labels[u.tab]+'・'+u.title;
  const line=(ex,u)=>`<p lang="ja">${WordCards.line(ex,from(u))}</p><p>${esc(ex.zh||'')}</p>`;
  function kana(it){
    const [h,k]=it.jp.split('・'), w=it.sample;
    const sound=String(it.romaji||'').split('（')[0];
    const example=w?.kana==='を'?'みず を のむ':w?.kana;
    const word=example&&w.kana!=='を'?esc(example).replace(esc(h),'⁃'+esc(h)+'⁃').replace(/⁃([^⁃]+)⁃/,'<strong>$1</strong>'):esc(example||'');
    return `<div class="ls-pair ls-term"${h.length>1?' data-double':''}>
      <div><span>平假名</span><b lang="ja">${esc(h)}</b></div>
      <div><span>片假名</span><b lang="ja">${esc(k)}</b></div></div>
      <div class="ls-audio">${listen(h,'聽「'+esc(sound)+'」的發音')}</div>
      <p class="ls-coach">${esc(it.coach)}</p>
      ${w?`<div class="ls-eg"><button type="button" data-ls-example aria-label="${esc(w.jp)}，看單字">
        <span lang="ja">${word}</span>${esc(w.kana==='を'?'喝水':w.zh)}</button>${listen(w.kana==='を'?'水を飲む':w.jp,'聽例子')}</div>`:''}
      ${it.hint?`<details class="ls-hint"><summary>怎麼記住這個字？</summary><p>${esc(it.hint)}</p></details>`:''}`;
  }
  function teach(it,u,idx){
    if(it.type==='kana')return kana(it);
    const first=!idx, phrase=it.type==='phrase', gram=it.type==='grammar', ex=it.ex?.[0];
    const label=it.prompt?'你可以說':phrase?'這樣說':gram?'這個句型':'這個單字';
    const speech=gram?ex?.jp:it.jp;
    const lead=it.prompt?`<div class="ls-prompt"><div class="ls-kicker">${esc(it.prompt.who)} ${listen(it.prompt.jp,'聽問題')}</div>${line(it.prompt,u)}</div>`:'';
    return `${lead}<div class="ls-kicker">${label} ${listen(speech,gram?'聽例句':phrase?'聽回答':'聽發音')}</div>
      <div class="ls-term" lang="ja">${phrase?WordCards.line(it,from(u)):gram?esc(it.jp):`<button type="button" data-ls-item>${App.ruby(it.jp,it.kana)}</button>`}</div>
      <p class="ls-meaning">${esc(it.zh)}</p>
      ${!phrase&&!gram?App.trackBtn(it,true):''}
      ${it.coach?`<p class="ls-coach">${esc(it.coach)}</p>`:first&&!gram?`<p class="ls-coach">${esc(u.tip)}</p>`:''}
      ${it.hint?`<p class="ls-note">${esc(it.hint)}</p>`:''}
      <div class="ls-example">${ex?example(ex,u,gram):''}</div>
      ${it.compare?`<details class="ls-hint"><summary>容易混淆的地方</summary><p>${esc(it.compare)}</p></details>`:''}
      ${first&&(phrase||ex)?'<p class="ls-note">點單字加字卡</p>':''}`;
  }
  function example(ex,u,gram){
    return `<div class="ls-kicker">例句 ${gram?'':listen(ex.jp,'聽例句')}</div>${line(ex,u)}`;
  }
  function contextual(u,it,end){
    switch(u.tab){
      case 'kana':return end?['練這一課的手寫','kana-drill',{m:'write',letters:u.items.map(x=>x.kana),lesson:u.id}]:
        ['練寫「'+it.kana+'」','kana-drill',{m:'write',letters:it.jp.split('・'),lesson:u.id}];
      case 'travel':return ['和店員對話','counter',{id:u.id.slice(3)}];
      case 'work':return ['看職場對話','biz-unit',{id:u.group,sec:'dlg'}];
      case 'grammar':return ['讀這章講義','glesson',{c:u.id}];
      case 'exam':return it?.type==='grammar'?['讀文法講義','glesson',{id:'gram:'+it.id.slice(2)}]:
        end?['做本課小考','path-unit',{id:u.id}]:['查這個字','lookup',{q:it.jp}];
    }
  }
  const subject=u=>(['exam','grammar'].includes(u.tab)?u.lv+' ':'')+L.labels[u.tab]+'　 第 '+u.no+' 課';
  function timeline(unit){
    const plan=[],a=unit.items;
    let i=0;
    while(i<a.length){
      // 同一段先學再考。文法和單字各自一段，避免讀十幾個詞才發現前面沒懂。
      const first=i, max=unit.tab==='travel'?2:a[i].type==='grammar'?3:5;
      while(i<a.length&&i<first+max&&a[i].type===a[first].type)i++;
      for(let n=first;n<i;n++)plan.push({idx:n,quiz:false,first});
      for(let n=first;n<i;n++)plan.push({idx:n,quiz:true,first});
    }
    return plan;
  }
  function contextQuestion(ex){
    const {at,s,voice}=ex.focus;
    return `<div class="ls-context-question">
      <p lang="ja">${esc(ex.jp.slice(0,at))}<strong>${App.ruby(s,voice)}</strong>${esc(ex.jp.slice(at+s.length))}</p>
      ${listen(ex.jp,'聽例句')}</div>`;
  }
  function explain(u,it,q,help){
    if(q.solved)return `<p lang="ja">${WordCards.line(q.solved,from(u))}</p>
      <p>${esc(q.explain)}</p>${listen(q.solved.jp,'聽完整句子')}`;
    const title=it.type==='phrase'?WordCards.line(it,from(u)):App.ruby(it.jp,it.kana||'');
    const example=q.context||(it.type==='grammar'?it.ex?.[0]:null);
    return `<p><span lang="ja">${title}</span>　${esc(it.zh)}</p>
      ${example?line(example,u):''}${help&&help!==example?.zh?`<p>${esc(help)}</p>`:''}`;
  }
  function quizHtml(u,it,q,p){
    const yes=p.answer===q.answer, answered=!!p.answer;
    const sound=it.type==='kana'?listen(it.kana):it.type==='vocab'&&!q.context?listen(it.jp):'';
    const grammar=it.type==='grammar';
    const jp=it.type==='phrase'||q.solved, label=jp?' lang="ja"':'';
    const help=it.type==='kana'?it.coach:it.hint||it.coach||(grammar?it.ex?.[0]?.zh:'');
    const feedback=answered?`<div class="${yes?'ls-yes':'ls-no'}" role="status" tabindex="-1">
      <b>${yes?'答對了':'再試一次'}</b>
      ${explain(u,it,q,yes?'':help)}</div>`:'';
    return `<h2>${esc(q.ask)}</h2>
      ${q.context?contextQuestion(q.context):''}
      ${q.cue?`<div class="ls-term${q.solved?' ls-gap':''}" lang="ja">${App.ruby(q.cue,it.kana||'')}</div>`:''}
      ${grammar&&!q.solved&&it.ex?.[0]?`<p lang="ja">${esc(it.ex[0].jp)}</p>`:''}${sound}
      <div class="ls-options${it.type==='kana'?' ls-kana-opt':''}">${q.options.map((opt,i)=>`<button type="button" data-ls-a="${i}"${label}
       ${answered?'disabled':''} class="${p.answer===opt?(yes?'right':'wrong'):''}">${esc(opt)}</button>`).join('')}</div>${feedback}
      ${it.type==='kana'&&!answered?button('script',p.script==='kata'?'換練平假名':'換練片假名'):''}`;
  }
  function fresh(){return {i:0,misses:[],at:Date.now()};}
  function store(){
    const s=App.state;
    if(!s.lessons||typeof s.lessons!=='object')s.lessons={};
    if(!s.lessons.progress||typeof s.lessons.progress!=='object')s.lessons.progress={};
    return s.lessons;
  }
  const ref=u=>({...L.params(u),title:u.title});
  function enter(el,u,next,params){
    const plan=timeline(u), state=store(), progress=state.progress;
    let p=progress[u.id]||fresh();
    if(!progress[u.id]&&params.intro&&u.id==='kana-k1'&&
       ['あ','い','う'].every(c=>Learn.get('kana:'+c)?.reps))p.i=3;
    if(!Number.isInteger(p.i)||!plan[p.i])p=fresh();
    if(!Array.isArray(p.misses))p.misses=[];
    const alive=()=>el.classList.contains('route-lesson')&&el.isConnected&&state===App.state.lessons;
    const save=()=>{
      p.at=Date.now();progress[u.id]=p;
      state.live={...ref(u),subject:subject(u).replace(/\s+/g,' '),at:p.at,step:p.i+1,total:plan.length,playable,anchor:plan[p.i].idx};
      App.save();
    };
    const playable=LessonMatch.choose(u).length>1;
    const practice=playable||u.tab==='travel'?`<div class="ls-practice">
      ${playable?button('match','本課配對遊戲','ghost'):''}
      ${u.tab==='travel'?button('map','去地圖實戰','ghost'):''}</div>`:'';
    const back=()=>App.backTo('path',['exam','grammar'].includes(u.tab)?{tab:u.tab,lv:u.lv}:{tab:u.tab});
    const on=(sel,fn)=>{const b=el.querySelector(sel);if(b)b.onclick=fn;};
    const act=(context)=>{
      on('#ls-list',back);
      on('#ls-context',()=>App.go(context[1],context[2]));
      on('#ls-cards',()=>App.go('cards',{deck:'saved'}));
      on('#ls-match',()=>App.go('lesson',{...L.params(u),match:true,anchor:plan[p.i]?.idx||0}));
      on('#ls-map',()=>App.go('play',{studyShop:u.id}));
    };
    const speak=()=>el.querySelectorAll('[data-ls-listen]').forEach(b=>b.onclick=()=>App.speak(b.dataset.lsListen,.83));
    function done(restored=false){
      let gained=0;
      if(!restored){
        delete progress[u.id];
        if(state.live?.id===u.id)delete state.live;
        delete state.up;
        state.next=next?ref(next):null;
        state.last={...ref(u),playable,misses:p.misses};
        const key='lesson:'+u.id;
        if(!App.isCleared(key))gained=App.reward(key,1,'完成課程').gained;
        App.replaceEntry('lesson',{...L.params(u),finished:true,misses:p.misses});
        App.save();
        const said=u.items.filter(it=>it.type==='phrase');
        if(said.length)WordCards.study(said,from(u)).catch(e=>console.error(e));
      }
      const c=contextual(u,null,true);
      const n=u.items.length, mistakes=[...new Set(p.misses)].map(i=>u.items[i]).filter(Boolean);
      el.innerHTML=`<section class="ls-room ls-end">
        <p class="ls-kicker">${esc(subject(u))}　已完成</p>
        <h1>${esc(u.title)}</h1>
        <p class="ls-score">答對 ${n} / ${n} 題</p>
        <p>${mistakes.length?'其中 '+mistakes.length+' 題再練過，現在都答對了。':'每一題都一次答對。'}${gained?'獲得 '+gained+' 點經驗。':''}</p>
        ${mistakes.length?`<div class="ls-recap"><h2>再看一次</h2>${mistakes.map(it=>`<p><b lang="ja">${esc(it.jp)}</b>　${esc(it.zh)}</p>`).join('')}</div>`:''}
        ${next?button('follow','下一課 · '+esc(next.title),'primary block'):button('list','回到課程','primary block')}
        ${button('context',esc(c[0]),'block')}
        <div class="ls-short">${button('again','再練一次')}${next?button('list','回課程表'):''}</div>
        ${practice}
      </section>`;
      act(c);on('#ls-again',()=>{App.replaceEntry('lesson',L.params(u));p=fresh();paint();});
      on('#ls-follow',()=>{App.replaceEntry('lesson',L.params(next));App.go('lesson',L.params(next),true);});
      window.scrollTo(0,0);
    }
    function move(to){
      if(!alive())return;
      App.stopSpeak?.();
      p.i=to;delete p.answer;delete p.order;
      if(!plan[to])return done();
      paint();
    }
    function paint(){
      if(!alive())return;
      const {idx,quiz,first}=plan[p.i], it=u.items[idx], c=contextual(u,it);
      const q=quiz?L.question(u,idx,p.script):null;
      if(q){
        if(Array.isArray(p.order)&&p.order.includes(q.answer)&&p.order.every(a=>q.options.includes(a)))q.options=p.order;
        else {p.order=q.options;delete p.answer;}
      }
      save();
      const last=p.i===plan.length-1;
      const nextLabel=quiz&&!p.answer?'':last?'完成這一課':quiz?p.answer===q.answer?(plan[p.i+1].quiz?'下一題':'繼續上課'):'':plan[p.i+1].quiz?'換你試試看':'下一個';
      const nav=quiz&&p.answer&&p.answer!==q.answer?'<div class="ls-step">'+button('retry','再試一次','primary block')+'</div>':nextLabel?
        `<div class="ls-step">${!quiz&&idx>first?button('prev','上一個'):''}${button('next',nextLabel+App.ico('arrow'),'primary block')}</div>`:'';
      const n=u.items.length;
      el.innerHTML=`<section class="ls-room">
        <div class="ls-top"><h1><small>${esc(subject(u))}</small>${esc(u.title)}</h1>${button('list','課程表')}</div>
        <div class="ls-progress"><span>${quiz?'練習':'學習'}　${idx+1} / ${n}</span>
          <progress aria-label="本課進度" value="${p.i+(quiz&&p.answer===q.answer?1:0)}" max="${plan.length}"></progress></div>
        <article class="${quiz?'ls-check':'ls-teach'}" tabindex="-1">
          ${quiz?quizHtml(u,it,q,p):teach(it,u,idx)}
        </article>${nav}
        ${!quiz?`<div class="ls-short">${button('context',esc(c[0]))}${button('cards','我的字卡')}</div>${practice}`:''}
      </section>`;
      WordCards.bind(el);
      act(c);speak();
      on('[data-ls-example]',()=>WordCards.show(it.sample));
      on('[data-ls-item]',()=>WordCards.show({...it,source:from(u)}));
      on('#ls-prev',()=>move(p.i-1));
      on('#ls-next',()=>move(p.i+1));
      on('#ls-retry',()=>move(p.i));
      on('#ls-script',()=>{
        if(p.answer||!alive())return;
        p.script=p.script==='kata'?'hira':'kata';delete p.order;paint();
      });
      el.querySelectorAll('[data-ls-a]').forEach(b=>b.onclick=()=>{
        if(!alive()||p.answer||!b.isConnected)return;
        p.answer=q.options[+b.dataset.lsA];
        const ok=p.answer===q.answer;
        if(!ok&&!p.misses.includes(idx))p.misses.push(idx);
        if(it.type!=='phrase')Learn.record(it.id,ok?2:0,{type:it.type,item:it,src:'lesson',lv:it.lv});
        else if(ok)window.Partner?.lessonAnswer('lesson:'+u.id+':'+idx);
        paint();
      });
      const mark=el.querySelector('.ls-yes,.ls-no');
      if(mark){
        mark.focus({preventScroll:true});
        (el.querySelector('#ls-next,#ls-retry')||mark).scrollIntoView({block:'nearest'});
      }else{
        el.querySelector('article').focus({preventScroll:true});
        window.scrollTo(0,0);
      }
    }
    if(params.finished&&!progress[u.id]&&App.isCleared('lesson:'+u.id)){
      p.misses=Array.isArray(params.misses)?params.misses.filter(Number.isInteger):[];
      return done(true);
    }
    paint();
    if((u.tab==='exam'||u.tab==='work')&&u.items.some(t=>t.type==='vocab'&&!t.ex?.length)){
      Path.examNeed(u.lv).then(()=>{
        if(!alive()||!progress[u.id])return;
        const freshUnit=L.build(u);
        u.items.forEach((it,i)=>{if(!it.ex?.length&&freshUnit.items[i]?.id===it.id)it.ex=freshUnit.items[i].ex;});
        const step=plan[p.i], it=step&&!step.quiz?u.items[step.idx]:null;
        const box=el.querySelector('.ls-example');
        if(box&&it?.ex?.length&&!box.children.length){
          box.innerHTML=example(it.ex[0],u,false);WordCards.bind(box);speak();
        }
      }).catch(()=>{ /* 例句比對不可用時仍可讀教材、練習及儲存。 */ });
    }
  }
  let seq=0;
  async function render(el,params={}){
    const request=++seq;
    const alive=()=>request===seq&&el.isConnected&&el.classList.contains('route-lesson');
    el.innerHTML='<p role="status" class="center muted pa-load">正在準備這一課…</p>';
    try{
      const list=await L.catalogue(params.tab,params.lv);
      if(!alive())return;
      const i=list.findIndex(r=>r.id===params.id);
      const u=i>=0?L.build(list[i]):null;
      if(!u?.items?.length){
        const state=store();if(state.live?.id===params.id){delete state.live;App.save();}
        el.innerHTML='<div class="ls-room"><h1>請重新選課</h1>'+button('list','回課程表','primary block')+'</div>';
        el.querySelector('#ls-list').onclick=()=>App.backTo('path',{tab:Object.hasOwn(L.labels,params.tab)?params.tab:'kana'});
        return;
      }
      if(params.match)return LessonMatch.render(el,u,params,store());
      let next=list[i+1];
      const higher=L.levels[L.levels.indexOf(u.lv)+1];
      if(!next&&higher&&['grammar','exam'].includes(u.tab)){
        next=(await L.catalogue(u.tab,higher))[0];
        if(!alive())return;
      }
      enter(el,u,next,params);
    }catch(e){
      if(!alive())return;
      console.error(e);el.innerHTML=App.failHTML();
    }
  }
  App.register('lesson',{title:'上課',icon:'📖',nav:false,navParent:'path',render});
})();
