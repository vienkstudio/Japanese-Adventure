/* =========================================================
   「今天」首頁 home、今日練習 today、設定頁 settings、首次開啟的程度選擇、延遲載入 Home.lazy
   首頁 5 區：程度＋切換、今日練習（不需先設目標；字詞目標可選）、繼續上次、8 個功能入口、設定＋新開始
   今日練習：Learn.prepare(目的) → 到期複習（≤15）→ 新學 5–8 個（卡片）→ 小測驗 → 結算（＋1 個應用）
   依賴：App、Learn、Tracker（core／learn）；Game（選用）；其他資料／模組都在今日練習開始時才載入
   ========================================================= */
(function () {
  'use strict';
  const esc = App.esc;
  const has = (o, k) => !!(o && typeof o[k] === 'function');
  const LV_ICON = { zero: '🌱', n5: '🔰', n4: '🙂', n3: '💬', n2: '💼', n1: '🎌' };

  /* =========================================================
     延遲載入：Home.lazy([[route, def], …], [js…], [css…])
     - 先登記路由外殼；第一次進入時依序載入 js、並行載入 css，載完重畫
     - 模組之後自己 App.register 同名路由時，render 仍會先確認該路由的 js／css 都已載入
       （例如 event 由 world-quest.js 註冊，但另外需要 TravelData）
     ========================================================= */
  const T = {}, jsDone = {}, cssOK = {}, cssP = {};
  const reg0 = App.register;
  const curIs = n => { const m = document.getElementById('main'); return !!m && m.className === 'route-' + n; };
  function loadCSS(h) {
    if (cssP[h]) return cssP[h];
    if (document.querySelector('link[rel="stylesheet"][href="' + h + '"]')) { cssOK[h] = 1; return (cssP[h] = Promise.resolve()); }
    return (cssP[h] = new Promise((res, rej) => {
      const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = h;
      l.onload = () => { cssOK[h] = 1; res(); };
      l.onerror = () => { delete cssP[h]; delete cssOK[h]; l.remove(); rej(new Error('樣式載入失敗：' + h)); };
      document.head.appendChild(l);
    }));
  }
  function needSrc(js, css) {
    const pj = (js || []).reduce((p, s) => p.then(() => jsDone[s] ? 0 : App.loadScript(s).then(() => { jsDone[s] = 1; })), Promise.resolve());
    return Promise.all([pj, Promise.all((css || []).map(loadCSS))]);
  }
  const ready = n => { const t = T[n]; return !t || (t.js.every(s => jsDone[s]) && t.css.every(h => cssOK[h])); };
  const need = n => T[n] ? needSrc(T[n].js, T[n].css) : Promise.resolve();
  // V3.39.1（UI/UX 審查 #13）：載入時顯示骨架畫面（不是空白「載入中…」）
  const LOADING = '<div class="skel" role="status" aria-busy="true"><span class="vh">載入中…</span><i class="sk-h"></i><i></i><i></i><i class="sk-b"></i><i class="sk-b"></i><i></i></div>';
  // 常用頁閒置時預先載入（學習、我的、複習、講義），點下去不必等
  const PRE = ['path', 'me', 'review', 'kana-guide'];
  const idle = f => (window.requestIdleCallback ? requestIdleCallback(f, { timeout: 4000 }) : setTimeout(f, 2500));
  setTimeout(() => PRE.forEach((n, i) => setTimeout(() => idle(() => { if (T[n] && !ready(n)) need(n).catch(() => { }); }), i * 1500)), 3000);
  function loadFailure(el, retry) {
    el.innerHTML = '<section class="center" role="alert"><p>載入失敗，請確認網路或已下載內容。</p><button type="button" class="btn" data-load-retry>重新載入</button> <button type="button" class="btn" data-load-offline>查看離線準備</button></section>';
    el.querySelector('[data-load-retry]').onclick = retry;
    el.querySelector('[data-load-offline]').onclick = () => App.go('offline');
  }
  function wrap(name, def) {
    const r = def.render;
    const w = Object.assign({}, def, {
      render(el, p) {
        if (r && ready(name)) { const out = r.call(w, el, p); if (AFTER[name]) try { AFTER[name](el, p || {}); } catch (e) { } return out; }
        if (!r && ready(name)) { el.innerHTML = '<p class="center" style="margin:48px 0">😵 這個頁面沒有載入成功</p>'; return; }
        el.innerHTML = LOADING;
        need(name).then(() => { if (curIs(name)) App.render(); })
          .catch(() => { if (curIs(name)) loadFailure(el, () => App.render()); });
      }
    });
    return w;
  }
  App.register = function (name, def) { return reg0(name, T[name] ? wrap(name, def) : def); };
  function lazy(defs, js, css) {
    defs.forEach(([name, def]) => { T[name] = { js: (js || []).slice(), css: (css || []).slice() }; App.register(name, Object.assign({}, def, { render: null })); });
  }
  const AFTER = {};   // 路由畫完後的掛鉤（v14 刪掉冒險地圖底部的經典練習入口）

  /* =========================================================
     今天：首頁
     ========================================================= */
  const GOALS = [['travel', '🧳', '去日本旅遊', '點餐、購物、問路、緊急求助'], ['exam', '📝', '考日檢', 'N5–N1 單字、文法、挑戰題'],
    ['work', '💼', '工作・商務', '敬語、Email、開會'], ['fun', '🎵', '歌曲・閱讀', '想唱就唱、想讀就讀（不排進今日練習）']];
  const GOAL_OF = Object.fromEntries(GOALS.map(g => [g[0], g]));
  const GOAL_SHORT = { travel: '旅遊', exam: '日檢', work: '商務', fun: '歌曲閱讀' };
  const KANA_N = 46;
  // 今日紀錄（App.state.today，home.js 擁有）：{date, goal, done, learned, reviewed, applied}
  function dayRec() {
    const S = App.state, t = App.today();
    if (!S.today || S.today.date !== t) S.today = { date: t, goal: null, done: 0, learned: 0, reviewed: 0, applied: 0 };
    return S.today;
  }
  // 已學平假名數：與手冊五十音同一個來源（Learn.kanaLearned）
  const kanaSeen = () => window.Learn && Learn.kanaLearned ? Learn.kanaLearned().length : (((App.state.kanaL || {}).h) || []).length;
  const kanaMode = p => p.lv === 'zero' && kanaSeen() < KANA_N;
  // 今日練習的目的：歌曲・文章是興趣，不排進今日練習（只選這個的人，今日練習用日檢單字）
  const lessonGoals = p => { const gs = ((p || App.profile()).goals || []).filter(g => g !== 'fun'); return gs.length ? gs : ['exam']; };
  function curGoal(p) {
    p = p || App.profile();
    const g = dayRec().goal, gs = lessonGoals(p);
    return gs.includes(g) ? g : gs[0];
  }
  /* ---- 學習目標：進度％＝字詞量 60％＋熟悉度 40％（都以目標字詞量為分母），配合截止日倒數 ----
     字詞量：範圍內「學過」的詞與句（Learn 的 v:／p:，不是 new）÷ 目標數
     熟悉度：範圍內每個學過的詞的熟悉度加總 ÷ 目標數；已掌握＝1，其他＝穩定度÷21 天（最多 1）
     每天新學＝剩下沒學的 ÷ 剩下天數（無條件進位，最多 30） */
  const W_WORDS = 0.6, W_FAM = 0.4, FAM_DAYS = 21, DAY = 864e5;
  const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  function goalInfo(p) {
    const t = (p || App.profile()).target; if (!t) return null;
    const L = App.state.learn || {};
    let studied = 0, fam = 0;
    for (const id in L) {
      if (!/^(v|p):/.test(id)) continue;
      const e = L[id]; if (!e || (e.s === 'new' && !e.reps)) continue;
      if (t.scope !== 'all' && !(e.m && e.m.lv === t.scope)) continue;
      studied++;
      fam += e.s === 'mastered' ? 1 : Math.min(1, (e.stab || 0) / FAM_DAYS);
    }
    const wordPct = Math.min(1, studied / t.words), famPct = Math.min(1, fam / t.words);
    const pct = Math.round((W_WORDS * wordPct + W_FAM * famPct) * 100);
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const end = new Date(t.until + 'T00:00:00');
    const days = Math.round((end - today) / DAY);   // 0＝今天截止
    const left = Math.max(0, t.words - studied);
    const raw = left ? Math.ceil(left / Math.max(1, days + 1)) : 0, daily = Math.min(30, raw);
    return { t, raw, pct, wordPct, famPct, studied, left, days, daily, over: days < 0, done: pct >= 100 };
  }
  const goalLine = g => g.done ? `🎉 字詞目標進度 100%` : g.over ? `⏰ 字詞目標進度 ${g.pct}%・已過截止日 ${-g.days} 天` : `🎯 字詞目標進度 ${g.pct}%・${g.days ? '剩 ' + g.days + ' 天' : '今天截止'}`;
  const scopeName = s => s === 'all' ? '全部' : s;
  // 每天新學幾個：有學習目標就依「剩下的詞÷剩下天數」；沒有目標才用設定或程度預設
  const freshN = lv => {
    const g = goalInfo(); if (g) return g.over ? Math.min(30, g.left) : g.daily; const p = App.profile(); if (p.fresh != null) return p.fresh; const b = ['n3', 'n2', 'n1'].includes(lv) ? 8 : lv === 'zero' ? 5 : 6; return p.mins <= 5 ? Math.min(b, 3) : p.mins >= 15 ? b + (p.mins >= 30 ? 6 : 3) : b; };
  // 應用只做一個小節：旅遊＝店內 1 個任務、日檢＝5 題、商務＝單元中 1 個小節、歌曲新聞＝唱一首歌、五十音＝下一個單元
  const APPLY_TXT = { travel: '進店完成 1 個任務', exam: '日檢 5 題', fun: '唱一首歌', work: '商務練一段', kana: '五十音下一行' };
  // 今日練習時間估計（秒）：複習卡 8、新學（卡＋小測驗）20、應用依目的；總長 ≤8 分鐘 → 複習數依剩下的時間決定上限
  const APPLY_SEC = { travel: 180, exam: 75, fun: 180, work: 240, kana: 300 };
  const budget = () => (App.profile().mins || 8) * 60;   // 今日練習長度＝使用者自訂的每天分鐘數
  function plan(goal, lv, dueAll, nFresh) {
    const n = nFresh != null ? nFresh : freshN(lv), ap = APPLY_SEC[goal] || 180, B = budget();
    const cap = Math.max(0, Math.min(Math.max(15, Math.round(B / 30)), Math.floor((B - n * 20 - ap) / 8)));
    const due = Math.min(cap, dueAll || 0);
    return { n, due, cap, min: Math.max(1, Math.ceil((due * 8 + n * 20 + ap) / 60)) };
  }
  const dueAllNow = () => window.Learn ? Learn.due(15).length : Tracker.dueCount();   // 與「我的」、導覽紅點同一個：Learn.due(15).length
  // 一天新學量：讓明天到期 ≤20（Learn.freshBudget）；當天第一課至少 2 個，「再上一課」可以是 0（只複習）
  function freshFor(g2, lv, dueAll) {
    const base = freshN(lv), pd = plan(g2, lv, dueAll, base).due;
    return window.Learn && Learn.freshBudget ? Learn.freshBudget(base, pd, dayRec().done || base === 0 ? 0 : Math.min(2, base)) : base;
  }
  const kanaPh = () => kanaSeen() >= 10 ? 2 : 1;   // 零基礎＋旅遊：五十音之外混入的旅遊必備句數
  /* ---- 商務：依程度排單元（「適合你」等級 → 更高 → 較低的當選修複習） ---- */
  const LVS = ['N5', 'N4', 'N3', 'N2', 'N1'];
  function bizOrder(lv) {
    const M = (window.BIZ && BIZ.META) || [];
    const L = Math.max(1, LVS.indexOf(lv && lv !== 'zero' ? String(lv).toUpperCase() : 'N5'));   // N5／零基礎 → 從 N4 單元
    const rank = m => { const i = LVS.indexOf(m.lv); return i === L ? 0 : i > L ? i - L : 10 + L - i; };
    return M.slice().sort((a, b) => rank(a) - rank(b) || M.indexOf(a) - M.indexOf(b));
  }
  const bizRun = id => ((App.state.bizRun || {})[id]) || null;
  const bizDone = id => { const P = bizRun(id); return ((P && P.done) || []).filter(Boolean).length; };
  const bizStars = id => (App.state.cleared || {})['biz:' + id] || 0;
  function bizPick(lv) {
    const o = bizOrder(lv);
    return o.find(m => !bizStars(m.id) && bizDone(m.id) > 0) || o.find(m => !bizStars(m.id)) || o.find(m => bizStars(m.id) < 3) || null;
  }
  // 應用完成判定：任何 App.reward（lastDoneAt）晚於按下「用出來」；商務另看小節數增加；五十音另看已學假名增加
  function applyDone(d) {
    if (d.applied || !d.applyAt) return !!d.applied;
    let ok = (App.state.lastDoneAt || 0) > d.applyAt;
    const sn = d.apSnap || {};
    if (!ok && sn.biz) ok = bizDone(sn.biz) > (sn.n || 0) || bizStars(sn.biz) > (sn.st || 0);
    if (!ok && sn.kana != null) ok = kanaSeen() >= sn.kana + 3;
    if (ok) { d.applied = 1; App.save(); }
    return ok;
  }

  // 首頁功能入口（各自獨立，每格一行說明）
  const TILES = [['🔤', '五十音', '平假名・片假名', 'path', { tab: 'kana' }], ['🧳', '旅遊場景', '店員對話・聽力', 'path', { tab: 'travel' }],
    ['📝', '日檢', 'N5–N1 單字與文法', 'path', { tab: 'exam' }], ['💼', '商務', '敬語・電話・開會', 'path', { tab: 'work' }],
    ['📚', '閱讀', '短文・新聞', 'read', {}], ['🎵', '歌曲', '跟唱・看懂歌詞', 'songs', {}],
    ['🔍', '查單字', '日文・假名・中文', 'lookup', {}], ['🔁', '複習', '', 'review', {}]];   // 複習＝到期佇列（字卡牌組在「我的」）
  // 功能格順序（紅隊 v2 P0-1）：依目的排（NAV.goalOrder：零基礎五十音第一、其他人最後）；查單字、複習固定最後一列
  const TILE_GOAL = ['kana', 'travel', 'exam', 'work', 'fun', 'song'];
  function tileOrder(p) {
    const ord = window.NAV && NAV.goalOrder ? NAV.goalOrder(p) : TILE_GOAL;
    return ord.map(g => TILE_GOAL.indexOf(g)).filter(i => i >= 0).concat([6, 7]);
  }
  // 「我現在想…」：用要做的事（不是功能名稱）帶路；到期複習 → 依目的 2～3 個 → 查字，取 4 個
  const WANT = {
    travel: [['🗣', '給店員看的句子', '點餐・問路・緊急', 'phrasebook'], ['🗾', '逛日本街道', '進店實際說說看', 'play']],
    exam: [['🏆', '日檢模擬題', '分科練習・30 題診斷', 'chal'], ['📘', '查文法・單字', 'N5–N1 辭典', 'dict']],
    work: [['💼', '練商務會話', '敬語・電話・開會', 'work']],
    song: [['🎶', '唱一首日文歌', '跟唱・看懂歌詞', 'songs']],
    fun: [['📄', '讀一篇短文', '每日短文・新聞', 'read']],
    kana: [['✏️', '五十音小考', '10 題，聽音選字', 'kana-test'], ['🔤', '看五十音表', '依行學', 'kana']]
  };
  function wants(p, dueAll) {
    const N = window.NAV, out = [], go = id => () => { const t = N && N.byId && N.byId(id); if (t) N.go(t); };
    if (dueAll) out.push({ ic: '🔁', t: '複習快忘的字', d: '每天 1～2 分鐘', badge: dueAll, hot: true, go: () => App.go('review') });
    let ord = (N && N.goalOrder ? N.goalOrder(p) : TILE_GOAL).filter(g => (p.goals || []).includes(g) || (g === 'song' && (p.goals || []).includes('fun')) || (g === 'kana' && p.lv === 'zero'));
    if (!ord.length) ord = ['travel'];
    const per = ord.length > 1 ? 1 : 2;
    ord.forEach(g => (WANT[g] || []).slice(0, per).forEach(([ic, t, d, id]) => out.push({ ic, t, d, go: go(id) })));
    if (out.length < 4) ord.forEach(g => (WANT[g] || []).slice(per).forEach(([ic, t, d, id]) => out.push({ ic, t, d, go: go(id) })));
    out.splice(3);
    out.push({ ic: '🔍', t: '查一個字或一句話', d: '日文・中文・羅馬字', go: () => App.go('lookup') });
    if (out.length < 4) out.splice(out.length - 1, 0, { ic: '🔁', t: '複習', d: '今天沒有到期，可以先練別的', go: () => App.go('review') });
    return out.slice(0, 4);
  }
  /* ---------- V3.39.1 情境模式（UI/UX 審查 #5 #6）：決定首頁區塊預設順序；使用者可排序／隱藏 ---------- */
  const MODES = [['song', '🎵', '想唱歌'], ['exam', '📝', '考日檢'], ['pre', '🧳', '旅遊前'], ['trip', '🗾', '旅遊中'], ['casual', '🎲', '隨意玩']];
  const MODE_GOALS = { song: ['fun'], exam: ['exam'], pre: ['travel'], trip: ['travel'], casual: ['travel', 'fun'] };
  const BLK_NAME = { rv: '今日待複習', quick: '急用（求助・手冊・查詞・離線）', scenes: '出發前場景進度', song: '繼續跟唱', roll: '來一題', three: '查・用／玩', today: '今天的練習', cont: '繼續上次', all: '全部課程' };
  // V3.39.2 使用者：「首頁太多沒必要的」——每個情境只留一個主區塊＋今天的練習；查詞、玩、全部課程交給底部分頁，複習與繼續上次移到工具頁
  // 預設精簡（每個情境只開主區塊＋今天的練習）；其他區塊預設關，使用者在「✏️ 自訂首頁」打開、排序（存 App.state.home.lay2，隨備份）
  const ALL_B = ['song', 'scenes', 'quick', 'roll', 'today', 'rv', 'cont', 'three', 'all'];
  // V3.40.0 使用者選樣稿 B：五類宮格常駐首頁，下面只放今天的練習；其他區塊在「自訂首頁」打開（不再分情境存，一份就好）
  const SHOW0 = { song: ['today'], exam: ['today'], pre: ['today'], trip: ['today'], casual: ['today'] };
  const LAY0 = Object.fromEntries(Object.keys(SHOW0).map(m => [m, SHOW0[m].concat(ALL_B.filter(x => !SHOW0[m].includes(x)))]));
  const HIDE0 = Object.fromEntries(Object.keys(SHOW0).map(m => [m, ALL_B.filter(x => !SHOW0[m].includes(x))]));
  let hmEdit = false;
  const hst = () => App.state.home || (App.state.home = {});
  function homeMode(p) {
    const h = hst(); if (h.mode && LAY0[h.mode]) return h.mode;
    const g = (p || App.profile()).goals || [];   // 舊存檔：依原本的目的推一個
    return g.includes('exam') ? 'exam' : g.includes('travel') ? 'pre' : g.every(x => x === 'fun' || x === 'song') ? 'song' : 'pre';
  }
  function homeLay(m) {
    const L = hst().lay3 || {}, base = LAY0[m];
    const order = (L.order || []).filter(id => base.includes(id)).concat(base.filter(id => !(L.order || []).includes(id)));
    return { order, hide: (L.hide || HIDE0[m]).filter(id => base.includes(id)) };
  }
  function saveLay(m, H) { const h = hst(); h.lay3 = { order: H.order.slice(), hide: H.hide.slice() }; App.save(); }
  function setMode(m, force) {
    if (!LAY0[m]) return; const h = hst(); h.mode = m;
    // V3.43.0 U02：情境只記在 home.mode；使用者已經有目的就不改（只有首次、或還沒有任何目的時才依情境帶入）
    if (App.profile().placed && (App.profile().goals || []).length && !force) { App.save(); return; }
    const keepWork = (App.profile().goals || []).includes('work');
    App.setProfile({ goals: MODE_GOALS[m].concat(keepWork ? ['work'] : []) });
    App.save();
  }
  function sceneProg() {
    const P = window.NAV && NAV.packs ? NAV.packs() : [];
    const st = id => App.stars ? App.stars('path:tr-' + id) : 0;
    return { total: P.length, done: P.filter(x => st(x[0])).length, next: P.find(x => !st(x[0])) || null };
  }
  function roll() {
    const P = window.NAV && NAV.packs ? NAV.packs() : [], r = Math.floor(Math.random() * 4);
    if (r === 0) return App.go('games');
    if (r === 1) return App.go('songs');
    if (r === 2 && P.length) return App.go('path-unit', { id: 'tr-' + P[Math.floor(Math.random() * P.length)][0] });
    const t = window.NAV && NAV.byId && NAV.byId('kana-test'); return t ? NAV.go(t) : App.go('games');
  }
  const GICO = { travel: 'travel', exam: 'exam', work: 'work', fun: 'read', song: 'song' };   // V3.44.1 今日練習主鈕與目的切換用 SVG 圖示
  let lvOpen = false;
  function render(el) {
    const p = App.profile();
    if (!p.placed) return onboard(el);
    const g = goalInfo(p), d = dayRec(), dueAll = dueAllNow();
    let goalHTML;
    // 今日練習不需先設目標，一律顯示（需求檢核 H6、V3.43.0 U02）：只選歌曲・閱讀時，零基礎排五十音、其他程度排日檢單字；字詞目標可選
    {
      const km = kanaMode(p), goal = curGoal(p), g2 = km ? 'kana' : goal;
      const pl = plan(g2, p.lv, dueAll, freshFor(g2, p.lv, dueAll)), n = pl.n, due = pl.due;
      const pg = !d.done && d.prog && d.prog.goal === g2 && d.prog.done > 0 ? d.prog : null;
      const sub = km ? `五十音 ${kanaSeen()}／${KANA_N}・今天學 ${n} 個字` : `${due ? `複習 ${due} 個・` : ''}新學 ${n} 個・${APPLY_TXT[goal]}`;
      applyDone(d);
      const big = pg ? `▶ 繼續今日練習（${pg.done}／${pg.tot}）` : !d.done ? '▶ 開始今日練習' : d.applied ? '▶ 再練一次' : '▶ 完成最後的實戰練習';
      const stp = (ok, now, ic, t) => `<li class="${ok ? 'ok' : now ? 'now' : ''}"><span aria-hidden="true">${ok ? '✓' : ic}</span>${esc(t)}</li>`;
      const learnOk = !!d.done, step1 = km ? `學 ${n} 個假名` : n ? `學 ${n} 個新字` : '新字（今天已學完）', step2 = km ? '小測驗' : due ? `複習 ${due} 個` : '小測驗';
      goalHTML = `<div class="hm-today">
        <p class="hm-cap">今天的練習<small>${pg ? `進行中 ${pg.done}／${pg.tot}` : learnOk && d.applied ? '今天完成了 🎉' : '約 ' + pl.min + ' 分鐘'}</small></p>
        <ol class="hm-steps">${stp(learnOk, !learnOk, '1', step1)}${stp(learnOk, false, '2', step2)}${stp(!!d.applied, learnOk && !d.applied, '3', km ? '五十音下一行' : APPLY_TXT[goal])}</ol>
        <button type="button" class="hm-main" id="hm-main" data-g2="${g2}"><span class="ic" aria-hidden="true">${km ? 'あ' : (App.ico && GICO[goal] ? App.ico(GICO[goal]) : (GOAL_OF[goal] || GOALS[0])[1])}</span><span><b>${esc(big.replace(/^▶ /, ''))}</b><small>${esc(pg ? '接著上次的題目繼續' : !d.done ? '照順序帶你做完，不用自己找' : d.applied ? '想多練可以再練一次' : (d.apLabel || '還差最後一步：用出來'))}</small></span><span class="go" aria-hidden="true">▶</span></button>
        ${!km && lessonGoals(p).length > 1 ? `<button type="button" class="hm-goal" id="hm-goal" aria-label="切換今天的目的">今天練：<b>${App.ico && GICO[goal] ? App.ico(GICO[goal]) : GOAL_OF[goal][1]} ${esc(GOAL_SHORT[goal])}</b><span aria-hidden="true">⇄ 換</span></button>` : ''}
        ${g ? `<button type="button" class="hm-goalbar" id="hm-goalbar" aria-label="字詞目標進度，點一下調整"><b>${esc(goalLine(g))}</b><small>${esc(scopeName(g.t.scope))} ${g.t.words} 個字詞・已學 ${g.studied}</small><i style="--p:${g.pct}%" aria-hidden="true"></i></button>` : ''}
      </div>`;
    }
    const M = homeMode(p), H = homeLay(M), songL = App.state.songLast, SC = sceneProg();
    const B = {
      rv: `<button type="button" class="hm-rv${dueAll ? ' hot' : ''}" id="hm-rv"><span aria-hidden="true">🔁</span><b>今日待複習 ${dueAll}</b><small>${dueAll ? '一點開始（約 ' + Math.max(1, Math.round(dueAll / 6)) + ' 分鐘）' : '今天沒有到期的字'}</small></button>`,
      quick: `<div class="hm-quick"><button type="button" data-q="sos" class="hm-qb sos"><span aria-hidden="true">🆘</span><b>緊急求助</b><small>110・119・求救句</small></button><button type="button" data-q="book" class="hm-qb"><span aria-hidden="true">📖</span><b>旅遊手冊</b><small>給店員看的句子</small></button><button type="button" data-q="find" class="hm-qb"><span aria-hidden="true">🔍</span><b>查詞句</b><small>日文・中文・羅馬字</small></button></div>${offBtn()}`,
      scenes: `<button type="button" class="hm-big" id="hm-scene"><span class="ic" aria-hidden="true">🧳</span><span><b>出發前：場景完成 ${SC.done}／${SC.total}</b><small>${SC.next ? '下一個：' + esc(SC.next[2]) + ' ›' : '全部完成 🎉 可以再挑戰 ★★★'}</small><i class="hm-prog" style="--p:${SC.total ? Math.round(SC.done / SC.total * 100) : 0}%"></i></span></button>`,
      song: `<button type="button" class="hm-big" id="hm-song"><span class="ic" aria-hidden="true">🎵</span><span><b>${songL && songL.id ? '繼續跟唱：' + esc(songL.title || '') : '唱一首日文歌'}</b><small>${songL && songL.id ? '從上次那首接著唱 ›' : '熱門歌一鍵匯入，看懂歌詞 ›'}</small></span></button>`,
      roll: `<button type="button" class="hm-big hot" id="hm-roll"><span class="ic" aria-hidden="true">🎲</span><span><b>來一題</b><small>隨機：小遊戲、一首歌、一個場景或五十音小考</small></span></button>`,
      three: `<h2 class="hm-h">你現在想…</h2><div class="hm-3"><button type="button" class="hm-3b" id="hm-use"><span class="ic" aria-hidden="true">🧰</span><b>查・用</b><small>查詞句、給店員看的句子、離線包</small></button><button type="button" class="hm-3b" id="hm-play"><span class="ic" aria-hidden="true">🎮</span><b>玩</b><small>點餐大冒險、收銀快打、聽寫快手</small></button></div>`,
      today: goalHTML || '',   // V3.44.1 拿掉「📚 練」小標（和「今天的練習」重複、又是 emoji）
      cont: contHTML(),
      all: `<button type="button" class="hm-all" id="hm-learn">看全部課程：五十音・旅遊・日檢・商務・閱讀・歌曲 ›</button>`
    };
    const TSUB = { song: songL && songL.id ? '繼續：' + (songL.title || '') : '熱門歌・看懂歌詞', exam: dueAll ? '待複習 ' + dueAll : 'N5–N1 單字文法', dict: '單字・文法・敬語', drill: '五十音・場景・聽力', pre: '場景 ' + SC.done + '／' + SC.total, trip: '給店員看的句子', casual: '小遊戲' };
    // V3.40.2（介面對照 P0②）：宮格與學習子分頁、底部分頁同名同圖示、同一個目的地，一個功能只有一個名字
    const TNAME = { song: [App.ico('song'), '歌曲'], exam: [App.ico('exam'), '日檢'], dict: [App.ico('dict'), '辭典'], drill: [App.ico('drill'), '練習'], pre: [App.ico('travel'), '旅遊'], trip: [App.ico('book'), '旅遊手冊'], casual: [App.ico('games'), '遊戲'] };   // V3.41.0 SVG 圖示
    const TGO = { song: () => App.go('songs'), exam: () => App.go('path', { tab: 'exam' }), dict: () => App.go('path', { tab: 'dict' }), drill: () => App.go('path', { tab: 'drill' }), pre: () => App.go('path', { tab: 'travel' }), trip: () => App.go('phrasebook'), casual: () => App.go('games') };
    const blk = id => B[id] ? `<div class="hm-blk" data-b="${id}">${B[id]}</div>` : '';
    el.innerHTML = `<section class="hm">
      <div class="hm-top"><h1 class="hm-hi">${greet()}</h1>
        <button type="button" class="hm-lv" id="hm-lv" aria-expanded="${lvOpen}" aria-label="目前程度，點一下切換">${LV_ICON[p.lv] || ''} ${esc(App.LV_NAMES[p.lv] || '')}<span aria-hidden="true">⇄ 換</span></button></div>
      ${hst().lvTip && !lvOpen ? '<p class="hm-tip"><span>先從五十音開始；已經會了？點右上換程度</span><button type="button" id="hm-tipx" aria-label="關閉說明">✕</button></p>' : ''}
      ${lvOpen ? `<div class="hm-lvs" role="group" aria-label="選程度"><p class="muted" style="grid-column:1/-1">程度決定提示與預設練習；不確定可以做幾題診斷。</p>${App.LV_IDS.map(id => `<button type="button" data-lv="${id}" class="${p.lv === id ? 'on' : ''}" aria-pressed="${p.lv === id}">${LV_ICON[id]} ${esc(App.LV_NAMES[id])}${LV_N[id] ? ' ' + LV_N[id] : ''}</button>`).join('')}<button type="button" id="hm-diag" style="grid-column:1/-1">🧪 做幾題幫我判斷</button></div>` : ''}
      <div class="hm-cats" role="group" aria-label="類組">${['song', 'exam', 'dict', 'drill', 'pre', 'trip', 'casual'].map(m => [m]).map(m => `<button type="button" data-hmt="${m[0]}" class="hm-cat${m[0] === 'casual' ? ' wide' : ''}"><span class="ic" aria-hidden="true">${TNAME[m[0]][0]}</span><b>${esc(TNAME[m[0]][1])}</b><small>${esc(TSUB[m[0]])}</small></button>`).join('')}</div>
      ${hmEdit ? `<div class="hm-edp" role="group" aria-label="自訂首頁"><p><b>✏️ 自訂首頁</b><small>勾選要顯示的區塊，↑↓ 排順序</small></p>${H.order.map((id, k) => `<div class="hm-edr"><label><input type="checkbox" data-hide="${id}"${H.hide.includes(id) ? '' : ' checked'}> ${esc(BLK_NAME[id])}</label><button type="button" data-mv="${id}:-1" aria-label="上移"${k ? '' : ' disabled'}>↑</button><button type="button" data-mv="${id}:1" aria-label="下移"${k < H.order.length - 1 ? '' : ' disabled'}>↓</button></div>`).join('')}<div class="hm-edb"><button type="button" class="btn ghost sm" id="hm-reset">恢復預設</button><button type="button" class="btn primary sm" id="hm-edit">完成</button></div></div>` : ''}
      ${H.order.filter(id => !H.hide.includes(id)).map(blk).join('')}
      ${hmEdit ? '' : '<button type="button" class="hm-cust" id="hm-edit">✏️ 自訂首頁</button>'}

    </section>`;
    // V3.39.1（UI/UX 審查 #5 #6）：情境模式切換、區塊排序／隱藏（存在 App.state.home，隨備份）
    el.querySelectorAll('[data-hmt]').forEach(b => b.onclick = () => { const m = b.dataset.hmt; if (LAY0[m] && hst().mode !== m) setMode(m); TGO[m](); });   // 點類組直接進去，同時記為目前情境（影響今日練習的目的）
    const on0 = (sel, f) => { const x = el.querySelector(sel); if (x) x.onclick = f; };
    on0('#hm-edit', () => { hmEdit = !hmEdit; render(el); });
    on0('#hm-reset', () => { delete hst().lay3; App.save(); render(el); });
    el.querySelectorAll('[data-mv]').forEach(b => b.onclick = () => { const [id, d] = b.dataset.mv.split(':'), o = H.order, k = o.indexOf(id), t = k + +d; if (t < 0 || t >= o.length) return; o.splice(k, 1); o.splice(t, 0, id); saveLay(M, H); render(el); });
    el.querySelectorAll('[data-hide]').forEach(b => b.onclick = () => { const id = b.dataset.hide, k = H.hide.indexOf(id); if (k < 0) H.hide.push(id); else H.hide.splice(k, 1); saveLay(M, H); render(el); });
    el.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { const q = b.dataset.q; if (q === 'sos') App.go('phrasebook', { cat: 'emer' }); else if (q === 'book') App.go('phrasebook'); else App.go('lookup', { focus: 1 }); });
    on0('#hm-scene', () => SC.next ? App.go('path-unit', { id: 'tr-' + SC.next[0] }) : App.go('path', { tab: 'travel' }));
    on0('#hm-song', () => songL && songL.id ? App.go('song', { id: songL.id }) : App.go('songs'));
    on0('#hm-roll', () => roll());
    on0('#hm-diag', () => { lvOpen = false; document.body.classList.add('ob-mode'); quiz(el, 0); });
    const q = s => el.querySelector(s), on = (s, f) => { const x = q(s); if (x) x.onclick = f; };
    on('#hm-tipx', () => { delete hst().lvTip; App.save(); render(el); });
    on('#hm-lv', () => { lvOpen = !lvOpen; delete hst().lvTip; App.save(); render(el); });
    el.querySelectorAll('[data-lv]').forEach(b => b.onclick = () => { lvOpen = false; App.setProfile({ lv: b.dataset.lv }); App.toast(`程度：${App.LV_NAMES[b.dataset.lv]}（進度保留）`, 'ok'); render(el); });
    on('#hm-set', () => App.go('settings', { focus: 'daily' }));
    on('#hm-goalbar', () => App.go('settings', { focus: 'daily' }));
    on('#hm-main', () => App.go('today', Object.assign({ goal: q('#hm-main').dataset.g2 }, d.done && d.applied ? { more: 1 } : {})));
    on('#hm-goal', () => { const lg = lessonGoals(p), i = lg.indexOf(curGoal(p)); d.goal = lg[(i + 1) % lg.length]; App.save(); render(el); });
    on('#hm-cont', () => { const c = window.NAV && NAV.cont(); if (c) App.go(c.name, c.params || {}); });
    el.querySelectorAll('[data-tile]').forEach(b => b.onclick = () => { const t = TILES[+b.dataset.tile]; App.go(t[3], Object.assign({}, t[4])); });
    on('#hm-st', () => App.go('settings'));
    on('#hm-rv', () => App.go('review'));   // V3.39.0 UI/UX 審查 #10–#12：複習只有這一個入口數字（Learn.due(15)，與我的、紅點同一個）
    on('#hm-use', () => App.go('lookup'));
    on('#hm-play', () => App.go('games'));
    on('#hm-due', () => App.go('review'));
    on('#hm-learn', () => App.go('path'));
    on('#hm-off', () => App.go('offline'));
    offAuto(el);
    on('#hm-new', () => { restart = true; document.body.classList.add('ob-mode'); onboard(el, true); });
  }
  // 📥 離線準備（js/offline.js）：狀態存在 localStorage 'jpq-offline'（{app:{v,n,at}, dict:{…}}），本版核對通過才算綠色
  const offSt = () => { try { return JSON.parse(localStorage.getItem('jpq-offline') || '{}') || {}; } catch (e) { return {}; } };
  function offBtn() {
    const s = offSt(), a = s.app, d = s.dict, V = App.VERSION;
    const ready = a && a.v === V, stale = (a && a.v !== V) || (d && d.v !== V);
    const sub = ready ? `✅ 已可離線使用${d && d.v === V ? '（含完整詞典）' : '・完整詞典未下載'}` : stale ? '🔄 版本更新了，點一下再核對' : '出國前先下載：旅遊必備包、完整詞典';
    return `<button type="button" class="hm-off${ready ? ' ok' : ''}" id="hm-off"><span class="ic" aria-hidden="true">📥</span><span><b>離線準備</b><small>${esc(sub)}</small></span><span aria-hidden="true">›</span></button>`;
  }
  let offChecked = false;
  function offAuto(el) {   // 版本更新後背景再核對一次（只讀快取），通過就更新首頁按鈕
    const s = offSt(); if (offChecked || !Object.keys(s).some(k => s[k] && s[k].v !== App.VERSION)) return;
    offChecked = true;
    App.loadScript && App.loadScript('js/offline.js').then(() => window.Offline && Offline.autoCheck()).then(() => { const b = el.querySelector('#hm-off'); if (b) b.outerHTML = offBtn(); const n = el.querySelector('#hm-off'); if (n) n.onclick = () => App.go('offline'); }).catch(() => { });
  }
  // 繼續上次（js/nav.js 記錄最後一個內容頁：單元、講義、歌曲、文章、小遊戲…；14 天內）
  function contHTML() {
    const c = window.NAV && NAV.cont && NAV.cont();
    if (!c || Date.now() - (c.t || 0) > 14 * 864e5) return '';
    return `<button type="button" class="hm-cont" id="hm-cont"><span class="ic" aria-hidden="true">⏯</span><span><b>繼續上次：${esc(c.title)}</b>${c.where && c.where !== c.title ? `<small>${esc(c.where)}</small>` : ''}</span><span aria-hidden="true">›</span></button>`;
  }
  // 意見 E3：隔 2 天以上回來，給一句歡迎與補救建議（不責備連勝歸零）
  function backHTML(dueAll) {
    const t = App.state.lastDoneAt || 0; if (!t) return '';
    const gap = Math.floor((Date.now() - t) / 864e5); if (gap < 2) return '';
    return `<p class="hm-back">👋 歡迎回來！隔了 ${gap} 天${dueAll ? `，有 ${dueAll} 個字需要喚醒——先做 3 分鐘複習就好` : '，從今天的練習接著來就好'}。</p>`;
  }
  function greet() {
    const h = new Date().getHours();
    return h < 5 ? 'こんばんは 🌙' : h < 11 ? 'おはよう ☀️' : h < 18 ? 'こんにちは 👋' : 'こんばんは 🌙';
  }

  /* =========================================================
     今日練習 today：params {goal:'travel'|'exam'|'fun'|'work'|'kana'}
     ========================================================= */
  const SC = ['data/scenes-1.js', 'data/scenes-2.js', 'data/scene-ext.js'];
  const BIZ_JS = ['js/biz.js'];   // biz.js 的 BIZ.load() 再載入 data/biz/*
  const SRC = { kana: ['kana-data.js'].concat(SC), travel: SC, exam: [], fun: ['data/reading/daily.js'].concat(SC), work: BIZ_JS };
  const isKanaStr = s => /^[぀-ヿー・\s、。，！？!?「」]+$/.test(s || '');
  const romaOf = it => {
    if (it && it.type === 'grammar' && /^[〜~]?[はへを]$/.test(it.jp || '')) return { は: 'wa', へ: 'e', を: 'o' }[it.jp.slice(-1)];   // 助詞句型
    if (it.romaji) return it.romaji;
    const k = it.kana || (isKanaStr(it.jp) ? it.jp : '');
    if (!k || !isKanaStr(k)) return '';
    try { return window.Phrase && Phrase.romaji ? Phrase.romaji(k, it.jp) : ''; } catch (e) { return ''; }
  };
  const fresh = id => { const e = Learn.get(id); return !e || (e.s === 'new' && !e.reps); };
  const hasKanji = s => /[一-鿿々〆ヶ]/.test(s || '');
  // 句子卡讀音：沒有 kana 又有漢字 → 用 JPText 斷詞補讀音（有未收錄漢字就不補，避免錯讀）
  function fillReading(list) {
    const need = list.filter(it => it.type !== 'kana' && it.type !== 'grammar' && !/^g:/.test(it.id || '') && (!it.kana || hasKanji(it.kana)) && hasKanji(it.jp));
    if (!need.length) return Promise.resolve();
    return needSrc(['js/jp-text.js']).then(() => window.JPText && JPText.ready()).then(() => {
      need.forEach(it => {
        try {
          const tk = JPText.tokenize(it.jp); let ok = true;
          const k = tk.map(t => { if (t.sym) return t.s; if (t.kana && !hasKanji(t.kana)) return t.kana; if (!hasKanji(t.s)) return t.s; ok = false; return t.s; }).join('');
          if (ok && k && k !== it.jp) { it.kana = k; if (!it.romaji) it.romaji = romaOf({ jp: it.jp, kana: k }); }
        } catch (e) { }
      });
    }).catch(() => { });
  }
  // 單字新學卡的例句：知識庫文法例句（已載入時）→ 情境句
  function exOf(it) {
    if (window.Path && Path.exOf) { const r = Path.exOf(it, it.lv); if (r !== null) { const e = Array.isArray(r) && r[0]; return e ? [e.jp, e.zh || ''] : null; } }
    if (it.ex || it.type !== 'vocab' || !it.jp || String(it.jp).length < 2) return it.ex || null;
    const w = String(it.jp), M = window.MIND;
    // 短的純假名詞（さす、いち、ごと、きる）用子字串比對會配到別的詞（さすがに、いちばん、できる），寧可不配例句
    if (/^[぀-ヿ]{1,3}$/.test(w)) return null;
    const g = M && Array.isArray(M.gram) ? M.gram.find(x => x.ex && x.ex[0] && x.ex[0].includes(w) && x.ex[0].length <= 40) : null;
    if (g) return [g.ex[0], g.ex[1] || ''];
    for (const s of (window.SCENES || [])) for (const ph of (s.phrases || [])) if (ph && ph.jp && ph.jp !== w && ph.jp.includes(w)) return [ph.jp, ph.zh || ''];
    return null;
  }
  // 商務新學：從「適合你」等級的單元開始（應用那個單元優先），N3–N2 不從 N4 基礎詞開始
  function fillWork(Q, n, lv, first) {
    const B = window.BIZ; if (!B || !Array.isArray(B.units)) return;
    const ord = bizOrder(lv).map(m => m.id); if (first) ord.unshift(first);
    const us = B.units.filter(u => ord.includes(u.id)).sort((x, y) => ord.indexOf(x.id) - ord.indexOf(y.id));
    for (const u of us) for (const [k, t] of [['vocab', 'vocab'], ['phrases', 'phrase']]) for (const w of (u[k] || [])) {
      if (Q.fresh.length >= n) return;
      const id = w && w.jp && Learn.idOf({ jp: w.jp }, t);
      if (!id || !fresh(id) || Q.fresh.some(x => x.id === id)) continue;
      Q.fresh.push({ id, type: t, jp: w.jp, kana: w.kana || '', zh: w.zh || '', hint: w.when || '', lv: u.lv || '', source: '💼 ' + (u.title || '商務') });
    }
  }
  // 歌曲新聞：先載入歌曲模組（Songs.HOT／importHot／DEMO），Learn.prepare('fun') 才能取公有領域歌曲的歌詞詞
  const SONG_JS = ['js/phrase.js', 'data/loan.js'].concat(SC, ['data/reading/daily.js', 'data/reading/biz.js', 'js/jp-text.js', 'js/link-import.js', 'js/reader.js', 'js/songs.js']);
  const ACT_JS = ['js/phrase.js', 'js/activity.js', 'js/activities/flashcard.js', 'js/activities/choice.js', 'js/activities/wordbank.js', 'js/activities/listen.js'];
  // 零基礎＋旅遊的「用出來」：剛學的旅遊句所在的旅遊單元；沒有就下一個五十音單元（直接進單元，不停在路線分頁）
  function kanaApply(Q) {
    const P = window.Path; if (!P || !has(P, 'unit')) return null;
    const ph = Q.fresh.filter(x => x.type === 'phrase');
    let tu = null;
    if (ph.length && has(P, 'units')) {
      try {
        for (const r of P.units('travel')) {
          const u = P.unit(r.id);
          if (u && (u.items || []).some(it => ph.some(x => x.id === it.id))) { tu = u; break; }
        }
      } catch (e) { tu = null; }
    }
    // 零基礎：平假名還沒學到 30 個前，「用出來」固定走下一個五十音單元（不送進整句的旅遊單元；評審 v15 P1-3）
    if (tu && kanaSeen() >= 30) return { route: 'path-unit', params: { id: tu.id }, label: '旅遊：' + tu.title + '（剛學的句子）' };
    let ku = null; try { ku = has(P, 'nextUnit') ? P.nextUnit('kana') : null; } catch (e) { ku = null; }
    return ku ? { route: 'path-unit', params: { id: ku.id }, label: '把剛學的字用一次：' + ku.title + '（聽音找字、看字選音，不是重學）', kana: 1 } : null;   // 意見 C3
  }
  // 零基礎＋旅遊：混入的旅遊句改用路線旅遊單元（便利商店起）的必備句，學了就能在那個單元用出來
  function kanaTravelPh(k) {
    const P = window.Path, out = [];
    if (!P || !has(P, 'units') || !has(P, 'unit')) return out;
    try {
      for (const r of P.units('travel')) {
        const u = P.unit(r.id);
        for (const it of ((u && u.items) || [])) {
          if (out.length >= k) return out;
          if (it.type !== 'phrase' || !it.kana || !it.zh || String(it.jp).replace(/[。！？、\s]/g, '').length > 6 || !fresh(it.id)) continue;   // 只挑短句（これください、トイレは…）
          out.push(Object.assign({}, it, { source: '🧳 旅遊必備句・' + u.title }));
        }
      }
    } catch (e) { }
    return out;
  }
  function prepLesson(goal) {
    const p = App.profile();
    const js = ['js/phrase.js'].concat(SRC[goal] || [], ['js/path.js'], goal === 'fun' ? SONG_JS : []);
    return needSrc(js).then(() => goal === 'work' && window.BIZ && has(BIZ, 'load') ? BIZ.load() : 0)
      .then(() => goal === 'kana' && window.Path && has(Path, 'load') ? Promise.all([Path.load('kana'), (p.goals || []).includes('travel') ? Path.load('travel') : 0]).catch(() => { }) : 0)
      .then(() => Learn.prepare(goal)).then(Q => {
      const dueAll = (Q.due || []).length, n = freshFor(goal, p.lv, Math.min(15, dueAll));
      Q = Object.assign({}, Q, { goal, fresh: (Q.fresh || []).slice(0, 12), due: (Q.due || []).slice(0, 15) });
      if (goal === 'travel') {
        // 旅遊：路線下一個場景包的「進店用出來」那一步（只做 1 個店內任務）
        let u = null;
        try { const pu = window.Path && has(Path, 'nextUnit') ? Path.nextUnit('travel') : null; u = pu && has(Path, 'unit') ? Path.unit(pu.id) : null; } catch (e) { u = null; }
        const sh = u && (u.steps || []).find(x => x.type === 'shop');
        const hiLv = ['n3', 'n2', 'n1'].includes(p.lv) ? p.lv.toUpperCase() : '';
        const HIS = [['konbini', '便利商店'], ['station', '車站'], ['hotel', '飯店'], ['drugstore', '藥妝店'], ['izakaya', '居酒屋'], ['airport', '機場']], hs = HIS[Math.floor(Date.now() / 864e5) % HIS.length];
        if (hiLv) Q.apply = { route: 'menu', params: { id: hs[0], m: 0, lv: hiLv }, label: '情境任務（' + hiLv + '）：' + hs[1] };   // N3 以上：情境任務依程度出敬語句型
        else Q.apply = sh ? { route: 'act', params: { steps: [sh], title: '進店實際說：' + u.title, reward: 'apply:' + u.id, back: { route: 'home', label: '回首頁' }, next: { route: 'today', params: { goal }, label: '回今日練習 ▶' } }, label: '進店完成 1 個任務：' + u.title }
          : { world: 1, route: 'play', params: {}, label: '到冒險店家完成 1 個任務' };
      }
      if (goal === 'work') {
        const m = bizPick(p.lv);
        const keep = Q.fresh; Q.fresh = [];
        fillWork(Q, n, p.lv, m && m.id);
        if (Q.fresh.length < n) keep.forEach(x => { if (Q.fresh.length < n && !Q.fresh.some(y => y.id === x.id)) Q.fresh.push(x); });
        Q.apply = m ? { route: 'biz-unit', params: { id: m.id }, label: `商務：${m.title}・練一段（約 4 分）`, biz: m.id } : { route: 'biz', params: {}, label: '商務閱讀 1 篇' };
      }
      if (goal === 'kana') {
        // 五十音 n 個（預算不足時減少）＋旅遊必備句 1–2 句
        const kn = Q.fresh.filter(x => x.type === 'kana'), ph0 = Q.fresh.filter(x => x.type !== 'kana');
        const tp = ph0.length ? kanaTravelPh(ph0.length) : [];
        const ph = (tp.length ? tp : ph0).slice(0, n && kanaSeen() >= 10 ? 2 : 0);   // 意見 C1：學滿 10 個假名後才混入短句，第一課只學假名
        Q.fresh = kn.slice(0, n >= 5 ? n : Math.max(0, n - ph.length)).concat(ph);
      } else Q.fresh = Q.fresh.slice(0, n);
      Q.due = Q.due.slice(0, plan(goal, p.lv, Q.due.length, Q.fresh.length).due);
      if (goal === 'kana') Q.apply = kanaApply(Q) || { route: 'path', params: { goal: 'kana' }, label: '五十音下一行', kana: 1 };
      if (goal === 'exam') {
        // 日檢：用今天新學的字與文法出 5 題
        // 評審 v18：不要 5 題都考 1 分鐘前剛看過的卡：今天新學最多 2 個＋以前學過的同級詞；不夠就從題庫隨機出
        const L = (p.lv && p.lv !== 'zero' ? p.lv : 'n5').toUpperCase(), fr = Q.fresh.filter(x => /^(v|g):/.test(x.id || '')).map(x => x.id);
        const LL = App.state.learn || {}, old = App.shuffle(Object.keys(LL).filter(id => /^v:/.test(id) && !fr.includes(id) && LL[id].reps && (!LL[id].m || !LL[id].m.lv || LL[id].m.lv === L))).slice(0, 3);
        const ids = old.length >= 2 ? fr.slice(0, 2).concat(old) : [];
        Q.apply = { route: 'act', params: { steps: [{ type: 'choice', params: Object.assign({ lv: L, kind: ['mean', 'ctx', 'form'], n: 5, quiz: true }, ids.length >= 3 ? { ids } : {}), title: L + ' 日檢 5 題' }], title: L + ' 日檢 5 題', lv: L, reward: 'apply:exam', back: { route: 'home', label: '回首頁' }, next: { route: 'today', params: { goal }, label: '回今日練習 ▶' } }, label: L + ' 日檢 5 題' };
      }
      Q.fresh.forEach(it => { const ex = exOf(it); if (ex && !it.ex) it.ex = ex; });
      return fillReading(Q.fresh.concat(Q.due)).then(() => Q);
    });
  }
  let RUN = null;   // 進行中的今日練習（離開再回來可接著上）：{key, goal, Q, phase:'run'|'end', res:[], t0}
  function lesson(el, params) {
    params = params || {};
    const p = App.profile(), goal = (params.goal && params.goal !== 'fun' ? params.goal : '') || (kanaMode(p) ? 'kana' : curGoal(p)), key = App.today() + '|' + goal;
    const d0 = dayRec(); applyDone(d0);
    if (!params.more && RUN && RUN.key === key) return RUN.phase === 'end' ? endView(el) : runLesson(el);
    const pend = !params.more && d0.done && !d0.applied;
    el.innerHTML = LOADING;
    Promise.all([prepLesson(goal), needSrc(ACT_JS)]).then(([Q]) => {
      if (!curIs('today')) return;
      // 重新整理／關掉再開：同一天同一目的沿用原本排好的清單（只剩還沒做完的），不重排一批新的
      let sv = null; try { sv = JSON.parse(localStorage.getItem('jpq-today-run') || 'null'); } catch (e) { sv = null; }
      // V3.38.5 精確續題：也記下排好的順序與每個項目做到哪（cnt／qg），重新整理後跳過做過的，接在下一題
      let cnt = {}, qg = {};
      if (!params.more && sv && sv.key === key && Array.isArray(sv.fresh)) {
        // V3.43.0 U01：學過的字重排時已不在 fresh 裡，要從存檔的項目內容還原，不能只和新清單取交集（否則小測驗漏考）
        const pool = new Map(Q.fresh.concat(Q.due).map(x => [x.id, x])), R0 = id => pool.get(id) || (sv.items || {})[id] || (window.Activity && Activity.resolve ? Activity.resolve(id) : null);
        Q.fresh = sv.fresh.map(R0).filter(Boolean); Q.due = (sv.due || []).map(R0).filter(Boolean);
        const ok = new Set(Q.fresh.concat(Q.due).map(x => x.id));   // 資料改版後不存在的 id 直接丟掉
        for (const id in (sv.cnt || {})) if (ok.has(id) && sv.cnt[id] > 0) cnt[id] = Math.min(2, +sv.cnt[id] || 0);
        for (const id in (sv.qg || {})) if (ok.has(id)) qg[id] = sv.qg[id];
      }
      else if (!pend) try { localStorage.setItem('jpq-today-run', JSON.stringify({ key, fresh: Q.fresh.map(x => x.id), due: Q.due.map(x => x.id), items: Object.fromEntries(Q.fresh.concat(Q.due).map(x => [x.id, x])), cnt: {}, qg: {} })); } catch (e) { }
      RUN = { key, goal, Q, phase: 'run', cnt, qg, t0: Date.now(), due: new Set(Q.due.map(x => x.id)), neu: new Set(Q.fresh.map(x => x.id)) };
      if (pend) { Object.assign(RUN, { phase: 'end', saved: 1, sum: { learned: d0.learned || 0, rev: d0.reviewed || 0 } }); return endView(el); }
      if (!Q.due.length && !Q.fresh.length) return finishLesson(el);
      runLesson(el);
    }).catch(e => { console.error(e); if (curIs('today')) loadFailure(el, () => lesson(el, params)); });
  }
  // 已做過的：每個項目在今日練習裡被記錄的次數（字卡在前、小測驗在後）→ 1 次＝字卡做過、新學 2 次＝小測驗也做過
  //   用 learnchange 事件計（中途切到別頁、沒按 ✕ 也記得進度）
  const doneSets = R => {
    const fc = new Set(), qz = new Set();
    for (const id in R.cnt) { if (R.cnt[id] >= 1) fc.add(id); if (R.neu.has(id) && R.cnt[id] >= 2) qz.add(id); }
    return { fc, qz };
  };
  document.addEventListener('learnchange', ev => {
    const R = RUN, id = ev.detail && ev.detail.id;
    if (!R || R.phase !== 'run' || !id || !(R.due.has(id) || R.neu.has(id))) return;
    R.cnt[id] = (R.cnt[id] || 0) + 1;
    if (R.neu.has(id) && R.cnt[id] >= 2 && ev.detail.e) R.qg[id] = ev.detail.e.g;
    dayRec().prog = progOf(R);
    try { const sv = JSON.parse(localStorage.getItem('jpq-today-run') || 'null'); if (sv && sv.key === R.key) { sv.cnt = R.cnt; sv.qg = R.qg; localStorage.setItem('jpq-today-run', JSON.stringify(sv)); } } catch (e) { }
    App.save();   // U10：進度立刻存檔，重新整理後首頁的 N／M 才不會少算
  });
  function progOf(R) {
    const Q = R.Q, { fc, qz } = doneSets(R);
    const rev = Q.due.filter(x => fc.has(x.id)).length, neu = Q.fresh.filter(x => fc.has(x.id)).length, qd = Q.fresh.filter(x => qz.has(x.id)).length;
    return { goal: R.goal, done: rev + neu + qd, tot: Q.due.length + Q.fresh.length * 2, rev, revN: Q.due.length, neu, neuN: Q.fresh.length };
  }
  // 今日練習＝活動框架：①字卡（到期複習先考、新的先教）→ ②小測驗（四選一、不重考），結算由今日練習自己畫
  function runLesson(el) {
    const R = RUN, Q = R.Q, { fc, qz } = doneSets(R);
    const cards = Q.due.concat(Q.fresh).filter(x => !fc.has(x.id)), quiz = Q.fresh.filter(x => !qz.has(x.id));
    const steps = [];
    if (cards.length) steps.push({ type: 'flashcard', items: cards, off: Q.due.length + Q.fresh.length - cards.length, title: Q.due.length && cards.some(x => Q.due.includes(x)) ? '① 複習＋新學' : '① 新學' });
    if (quiz.length) steps.push({ type: 'choice', items: quiz, off: Q.fresh.length - quiz.length, params: { mode: 'mix', retry: false }, title: '② 小測驗' });
    if (!steps.length) return finishLesson(el);
    const my = R.run = {};
    Activity.session(el, steps, { title: '今日練習', end: false, k0: cards.length ? 0 : 1, back: { route: 'home' } }).then(sm => {
      if (RUN !== R || R.run !== my) return;
      if (sm.quit) { dayRec().prog = progOf(R); App.save(); return; }
      R.sm = sm;
      finishLesson(el);
    }).catch(e => { console.error(e); if (curIs('today')) loadFailure(el, () => runLesson(el)); });
  }
  function finishLesson(el) {
    const R = RUN, Q = R.Q;
    if (!R.saved && !Q.due.length && !Q.fresh.length) { R.saved = 1; R.sum = { learned: 0, rev: 0 }; Q.apply = dayRec().done ? null : Q.apply; }   // 空的一課（明天到期已滿）不算一堂
    if (!R.saved) {
      R.saved = 1;
      try { localStorage.removeItem('jpq-today-run'); } catch (e) { }   // 這一課結算了，續題快照作廢
      const { fc } = doneSets(R);
      R.sum = { learned: Q.fresh.filter(x => (R.qg[x.id] || 0) >= 1).length, rev: Q.due.filter(x => fc.has(x.id)).length };
      const d = dayRec();
      delete d.prog;
      d.done = (d.done || 0) + 1; d.learned = (d.learned || 0) + R.sum.learned; d.reviewed = (d.reviewed || 0) + R.sum.rev;
      if (Q.apply && Q.apply.label) d.apLabel = Q.apply.label;
      R.xp = R.sm ? R.sm.xp || 0 : 0;   // XP 由活動框架給（不重複加）
      App.save();
    }
    R.phase = 'end';
    if (curIs('today')) endView(el);
  }
  function endView(el) {
    const R = RUN, Q = R.Q, sm = R.sum || { learned: 0, rev: 0 };
    const m = window.Learn && Learn.dueTomorrow ? Learn.dueTomorrow() : 0;   // 各結算頁共用 Learn.dueTomorrow
    const sk = App.streakInfo(), A = Q.apply || {}, dd = dayRec();
    applyDone(dd);
    const left = A.route && !dd.applied, empty = !Q.due.length && !Q.fresh.length;
    el.innerHTML = `<section class="td td-end">
      <p class="td-big" aria-hidden="true">${left ? '👍' : '🎉'}</p><h1>${empty ? '今天新學的量夠了' : left ? '新學與複習完成，接著實戰' : '今日練習完成！'}</h1>
      ${empty ? `<p class="td-left">明天要複習的已經有 ${m} 個（上限 ${(window.Learn && Learn.DUE_CAP) || 20}），明天再學新的</p>` : left ? `<p class="td-left">最後一步：${esc(A.label || '完成實戰練習')}</p>` : ''}
      <div class="td-sum">
        <div><b>${sm.learned}</b><small>新學答對</small></div>
        <div><b>${sm.rev}</b><small>複習</small></div>
        <div><b>${m}</b><small>明天到期</small></div>
        <div><b>🔥${sk.days}</b><small>連勝天數</small></div>
      </div>
      <p class="sum-why muted">新學答對＝今天第一次學、測驗答對的；複習＝之前學過、今天再練的；明天到期＝明天該複習、免得忘掉的數量（系統依你記得的程度排時間）。</p>
      ${R.xp ? `<p class="xpgain center">+${R.xp} XP</p>` : ''}
      <div class="td-endbtns">
      ${A.route ? `<button type="button" class="btn ${left ? 'primary' : ''} block" id="tdApply">▶ ${esc(A.label || '開始實戰練習')}${dd.applied ? ' ✓' : ''}</button>` : ''}
      ${dd.applied && !empty ? `<button type="button" class="btn primary block" id="tdMore">▶ 再上一課</button>` : ''}
      <button type="button" class="btn block" id="tdHome">回首頁</button>
      </div>
    </section>`;
    { const ts = el.querySelector('.td-sum'); if (ts && R.sm && window.Activity && Activity.celebrate) { const h = document.createElement('div'); ts.after(h); Activity.celebrate(h, R.sm, el.querySelector('.xpgain')); } }   // 星星、煙火、XP 往上跳
    const ap = el.querySelector('#tdApply');
    if (ap) ap.onclick = () => {
      const d = dayRec();
      if (!d.applied) { d.applyAt = Date.now(); d.apGoal = R.goal; d.apSnap = A.biz ? { biz: A.biz, n: bizDone(A.biz), st: bizStars(A.biz) } : A.kana ? { kana: kanaSeen() } : {}; }
      App.save();
      if (!A.world) return App.go(A.route, A.params || {});
      ap.disabled = true;
      need('play').then(() => { const nx = window.World && has(World, 'next') ? World.next() : null; App.go(nx && nx.route ? nx.route : 'play', nx && nx.route ? nx.params || {} : {}); }).catch(() => App.go('play'));
    };
    el.querySelector('#tdHome').onclick = () => App.go('home');
    const mo = el.querySelector('#tdMore'); if (mo) mo.onclick = () => { RUN = null; lesson(el, { goal: R.goal, more: 1 }); };
  }

  /* ---------- 首次開啟：先問目的，再用診斷判斷程度（V3.38.0 意A2） ---------- */
  // 每級 2 題（第 1 題假名）：該級兩題都對才往上一級；答錯停在上一級（會 N3 題、不會 N2 題 → 日常會話≈N3）
  const QUIZ = [
    { lv: 'kana', q: 'ね', sub: '這個假名怎麼念？', a: ['ne', 're', 'wa', 'nu'] },
    { lv: 'n5', q: 'すみません、水をください。', sub: '這句是什麼意思？', a: ['不好意思，請給我水', '不好意思，水在哪裡？', '這瓶水多少錢？', '謝謝，我不要水'] },
    { lv: 'n5', q: 'きのう、友だちと映画を見ました。', sub: '這句是什麼意思？', a: ['昨天和朋友看了電影', '明天要和朋友去看電影', '昨天一個人看了電影', '朋友昨天沒去看電影'] },
    { lv: 'n4', q: '雨が降ったら、タクシーで行きましょう。', sub: '這句是什麼意思？', a: ['如果下雨，就搭計程車去吧', '因為下雨，所以沒搭計程車', '雨停了，我們走路去吧', '下雨天計程車很貴'] },
    { lv: 'n4', q: '日本へ行ったことがありますか。', sub: '這句是什麼意思？', a: ['你去過日本嗎？', '你想去日本嗎？', '你什麼時候去日本？', '你現在在日本嗎？'] },
    { lv: 'n3', q: '忘れないように、手帳にメモしておきます。', sub: '這句是什麼意思？', a: ['為了不忘記，先記在手帳上', '忘了帶手帳，所以沒記下來', '我常常忘記看手帳', '手帳上的筆記不見了'] },
    { lv: 'n3', q: '彼は来るはずなのに、まだ来ていない。', sub: '這句是什麼意思？', a: ['他應該會來，卻還沒來', '他說不來，結果還是來了', '他可能不會來了，不用等', '他已經來過又走了'] },
    { lv: 'n2', q: '大雨にもかかわらず、会場には大勢の人が集まった。', sub: '這句是什麼意思？', a: ['儘管下大雨，會場還是來了很多人', '因為下大雨，會場沒什麼人', '大雨過後，大家才陸續到會場', '會場因大雨改到別的地方'] },
    { lv: 'n2', q: '努力したからこそ、合格できたのだ。', sub: '這句是什麼意思？', a: ['正因為努力了，才能考上', '雖然努力了，還是沒考上', '只要努力就一定能考上', '沒努力也考上了'] },
    { lv: 'n1', q: '当店は本日をもって閉店いたします。', sub: '這句是什麼意思？', a: ['本店於今天結束營業', '本店今天休息一天', '本店從今天開始營業', '本店今天提早打烊'] },
    { lv: 'n1', q: '雨が降ろうが槍が降ろうが、明日は必ず行く。', sub: '這句是什麼意思？', a: ['不管發生什麼事，明天一定去', '如果下雨，明天就不去了', '明天會下雨，記得帶傘', '天氣好的話明天才去'] }
  ];
  // 某級題目答錯 → 程度：假名錯＝完全沒學過；N5 題錯＝會五十音(≈N5)；N4 錯＝≈N5；N3 錯＝≈N4；N2 錯＝≈N3；N1 錯＝≈N2；全對＝≈N1
  const FAIL_AT = { kana: 'zero', n5: 'n5', n4: 'n5', n3: 'n4', n2: 'n3', n1: 'n2' };
  // 程度選項旁標 JLPT 對照
  const LV_N = { zero: '', n5: '準備 N5', n4: '準備 N4', n3: '準備 N3', n2: '準備 N2', n1: '' };   // 程度＝正在準備的級數
  const lvName = id => esc(App.LV_NAMES[id]) + (LV_N[id] ? `<em class="ob-n">${LV_N[id]}</em>` : '');
  let restart = false;   // 首頁「新開始」：重選程度＋目的，進度保留
  const quickHelp = () => '<div class="ob-help"><button type="button" class="btn" data-ob-help="emergency">🆘 緊急求助</button> <button type="button" class="btn" data-ob-help="lookup">🔎 立即查詞句</button></div>';
  function bindQuickHelp(el) {
    el.querySelectorAll('[data-ob-help]').forEach(b => b.onclick = () => App.go(b.dataset.obHelp === 'emergency' ? 'phrasebook' : 'lookup', b.dataset.obHelp === 'emergency' ? { cat: 'emer' } : {}));
  }
  // V3.38.0 意A2 使用者決定：首次（或「新開始」）先問目的 → 再用診斷判斷程度；也能說「完全沒學過」或自己選程度
  //   舊存檔：profile.placed 已是 true，不會再進這個流程（程度、目的都保留）
  function onboard(el, retake) {
    if (!App.profile().placed) document.body.classList.add('ob-mode');
    if (retake && !restart) return levelPick(el, true);   // 設定頁「重新選程度」：只改程度
    return modeAsk(el, !!retake);
  }
  // 自己選程度（6 級）
  function levelPick(el, retake) {
    if (!App.profile().placed) document.body.classList.add('ob-mode');
    el.innerHTML = `<section class="ob">
      ${quickHelp()}
      <h1>${retake ? '重新選程度' : '自己選程度'}</h1>
      <p class="lead">你的日文大概到哪裡？選一個最接近的（之後隨時能在「我的」→ 設定改，進度不會歸零）</p>
      <div class="ob-list">${App.LV_IDS.map(id => `<button type="button" class="ob-opt" data-lv="${id}"><span aria-hidden="true">${LV_ICON[id]}</span><span><b>${lvName(id)}</b><small>${esc(App.LV_DESC[id])}</small></span></button>`).join('')}</div>
      <button type="button" class="btn ob-skip" id="ob-quiz">🤔 不確定？做幾題幫你判斷（最多 ${QUIZ.length} 題）</button>
      ${retake && App.profile().placed ? '<button type="button" class="btn ghost block" id="ob-cancel">取消，回首頁</button>' : ''}
    </section>`;
    bindQuickHelp(el);
    el.querySelectorAll('[data-lv]').forEach(b => b.onclick = () => choose(b.dataset.lv, el));
    const cx = el.querySelector('#ob-cancel'); if (cx) cx.onclick = () => { restart = false; document.body.classList.remove('ob-mode'); render(el); };
    el.querySelector('#ob-quiz').onclick = () => quiz(el, 0);
  }
  // 目的選好之後：診斷判斷程度（預設），或「完全沒學過」、自己選
  function diagAsk(el) {
    document.body.classList.add('ob-mode');
    el.innerHTML = `<section class="ob">
      ${quickHelp()}
      <h1>接下來幫你判斷程度</h1>
      <p class="lead">做幾題（最多 ${QUIZ.length} 題，不會就選「不知道」），自動決定從哪裡開始。</p>
      <button type="button" class="btn primary block" id="ob-quiz">🧪 開始診斷</button>
      <button type="button" class="btn block" id="ob-zero">🌱 完全沒學過日文（從五十音開始）</button>
      <button type="button" class="btn ghost block" id="ob-self">我自己選程度</button>
    </section>`;
    bindQuickHelp(el);
    el.querySelector('#ob-quiz').onclick = () => quiz(el, 0);
    el.querySelector('#ob-zero').onclick = () => choose('zero', el);
    el.querySelector('#ob-self').onclick = () => levelPick(el, false);
  }
  let flowGoals = null;   // 本次流程剛選的目的（決定選完程度後去哪）
  function choose(lv, el) {
    const inFlow = !!flowGoals || !App.profile().placed || restart;
    App.setProfile({ lv });
    App.toast(`程度：${App.LV_NAMES[lv]}${lv === 'zero' ? '・先從五十音開始' : ''}`, 'ok');
    const sel = flowGoals || [], re = restart; flowGoals = null; restart = false;
    if (!inFlow || !el) return App.go('home');
    const reading = sel.length && sel.every(g => g === 'fun');
    App.go(reading && !re ? 'path' : 'home', reading && !re ? { goal: 'fun' } : {});
    if (!re && !reading) setTimeout(() => App.toast('👇 從「📚 練」的大按鈕開始第一課；急用時按上方「🆘」或「查・用」', 'ok'), 400);   // 意見 C4：先看到首頁（查／玩／練），不直接進課
  }
  // 首次開啟第一題：學日文的目的（可複選，存 profile.goals；決定首頁快查入口與推薦）
  const goalList = sel => GOALS.map(([id, ic, n, d]) => `<button type="button" class="ob-opt${sel.includes(id) ? ' on' : ''}" data-goal="${id}" aria-pressed="${sel.includes(id)}"><span aria-hidden="true">${ic}</span><span><b>${n}</b><small>${d}</small></span></button>`).join('');
  // V3.39.1（UI/UX 審查 #5）：首次只問一屏「現在的情況」，點一下直接進首頁；程度預設從五十音開始，首頁「程度」可改或做診斷
  const MODE_DESC = { song: '看懂歌詞、跟唱', exam: 'N5–N1 單字、文法、模擬題', pre: '出發前把旅遊場景練起來', trip: '人在日本：求助、問路、給店員看', casual: '沒目的，隨便玩一題' };
  function modeAsk(el, re) {
    document.body.classList.add('ob-mode');
    el.innerHTML = `<section class="ob">
      <h1>${re ? '現在的情況？' : 'ようこそ！歡迎 👋<br>現在的情況？'}</h1>
      <p class="lead">點一下就開始；之後點首頁的宮格就能去別的類別。</p>
      <div class="ob-list">${MODES.map(([id, ic, n]) => `<button type="button" class="ob-opt" data-m="${id}"><span aria-hidden="true">${ic}</span><span><b>${esc(n)}</b><small>${esc(MODE_DESC[id])}</small></span></button>`).join('')}</div>
      <button type="button" class="btn ghost block" id="ob-work">💼 工作・商務日文</button>
      ${re ? '<button type="button" class="btn ghost block" id="ob-cancel">取消，回首頁</button>' : ''}
    </section>`;
    const done = m => {
      setMode(m, true);
      if (m === 'work') { hst().mode = 'exam'; App.setProfile({ goals: ['work'] }); }
      const first = !App.profile().placed;
      if (first) { App.setProfile({ lv: 'zero' }); hst().lvTip = 1; } else App.setProfile({});
      restart = false; flowGoals = null; document.body.classList.remove('ob-mode'); App.save();
      if (m === 'trip') App.go('home'); else App.go('home');
      render(el);
    };
    el.querySelectorAll('[data-m]').forEach(b => b.onclick = () => done(b.dataset.m));
    el.querySelector('#ob-work').onclick = () => done('work');
    const cx = el.querySelector('#ob-cancel'); if (cx) cx.onclick = () => { restart = false; document.body.classList.remove('ob-mode'); render(el); };
  }
  function goalAsk(el, re) {
    document.body.classList.add('ob-mode');
    const sel = re ? (App.profile().goals || []).filter(g => GOALS.some(x => x[0] === g)) : [];   // 新開始：預先勾選上次的目的
    el.innerHTML = `<section class="ob">
      ${quickHelp()}
      <h1>${re ? '學日文是為了？' : 'ようこそ！歡迎 👋<br>學日文是為了？'}</h1>
      <p class="lead">可以選好幾個，首頁會依這個推薦（之後能在「我的」→ 設定改）；選完再幫你判斷程度</p>
      <div class="ob-list">${goalList(sel)}</div>
      <button type="button" class="btn primary block" id="ob-go"${sel.length ? '' : ' disabled'}>選好了，下一步</button><p class="ob-hint muted center"${sel.length ? ' hidden' : ''}>至少選一個</p>
      <button type="button" class="btn ghost block" id="ob-any">還不確定，先都看看</button>
      ${re ? '<button type="button" class="btn ghost block" id="ob-cancel">取消，回首頁</button>' : ''}
    </section>`;
    bindQuickHelp(el);
    const go = el.querySelector('#ob-go');
    el.querySelector('#ob-any').onclick = () => { const g = GOALS.map(x => x[0]); App.setProfile({ goals: g }); flowGoals = g; diagAsk(el); };   // 評審 v18：目的頁加「還不確定」
    el.querySelectorAll('[data-goal]').forEach(b => b.onclick = () => {
      const g = b.dataset.goal, i = sel.indexOf(g);
      if (i < 0) sel.push(g); else sel.splice(i, 1);
      b.classList.toggle('on', i < 0); b.setAttribute('aria-pressed', i < 0);
      go.disabled = !sel.length; el.querySelector('.ob-hint').hidden = !!sel.length;
    });
    const cx = el.querySelector('#ob-cancel'); if (cx) cx.onclick = () => { restart = false; document.body.classList.remove('ob-mode'); App.go('home'); render(el); };
    go.onclick = () => { App.setProfile({ goals: sel.slice() }); flowGoals = sel.slice(); diagAsk(el); };
  }
  function quiz(el, i) {
    if (i >= QUIZ.length) return result(el, 'n1');
    const Q = QUIZ[i], opts = App.shuffle(Q.a);
    el.innerHTML = `<section class="ob">
      <p class="lead">定位小測驗 ${i + 1}／${QUIZ.length}・不會就選「不知道」，沒關係</p>
      ${quickHelp()}
      <div class="bar"><div style="width:${i / QUIZ.length * 100}%"></div></div>
      <p class="ob-q"><span class="jp" lang="ja">${esc(Q.q)}</span><small>${esc(Q.sub)}</small></p>
      <div class="ob-list">${opts.map(a => `<button type="button" class="ob-opt" data-a="${esc(a)}"><span><b>${esc(a)}</b></span></button>`).join('')}
        <button type="button" class="ob-opt" data-a=""><span><b>不知道</b></span></button></div>
    </section>`;
    bindQuickHelp(el);
    el.querySelectorAll('[data-a]').forEach(b => b.onclick = () => b.dataset.a === Q.a[0] ? quiz(el, i + 1) : result(el, FAIL_AT[Q.lv]));
  }
  function result(el, lv) {
    el.innerHTML = `<section class="ob center">
      <p class="ob-q">${LV_ICON[lv]}<small>建議起點</small></p>
      <h1>${lvName(lv)}</h1>
      <p class="lead">${esc(App.LV_DESC[lv])}</p>
      <p class="muted">只有幾題，是「從哪裡開始比較順」的建議，不是正式程度判定；覺得太難或太簡單，首頁隨時可以切換。</p>
      <button type="button" class="btn primary block" id="ob-ok">就這個，開始！</button>
      <button type="button" class="btn ghost block" id="ob-back">我自己選</button>
    </section>`;
    el.querySelector('#ob-ok').onclick = () => choose(lv, el);
    el.querySelector('#ob-back').onclick = () => levelPick(el, App.profile().placed);
  }

  /* ---------- 設定頁 ---------- */
  const PAL_NAMES = { coral: '珊瑚', sakura: '櫻花', matcha: '抹茶', ocean: '海洋', lavender: '薰衣草', mono: '墨黑' };
  let clearArmed = false;
  /* 語音包（資料與播放在 core.js：App.voicePacks／setVoice／ttsVoice） */
  const VOICE_DEMO = 'こんにちは。いらっしゃいませ、ご注文はお決まりですか？';
  function voiceBox() {
    if (!App.voicePacks) return '';
    const c = App.state.voice || {}, list = App.jaVoices ? App.jaVoices() : [];
    const rng = (id, lbl, v) => `<label class="st-rng"><span>${lbl}<b id="${id}-v">×${(+v).toFixed(2)}</b></span><input type="range" id="${id}" min="0.5" max="1.5" step="0.05" value="${v}"></label>`;
    return `<div class="st-box st-voice" id="st-voice"><h2>🔊 語音</h2>${App.voiceHTML()}
        <p class="st-lbl">語音包</p>
        <div class="ob-list">${App.voicePacks().map(k => `<button type="button" class="ob-opt${k.on ? ' on' : ''}" data-vpack="${k.id}" aria-pressed="${k.on}"><span aria-hidden="true">${k.icon}</span><span><b>${esc(k.name)}${k.missing ? `<em class="st-sim">${k.gender === 'm' ? '尚未安裝・點我看怎麼裝' : '沒有女聲'}</em>` : ''}</b><small>${esc(k.desc)}</small></span></button>`).join('')}</div>
        ${App.hasGender && list.length && !App.hasGender('m') ? `<p class="st-note">這台裝置還沒有日文男聲（不會用女聲假裝）。<button type="button" class="btn sm" id="st-mguide">看怎麼安裝男聲</button></p>` : ''}
        <div id="st-clip"></div>
        <p class="st-lbl">指定系統語音</p>
        <select class="st-sel" id="st-vuri"><option value="">自動（依語音包挑選）</option>${list.map(v => { const g = App.vGender ? App.vGender(v) : ''; return `<option value="${esc(v.voiceURI)}"${v.voiceURI === c.voiceURI ? ' selected' : ''}>${g === 'm' ? '👨 ' : g === 'f' ? '👩 ' : ''}${esc(v.name)}${/x-ja[a-z]|smt/i.test(v.voiceURI) && !v.voiceURI.includes(v.name) ? '（' + esc(v.voiceURI.replace(/^.*?(x-[a-z]+|smt\w+).*$/i, '$1')) + '）' : ''}</option>`; }).join('')}</select>
        ${list.some(v => v.voiceURI === c.voiceURI) || !c.voiceURI ? '' : '<p class="st-note">指定的語音在這台裝置找不到，改用自動。</p>'}
        <p class="st-lbl">微調</p>${rng('st-vrate', '速度', c.rate || 1)}${rng('st-vpitch', '音調', c.pitch || 1)}
        <div class="st-vbtns"><button type="button" class="btn primary" id="st-vtry">▶️ 試聽</button><button type="button" class="btn" id="st-vreset">↺ 微調歸零</button></div>
      </div>`;
  }
  // 預錄自然男聲：選一位、或「隨機（排除不要的）」、或關閉；每位可試聽
  const CLIP_DEMO = 'いらっしゃいませ。ご注文はお決まりですか？';
  function clipBox(el) {
    const box = el.querySelector('#st-clip'); if (!box || !App.clipList) return;
    App.clipList().then(V => {
      if (!box.isConnected) return;
      if (!V.length) { box.innerHTML = ''; return; }
      const c = App.clipCfg(), no = new Set(c.clipNo);
      box.innerHTML = `<p class="st-lbl">🎙 預錄自然男聲（店員男聲、標準男聲用）</p>
        <div class="st-seg" role="group">${[['random', '🎲 隨機'], ['off', '關閉']].map(([v, n]) => `<button type="button" data-clip="${v}" class="${c.clip === v ? 'on' : ''}" aria-pressed="${c.clip === v}">${n}</button>`).join('')}</div>
        <p class="st-note">${c.clip === 'random' ? '每家店隨機一位；不想聽到的按「不要」排除。' : c.clip === 'off' ? '已關閉：男聲改用裝置語音。' : '固定用選的這位。'}</p>
        <div class="st-clips">${V.map(v => `<div class="st-clip${c.clip === v.id ? ' on' : ''}${c.clip === 'random' && no.has(v.id) ? ' no' : ''}"><button type="button" class="st-cl-pick" data-clip="${v.id}" aria-pressed="${c.clip === v.id}"><b>${esc(v.name)}</b><small>${esc(v.desc || '')}${v.credit ? `<span class="muted">${esc(v.credit)}</span>` : ''}</small></button>
          <button type="button" class="btn sm" data-cliptry="${v.id}" aria-label="試聽 ${esc(v.name)}">▶️</button>${c.clip === 'random' ? `<button type="button" class="btn sm${no.has(v.id) ? ' on' : ''}" data-clipno="${v.id}" aria-pressed="${no.has(v.id)}">${no.has(v.id) ? '已排除' : '不要'}</button>` : ''}</div>`).join('')}</div>`;
      box.querySelectorAll('[data-clip]').forEach(b => b.onclick = () => {
        const v = b.dataset.clip; App.setClip({ clip: v });
        if (v !== 'off') {
          const pk = App.voicePacks().find(x => x.on);
          if (pk && pk.gender !== 'm') { App.setVoice({ pack: 'std_m' }); App.toast('👨 已改用「標準男聲」語音包，預錄男聲才會出聲', 'ok'); }   // V3.36.0：選了預錄男聲卻還是女聲包＝切換沒反應
          App.playClip(CLIP_DEMO, 0.85, v === 'random' ? '' : v);
        }
        settings(el);
      });
      box.querySelectorAll('[data-cliptry]').forEach(b => b.onclick = () => App.playClip(CLIP_DEMO, 0.85, b.dataset.cliptry));
      box.querySelectorAll('[data-clipno]').forEach(b => b.onclick = () => { const s2 = new Set(App.clipCfg().clipNo), id = b.dataset.clipno; s2.has(id) ? s2.delete(id) : s2.add(id); if (s2.size >= V.length) { App.toast('至少要留一位'); return; } App.setClip({ clipNo: [...s2] }); clipBox(el); });
    });
  }
  function bindVoice(el) {
    if (!App.voicePacks) return;
    clipBox(el);
    const q = s => el.querySelector(s), again = () => settings(el);
    // V3.36.0：有預錄男聲時，裝置沒有男聲也能切到男聲語音包（試聽用預錄句；沒錄到的句子才用裝置語音，並說明）
    el.querySelectorAll('[data-vpack]').forEach(b => b.onclick = () => {
      const k = App.voicePacks().find(x => x.id === b.dataset.vpack); if (!k) return;
      const clips = !!(App.clipReady && App.clipReady() && App.clipCfg().clip !== 'off');
      if (k.missing && k.gender === 'm' && !clips && App.maleGuide) return App.maleGuide(ok => { if (ok) { App.setVoice({ pack: 'std_m' }); App.speak(VOICE_DEMO); } again(); });
      App.setVoice({ pack: k.id }); App.speak(k.gender === 'm' ? CLIP_DEMO : VOICE_DEMO);
      if (k.missing && k.gender === 'm') App.toast('🎙 有預錄的句子用自然男聲；這台裝置沒有日文男聲，沒錄到的句子會用裝置語音', 'ok');
      again();
    });
    const mg = q('#st-mguide'); if (mg) mg.onclick = () => App.maleGuide(() => again());
    q('#st-vuri').onchange = e => { App.setVoice({ voiceURI: e.target.value }); App.speak(VOICE_DEMO); };
    [['#st-vrate', 'rate'], ['#st-vpitch', 'pitch']].forEach(([s, k]) => {
      const r = q(s);
      r.oninput = () => { q(s + '-v').textContent = '×' + (+r.value).toFixed(2); };
      r.onchange = () => App.setVoice({ [k]: +r.value });
    });
    q('#st-vtry').onclick = () => App.speak(VOICE_DEMO);
    q('#st-vreset').onclick = () => { App.setVoice({ rate: 1, pitch: 1 }); again(); };
    // 語音清單晚載入時（Chrome 常見）補畫一次
    if (!(App.jaVoices && App.jaVoices().length)) document.addEventListener('voiceschange', () => { if (el.isConnected && el.querySelector('.st-voice')) again(); }, { once: true });
  }
  // 學習目標設定：字詞量、範圍、截止日；每次練習長度沿用 mins
  function targetBox(p) {
    const t = p.target || { words: 300, scope: p.lv && p.lv !== 'zero' ? p.lv.toUpperCase() : 'N5', until: ymd(new Date(Date.now() + 60 * DAY)) }, g = goalInfo(p);
    const seg = (name, cur, list) => `<div class="st-seg" role="group">${list.map(([v, n]) => `<button type="button" data-${name}="${v}" class="${(p.target || name === 'mins') && String(cur) === String(v) ? 'on' : ''}" aria-pressed="${!!(p.target || name === 'mins') && String(cur) === String(v)}">${n}${!p.target && name !== 'mins' && String(cur) === String(v) ? '<small>建議</small>' : ''}</button>`).join('')}</div>`;   // U27：沒設定目標時不預亮，只標「建議」
    return `<div class="st-box" id="st-daily"><h2>🎯 字詞目標（可選）</h2>
      <p class="st-note">可不設，今日練習照常排；設了就依剩下天數排每天新學量。</p>
      <details class="st-note"><summary>進度怎麼算？</summary>學過幾個占 ${W_WORDS * 100}%、記得多牢占 ${W_FAM * 100}%（複習答對越多次越高）；歌曲、文章不算。範圍只決定計哪些字詞，不改你的程度或日檢練習等級。</details>
      ${g ? `<p class="st-goalnow"><b>${esc(goalLine(g))}</b>　已學 ${g.studied}／${g.t.words}・記得多牢 ${Math.round(g.famPct * 100)}%${g.left ? '・今天新學 ' + freshFor(kanaMode(p) ? 'kana' : curGoal(p), p.lv, dueAllNow()) + ' 個' : ''}</p>` : '<p class="st-goalnow">還沒設定目標</p>'}
      ${g && !g.done ? planWarn(g.raw, p.mins) : ''}
      <p class="st-lbl">要學幾個字詞</p>${seg('tw', t.words, [[100, '100'], [300, '300'], [500, '500'], [1000, '1000'], [2000, '2000']])}
      <label class="st-lbl">或自己填<input type="number" id="st-tw" min="10" max="20000" step="10" value="${t.words}" inputmode="numeric"></label>
      <p class="st-lbl">範圍 <small class="muted">只決定目標計哪些字詞；不改首頁程度，也不改日檢頁的練習等級</small></p>${seg('ts', t.scope, [['all', '全部'], ['N5', 'N5'], ['N4', 'N4'], ['N3', 'N3'], ['N2', 'N2'], ['N1', 'N1']])}
      <label class="st-lbl">截止日<input type="date" id="st-tu" value="${esc(t.until)}" min="${ymd(new Date())}"></label>
      <p class="st-lbl">每次練習長度</p>${seg('mins', p.mins, [[5, '5 分'], [8, '8 分'], [15, '15 分'], [30, '30 分']])}
      <div class="st-row2"><button type="button" class="btn primary" id="st-tsave">${p.target ? '更新目標' : '設定目標'}</button>${p.target ? '<button type="button" class="btn ghost" id="st-tclear">取消目標</button>' : ''}</div>
    </div>`;
  }
  // 計畫過量警告：每天新學一個約 20 秒（卡＋小測驗），超過每次練習長度的 7 成，或每天要超過 30 個（上限）就提醒
  const planHeavy = (raw, mins) => raw > 30 || raw * 20 > (mins || 8) * 60 * 0.7;
  const planWarn = (raw, mins) => planHeavy(raw, mins) ? `<p class="st-warn" role="note">⚠️ 照這個計畫每天要新學約 ${raw} 個（光新學就約 ${Math.ceil(raw * 20 / 60)} 分鐘${raw > 30 ? '；每天最多排 30 個，會來不及' : ''}），超過每次練習 ${mins || 8} 分鐘。建議延後截止日、減少字詞量，或拉長每次練習。</p>` : '';
  function bindTarget(el) {
    const box = el.querySelector('#st-daily'); if (!box) return;
    const tw = box.querySelector('#st-tw'), tu = box.querySelector('#st-tu');
    let scope = (box.querySelector('[data-ts].on') || {}).dataset ? box.querySelector('[data-ts].on').dataset.ts : (lv => lv && lv !== 'zero' ? lv.toUpperCase() : 'N5')(App.profile().lv);
    box.querySelectorAll('[data-tw]').forEach(b => b.onclick = () => { tw.value = b.dataset.tw; box.querySelectorAll('[data-tw]').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); });
    box.querySelectorAll('[data-ts]').forEach(b => b.onclick = () => { scope = b.dataset.ts; box.querySelectorAll('[data-ts]').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); });
    box.querySelector('#st-tsave').onclick = () => {
      const words = Math.round(+tw.value || 0), until = tu.value;
      if (!(words >= 10 && words <= 20000)) return App.toast('字詞量請填 10～20000');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(until) || until < ymd(new Date())) return App.toast('截止日請選今天或之後');
      const old = App.profile().target;
      App.setProfile({ target: { words, scope, until, since: old && old.since ? old.since : ymd(new Date()) } });
      const gi = goalInfo(); App.toast(gi && planHeavy(gi.raw, App.profile().mins) ? `⚠️ 已設定，但每天要新學約 ${gi.raw} 個，可能做不完` : '🎯 已設定字詞目標', gi && planHeavy(gi.raw, App.profile().mins) ? '' : 'ok'); settings(el, { focus: 'daily' });
    };
    const c = box.querySelector('#st-tclear');
    if (c) c.onclick = () => { App.setProfile({ target: null }); App.toast('已取消字詞目標，今日練習照常（每天新學量改依程度）'); settings(el, { focus: 'daily' }); };
  }
  function settings(el, params) {
    const u = App.state.ui, p = App.profile(), G = window.Game;
    const seg = (name, cur, list) => `<div class="st-seg" role="group">${list.map(([v, n]) => `<button type="button" data-${name}="${v}" class="${cur === v ? 'on' : ''}" aria-pressed="${cur === v}">${n}</button>`).join('')}</div>`;
    el.innerHTML = `<section class="st">
      <h1>⚙️ 設定</h1>
      <nav class="st-jump" aria-label="跳到">${[['st-daily', '🎯 目標'], ['st-lv', '📶 程度'], ['st-goal', '🧭 目的'], ['st-look', '🎨 外觀'], ['st-voice', '🔊 語音']].map(([id, n]) => `<button type="button" data-jump="${id}"><span aria-hidden="true">${n.split(' ')[0]}</span>${n.split(' ')[1]}</button>`).join('')}</nav>
      ${targetBox(p)}
      <div class="st-box st-lv" id="st-lv"><h2>📶 我的程度</h2>
        <div class="ob-list">${App.LV_IDS.map(id => `<button type="button" class="ob-opt${p.lv === id ? ' on' : ''}" data-lv="${id}" aria-pressed="${p.lv === id}"><span aria-hidden="true">${LV_ICON[id]}</span><span><b>${lvName(id)}</b><small>${esc(App.LV_DESC[id])}</small></span></button>`).join('')}</div>
        <p class="st-lbl">提示（讀音、中文、答案提示）</p>${seg('assist', p.assist, [['full', '全部顯示'], ['some', '只給讀音'], ['none', '不要提示']])}
        <p class="st-lbl">介面文字（日文／中文比例）</p>${seg('jz', (App.state.ui || {}).jz || 'zh', [['zh', '只有中文（預設）'], ['mix', '中文＋小字日文'], ['ja', '日文為主']])}
        <p class="st-note">自動：零基礎～N4 用中文；N3 中文旁附日文；N2、N1 以日文為主、附小字中文。程度切換時，提示（讀音／中文）也會跟著換預設。</p>
        <p class="st-note">改程度只會換內容與提示，進度、星星、XP 都保留。</p>
        <button type="button" class="btn block" id="st-quiz">🤔 重新做定位測驗</button>
      </div>
      <div class="st-box" id="st-goal"><h2>🎯 學日文的目的</h2><p class="st-note">可複選，首頁會依這個推薦</p>
        <div class="ob-list">${goalList(p.goals)}</div>
      </div>
      <div class="st-box" id="st-look"><h2>🎨 字級・外觀</h2>
        <p class="st-lbl">主題色</p>
        <div class="st-dots">${App.PALETTES.map(k => `<button type="button" class="st-dot${u.palette === k ? ' on' : ''}" data-pal="${k}" aria-pressed="${u.palette === k}"><i></i>${PAL_NAMES[k]}</button>`).join('')}</div>
        <p class="st-lbl">淺色／深色</p>${seg('theme', u.theme, [['system', '跟隨系統'], ['light', '☀️ 淺色'], ['dark', '🌙 深色']])}
        <p class="st-lbl">字級</p>${seg('fs', u.fs, [['s', '小'], ['m', '標準'], ['l', '大'], ['xl', '特大']])}
      </div>
      ${voiceBox()}
      <div class="st-box"><h2>🧰 其他</h2><div class="st-rows">
        ${G ? `<button type="button" class="st-row" id="st-sfx">${G.sfxOn() ? '🔊 音效' : '🔇 音效'}<small>${G.sfxOn() ? '開' : '關'}</small></button>` : ''}
        <button type="button" class="st-row" id="st-av">🎭 換頭像<small>›</small></button>
      </div>
        <p class="st-lbl">音量（分開調）</p>
        <label class="st-rng"><span>🔔 音效<b id="st-vs-v">${Math.round(App.vol('sfx') * 100)}%</b></span><input type="range" id="st-vs" min="0" max="1" step="0.1" value="${App.vol('sfx')}"></label>
        <label class="st-rng"><span>🗣️ 日語發音<b id="st-vt-v">${Math.round(App.vol('tts') * 100)}%</b></span><input type="range" id="st-vt" min="0.1" max="1" step="0.1" value="${App.vol('tts')}"></label>
        <p class="st-lbl">動態效果（粒子、彈跳、搖晃）</p>${seg('motion', u.motion === 'reduce' ? 'reduce' : 'normal', [['normal', '正常'], ['reduce', '減少']])}
      </div>
      <div class="st-box"><h2>⚠️ 危險區</h2>
        <button type="button" class="btn block st-danger" id="st-clear">🗑️ 清除全部進度</button>
      </div>
      <p class="st-ver">日語冒險・版本 V${esc(App.VERSION || '')}</p>
    </section>`;
    const q = s => el.querySelector(s);
    el.querySelectorAll('[data-pal]').forEach(b => b.onclick = () => { App.setTheme(null, b.dataset.pal); settings(el); });
    el.querySelectorAll('[data-theme]').forEach(b => b.onclick = () => { App.setTheme(b.dataset.theme); settings(el); });
    el.querySelectorAll('[data-fs]').forEach(b => b.onclick = () => { App.setTheme(null, null, b.dataset.fs); settings(el); });
    el.querySelectorAll('[data-lv]').forEach(b => b.onclick = () => { App.setProfile({ lv: b.dataset.lv }); App.toast(`程度改為：${App.LV_NAMES[b.dataset.lv]}`, 'ok'); settings(el); });
    el.querySelectorAll('[data-assist]').forEach(b => b.onclick = () => { App.setProfile({ assist: b.dataset.assist }); settings(el); });
    el.querySelectorAll('[data-jz]').forEach(b => b.onclick = () => { App.setJz(b.dataset.jz); settings(el); });
    el.querySelectorAll('[data-mins]').forEach(b => b.onclick = () => { App.setProfile({ mins: +b.dataset.mins }); App.toast(`每次練習：${b.dataset.mins} 分鐘`, 'ok'); settings(el, { focus: 'daily' }); });
    bindTarget(el);
    el.querySelectorAll('[data-goal]').forEach(b => b.onclick = () => {
      const g = App.profile().goals, i = g.indexOf(b.dataset.goal);
      if (i < 0) g.push(b.dataset.goal); else if (g.length > 1) g.splice(i, 1); else return App.toast('至少選一個目的');
      App.setProfile({ goals: g }); settings(el);
    });
    q('#st-quiz').onclick = () => quiz(el, 0);
    const jump = id => { const x = q('#' + id); if (x) setTimeout(() => x.scrollIntoView({ block: 'start', behavior: (window.Game && Game.reduced && Game.reduced() ? 'auto' : 'smooth') }), 50); };
    el.querySelectorAll('[data-jump]').forEach(b => b.onclick = () => jump(b.dataset.jump));
    if (params && params.focus === 'daily') jump('st-daily');
    if (params && params.sec) jump({ look: 'st-look', lv: 'st-lv', goal: 'st-goal', voice: 'st-voice', daily: 'st-daily' }[params.sec] || 'st-look');
    bindVoice(el);
    const sf =q('#st-sfx'); if (sf) sf.onclick = () => { G.toggleSfx(); settings(el); };
    const vs = q('#st-vs'), vt = q('#st-vt');
    vs.oninput = () => { q('#st-vs-v').textContent = Math.round(vs.value * 100) + '%'; }; vs.onchange = () => { App.setVol('sfx', vs.value); if (G) G.sfx('ok'); };
    vt.oninput = () => { q('#st-vt-v').textContent = Math.round(vt.value * 100) + '%'; }; vt.onchange = () => { App.setVol('tts', vt.value); App.speak('こんにちは'); };
    el.querySelectorAll('[data-motion]').forEach(b => b.onclick = () => { App.state.ui.motion = b.dataset.motion === 'reduce' ? 'reduce' : ''; App.save(); App.applyTheme(); settings(el); });
    q('#st-av').onclick = () => {
      if (G && has(G, 'pickAvatar')) G.pickAvatar(() => App.render());
    };
    q('#st-clear').onclick = () => {
      if (!clearArmed) { clearArmed = true; App.toast('⚠️ 會清除 XP、不會清單、所有進度。再點一次確定'); setTimeout(() => { clearArmed = false; }, 3000); return; }
      clearArmed = false; App.resetAll();
    };
  }


  App.register('home', { title: '首頁', icon: '🏠', nav: true, navOrder: 1, render });
  App.register('today', { title: '今日練習', icon: '▶', nav: false, navParent: 'home', render: lesson });
  App.register('settings', { title: '設定', icon: '⚙️', nav: false, navParent: 'me', render: settings });
  window.Home = { render, settings, onboard, lazy, need, needSrc, loadCSS };
})();
