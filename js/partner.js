/* 富士爪。用既有答題和完成活動的事件累積成長，不改複習排程或 XP。
   事件在呼叫端存檔前觸發。只保留今天的去重鍵和累積步數。 */
(function () {
  'use strict';
  const caps = [0,3,8,16,30,50,80,120];
  const names = ['原來的樣子','新芽','櫻花','紅圍巾','旅行帽','幸運鈴','夏日扇','金皇冠'];
  const last = caps[caps.length - 1], season = 30;
  const level = n => caps.reduce((k,c,i) => n >= c ? i : k,0);
  function data(firstKey) {
    const S = App.state, day = App.today();
    let g = S.growth;
    if (!g || !Number.isSafeInteger(g.total) || g.total < 0 || !Array.isArray(g.keys)) {
      // 只帶入舊存檔可證明的答對記錄與過關。瀏覽、收藏和手動標記不計入。
      let total = 0;
      for (const [id,e] of Object.entries(S.learn || {})) {
        if (e?.reps > 0 && e.c > 0 && ('a:' + id !== firstKey || e.reps > 1)) total++;
      }
      for (const [id,n] of Object.entries(S.cleared || {})) {
        if (n > 0 && 'q:' + id !== firstKey) total++;
      }
      g = S.growth = { total, day, keys:[] };
    }
    if (g.day !== day) { g.day = day; g.keys = []; delete g.newItem; }
    return g;
  }
  function earn(type,id) {
    if (!id || typeof id !== 'string') return;
    const key = type + ':' + id, g = data(key);
    if (g.keys.includes(key)) return;
    g.keys.push(key);
    g.total++;
    const i = caps.indexOf(g.total);
    if (i > 0) g.newItem = i;
  }
  function status() {
    const g = data(), n = g.total, earned = level(n);
    const wear = Number.isInteger(g.wear) && g.wear >= 0 && g.wear <= earned ? g.wear : earned;
    const blooms = Math.max(0, Math.floor((n-last)/season));
    const start = n <= last ? 0 : last + blooms*season;
    const end = n < last ? caps[earned+1] : start + season;
    const next = n < last ? names[earned+1] : '一朵櫻花';
    return {total:n, today:g.keys.length, earned, wear, blooms, next, remaining:end-n,
      newItem:g.newItem === earned && earned ? names[earned] : '', pct:n >= last && (n-last)%season === 0 ? 100 : Math.round((n-start)/(end-start)*100)};
  }
  function wear(i) {
    if (!Number.isInteger(i) || i < 0 || i > status().earned) return false;
    const g = data();
    g.wear = i;
    delete g.newItem;
    App.save();
    return true;
  }
  document.addEventListener('learnchange', ev => {
    const {id,e,answered,self} = ev.detail || {};
    if (answered && !self && e?.g >= 2) earn('a',id);
  });
  document.addEventListener('questcomplete', ev => {
    if (ev.detail?.stars > 0) earn('q',ev.detail.id);
  });
  // 在新讀入的存檔第一次畫畫面時帶入既有成果，避免第一題被算兩次。
  document.addEventListener('routechange', () => data());

  const flower = `<g stroke="#ac4056" stroke-width="1">${[0,72,144,216,288].map(a =>
    `<path transform="rotate(${a})" fill="#ffb5c4" d="M0 0Q-8-7-2-11L0-9L2-11Q8-7 0 0Z"/>`).join('')}
    <circle r="2.8" fill="#ffdc7b"/></g>`;
  const accessories = [
    '',
    '<path d="M32 27Q31 22 33 17" stroke="#347758" stroke-width="2.1" fill="none"/><path d="M32 22Q20 23 20 13Q31 12 32 22" fill="#7bbe64" stroke="#347758"/><path d="M32 20Q31 11 44 10Q44 20 32 20" fill="#a8dc76" stroke="#347758"/>',
    `<g transform="translate(43 28) scale(.85)">${flower}</g>`,
    '<path d="M17 51L6 58L11 63L23 57" fill="#bd3544"/><path d="M13 51Q32 60 51 51L54 56Q32 67 10 56Z" fill="#ed6356" stroke="#a33240"/><path d="M13 55Q32 63 51 55" fill="none" stroke="#ffb694" stroke-width="1.6"/>',
    '<path d="M20 28Q21 14 32 14Q44 14 44 28" fill="#deb264" stroke="#8b5f32"/><path d="M21 23H43V28H21Z" fill="#477d87"/><ellipse cx="32" cy="28" rx="19" ry="3" fill="#f5d483" stroke="#8b5f32"/>',
    '<path d="M14 53Q32 62 50 53" stroke="#d4523d" stroke-width="3" fill="none"/><circle cx="32" cy="57" r="6" fill="#ffd375" stroke="#966223"/><path d="M26 56H38M32 60V63" stroke="#966223" fill="none"/><circle cx="32" cy="59" r="1.4" fill="#744622"/>',
    '<path d="M53 52L49 61" stroke="#995d34" stroke-width="3"/><path d="M53 55L43 36Q54 29 63 41Z" fill="#79c5cb" stroke="#286673"/><path d="M53 55L49 34M53 55L56 35M53 55L60 38" stroke="#286673" fill="none"/><circle cx="54" cy="40" r="4" fill="#fff4d9"/>',
    '<path d="M21 27L17 14L26 20L32 10L38 20L47 14L43 27Z" stroke="#9a6729" fill="#ffce51"/><rect x="21" y="25" width="22" height="4" rx="2" fill="#ffdf86" stroke="#9a6729"/><circle cx="32" cy="20" r="2.6" fill="#e25559"/>'
  ];
  function art(i,size) {
    return `<span class="buddy-art" aria-hidden="true" style="--buddy-size:${size}px">${App.mascot('cheer',size)}
      <svg viewBox="0 0 64 64" focusable="false">${accessories[i]}</svg></span>`;
  }
  function garden(n) {
    if (!n) return '';
    return `<svg class="buddy-garden" viewBox="0 0 300 58" aria-hidden="true">
      ${Array.from({length:Math.min(n,12)},(_,i) => `<g transform="translate(${(i%2 ? 285 : 15) + (i%2 ? -1:1) * Math.floor(i/2)*20} ${i%4<2?20:38})">
        <path d="M0 33V6" stroke="#489370" stroke-width="2"/>${flower}</g>`).join('')}</svg>`;
  }

  function progress(g) {
    return `<span class="buddy-next">再 ${g.remaining} 步，得到${g.next}</span>
      <span aria-hidden="true" class="buddy-bar"><i style="width:${g.pct}%"></i></span>`;
  }
  function ribbon() {
    const g = status();
    return `<button type="button" class="buddy-link" data-partner>
      ${art(g.wear,64)}<span class="buddy-copy">
        <b>${g.newItem ? '富士爪獲得了' + g.newItem + '！' : '富士爪' + (g.today ? '今天走了 ' + g.today + ' 步' : '和你一起學日文')}</b>
        ${progress(g)}
      </span>${App.ico('go')}</button>`;
  }
  document.addEventListener('click', ev => {
    if (ev.target.closest?.('button[data-partner]')) App.go('partner');
  });
  function dailyGoals() {
    const G = window.Game;
    if (!G?.DAILY) return '';
    const goals = G.DAILY, claimed = G.daily().claimed;
    const n = goals.filter(g => claimed[g.id]).length;
    return `<details class="easy-more buddy-today">
      <summary>今天的小目標<span>已完成 ${n}／${goals.length}</span></summary>
      <p>${n === goals.length ? '全部達成！額外獲得 30 點經驗值。' : '完成一項就會得到經驗值。每天重新開始，造型會保留。'}</p>
      ${goals.map(m => {
        const [name,route] = ({ok:['答對題目','today'],quests:['完成對話或過關','counter'],review:['複習學過的字','review']})[m.id];
        return `<button type="button" data-buddy-goal="${route}"><span>${name}<small>${m.xp} 點經驗值</small></span>
          <span>${claimed[m.id]?'已領取':Math.min(m.goal,G.prog(m.id))+'／'+m.goal}</span>${App.ico('go')}</button>`;
      }).join('')}
    </details>`;
  }
  function render(el) {
    const g = status();
    const buttons = names.map((name,i) => {
      const owned = i <= g.earned;
      return `<button type="button" data-wear="${i}" aria-pressed="${i===g.wear}" ${owned?'':'disabled'}>
        ${art(i,66)}<b>${name}</b>
        <small>${!owned? caps[i] + ' 步可得' : i===g.wear ? '使用中' : '換上'}</small>
      </button>`;
    });
    el.innerHTML = `<section class="partner-room">
      <div class="buddy-stage">
        <div class="buddy-picture">${garden(g.blooms)}${art(g.wear,112)}</div>
        <h1>和富士爪走了 <span>${g.total} 步</span></h1>
        ${progress(g)}
        ${g.blooms ? `<p>花園開了 ${g.blooms} 朵櫻花</p>` : ''}
      </div>
      <p class="buddy-how">答對一題，或完成一項練習，就走一步。同一天重複做同一題或同一項練習只算一次。休息幾天也不會倒退。</p>
      ${dailyGoals()}
      <h2 class="sh">換個造型</h2>
      <div class="buddy-looks">${buttons.slice(0,g.earned+1).join('')}</div>
      ${g.wear < g.earned || App.state.growth.wear != null ? '<button type="button" class="buddy-auto">自動換上最新造型</button>' : ''}
      ${g.earned < caps.length-1 ? `<details class="easy-more"><summary>之後能拿到什麼？</summary>
        <div class="buddy-looks">${buttons.slice(g.earned+1).join('')}</div></details>` : ''}
      <h2 class="sh">一起練習</h2>
      <div class="rows">
        ${[['today','book','今天的課'],['chain','aiu','日語接龍'],['counter','chat','和店員對話']].map(([route,ic,name]) =>
          `<button type="button" class="row" data-buddy-start="${route}">${App.ico(ic)}<span><b>${name}</b></span>${App.ico('go','wr-go')}</button>`).join('')}
      </div></section>`;
    const update = () => {
      render(el);
      el.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
    };
    el.querySelectorAll('[data-wear]:enabled').forEach(b => b.onclick = () => {
      if (b.getAttribute('aria-pressed') !== 'true' && wear(+b.dataset.wear)) update();
    });
    const auto = el.querySelector('.buddy-auto');
    if (auto) auto.onclick = () => { delete data().wear; App.save(); update(); };
    el.querySelectorAll('[data-buddy-start],[data-buddy-goal]').forEach(b => {
      b.onclick = () => App.go(b.dataset.buddyStart || b.dataset.buddyGoal);
    });
  }
  window.Partner = { status, wear, ribbon };
  App.register('partner',{title:'學習夥伴',icon:'🐾',nav:false,navParent:'me',render});
})();
