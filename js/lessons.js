// 五條課程共用相同的單元、學習記錄和字卡。講義與練習各自保留原入口。
(function(){
  'use strict';
  const N=LessonNotes, esc=App.esc;
  const labels={kana:'五十音',exam:'日檢',grammar:'文法',travel:'旅遊',work:'商務'};
  const levels=['N5','N4','N3','N2','N1'];
  function rows(tab,source,lv) {
    return source.filter(r=>!r.route).map((r,i)=>{
      let title=r.title, aim, tip;
      const key=r.id.slice(3);
      if(tab==='kana') [aim,tip]=N.kana[i]||['練習這一行的平假名和片假名。','先聽，再跟著讀一遍。'];
      if(tab==='travel') [aim,tip]=N.travel[key]||['練習現場會用到的話。','先說明你需要什麼。'];
      if(tab==='work') {
        [aim,tip]=N.work[r.group]||['練習公司裡常用的句子。','留意說話的對象。'];
        const theme=BIZ.META.find(m=>m.id===r.group)?.title||r.group;
        const part=Number(key.split('-').pop())-1;
        const stage=['認識用詞','常用單字','聽懂對話','練習表達'][part];
        tip=N.atWork[r.group]?.[part]||tip;
        title=theme.split('：')[0]+' · '+stage;
      }
      if(tab==='exam') {
        title=title.replace(/^N[1-5]・/,'');
        const focus=String(r.sub||'').replace(/^[・＋ ]+/,'').split('・')[0];
        const meanings=(r.meanings||[]).map(x=>String(x||'').split(/[；;，、（(]/)[0].trim()).filter(Boolean);
        aim=r.id==='n5-u1'?'用「我是學生」介紹自己，再認識八個常用字。':
          r.gram&&focus?'學會表達「'+focus+'」，再練習單字。':
          meanings.length?'學會用日文說「'+meanings.join('」、「')+'」等詞。':'練習常用詞義和讀音。';
        tip='讀出日文，試著用中文說明這個詞的意思。';
      }
      if(tab==='grammar') {
        aim=r.sum||'學會這一章的用法，再練習判斷句意。';
        tip=r.body.find(b=>b[0]==='.')?.[1]||aim;
      }
      return {tab,lv:r.lv||lv,id:r.id,no:i+1,title,aim,tip,group:r.group,complete:!!r.complete||!!Learn.lessonDone(r.id),
        chapter:tab==='grammar'?r:undefined};
    });
  }
  async function catalogue(tab,lv){
    if(!Object.hasOwn(labels,tab))return [];
    lv=levels.includes(lv)?lv:'N5';
    if(tab==='grammar'){
      await App.loadScript('js/grammar-course.js');
      const c=await GrammarCourse.load();
      return rows(tab,c.list.filter(x=>x.lv===lv),lv);
    }
    await Path.load(tab,{lv,list:true});
    return rows(tab,Path.units(tab,{lv}),lv);
  }
  function gram(g){
    return {id:'g:'+g.id.replace(/^gram:/,''),type:'grammar',jp:g.pat,zh:g.zh,lv:g.lv,
      hint:g.conn?'接續：'+g.conn:'',ex:g.ex?.[0]?[{jp:g.ex[0],zh:g.ex[1]||''}]:[],source:'文法課'};
  }
  // 授課時看懂店員的問題，再練習兩種不同的回答。自由對話仍可以任選。
  function travelUnit(row){
    const id=row.id.slice(3), items=[], answers=[];
    for(let n=0;n<3;n++){
      const prompt=CounterTalk.at(id,answers);
      if(!prompt||prompt.done)break;
      for(const v of prompt.choices)items.push({...v,id:'p:'+v.jp,type:'phrase',source:row.title,prompt});
      answers.push(0);
    }
    return {items};
  }
  function build(row){
    const by=row.chapter?new Map(MIND.gram.map(g=>[g.id,g])):null;
    const unit=row.tab==='travel'?travelUnit(row):by?{items:row.chapter.ids.map(id=>gram(by.get(id)))}:Path.unit(row.id);
    if(!unit)return null;
    const items=unit.items.map((raw,k)=>{
      const it={...raw};
      if(it.type==='kana'){
        it.sample=N.words.get(it.kana);
        it.coach=N.sounds[it.kana]||row.tip;
      }else if(it.type==='grammar'){
        it.coach=N.n5[it.jp]||(it.lv==='N5'?N.practice[it.jp]?.[3]:'')||'';
        if(!it.coach && row.chapter && !k)it.coach=row.tip;
        const pair=(window.MIND?.GCMP||[]).find(c=>c[0]==='gram:'+it.id.slice(2)||c[1]==='gram:'+it.id.slice(2));
        if(pair)it.compare=pair[2];
      }else if(it.type==='vocab'){
        const guided=(row.tab==='work'||(row.tab==='exam'&&row.lv==='N5'))&&N.note(it,row.tab);
        if(!guided&&!it.ex?.length && row.tab==='work'){
          const sent=BIZ.units.find(u=>u.id===row.group)?.phrases?.find(p=>p.jp?.includes(it.jp));
          if(sent)it.ex=[{jp:sent.jp,zh:sent.zh,kana:sent.kana}];
        }
      }
      return it;
    });
    return {...row,items};
  }
  function question(unit,i,script='hira'){
    const it=unit.items[i], kana=it.type==='kana', phrase=it.type==='phrase', grammar=it.type==='grammar';
    if(grammar&&it.lv==='N5'){
      const r=N.practice[it.jp], solved=it.ex?.[0];
      if(r&&solved?.zh&&solved.jp?.includes(r[0])){
        const [answer,b,c,explain]=r;
        // 「この傘はわたしのです」只挖掉最後的「の」。
        const k=solved.jp.lastIndexOf(answer);
        const cue=solved.jp.slice(0,k)+'（　）'+solved.jp.slice(k+answer.length);
        return {ask:'「'+solved.zh+'」空格裡要填什麼？',cue,solved,answer,explain,options:App.shuffle([answer,b,c])};
      }
    }
    const kata=kana&&script==='kata';
    const value=x=>kana?(kata?x.jp.split('・')[1]:x.kana):phrase?x.jp:x.zh;
    const answer=value(it);
    // 測已學過的內容。短單元不足三個選項時，才補同類的明確干擾項。
    const seen=new Set(), choices=[];
    const clean=v=>String(v).replace(/[〜～・（）()，、「」\s…]/g,'');
    const keys=v=>String(v).split(/[；;、，(（]/).map(clean).filter(Boolean);
    const add=v=>{
      if(!v||choices.length>=3||choices.includes(v))return;
      const p=keys(v);if(p.some(k=>seen.has(k)))return;
      choices.push(v);p.forEach(k=>seen.add(k));
    };
    add(answer);
    const pool=unit.items.filter(t=>t.type===it.type&&t.jp!==it.jp&&t.zh!==it.zh);
    if(it.prompt)it.prompt.choices.forEach(t=>{if(t.zh!==it.zh)add(t.jp);});
    const start=(i*7+unit.no)%Math.max(1,pool.length);
    for(let k=0;k<pool.length&&choices.length<3;k++) add(value(pool[(k+start)%pool.length]));
    if(choices.length<3){
      const fallback=kata?['ア','コ','ヤ','テ']:kana?['あ','こ','や','て']:phrase?['駅はどこですか。','今日は晴れです。','明日会いましょう。','おやすみなさい。']:
        grammar?['詢問價錢','表示從前的習慣','事物的數量','請求對方許可']:['紅綠燈','游泳池','打開窗戶','昨天晚上'];
      fallback.forEach(add);
    }
    const ask=kana?'哪個'+(kata?'片':'平')+'假名讀作「'+(it.romaji||it.jp.split('・')[1])+'」？':
      phrase?'你想說「'+it.zh+'」，要選哪一句？':
      grammar?'這個句型在這裡表示什麼？':'這個字是什麼意思？';
    const context=it.type==='vocab'&&it.ex?.[0]?.focus?it.ex[0]:null;
    return {ask:context?'例句裡畫線的詞是什麼意思？':ask,answer,options:App.shuffle(choices),
      cue:kana||phrase||context?'':it.jp,context};
  }

  const params=row=>({id:row.id,tab:row.tab,lv:row.lv});
  const go=row=>App.go('lesson',params(row));
  const done=r=>r.complete||Learn.lessonDone(r.id);
  // 下一課：上到一半的 → 剛上完那課的後一課 → 第一個還沒上完的。首頁和課程頁都用這裡，兩邊不會各走各的
  function pick(list){
    const st=App.state.lessons||{}, pending=st.progress||{};
    const recent=list.filter(r=>pending[r.id]).sort((a,b)=>pending[b.id].at-pending[a.id].at)[0];
    if(recent)return {row:recent,recent:true};
    const left=list.filter(r=>!done(r));
    const after=st.next&&left.find(r=>r.id===st.next.id);
    const at=levels.indexOf(String(App.profile().lv||'').toUpperCase());
    const fit=list[0]?.tab==='work'&&left.find(r=>levels.indexOf(r.lv)>=at);
    return {row:after||fit||left[0]||list[0],recent:false};
  }
  // 這一科接下來要上的課。上完的結果也留給首頁，下次打開不必等教材載入
  async function next(tab,lv){
    lv=levels.includes(lv)?lv:'N5';
    const list=await catalogue(tab,lv);
    if(!list.length)return null;
    const {row}=pick(list), n=list.filter(done).length;
    const info={key:tab+':'+lv,...params(row),no:row.no,title:row.title,n,total:list.length};
    const st=App.state.lessons&&typeof App.state.lessons==='object'?App.state.lessons:(App.state.lessons={});
    if(JSON.stringify(st.up)!==JSON.stringify(info)){st.up=info;App.save();}
    return info;
  }
  function lead(el,tab,source,lv){
    if(!el||!source.length||!Object.hasOwn(labels,tab))return;
    const list=rows(tab,source,lv);if(!list.length)return;
    const st=App.state.lessons||{}, pending=st.progress||{};
    const {row,recent}=pick(list);
    const n=list.filter(done).length;
    const group=tab==='exam'||tab==='grammar'?lv+' '+labels[tab]:labels[tab];
    const box=document.createElement('section');
    box.className='ls-lead';box.dataset.subject=tab;
    box.innerHTML=`<div class="ls-plan">
      <div class="ls-kicker"><span>${esc(group)}　 第 ${row.no} 課</span><span>完成 ${n} / ${list.length}</span></div>
      <h2>${esc(row.title)}</h2><p>${esc(row.aim)}</p>
      <button type="button" id="ls-start" class="btn primary block">${recent?'繼續上課':done(row)?'再上一遍':'開始上課'}${App.ico('arrow')}</button>
    </div>
    <details class="ls-pick"${tab==='kana'||tab==='exam'?'':' open'}><summary>課程表<span>${list.length} 課</span></summary>
      <div class="ls-choices"></div>
    </details>`;
    const nav=el.querySelector('.gl-list > nav');
    if(nav)nav.after(box);else el.prepend(box);
    box.querySelector('#ls-start').onclick=()=>go(row);
    const picker=box.querySelector('.ls-pick'), host=box.querySelector('.ls-choices');
    let shown=0;
    function more(){
      const end=Math.min(shown+24,list.length);
      host.querySelector('[data-ls-more]')?.remove();
      host.insertAdjacentHTML('beforeend',list.slice(shown,end).map(r=>
        `<button type="button" data-lesson-id="${esc(r.id)}"><span>${r.no}</span><b>${esc(r.title)}</b><small>${pending[r.id]?'繼續':done(r)?'已完成':'上課'}</small></button>`).join(''));
      shown=end;
      if(shown<list.length)host.insertAdjacentHTML('beforeend','<button type="button" data-ls-more>更多課程</button>');
    }
    more();
    picker.onclick=e=>{
      const b=e.target.closest('button');if(!b)return;
      if(b.hasAttribute('data-ls-more')){more();return;}
      const chosen=list.find(r=>r.id===b.dataset.lessonId);
      if(chosen)go(chosen);
    };
  }
  window.Lessons={next,done,catalogue,build,rows,question,params,go,lead,levels,labels};
})();
