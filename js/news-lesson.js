// 每日新聞導讀。日文原句取自日文維基百科，文法、日常例句使用現有教材（CC BY-SA 4.0）。
(function(){
  'use strict';
  const esc=App.esc;
  // 只合併邊界相符的完整詞。不能把「選手権」的選手、「アイスダンス」的冰淇淋當重點。
  const {actions,terms,points}=window.NEWS_PRACTICE;
  const verbs=new Map(actions.map(a=>[a[0],a]));
  const wordsByLength=[...actions,...terms].sort((a,b)=>b[0].length-a[0].length);
  const clues=points.slice().sort((a,b)=>b[0].length-a[0].length);
  function segment(text){
    const ts=JPText.tokenize(text),out=[];
    const edges=new Set(ts.map(t=>t.i));edges.add(text.length);
    for(let i=0;i<ts.length;i++){
      const t=ts[i],start=t.i;
      const found=wordsByLength.find(([jp])=>text.startsWith(jp,start)&&edges.has(start+jp.length));
      if(!found||t.user||t.src==='user'){out.push(t);continue;}
      const [s,kana,zh]=found;
      const merged={i:start,s,kana,bkana:kana,base:s,pos:'n',zh,romaji:JPText.romaji(kana),known:true,src:'daily'};
      if(s===t.s&&JPText.toHira(t.kana||'')===kana)merged.lv=t.lv;
      out.push(merged);
      while(i+1<ts.length&&ts[i+1].i<start+s.length)i++;
    }
    return out;
  }
  const endings=[
    ['してもいい','問對方可不可以做'],['していい','問對方可不可以做'],['してくれる','請對方幫忙'],['しています','正在做，或經常做'],
    ['している','正在做，或狀態持續中'],['したい','表示想做的事'],['しよう','提議一起做'],
    ['しました','有禮貌地說做過的事'],['します','有禮貌地說明動作'],
    ['した','「した」表示已經做了'],['して','接著說下一件事'],
    ['されました','禮貌的被動過去式'],['されます','禮貌的被動說法'],
    ['された','被動的過去式'],['される','被動的說法'],['する','加上「する」變成動詞']
  ];
  function verbLesson(text,tokens){
    for(let i=tokens.length-1;i>=0;i--){
      const t=tokens[i],row=verbs.get(t.s);
      if(!row||!/^(?:[。！？]?$|し[たまて、]|する|され|し[一-龥A-Za-z])/.test(text.slice(t.i+t.s.length)))continue;
      const [word,,,jp,zh]=row;
      const after=jp.slice(jp.indexOf(word)+word.length);
      const part=endings.find(([s])=>after.startsWith(s));
      if(!part)continue;
      return {pattern:word+' → '+word+part[0],zh:part[1],at:t.i,match:t.s,ex:[jp,zh]};
    }
    return null;
  }
  function point(text,tokens){
    // 只提示句末已發生的事情，保留「預定／否認／尚未」等語氣。
    const end=text.replace(/[。！？]$/,'');
    const exact=clues.find(([jp])=>end.endsWith(jp)||end.endsWith(jp+'した')||end.endsWith(jp+'された'));
    if(exact)return exact[1];
    const last=tokens.find(t=>verbs.has(t.s)&&/^(?:した|しました|された|されました)?[。！？]?$/.test(text.slice(t.i+t.s.length)));
    return last?verbs.get(last.s)[2].split('、')[0]:'';
  }
  const names={
    'が':['大勢','多い','後ろ','大きな','痛い'],
    'は':['開く','暖かい','あそこ','明るい'],
    'の（所屬）':['電車','アパート','あなた','意味'],
    'を':['意味','新聞','上着','新しい','赤い'],
    'で（地點）':['会う','大学'],
    'まで':['かかる','切符','歩く','教える'],
    'へ':['帰る','夏休み','今年','行く'],
    'から（起點）':['すぐに','授業','大使館']
  };
  // 用語法資料的原 ID 選例句，避免把另一種「で」或「に」的解說套上來。
  function example(g,text){
    const keys=names[g.pat];
    if(!keys||!window.COURSE_PRACTICE)return g.ex;
    const candidates=keys.map(key=>COURSE_PRACTICE.beginner.find(r=>r[0]===key)).filter(Boolean);
    const similar=candidates.find(r=>[...r[2]].some(c=>/[駅店車空港旅学市会電国社]/.test(c)&&text.includes(c)));
    const r=similar||candidates[text.length%candidates.length];
    return r?[r[2],r[3]]:g.ex;
  }
  function grammar(text,tokens){
    const entries=window.MIND?.gram||[],dict=new Map(entries.map(g=>[g.pat,g]));
    function take(g,at,match,related=false){
      if(!g?.ex?.[0]||!g.ex[1]||!match||at<0)return null;
      return {id:g.id,pattern:g.pat,zh:g.zh,at,match,ex:example(g,text),related};
    }
    // 報導常省略助詞後的「て」，保留原文中的實際寫法。
    const patterns=[
      [/によると|によれば/,'〜によると／〜によれば'],[/について/,'〜について'],
      [/に向け(?:て|た|(?=[、，]))/,'〜に向けて'],[/に関して|に関する/,'〜に関して／〜に関する'],
      [/において|における/,'〜において'],[/を受け(?:て|(?=、))/,'〜を受けて'],
      [/を中心に/,'〜を中心に'],[/をきっかけに/,'〜をきっかけに'],[/をめぐって/,'〜をめぐって'],
      [/に先立(?:って|ち)/,'〜に先立って'],[/に伴(?:って|い)/,'〜に伴って'],
      [/にもかかわらず/,'〜にもかかわらず'],[/にわたって/,'〜にわたって'],
      [/を前に/,'〜を前に'],[/に比べ(?:て|(?=、))/,'〜に比べて'],
      [/を通じて|を通して/,'〜を通じて／〜を通して'],[/とともに/,'〜とともに'],
      [/(?<=[年月日週季回])ぶり/,'〜ぶり'],[/として(?!い|のでは|も)/,'〜として'],
      [/までに/,'〜までに']
    ];
    for(const [re,id] of patterns){
      const match=re.exec(text);
      if(match){const g=take(dict.get(id),match.index,match[0]);if(g)return g;}
    }
    const spoken=verbLesson(text,tokens);
    if(spoken)return spoken;
    const matches=JPText.findGrammar(text,tokens,12,{lv:App.profile().lv});
    for(const g of matches){
      // 不用一個偶然重疊的假名或短指示詞猜整個句型。
      const frag=text.slice(g.at,g.at+g.hl[1]-g.hl[0]);
      if(frag.length<2||frag.length>15||!g.ex?.[0]?.includes(frag)||/これ／|この／|ここ／|によって（/.test(g.pat))continue;
      const hit=take(g,g.at,frag);if(hit)return hit;
    }

    const particle=(s,filter=()=>true)=>tokens.find((t,i)=>t.s===s&&t.pos==='part'&&filter(t.i,i));
    const time=at=>/[日月年時分曜春夏秋冬朝晩週夜今後前駅港市県町国]$/.test(text.slice(0,at));
    const noun=(_,i)=>['n','name','num','unk','pron'].includes(tokens[i-1]?.pos);
    const opts=[
      ['で','で（地點）',at=>/(?:駅|公園|会場|学校|大学|空港|会議|大会|競技場|広場|都内|市内|町|県|市|村|館|会見|球場|劇場|東京|大阪|京都|日本)$/.test(text.slice(0,at))],
      ['から','から（起點）',time],['まで','まで',time],['を','を',(at,i)=>noun(at,i)&&!/^(?:通|経|離れ|出発|去|めぐ|前に|中心)/.test(text.slice(at+1))],
      ['が','が',noun],['は','は',noun],['へ','へ',noun],['の','の（所屬）',noun],['や','や',noun]
    ];
    for(const [s,id,predicate] of opts){
      const t=particle(s,predicate);
      if(t){const hit=take(dict.get(id),t.i,s);if(hit)return hit;}
    }
    // 無可靠對應時清楚標為延伸練習，絕不聲稱來自原文。
    const g=dict.get('を'),r=window.COURSE_PRACTICE?.beginner.find(x=>x[0]==='新聞');
    return g&&r?{pattern:g.pat,zh:g.zh,ex:[r[2],r[3]],related:true}:null;
  }
  function analyse(n){
    const text=DailyNews.focus(n.title);
    const tokens=segment(text);
    const source='每日新聞 · '+n.day+' · 維基百科';
    const {items}=Reader.vocabList([tokens],[text],source,'每日新聞',60,true);
    const g=grammar(text,tokens);
    const keyTerms=new Set(tokens.filter(t=>t.src==='daily').map(t=>t.s));
    const grade=JPText.userLv(),seen=new Set(),candidates=[];
    for(const it of items){
      const key=it.jp;
      if(!it.kana||!it.zh||it.zh==='（自填）'||!it.exw||!text.includes(it.exw)||seen.has(key))continue;
      if(/^(全|元|新|旧|初|本|上|下|側|年|日|月|分|区|市|県|町|合|局|後|前|約|する|ある|なる|いる|行う|こと|もの|これ|それ|について|により|として|ため|ほか|ら|など|さん)$/.test(key))continue;

      const level=JPText.lvRank(it.lv,grade);
      const score=key===g?.match?-6:keyTerms.has(key)?-3+Math.min(level,5)*.25:
        (level>=10?6+(level-10):level)+(key.length===1?5:0)+(text.endsWith(it.exw+'。')?-2:0);
      seen.add(key);candidates.push({score,it});
    }
    return {text,source,tokens,point:point(text,tokens),terms:candidates.sort((a,b)=>a.score-b.score).slice(0,3).map(x=>({...x.it,ex:text,from:source})),grammar:g};
  }
  function line(text,tokens,source,zh,match){
    const words=WordCards.parts(text,tokens);
    let end=0;
    const html=words.map((w,i)=>{
      const at=end;end+=w.s.length;
      if(w.plain)return esc(w.s);
      const hl=match&&!match.related&&at<match.at+match.match.length&&end>match.at;
      return `<button type="button" data-word="${i}"${hl?' class="wc-focus"':''} aria-label="${esc(w.s)}，看單字">${JPText.ruby(w.s,w.voice)}</button>`;
    }).join('');
    return {html:`<span class="wc-line" lang="ja">${html}</span>`,bind(root){
      root.querySelectorAll('[data-word]').forEach(b=>b.onclick=()=>{
        const w=words[Number(b.dataset.word)];
        WordCards.show({...w,ex:text,exz:zh||'',exw:w.s,from:source,source,type:'vocab'});
      });
    }};
  }
  function render(box,feed,opts){
    const rows=DailyNews.pick(feed.items);
    let i=Math.max(0,rows.findIndex(n=>opts.isCurrent(n)));
    const prepared=new Map();
    function show(direction){
      if(!opts.active())return;
      i=(i+direction+rows.length)%rows.length;
      const n=rows[i];
      if(!prepared.has(n))prepared.set(n,analyse(n));
      const a=prepared.get(n),g=a.grammar;
      const story=line(a.text,a.tokens,a.source,'',g);
      const eg=g&&line(g.ex[0],segment(g.ex[0]),'每日新聞 · 生活例句',g.ex[1]);
      const say=(key,label)=>`<button type="button" class="dn-say" data-news-say="${key}">${App.ico('speaker')}${label}</button>`;
      const title=DailyNews.label(n.src);
      const pager=rows.length>1?`<div class="dn-pager">
        <button type="button" aria-label="上一則" data-news-prev>${App.ico('back')}</button>
        <span aria-live="polite">${i+1} / ${rows.length}</span>
        <button type="button" aria-label="下一則" data-news-next>${App.ico('go')}</button></div>`:'';
      const brief=`<article class="dn-brief" aria-label="新聞導讀">
        <div class="dn-head"><div class="dn-meta"><b>${esc(title)}</b>
          <time class="dn-date" datetime="${n.day}">${n.day.replaceAll('-','/')}</time></div>${pager}</div>
        ${feed.stale?'<p class="dn-stale" role="status">上次下載的新聞</p>':''}
        <div class="dn-lead">
          <div class="dn-h"><h3>${esc(a.point||'新聞重點')}</h3>${say('story','聽新聞')}</div>
          <p class="dn-story">${story.html}</p>
        </div>
        ${a.terms.length?`<section class="dn-terms"><h3>重點單字</h3>
          ${a.terms.map((it,k)=>`<button type="button" data-news-word="${k}">
            <b lang="ja">${JPText.ruby(it.jp,it.kana)}</b><span>${esc(it.zh.split(/[；;]/)[0])}</span>${App.ico('go')}</button>`).join('')}
        </section>`:''}
        ${g?`<section class="dn-grammar"><h3>${g.related?'延伸文法':'文法'}</h3>
          <div class="dn-pattern"><b lang="ja">${esc(g.pattern)}</b><span>${esc(g.zh)}</span></div>
          <div class="dn-example">
            <div class="dn-h"><h3>生活例句</h3>${say('example','聽例句')}</div>
            <p>${eg.html}</p><p class="dn-zh">${esc(g.ex[1])}</p>
          </div>
        </section>`:''}
        <div class="dn-actions"><button type="button" class="btn" data-news-article>看新聞詳情</button>
        ${rows.length>1?' <button type="button" class="btn primary" data-news-forward>下一則'+App.ico('arrow')+'</button>':''}</div>
        <a class="dn-credit" href="${esc(n.link)}" target="_blank" rel="noopener noreferrer">日文維基百科 · CC BY-SA 4.0 ↗</a>
      </article>`;
      box.innerHTML=brief;
      const q=s=>box.querySelector(s);
      story.bind(q('.dn-story'));
      if(eg)eg.bind(q('.dn-example'));
      box.querySelectorAll('[data-news-word]').forEach(b=>b.onclick=()=>WordCards.show(a.terms[+b.dataset.newsWord]));
      box.querySelectorAll('[data-news-say]').forEach(b=>b.onclick=()=>App.speak(b.dataset.newsSay==='story'?a.text:g.ex[0],.86));
      const article=q('[data-news-article]');
      article.onclick=()=>opts.open(n,article);
      if(pager){
        q('[data-news-prev]').onclick=()=>show(-1);
        q('[data-news-next]').onclick=q('[data-news-forward]').onclick=()=>show(1);
      }
      if(direction){
        opts.move(n);
        q(direction<0?'[data-news-prev]':'[data-news-next]').focus({preventScroll:true});
        if(box.getBoundingClientRect().top<60)box.scrollIntoView({block:'start'});
      }
    }
    show(0);
  }
  async function mount(box,feed,opts){
    if(!feed.items.length){
      box.innerHTML=`<div class="dn-empty"><p role="status">${navigator.onLine===false?'離線中，還沒有下載新聞。':'暫時讀不到新聞。'}</p>
        <button type="button" class="btn primary" data-news-retry>再試一次</button>
        <button type="button" class="btn" data-news-short>改讀今日短文</button></div>`;
      box.querySelector('[data-news-retry]').onclick=opts.retry;
      box.querySelector('[data-news-short]').onclick=()=>App.go('read-article',{today:true});
      return;
    }
    await Promise.all([JPText.ready(),JPText.ensureGrammar(),App.loadScript('data/course-practice.js').catch(()=>{})]);
    if(!opts.active())return;
    render(box,feed,opts);
  }
  window.NewsLesson={mount,analyse,segment};
})();
