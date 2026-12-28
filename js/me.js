/* 我的（路由 me，導覽 4）：今日到期與複習（→ review）、已學會統計（Learn 狀態）、連勝與成就、旅程印章帳、設定、備份（經典練習已拆進路線各旅遊包與五十音分頁）。
   只讀 Learn／App／Game 的狀態，不另存資料；成就由現有進度即時計算。樣式 css/lookup.css（前綴 my-）。
   今天到期＝Learn.dueCount()，每次複習最多 15 個。
   「學會」＝Learn.stats().known（review 以上、隔天以上還記得；與複習頁同一函式）。 */
(function () {
  'use strict';
  const esc = App.esc;
  const KANA_N = 46;
  const LV_N = { N5: 738, N4: 673, N3: 2131, N2: 1794, N1: 2698 };   // 各級單字總數＝data/mind/lex-*.js 的筆數（tools/test-features.mjs 會核對）
  const stampN = () => Object.keys(((App.state.world || {}).stamps) || {}).length;

  // 學會／學習中／已掌握：一律用 Learn.stats（與複習頁同一個函式，數字一致）
  //   known＝Learn 的「學會」定義（review 以上、隔天以上還記得）；learning＝學過但還沒學會
  function counts() {
    const S = o => (window.Learn && Learn.stats ? Learn.stats(o) : { total: 0, new: 0, known: 0, mastered: 0 });
    const b = t => { const s = S({ type: t }); return { known: s.known || 0, learning: Math.max(0, (s.total || 0) - (s.new || 0) - (s.known || 0)) }; };
    const all = S();
    return { v: b('v'), p: b('p'), g: b('g'), kana: b('kana'), known: all.known || 0, mastered: all.mastered || 0 };
  }

  // 成就：依目的與程度排序；與目的無關的（五十音給非零基礎、旅程印章給非旅遊）不列
  function achievements(sk, C, kana, p) {
    const gs = p.goals && p.goals.length ? p.goals : ['travel'], zero = (p.lv || 'zero') === 'zero';
    const hi = ['n3', 'n2', 'n1'].includes(p.lv);
    const lv = App.level || 1, tot = C.v.known + C.p.known + C.g.known;
    // [圖示, 名稱, 達成, 適用（目的或 'all'／'zero'）, 權重：越小越前面]
    const A = [
      ['🔤', '平假名 46 個', kana >= KANA_N, 'zero', 0],
      ['🔥', '連續 3 天', sk.days >= 3, 'all', 1],
      ['💬', '學會 10 句', C.p.known >= 10, 'travel work', 2],
      ['📘', hi ? '學會 100 個單字' : '學會 30 個單字', C.v.known >= (hi ? 100 : 30), 'exam fun', 2],
      ['📗', '學會 10 個文法', C.g.known >= 10, 'exam work', 3],
      ['🙇', '學會 5 個文法（敬語）', C.g.known >= 5, 'work', 2.5],
      ['⛩️', '第一個旅程印章', stampN() >= 1, 'travel', 3],
      ['🔥', '連續 7 天', sk.days >= 7, 'all', 4],
      ['💬', '學會 30 句', C.p.known >= 30, 'travel work fun', 5],
      ['📚', hi ? '學會 500 個單字' : '學會 300 個單字', C.v.known >= (hi ? 500 : 300), 'exam fun work', 5],
      ['🗾', '旅程印章 10 個', stampN() >= 10, 'travel', 6],
      ['🎓', '掌握 100 個', C.mastered >= 100 || tot >= 300, 'all', 7],
      ['⭐', '升到 Lv.5', lv >= 5, 'all', 8],
      ['🏅', '連續 30 天', sk.days >= 30, 'all', 9]
    ];
    const fit = a => a[3] === 'all' || (a[3] === 'zero' ? zero : a[3].split(' ').some(g => gs.includes(g)));
    const seen = new Set();
    return A.filter(fit).filter(a => !seen.has(a[1]) && seen.add(a[1]))
      .map((a, i) => [a, i]).sort((x, y) => x[0][4] - y[0][4] || x[1] - y[1]).map(x => x[0]).slice(0, 9);
  }

  /* 學習日曆：Learn 記下的每日作答數（App.state.days）；3.47 以前只有連續天數，就照連續天數補標 */
  const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  function calHTML(sk) {
    const D = App.state.days || {}, now = new Date(), past = new Set();
    for (let i = sk.done ? 0 : 1; i < sk.days + (sk.done ? 0 : 1); i++) past.add(ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)));
    const on = d => (D[ymd(d)] || 0) > 0 || past.has(ymd(d)), mon = (now.getDay() + 6) % 7, goal = App.state.weekDays || 5;
    let wk = 0; for (let i = 0; i <= mon; i++) if (on(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i))) wk++;
    const first = new Date(now.getFullYear(), now.getMonth(), 1), last = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const cells = Array.from({ length: (first.getDay() + 6) % 7 }, () => null).concat(Array.from({ length: last }, (_, i) => new Date(now.getFullYear(), now.getMonth(), i + 1)));
    return `<h2 class="sh">這個月<label class="my-wk">這週 ${wk}／<span class="sr">每週練習天數</span><select id="my-wk" aria-label="每週練習天數">${[3, 4, 5, 6, 7].map(n => `<option value="${n}"${n === goal ? ' selected' : ''}>${n} 天</option>`).join('')}</select></label></h2>
      <div class="my-cal" role="img" aria-label="這個月練習 ${cells.filter(d => d && d <= now && on(d)).length} 天">${['一', '二', '三', '四', '五', '六', '日'].map(x => `<small>${x}</small>`).join('')}${cells.map(d => !d ? '<i class="f"></i>' : `<i class="${d > now ? 'f' : on(d) ? 'on' : ''}${ymd(d) === ymd(now) ? ' t' : ''}">${d.getDate()}</i>`).join('')}</div>`;
  }
  /* 弱項圖：算法在 Learn.axes（和日檢頁同一套）；考日檢的只看自己的級數，其他人不分級並多看五十音、句子 */
  function weakHTML(p) {
    const T = { kana: [0, 0], p: [0, 0] }, L = App.state.learn || {}, lv = p.lv && p.lv !== 'zero' ? p.lv.toUpperCase() : 'N5', exam = (p.goals || [])[0] === 'exam';
    for (const id in L) { const e = L[id], t = id.slice(0, id.indexOf(':')); if (!T[t] || !e || !e.reps) continue; const k = Learn.level(id); if (k === 'ok') T[t][0]++; if (k === 'ok' || k === 'no') T[t][1]++; }
    const A = (exam ? [] : [['kana', '五十音'], ['p', '句子']]).filter(([k]) => T[k][1] >= 5).map(([k, n]) => [n, Math.round(T[k][0] / T[k][1] * 100), `記住 ${T[k][0]}・還不會 ${T[k][1] - T[k][0]}`]);
    A.push(...Learn.axes(exam ? lv : '').filter(a => exam || a[1] != null));
    return `<h2 class="sh">${exam ? lv + ' ' : ''}哪一項比較弱</h2><div>${A.some(a => a[1] != null) ? `<div id="my-radar" data-ax="${esc(JSON.stringify(A))}"></div><button type="button" class="row" data-go="review">${App.ico('drill')}<span><b>練還不會的</b></span>${App.ico('go', 'wr-go')}</button>` : '<p class="muted">還沒有資料，考過 5 個以上才畫得出來。</p><button type="button" class="btn block" data-go="path">去學習</button>'}</div>`;
  }

  function render(el) {
    const p = App.profile(), sk = App.streakInfo(), lv = App.level || 1, xp = App.state.xp || 0, G = window.Game;
    const C = counts();
    const zero = (p.lv || 'zero') === 'zero';
    const kana = window.Learn && Learn.kanaLearned ? Learn.kanaLearned().length : 0;
    const today = new Date().toDateString();
    const trained = Object.values(App.state.learn || {}).filter(e => e && e.reps > 0 && e.last && new Date(e.last).toDateString() === today).length;
    const progress = window.Partner?.status().today || 0;
    const ach = achievements(sk, C, kana, p), got = ach.filter(a => a[2]).length;
    const daily = G && G.DAILY ? G.DAILY : [];
    const dd = G && G.daily ? G.daily() : { claimed: {} };
    const num = (n, lbl) => `<div><b>${n}</b><span>${esc(lbl)}</span></div>`;
    const row = (ic, t, v, at) => `<button type="button" class="row" ${at}>${App.ico(ic)}<span><b>${t}</b></span>${v ? `<em>${v}</em>` : ''}${App.ico('go', 'wr-go')}</button>`;
    const hist = ((App.state.chal || {}).hist || []), ex = Array.isArray(hist) && hist.length ? Math.round(hist[hist.length - 1].pt / 1.8) + '%' : '—';
    const lvs = Object.entries(LV_N).map(([l, n]) => { const k = Learn.stats({ lv: l, type: 'v' }).known, p = k ? Math.max(1, Math.min(100, Math.round(k / n * 100))) : 0; return `<div>${Learn.bar(l, '', { pct: p, label: `${l} 記住 ${k}／${n}` })}<b>${l}</b><small>${p}%</small></div>`; }).join('');
    const expanded = el.querySelector('.my-log')?.open;
    el.innerHTML = `<section class="my">
      <section class="easy-next">
        <h2>${trained ? '今天練習了 ' + trained + ' 個字詞' : progress ? '今天完成了 ' + progress + ' 項練習' : '今天還沒練習'}</h2>
        <button type="button" class="btn primary" data-go="${p.placed ? 'today' : 'home'}">${trained || progress ? '繼續學習' : '開始今天的練習'}</button>
      </section>
      ${window.Partner?.ribbon() || ''}
      <details class="easy-more my-log"${expanded ? ' open' : ''}><summary>學習紀錄和月曆</summary>
      <div class="my-n">${num(sk.days, '連續天數')}${zero ? num(C.kana.known, '記住的假名') : num(C.v.known.toLocaleString('en-US'), '記住的字')}${num(ex, '最近模擬考')}</div>
      <p class="my-note">記住句子 ${C.p.known} 句、文法 ${C.g.known} 個${zero ? `、單字 ${C.v.known} 個` : ''}</p>
      <h2 class="sh">各級單字</h2><div class="lvs">${lvs}</div>
      ${calHTML(sk)}
      ${weakHTML(p)}
      </details>
      <h2 class="sh">單字本<button type="button" data-a="wl">新增</button></h2><div class="rows">
        ${App.WLists.lists().map(l => row('list', esc(l.name), App.WLists.items(l.id).length + ' 個', `data-go="cards" data-deck="ul:${esc(l.id)}"`)).join('')}
        ${row('paste', '寫過備註的字', App.Notes.all().length + ' 個', 'data-go="cards" data-deck="notes"')}</div>

      <h2 class="sh">成就與設定</h2>
      <details class="st-group"><summary>${App.ico('trophy')}<b>成就</b><small>${got}／${ach.length}</small></summary>
        ${daily.length ? `<ul class="my-daily">${daily.map(m => { const v = Math.min(m.goal, G.prog(m.id)); return `<li class="${dd.claimed && dd.claimed[m.id] ? 'ok' : ''}">${esc(m.name)}<i><b style="width:${v / m.goal * 100}%"></b></i><small>${v}/${m.goal}</small></li>`; }).join('')}</ul>` : ''}
        <ul class="my-ach">${ach.map(([i, n, ok]) => `<li class="${ok ? 'ok' : ''}">${ok ? App.ico('ok') : '<i></i>'}<span>${esc(n)}</span>${ok ? '<small>達成</small>' : ''}</li>`).join('')}</ul>
        <p class="my-note">冒險 Lv.${lv}・${xp} XP</p>
      </details>
      <div class="rows">
        ${row('offline', '備份和還原', App.saveStatus === 'cloud' ? '已雲端存檔' : App.saveStatus === 'none' ? '無法存檔，請先匯出' : '存在這台裝置', 'data-a="bk"')}
        ${row('settings', '設定', '', 'data-go="settings"')}
      </div>
    </section>`;
    el.querySelectorAll('[data-go]').forEach(b => b.onclick = () => App.go(b.dataset.go, b.dataset.deck ? { deck: b.dataset.deck } : undefined));
    const rd = el.querySelector('#my-radar'); if (rd) App.loadScript('js/radar.js').then(() => { if (rd.isConnected) rd.innerHTML = Radar.html(JSON.parse(rd.dataset.ax)); }).catch(() => { });
    el.querySelector('#my-wk').onchange = e => { App.state.weekDays = +e.target.value; App.save(); render(el); };
    el.querySelectorAll('[data-a]').forEach(b => b.onclick = () => {
      if (b.dataset.a === 'wl') { let v = null; App.modal('<h2>新增單字本</h2><input class="rd-in my-wln" maxlength="30" aria-label="單字本名稱" placeholder="例：旅行要用" style="width:100%">', [{ label: '新增', cls: 'primary', onClick: () => { if (v && App.WLists.add(v.value)) render(el); } }, { label: '取消' }]); v = [...document.querySelectorAll('.my-wln')].pop(); if (v) v.focus(); return; }   // 按鈕會先關窗再執行，輸入框要先抓住
      if (b.dataset.a === 'bk') return App.backup();
    });
  }

  App.register('me', { title: '我的', icon: '👤', nav: true, navOrder: 5, render });
  // 學習進度變了（例如在別頁作答後返回）就重畫統計
  document.addEventListener('learnchange', () => { const m = document.getElementById('main'); if (m && m.className === 'route-me') { clearTimeout(render.t); render.t = setTimeout(() => { if (m.className === 'route-me') render(m); }, 300); } });
  window.Me = { counts, isKnown: id => !!(window.Learn && Learn.isLearned && Learn.isLearned(id)) };
})();
