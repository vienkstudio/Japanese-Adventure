/* 店員對話。只存選項編號，不錄音，不把選擇、重聽或收藏當成答對。 */
(function () {
  'use strict';
  const C = window.CounterTalk, esc = App.esc;
  const phrase = (l,src) => `${WordCards.line(l,src||'店員對話')}<span class="ct-zh">${esc(l.zh)}</span>`;
  const replay = (l,i,name,src) => `<div class="ct-review">
    <div><b>${esc(name)}</b>${phrase(l,src)}</div>
    <button type="button" data-replay="${i}" aria-label="聽${esc(l.zh)}">${App.ico('speaker')}聽</button></div>`;
  const listen = (l, slow = false) => App.speak(l.jp, slow ? .62 : .9);
  const icon = { cafe:'cup', eat:'bowl', hotel:'room', konbini:'shop', station:'train', shop:'shop' };
  const object = v => v && typeof v === 'object' && !Array.isArray(v);

  function notebook(root, params) {
    const S = App.state, w = S.world || {}, shop = params.shop, place = params.place;
    const groups = [];
    if (!shop) {
      const last = S.counter.last || {};
      for (const scene of C.list) {
        const a = last[scene.id]?.answers;
        if (!C.at(scene.id,a)?.done) continue;
        groups.push({ title:scene.title, at:Number(last[scene.id].time) || 0, id:scene.id,
          lines:a.map((choice,i) => C.at(scene.id,a.slice(0,i)).choices[choice]) });
      }
      groups.sort((a,b)=>b.at-a.at);
    }
    const fromMap = new Map();
    for (const row of Object.values(w.cards || {}).reverse()) {
      if (!row || !row.jp || typeof row.jp !== 'string' || (shop && row.s !== shop)) continue;
      const key = row.s || '';
      if (!fromMap.has(key)) fromMap.set(key,[]);
      fromMap.get(key).push({jp:row.jp, kana:String(row.kana || ''), zh:String(row.zh || '')});
    }
    for (const [id,lines] of fromMap) groups.push({title:w.stamps?.[id]?.n || '旅途中說過的話',lines});
    const all = [];
    const section = (g,i) => `<details class="easy-more" ${!i ? 'open' : ''}>
      <summary>${esc(g.title)}<span>${g.lines.length} 句</span></summary>
      ${g.lines.map(l=>replay(l,all.push(l)-1,'',g.title)).join('')}
      ${g.id ? `<button type="button" class="btn block" data-practice="${g.id}">再練這段對話</button>` : ''}
    </details>`;
    root.innerHTML = `<section class="counter-book"><h1>我說過的話</h1><p class="ac-voice" hidden role="status"></p>
      <p class="easy-hint">${groups.length ? '點單字加字卡' : '還沒有對話紀錄'}</p>
      ${groups.map(section).join('')}
      ${shop && place && place.s === shop ? '<button type="button" class="btn primary block" data-revisit>再去這家店</button>' : ''}
      <button type="button" class="btn block" id="book-more">選一段對話</button></section>`;
    root.querySelectorAll('[data-replay]').forEach(b => b.onclick = () => listen(all[+b.dataset.replay]));
    WordCards.bind(root);
    root.querySelectorAll('[data-practice]').forEach(b => b.onclick = () => App.go('counter',{id:b.dataset.practice}));
    const jump = root.querySelector('[data-revisit]');
    if (jump) jump.onclick = () => App.go('play',{ r:place.r, d:place.d, s:shop });
    root.querySelector('#book-more').onclick = () => App.backTo('counter',{});
  }

  function render(el, params = {}) {
    const S = App.state;
    if (!object(S.counter)) S.counter = {};
    if (!object(S.counter.runs)) S.counter.runs = {};
    const runs = S.counter.runs, id = params.id;
    el.innerHTML = '<section class="counter play-box"></section>';
    const root = el.firstElementChild;
    const $ = sel => root.querySelector(sel);
    if (params.book) return notebook(root,params);
    if (!C.at(id)) {
      const hasBook = C.list.some(s => C.at(s.id,S.counter.last?.[s.id]?.answers)?.done)
        || Object.values(S.world?.cards || {}).some(c => c?.jp);
      const entry = x => {
        const n = C.at(x.id,runs[x.id]) && runs[x.id]?.length;
        const state = n && n < 3 ? '繼續' : App.isCleared('counter:' + x.id) ? '練過了' : '';
        return `<button type="button" data-shop="${x.id}">${icon[x.id] ? App.pic(icon[x.id]) : App.ico('chat')}
          <span><b>${esc(x.title)}</b><small>${esc(x.task)}</small></span>
          ${state ? `<small class="ct-state">${state}</small>` : App.ico('go')}</button>`;
      };
      root.innerHTML = `<div class="counter-menu">
        <h1>選地點</h1>
        <button type="button" class="btn block" id="counter-map">${App.ico('play')}用地圖選地點</button>
        ${hasBook ? '<button type="button" class="btn block" id="counter-book">我說過的話</button>' : ''}
        ${C.list.slice(0,6).map(entry).join('')}
        <details class="easy-more" ${C.list.slice(6).some(s => runs[s.id]?.length > 0 && runs[s.id].length < 3) ? 'open' : ''}>
          <summary>其他 8 個情境</summary>${C.list.slice(6).map(entry).join('')}
        </details>
      </div>`;
      $('#counter-map').onclick = () => App.go('play');
      if ($('#counter-book')) $('#counter-book').onclick = () => App.go('counter',{book:true});
      root.querySelectorAll('[data-shop]').forEach(b => b.onclick = () => App.go('counter',{id:b.dataset.shop}));
      return;
    }
    const saved = C.at(id,runs[id]);
    let answers = saved && Array.isArray(runs[id]) && (!saved.done || params.finished) ? runs[id].slice() : [];
    const fromToday = params.fromToday === true;
    const progress = () => `<div class="play-progress"><span>第 ${answers.length+1} 句，共 3 句</span>
      <progress max="3" value="${answers.length}" aria-label="已回答 ${answers.length} 句"></progress></div>`;
    const board = l => ShopScene.html({
      bg:ShopScene.bgFor(id), seed:'counter_'+id, npc:{who:l.who},
      talk:`<div class="ss-b"><div class="ct-line">${phrase(l,l.title)}</div></div>`
    }) + `<div class="ct-voice">
      <button type="button" id="counter-say">${App.ico('speaker')}聽${esc(l.who)}說</button>
      <button type="button" id="counter-slow">慢慢聽</button>
    </div><p class="ac-voice" hidden role="status"></p>`;
    const history = () => {
      const rows = [];
      answers.forEach((a,i) => {
        const l = C.at(id,answers.slice(0,i));
        rows.push(l,l.choices[a]);
      });
      rows.push(C.at(id,answers));
      return rows;
    };
    function result(l, rows) {
      return `<div class="counter-result">
        <h1 tabindex="-1">${esc(l.title)}對話完成！</h1>
        ${board(l)}
        ${window.Partner?.ribbon() || ''}
      <details class="counter-history easy-more"><summary>回看對話</summary>
        ${rows.map((line,i)=>replay(line,i,i%2?'你':l.who,l.title)).join('')}
      </details>
        ${fromToday ? '<button type="button" class="btn primary block" id="counter-return">回今天的練習</button>' : ''}
        ${!fromToday&&App.state.lessons?.live?.id==='tr-'+l.id?window.NAV?.resume?.()||'':''}
        <button type="button" class="btn ${fromToday?'':'primary '}block" id="counter-again">再說一次，換個回答</button>
        <button type="button" class="btn block" id="counter-other">換個情境</button>
      </div>`;
    }
    function prompt(l) {
      return `<h1 tabindex="-1">${esc(l.title)}${answers.length ? '' : `<small>${esc(l.task)}</small>`}</h1>
        ${progress()}${board(l)}
      <h2>你想怎麼回答？</h2>
      <p class="ct-help">點單字可加入字卡</p>
      <div class="counter-choices">${l.choices.map((line,i)=>`<div>
        <div class="ct-answer">${phrase(line,l.title)}</div>
        <button type="button" data-listen="${i}" aria-label="聽「${esc(line.zh)}」的日文">${App.ico('speaker')}聽</button>
        <button type="button" data-reply="${i}" aria-label="說這句，${esc(line.zh)}">說這句</button>
      </div>`).join('')}</div>
        ${answers.length ? '<button type="button" id="counter-undo">回上一句</button>' : ''}`;
    }

    function change(next) {
      if (!root.isConnected) return;
      App.stopSpeak();
      runs[id] = answers = next;
      const done = answers.length === 3;
      App.replaceEntry('counter',{id,fromToday,finished:done});
      if (done) {
        if (!object(S.counter.last)) S.counter.last = {};
        S.counter.last[id] = {answers:answers.slice(),time:Date.now()};
        App.reward('counter:' + id,1,'完成' + C.at(id).title + '對話');
        const said = answers.map((a,i) => C.at(id,answers.slice(0,i)).choices[a]);
        WordCards.study(said,'和店員對話・' + C.at(id).title).catch(e => console.error(e));
      } else App.save();
      paint();
    }
    function paint() {
      const l = C.at(id,answers), rows = history();
      root.innerHTML = l.done ? result(l,rows) : prompt(l);
      WordCards.bind(root);
      window.scrollTo(0,0);
      $('h1').focus({preventScroll:true});
      $('#counter-say').onclick = () => listen(l);
      $('#counter-slow').onclick = () => listen(l,true);
      root.querySelectorAll('[data-reply]').forEach(b => b.onclick = () => {
        if (b.isConnected) change(answers.concat(+b.dataset.reply));
      });
      root.querySelectorAll('[data-listen]').forEach(b => b.onclick = () => listen(l.choices[+b.dataset.listen]));
      root.querySelectorAll('[data-replay]').forEach(b => b.onclick = () => listen(rows[+b.dataset.replay]));
      if ($('#counter-undo')) $('#counter-undo').onclick = () => change(answers.slice(0,-1));
      if (!l.done) return;
      $('#counter-again').onclick = () => change([]);
      $('#counter-other').onclick = () => App.backTo('counter',{});
      if (fromToday) $('#counter-return').onclick = () => App.backTo('today',{goal:'travel'});
    }
    paint();
  }
  App.register('counter',{title:'和店員對話',icon:'💬',nav:false,navParent:'path',render});
})();
