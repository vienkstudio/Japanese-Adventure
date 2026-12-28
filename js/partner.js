/* 只根據實際答題或完成活動統計。沿用既有存檔與獎勵，同日同項只記一次。 */
(function () {
  'use strict';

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
    if (g.day !== day) { g.day = day; g.keys = []; }
    return g;
  }
  function earn(type,id) {
    if (!id || typeof id !== 'string') return;
    const key = type + ':' + id, g = data(key);
    if (g.keys.includes(key)) return;
    g.keys.push(key);
    g.total++;
    return true;
  }
  // 課堂答題共用同日去重。對話的作答只留題號，不把整句登記成到期單字。
  function lessonAnswer(id) {
    if(earn('a',id))window.Game?.bump('ok');
  }
  function status() {
    const g = data();
    const answered = g.keys.filter(k => typeof k === 'string' && k.startsWith('a:')).length;
    const completed = g.keys.filter(k => typeof k === 'string' && k.startsWith('q:')).length;
    return {total:g.total, today:answered+completed, answered, completed};
  }
  document.addEventListener('learnchange', ev => {
    const {id,e,answered,self} = ev.detail || {};
    if (answered && !self && e?.g >= 2) {
      if(e.src==='lesson')lessonAnswer(id);
      else earn('a',id);
    }
  });
  document.addEventListener('questcomplete', ev => {
    if (ev.detail?.stars > 0) earn('q',ev.detail.id);
  });
  // 在新讀入的存檔第一次畫畫面時帶入既有成果，避免第一題被算兩次。
  document.addEventListener('routechange', () => data());

  function ribbon() {
    const g = status();
    const text = g.today?'今天'+[g.answered&&`答對 ${g.answered} 題`,g.completed&&`完成 ${g.completed} 項活動`].filter(Boolean).join('，'):'查看今天的目標與獎勵';
    return `<button type="button" class="buddy-link" data-partner>
      ${App.ico('exam')}<span class="buddy-copy"><b>學習成果</b><span class="buddy-next">${text}</span></span>${App.ico('go')}</button>`;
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
      <p>${n === goals.length ? '全部達成！額外獲得 30 點經驗值。' : '完成一項就會得到經驗值。每天重新開始，已得到的獎勵會保留。'}</p>
      ${goals.map(m => {
        const [name,route] = ({ok:['答對題目','today'],quests:['完成對話或過關','counter'],review:['複習學過的字','review']})[m.id];
        return `<button type="button" data-buddy-goal="${route}"><span>${name}<small>${m.xp} 點經驗值</small></span>
          <span>${claimed[m.id]?'已領取':Math.min(m.goal,G.prog(m.id))+'／'+m.goal}</span>${App.ico('go')}</button>`;
      }).join('')}
    </details>`;
  }
  function render(el) {
    const g = status();
    const cards = window.Learn?.savedCards?.().length || 0;
    el.innerHTML = `<section class="partner-room">
      <h1>今天的學習成果</h1>
      <div class="study-totals"><span>今天答對<b>${g.answered} 題</b></span><span>完成活動<b>${g.completed} 項</b></span></div>
      <p class="buddy-how">累計 ${g.total} 次答對或完成活動。同一天重複練習同一題或活動，只計一次。</p>
      ${dailyGoals()}
      <h2 class="sh">接著學</h2><div class="rows">
        ${[['path','path','回到課程'],['cards','cards','我的字卡（'+cards+'）'],['review','review','複習錯題']].map(([route,ic,name]) =>
          `<button type="button" class="row" data-buddy-start="${route}">${App.ico(ic)}<span><b>${name}</b></span>${App.ico('go','wr-go')}</button>`).join('')}
      </div></section>`;
    el.querySelectorAll('[data-buddy-start],[data-buddy-goal]').forEach(b => {
      const route = b.dataset.buddyStart || b.dataset.buddyGoal;
      b.onclick = () => App.go(route,route==='cards'?{deck:'saved'}:{});
    });
  }
  window.Partner = { status, ribbon, lessonAnswer };
  App.register('partner',{title:'學習成果',icon:'📊',nav:false,navParent:'me',render});
})();
