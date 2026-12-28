/* 日語填字。所有格子共用一份作答，已答對的交叉字不會被蓋掉。 */
(function(){
  'use strict';
  const C=window.KanaChain,X=window.KanaCrossword,esc=App.esc;
  const title='日語填字';
  const asWord=w=>({...w,type:'vocab',source:title});
  function render(el){
    const lv=App.profile().lv;
    el.innerHTML='<section class="cw"><p role="status">出題中…</p></section>';
    const root=el.firstElementChild;
    Promise.all(C.forLevel(lv).map(s=>App.loadScript('data/mind/lex-'+s.toLowerCase()+'.js'))).then(()=>{
      if(!root.isConnected)return;
      play(root,X.build(lv,MIND.lex,Learn,Learn.kanaLearned().length));
    }).catch(error=>{
      if(!root.isConnected)return;
      console.error(error);
      root.innerHTML='<p role="alert">暫時讀不到題目</p><button class="btn primary block" type="button">再試一次</button>';
      root.querySelector('button').onclick=()=>render(el);
    });
  }

  function play(root,bank){
    const $=sel=>root.querySelector(sel),$$=sel=>root.querySelectorAll(sel);
    const state=App.state;
    let r=state.crossword?.round;
    let ids,owners,locked,keys,keyboard=false,lastKey=null;
    const word=i=>bank.by.get(r.entries[i].key);
    const show=s=>r.script==='kata'?C.kata(s):s;
    const answer=()=>word(r.at).key;
    const line=()=>ids[r.at];
    const movable=()=>line().filter(k=>!locked.has(k));
    const dir=i=>r.entries[i].down?'↓':'→';
    const label=i=>(i+1)+' '+dir(i);
    const done=()=>r.solved.every(Boolean);
    const firstEmpty=()=>line().find(k=>!r.letters[k])??movable()[0]??line()[0];

    if(!X.valid(bank,r))return restart();
    if(done())return result();
    start();

    function restart(){
      const recent=X.valid(bank,r)?r.entries.map(e=>e.key):[];
      r=X.begin(bank,state.learn,recent);
      if(!r)throw new Error('沒有足夠的填字題目');
      state.crossword={round:r};App.save();
      start();window.scrollTo(0,0);
    }
    function start(){
      ids=r.entries.map(e=>X.cells(bank,e));
      owners=new Map();
      ids.forEach((row,i)=>row.forEach(k=>{
        if(!owners.has(k))owners.set(k,[]);
        owners.get(k).push(i);
      }));
      locked=new Set([...r.hints,...ids.filter((_,i)=>r.solved[i]).flat()]);
      const cols=1+Math.max(...Array.from(owners.keys(),k=>k%bank.size));
      const rows=1+Math.floor(Math.max(...owners.keys())/bank.size);
      const cells=[];
      for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
        const k=y*bank.size+x;
        if(!owners.has(k)){cells.push('<span aria-hidden="true"></span>');continue;}
        const i=ids.findIndex(a=>a[0]===k);
        cells.push(`<button type="button" data-cw-cell="${k}">${i<0?'':'<small>'+ (i+1)+'</small>'}<span lang="ja"></span></button>`);
      }
      root.innerHTML=`<div class="cw-head"><h1 tabindex="-1"></h1><span class="cw-progress"></span></div>
        <div class="cw-board" role="group" aria-label="填字格" style="--cols:${cols}">${cells.join('')}</div>
        <div class="cw-status" role="status" aria-live="polite"></div>
        <div class="cw-switch" role="group" aria-label="輸入方式">
          <button type="button" data-cw-script="hira">平假名</button>
          <button type="button" data-cw-script="kata">片假名</button>
          <button type="button" id="cw-keyboard">打字</button>
        </div>
        <div class="cw-pad" role="group" aria-label="選假名"></div>
        <input id="cw-input" type="text" lang="ja" autocomplete="off" spellcheck="false" autocapitalize="off" autocorrect="off" hidden>
        <div class="cw-actions">
          <button type="button" id="cw-hint">提示一格</button>
          <button type="button" id="cw-erase">刪一字</button>
          <button type="button" id="cw-check">確認</button>
        </div>
        <div class="cw-clues" role="group" aria-label="所有題目">${r.entries.map((_,i)=>
          `<button type="button" data-cw-clue="${i}"></button>`).join('')}</div>`;
      root.onclick=onClick;
      $('#cw-input').onkeydown=e=>{
        if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229){e.preventDefault();check();}
      };
      $('#cw-input').oninput=e=>{if(!e.isComposing)preview();};
      $('#cw-input').oncompositionend=preview;
      keyboard=r.typing===true;
      choose(r.at,r.cursor);
    }

    function choose(i,k,message=''){
      if(r.solved[i])return WordCards.show(asWord(word(i)));
      if(r.at!==i){
        delete r.draft;
        if(!r.manualScript)r.script=X.scriptOf(word(i));
      }
      r.at=i;lastKey=null;
      r.cursor=line().includes(k)&&!locked.has(k)?k:firstEmpty();
      const set=new Set(answer());
      const target=bank.lv==='zero'?4:Math.max(5,set.size);
      for(const c of App.shuffle([...'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわん'])){
        if(set.size>=target)break;
        set.add(c);
      }
      keys=App.shuffle([...set]);
      drawPad();refresh(message);App.save();
    }
    function drawPad(){
      $$('.cw-switch button').forEach(b=>b.setAttribute('aria-pressed',String(keyboard?b.id==='cw-keyboard':b.dataset.cwScript===r.script)));
      const field=$('#cw-input'),pad=$('.cw-pad');
      pad.hidden=keyboard;field.hidden=!keyboard;
      field.placeholder='輸入 '+answer().length+' 個假名';
      field.setAttribute('aria-label',word(r.at).zh+'的日文讀音');
      field.value=r.draft??(line().every(k=>r.letters[k])?show(line().map(k=>r.letters[k]).join('')):'');
      pad.style.setProperty('--keys',keys.length);
      pad.innerHTML=keys.map(c=>`<button type="button" data-cw-key="${c}" lang="ja">${show(c)}</button>`).join('');
    }
    // IME 選字完成才更新盤面。只保存假名草稿，未按確認不算作答。
    function preview(){
      if(!keyboard)return;
      const raw=$('#cw-input').value,value=C.norm(raw);
      if(!/^[ぁ-んー]*$/.test(value)||raw.length>24)return feedback('請用平假名或片假名');
      if(value.length>line().length)return feedback('要填 '+answer().length+' 個假名');
      const ids=line(),free=movable();
      const target=value.length===free.length?free:ids;
      for(const [j,k] of target.entries())if(!locked.has(k))r.letters[k]=value[j]||'';
      r.draft=raw;r.cursor=firstEmpty();lastKey=null;
      refresh();App.save();
    }
    function feedback(msg){
      $('.cw-status').textContent=msg;
    }
    function refresh(msg='',bad=-1){
      const at=r.at;
      $('h1').innerHTML=`<span>${label(at)}</span> ${esc(word(at).zh)}`;
      $('h1').setAttribute('aria-label','第 '+(at+1)+' 題，'+(r.entries[at].down?'直排':'橫排')+'，'+word(at).zh+'，'+answer().length+' 格');
      $('.cw-progress').textContent='完成 '+r.solved.filter(Boolean).length+'／'+r.entries.length;
      $$('[data-cw-cell]').forEach(b=>{
        const k=Number(b.dataset.cwCell),letter=show(r.letters[k]);
        b.classList.toggle('in-line',line().includes(k));
        b.classList.toggle('fixed',locked.has(k));
        b.classList.toggle('current',k===r.cursor&&!locked.has(k));
        b.classList.toggle('wrong',k===bad);
        b.querySelector('span').textContent=letter;
        const clues=owners.get(k).map(i=>'第 '+(i+1)+' 題第 '+(ids[i].indexOf(k)+1)+' 格').join('、');
        b.setAttribute('aria-label',clues+'，'+(letter||'空格')+(locked.has(k)?'，已固定':''));
      });
      $$('[data-cw-clue]').forEach((b,i)=>{
        b.setAttribute('aria-pressed',String(i===at));
        b.innerHTML=`<span>${label(i)}</span><b>${esc(word(i).zh)}</b>${r.solved[i]?'<span lang="ja">✓ '+esc(word(i).kana)+'</span>':'<small>'+ids[i].length+' 格</small>'}`;
      });
      feedback(msg);
    }
    function insert(c){
      if(locked.has(r.cursor))return;
      const k=r.cursor;
      r.letters[k]=c;lastKey=k;
      const pos=line().indexOf(k);
      const next=line().slice(pos+1).concat(line().slice(0,pos)).find(id=>!r.letters[id]);
      r.cursor=next??k;
      refresh();App.save();
    }
    function erase(){
      if(keyboard){
        const input=$('#cw-input');input.value=input.value.slice(0,-1);preview();input.focus();return;
      }
      const prev=movable().filter(k=>k<=r.cursor&&r.letters[k]).at(-1);
      const k=lastKey??prev??movable().find(k=>r.letters[k]);
      if(k==null)return;
      r.cursor=k;r.letters[k]='';lastKey=null;refresh();App.save();
    }
    function hint(){
      const k=line().find((k,j)=>r.letters[k]!==answer()[j]);
      if(k==null){feedback('已填好，按確認');return;}
      const c=answer()[line().indexOf(k)];
      r.hints.push(k);r.letters[k]=c;locked.add(k);
      r.cursor=firstEmpty();lastKey=null;
      if(keyboard){$('#cw-input').value='';delete r.draft;}
      refresh('第 '+(line().indexOf(k)+1)+' 格是「'+show(c)+'」');App.save();
    }
    function grade(score){
      if(r.grades[r.at]!==null)return;
      r.grades[r.at]=score;
      const w=word(r.at);
      Learn.record(w.id,score,{src:'crossword',item:asWord(w),lv:w.lv,self:score===1,nosave:true});
    }
    function check(){
      if(done())return;
      const ids=line(),w=word(r.at);
      if(keyboard){
        const raw=C.norm($('#cw-input').value);
        if(raw && !/^[ぁ-んー]+$/.test(raw))return feedback('請用平假名或片假名');
        if(raw){
          const free=movable();
          if(raw.length===ids.length){
            if(ids.some((k,j)=>locked.has(k)&&raw[j]!==r.letters[k]))return feedback('交叉格已有字，請再試一次');
            ids.forEach((k,j)=>{r.letters[k]=raw[j];});
          }else if(raw.length===free.length)free.forEach((k,j)=>{r.letters[k]=raw[j];});
          else return feedback('要填 '+ids.length+' 個假名');
        }
      }
      const empty=ids.filter(k=>!r.letters[k]);
      if(empty.length){r.cursor=empty[0];refresh('還有 '+empty.length+' 格');App.save();return;}
      const bad=ids.find((k,j)=>r.letters[k]!==w.key[j]);
      if(bad!=null){
        grade(0);r.cursor=bad;lastKey=null;
        refresh('第 '+(ids.indexOf(bad)+1)+' 格再試一次',bad);App.save();
        if(keyboard)$('#cw-input').select();
        return;
      }
      r.solved[r.at]=true;
      grade(r.hints.some(k=>ids.includes(k))?1:2);
      ids.forEach(k=>locked.add(k));
      if(done()){
        const total=r.grades.filter(g=>g===2).length;
        const stars=total===r.entries.length?3:total>=r.entries.length/2?2:1;
        App.reward('crossword:'+bank.lv,stars,title);result();return;
      }
      const order=r.entries.map((_,i)=>(r.at+i+1)%r.entries.length);
      choose(order.find(i=>!r.solved[i]),null,'✓ '+w.zh+'　'+w.kana);
      if(keyboard)$('#cw-input').focus({preventScroll:true});
    }
    function onClick(ev){
      const b=ev.target.closest('button');
      if(!b||!root.contains(b))return;
      const d=b.dataset;
      if(d.cwClue!=null)return choose(+d.cwClue);
      if(d.cwCell!=null){
        const k=+d.cwCell,wordIds=owners.get(k);
        const i=wordIds.find(x=>!r.solved[x]&&x!==r.at)??wordIds.find(x=>!r.solved[x])??wordIds[0];
        if(i===r.at&&!locked.has(k)){r.cursor=k;lastKey=null;refresh();App.save();}
        else choose(i,k);
        return;
      }
      if(d.cwKey)return insert(d.cwKey);
      if(d.cwScript||b.id==='cw-keyboard'){
        keyboard=!d.cwScript;r.typing=keyboard;
        if(!keyboard){delete r.draft;r.script=d.cwScript;r.manualScript=true;}
        drawPad();refresh();App.save();
        if(keyboard)$('#cw-input').focus();
      }else if(b.id==='cw-erase')erase();
      else if(b.id==='cw-hint')hint();
      else if(b.id==='cw-check')check();
    }
    function result(){
      root.onclick=null;keyboard=false;
      root.innerHTML=`<section class="cw-result"><h1 tabindex="-1">全部填好了！</h1>
        <p>自己答對 ${r.grades.filter(g=>g===2).length}／${r.entries.length} 題</p>
        ${r.entries.map((e,i)=>{
          const w=word(i);
          return `<button type="button" data-cw-word="${i}"><b lang="ja">${App.ruby(w.jp,w.kana)}</b>
            <span>${esc(w.zh)}${r.grades[i]===0?'<small>待複習</small>':''}</span>${App.ico('go')}</button>`;
        }).join('')}
        <button type="button" id="cw-again" class="btn primary block">再玩一局</button>
        ${window.NAV?.resume?.()||''}<button type="button" class="btn block" data-open-saved>我的字卡</button>
        ${window.Partner?.ribbon()||''}</section>`;
      $$('[data-cw-word]').forEach((b,i)=>b.onclick=()=>WordCards.show(asWord(word(i))));
      $('#cw-again').onclick=restart;
      window.scrollTo(0,0);$('h1').focus({preventScroll:true});
    }
  }
  App.register('crossword',{title,icon:'🧩',nav:false,navParent:'games',render});
})();
