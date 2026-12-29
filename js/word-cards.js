// 日文中的詞可聽、可存。單字和原句用同一個 Learn ID，收藏不算作答。
(function(){
  'use strict';
  const esc=App.esc;
  const wait=new Map(), cache=new Map();
  let worker=null, fallback=false, serial=0;
  function stop(){
    worker?.terminate();worker=null;fallback=true;
    for(const req of wait.values()){clearTimeout(req.timer);req.fail();}
    wait.clear();
  }
  async function analyse(lines,full=false,compact=false){
    if(!lines.length)return [];
    if(!fallback && typeof Worker!=='undefined' && location.protocol!=='file:'){
      try {
        if(!worker){
          worker=new Worker('js/study-worker.js');
          worker.onerror=ev=>{ev.preventDefault();stop();};
          worker.onmessage=e=>{
            const {id,rows,error}=e.data, req=wait.get(id);
            if(!req)return;
            wait.delete(id);clearTimeout(req.timer);
            if(error)req.fail();else req.ok(rows);
          };
        }
        return await new Promise((ok,fail)=>{
          const id=++serial;
          wait.set(id,{ok,fail,timer:setTimeout(stop,30000)});
          worker.postMessage({id,lines,full,compact});
        });
      }catch{stop();}
    }
    // 部分內嵌瀏覽器不提供 Worker，仍使用同一套詞庫。每批讓出執行時間給按鈕和捲動。
    await App.loadScript('js/jp-text.js');
    await JPText.ready(full);
    const rows=[];
    for(let i=0;i<lines.length;i++){
      rows.push(JPText.tokenize(lines[i]));
      if(i%10===9)await new Promise(r=>setTimeout(r,0));
    }
    return rows;
  }

  // 只處理教材中特別容易切錯的詞，例如「本日」不能拆成書和太陽。
  const special=[
    ['かしこまりました','かしこまりました','好的，明白了（店員敬語）'],
    ['お声がけ','おこえがけ','出聲告知'],['お控え','おひかえ','收據存根、憑單'],
    ['お付けします','おつけします','附上、加上','付ける','つける'],
    ['お決まり','おきまり','決定、選好','決まる','きまる'],
    ['合わせて','あわせて','合計、一起','合わせる','あわせる'],
    ['取り出したら','とりだしたら','取出、拿出','取り出す','とりだす'],
    ['受け取り口','うけとりぐち','取餐口、領取處'],['貴重品','きちょうひん','貴重物品'],
    ['本日','ほんじつ','今天（較正式）'],['正面','しょうめん','正前方'],['左手','ひだりて','左邊、左手'],
    ['乗り場','のりば','乘車處'],['何点','なんてん','幾件、幾點'],
    ['一点','いってん','一件、一點'],['二点','にてん','兩件、兩點'],
    ['タッチ','たっち','輕觸、感應'],['ラテ','らて','拿鐵'],['定食','ていしょく','套餐'],
    ['Ｍサイズ','えむさいず','中號'],['Ｌサイズ','えるさいず','大號'],
    ['硬さ','かたさ','硬度'],['硬め','かため','偏硬'],['抜き','ぬき','不加、去掉'],
    ['りんご','りんご','蘋果'],['桃','もも','桃子'],['バラ','ばら','玫瑰'],
    ['無香料','むこうりょう','無添加香料'],['ボディーソープ','ぼでぃーそーぷ','沐浴乳'],
    ['小袋','こぶくろ','小包裝、小袋子'],['詰め替え','つめかえ','補充包、替換'],
    ['お試し用','おためしよう','試用裝'],['何台','なんだい','幾臺、幾輛'],['台','だい','臺子、量車輛或機器的單位'],
    ['のみ','のみ','僅、只有'],['撮影','さつえい','拍攝'],['革製','かわせい','皮革製的'],
    ['なくしました','なくしました','弄丟、遺失','なくす','なくす']
  ].sort((a,b)=>b[0].length-a[0].length);
  const inShop=[
    ['店内','てんない','店裡、內用'],['本日中','ほんじつじゅう','今天之內'],
    ['一回分','いっかいぶん','一次的用量'],['半日','はんにち','半天'],
    ['行き','ゆき','開往、前往（接地名）'],['版','ばん','版本'],
    ['窓側','まどがわ','靠窗的位置'],['共通券','きょうつうけん','通票'],
    ['は','は','提示主題的助詞，讀作 wa'],['を','を','標出動作的對象，讀作 o'],['へ','へ','指出方向，讀作 e'],
  ['カウンター','かうんたー','吧檯、櫃檯'],['レシート','れしーと','收據、發票'],['サイズ','さいず','尺寸'],
  ['試着','しちゃく','試穿'],['麺','めん','麵條'],['ネギ','ねぎ','蔥'],['シャンプー','しゃんぷー','洗髮精'],
  ['搭乗券','とうじょうけん','登機證'],['通路側','つうろがわ','靠走道的位置'],['通路','つうろ','走道'],
  ['ウーロン茶','うーろんちゃ','烏龍茶'],['タレ','たれ','醬汁'],['庭園','ていえん','庭園'],
  ['つくね','つくね','雞肉丸串'],['もも','もも','雞腿肉']
].concat(special).sort((a,b)=>b[0].length-a[0].length);
function parts(jp,ts,shop=false){
    const byPos=new Map();let from=0;
    for(const t of ts){
      if(!t.s)continue;
      const i=jp.indexOf(t.s,from);if(i<0)continue;
      byPos.set(i,t);from=i+t.s.length;
    }
    const rows=[];
    for(let i=0;i<jp.length;){
      const t=byPos.get(i);
      const pair=(shop?inShop:special).find(([word])=>jp.startsWith(word,i)&&(word.length>1 || !t?.known || (shop&&t.s===word))
        && (i+word.length===jp.length || byPos.has(i+word.length)));
      if(pair){
        const [s,voice,zh,base=s,kana=voice]=pair;
        rows.push({s,jp:base,voice,kana,zh});i+=s.length;continue;
      }
      const s=t?.s || String.fromCodePoint(jp.codePointAt(i));i+=s.length;
      if(t?.sym || !/[ぁ-んァ-ヶ一-龯々A-Za-zＡ-Ｚ０-９0-9]/u.test(s)){
        rows.push({s,plain:true});continue;
      }
      const word=t?.base || s;
      rows.push({s,jp:word,kana:t?.bkana||t?.kana||'',voice:t?.kana||'',zh:String(t?.zh||''),lv:t?.lv||''});
    }
    return rows;
  }
  function tokens(jp){
    if(window.CounterTerms?.has(jp))return Promise.resolve(CounterTerms.get(jp));
    if(cache.has(jp))return cache.get(jp);
    const result=analyse([jp]).then(([row])=>parts(jp,row)).catch(()=>{
      cache.delete(jp);
      return [{s:jp,plain:true}];
    });
    cache.set(jp,result);if(cache.size>600)cache.delete(cache.keys().next().value);
    return result;
  }
  function sync(){
    document.querySelectorAll('[data-card-id]').forEach(b=>{
      const on=!!Learn.get(b.dataset.cardId)?.card;
      b.classList.toggle('on',on);
      b.textContent=on?'✓ 已加入字卡':'＋ 加入字卡';
    });
  }
  function show(item){
    const id=Learn.cardId(item);if(!id)return;
    const word={...item,id}, saved=!!Learn.get(id)?.card;
    const example=Array.isArray(item.ex)?item.ex[0]:null;
    if(example){word.ex=example.jp;word.exz=example.zh;word.exw=example.focus?.s||item.exw;}
    let close;
    function save(){
      if(!word.zh){
        word.zh=box.querySelector('input').value.trim();
        if(!word.zh){box.querySelector('input').focus();return;}
      }
      Learn.saveCard(word);sync();done();
    }
    function deck(){close();App.go('cards',{deck:'saved'});}
    function done(){
      box.querySelector('.wc-state').textContent='已加入我的字卡';
      const saveButton=box.querySelector('[data-card-save]');
      saveButton.removeAttribute('data-card-save');saveButton.dataset.cardDeck='';
      saveButton.textContent='看我的字卡';saveButton.onclick=deck;
    }
    const jp=word.jp, reading=word.kana || '';
    const form=word.exw && word.exw!==jp ? `<p>句子裡的寫法　<span lang="ja">${esc(word.exw)}</span></p>` : '';
    close=App.modal(`<section class="wc-detail">
      <h2 lang="ja">${App.ruby(jp,reading)}</h2>
      ${word.zh?`<p class="wc-zh">${esc(word.zh)}</p>`:'<label>中文意思<input maxlength="90" placeholder="填入這個字的意思"></label>'}
      ${form}
      <button type="button" class="btn sm wc-listen">${App.ico('speaker')}聽單字</button>
      ${word.ex && typeof word.ex==='string'?`<blockquote lang="ja">${esc(word.ex)}<small lang="zh-Hant">${esc(word.exz||'')}</small></blockquote>`:''}
      <p class="wc-state" role="status"></p></section>`,
      [{label:'繼續學習'},{label:'加入字卡',cls:'primary',keepOpen:true,onClick:save}]);
    const box=document.body.lastElementChild.querySelector('.modal');
    box.querySelector('button.primary').dataset.cardSave='';
    box.querySelector('.wc-listen').onclick=()=>App.speak(jp,.84);
    if(saved)done();
  }
  // 教材標出詞在句中的位置和變化後的讀音，例如「会います」仍要存成「会う」。
  async function wordsIn(line){
    const f=line.focus;
    if(!f || !Number.isInteger(f.at) || f.at<0 || !f.s ||
      line.jp.slice(f.at,f.at+f.s.length)!==f.s)return tokens(line.jp);
    const around=s=>s?tokens(s):[];
    const [left,right]=await Promise.all([
      around(line.jp.slice(0,f.at)),around(line.jp.slice(f.at+f.s.length))
    ]);
    return [...left,{...f,focus:true},...right];
  }
  function line(l,source){
    if(!l?.jp)return '';
    const d={jp:l.jp,kana:l.kana||'',zh:l.zh||'',source:source||l.source||'例句'};
    if(l.focus?.s&&l.focus.jp)d.focus=l.focus;
    return `<span lang="ja" class="wc-line" data-line="${esc(JSON.stringify(d))}">${App.ruby(d.jp,d.kana)}</span>`;
  }
  // 分詞可能比第一下點擊慢。按在字上時只量這一句，把位置留到詞庫準備好。
  // 逐字量測可處理換行和 ruby 上方的假名。換頁、改點別處就取消。
  let pending=0;
  globalThis.document?.addEventListener('pointerdown',()=>{pending++;},true);
  globalThis.document?.addEventListener('keydown',()=>{pending++;},true);
  function position(el,event){
    const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
    const r=document.createRange();
    let n=0,at=-1,best=Infinity;
    while(walker.nextNode()){
      const t=walker.currentNode;
      if(t.parentElement.closest('rt,rp'))continue;
      for(let j=0;j<t.length;){
        const l=t.nodeValue.codePointAt(j)>65535?2:1;
        r.setStart(t,j);r.setEnd(t,j+l);
        const b=r.getBoundingClientRect();
        const dx=Math.max(b.left-event.clientX,0,event.clientX-b.right);
        const dy=Math.max(b.top-event.clientY,0,event.clientY-b.bottom);
        const distance=dx*dx+dy*dy;
        if(distance<best){at=n+j;best=distance;}
        if(!distance)return at;
        j+=l;
      }
      n+=t.length;
    }
    return at;
  }
  async function bind(root){
    if(!root)return;
    const spans=Array.from(root.querySelectorAll('.wc-line[data-line]'));
    await Promise.all(spans.map(async el=>{
      const l=JSON.parse(el.dataset.line);
      el.removeAttribute('data-line');
      let at=-1, req=0;
      el.onclick=e=>{
        e.stopPropagation();e.preventDefault();
        at=position(el,e);req=++pending;
        el.setAttribute('aria-busy','true');
      };
      const ts=await wordsIn(l);
      if(!el.isConnected)return;
      el.removeAttribute('aria-busy');
      el.onclick=null;
      if(!ts.some(x=>!x.plain)){
        el.innerHTML=`<button type="button" class="wc-search">${App.ruby(l.jp,l.kana)} · 查詞</button>`;
        el.firstElementChild.onclick=e=>{e.stopPropagation();App.go('lookup',{q:l.jp});};
        if(req&&req===pending)el.firstElementChild.click();
        return;
      }
      el.innerHTML=ts.map((x,i)=>x.plain?esc(x.s):
        `<button type="button" data-word="${i}"${x.focus?' class="wc-focus"':''} aria-label="${esc(x.s)}，看單字">${App.ruby(x.s,x.voice)}</button>`).join('');
      el.onclick=e=>{
        const b=e.target.closest('[data-word]');if(!b)return;
        e.stopPropagation();e.preventDefault();
        const w=ts[Number(b.dataset.word)];
        show({...w,source:l.source,from:l.source,ex:l.jp,exz:l.zh,exw:w.s,type:'vocab'});
      };
      if(at>=0&&req===pending){
        let offset=0;
        const i=ts.findIndex(t=>{offset+=t.s.length;return at<offset;});
        el.querySelector(`[data-word="${i}"]`)?.click();
      }
    }));
  }
  // 學過的整句不進複習，只把句子裡的單字排進去（明天開始考）。助詞、語尾、數字金額不排；已經在學的字不動它的排程
  const skip=/^(?:です|ます|ください|お願いします|はい|いいえ|する|ある|いる|なる|なさる|いたす|ござる|これ|それ|あれ|この|その|あの|ここ|そこ|こちら|そちら|どう|何|と|お|ご)$/;
  async function study(lines,source){
    let n=0;const seen=new Set();
    for(const l of lines){
      const ts=await wordsIn(l);
      for(const w of ts){
        if(w.plain||!w.zh||!w.jp||skip.test(w.jp)||/^（|助詞/.test(w.zh)||/[0-9０-９一二三四五六七八九十百千万]+(?:円|枚|個|人|名|番|時|分|つ|点|回|階)$/.test(w.jp))continue;
        if(!/[一-龯々ァ-ヶ]/.test(w.jp)&&w.jp.length<3)continue;
        const it={jp:w.jp,kana:w.kana||'',zh:w.zh,lv:w.lv||'',type:'vocab',source,from:source,ex:l.jp,exz:l.zh||'',exw:w.s};
        const id=Learn.cardId(it);
        if(!id||seen.has(id)||Learn.get(id)?.reps)continue;
        seen.add(id);
        if(Learn.record(id,2,{type:'vocab',item:{...it,id},src:'lesson',self:true,nosave:true}))n++;
      }
    }
    if(n)App.save();
    return n;
  }
  function choose(item){
    App.modal(`<section class="wc-pick"><h2>點一個單字</h2>${line(item)}<p>${esc(item.zh||'')}</p></section>`);
    bind(document.body.lastElementChild);
  }
  window.WordCards={study,line,bind,show,choose,sync,analyse,tokens,parts};
})();