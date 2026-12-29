/* =========================================================
   「今天」首頁 home、今日練習 today、設定頁 settings、首次開啟的程度選擇、延遲載入 Home.lazy
   首頁依目的和等級選擇主動作，個人設定、分級進度與上次作答隨存檔保留。
   首頁主按鈕：上到一半的課 → 到期的字 → 課程的下一課（Lessons.next）
   今日練習：到期複習（≤15）→ 結算 → 接下一課；只有第一次的「あ、い、う」會在這裡教新字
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
      document.head.insertBefore(l, document.getElementById('themeCss'));   // V3.52.0 外觀層 css/theme.css 一直排在最後
    }));
  }
  function needSrc(js, css) {
    App.preloadScripts?.((js||[]).filter(s=>!jsDone[s]));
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
  setTimeout(() => PRE.forEach((n, i) => setTimeout(() => idle(() => { if (navigator.onLine !== false && !navigator.connection?.saveData && T[n] && !ready(n)) need(n).catch(() => { }); }), i * 1500)), 3000);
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
        if (name === 'path' && p?.tab === 'kana') App.preloadScripts?.(['kana-data.js', 'js/kana-lesson.js']);
        el.innerHTML = LOADING;
        const pending = el.firstElementChild;
        need(name).then(() => { if (pending.isConnected && curIs(name)) App.render(); })
          .catch(() => { if (pending.isConnected && curIs(name)) loadFailure(el, () => App.render()); });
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
  // 首頁模式是「現在想做什麼」。學習目的可複選，切換模式保留其他目的與所有學習記錄。
  const GOALS = [['kana', '🔤', '五十音', '平假名、片假名與發音'], ['travel', '🧳', '去日本旅遊', '點餐、購物、問路、緊急求助'], ['exam', '📝', '考日檢', 'N5–N1 單字、文法與挑戰題'],
    ['work', '💼', '工作・商務', '敬語、Email、開會'], ['fun', '🎵', '歌曲・閱讀', '用歌詞或文章學日文，收藏的字可隨時複習']];
  const MODES = [
    ['exam', 'exam', '日檢', 'exam'], ['pre', 'travel', '旅遊', 'travel'], ['work', 'work', '商務', 'work'],
    ['kana', 'kana', '五十音', 'kana'], ['trip', 'book', '人在日本', 'travel'], ['song', 'song', '歌曲影片', 'fun'],
    ['read', 'read', '文章', 'fun', 1], ['casual', 'games', '遊戲', 'travel', 1]   // 第 5 格＝以前選過的人繼續用，不再列給新選的人（文章在影音、遊戲在底部）
  ];
  const modes = new Map(MODES.map(([id, icon, name, goal]) => [id, { id, icon, name, goal }]));
  const KANA_N = 46;
  const kanaSeen = () => window.Learn && Learn.kanaLearned ? Learn.kanaLearned().length : (((App.state.kanaL || {}).h) || []).length;
  const hst = () => App.state.home || (App.state.home = {});
  const homeMode = (p = App.profile()) => {
    const first = p.goals[0], mode = modes.get(hst().mode);
    if (mode && mode.goal === first) return mode.id;
    return ({ fun: 'song', song: 'song', work: 'work', exam: 'exam', kana: 'kana', travel: 'pre' })[first] || 'pre';
  };
  function setMode(id, patch = {}) {
    const mode = modes.get(id);
    if (!mode) return;
    const p = App.profile(), keep = p.placed ? p.goals.filter(g => g !== mode.goal) : [];
    hst().mode = id;
    delete hst().lvTip;
    App.setProfile({ ...patch, goals: [mode.goal, ...keep] });
  }
  function kanaMode(p) {
    const t = App.state.today, d = t?.date === App.today() && t.tracks?.[p.lv + ':kana'];
    return (p.lv === 'zero' || homeMode(p) === 'kana') && (kanaSeen() < KANA_N || !!(d && (d.run || (d.done && !d.applied))));
  }
  const curGoal = (p = App.profile()) => {
    const goal = modes.get(homeMode(p)).goal;
    return goal === 'kana' && !kanaMode(p) ? 'exam' : goal;
  };
  const trackKey = (g, p = App.profile()) => p.lv + ':' + g;
  function todayState() {
    const S = App.state, date = App.today();
    if (!S.today || S.today.date !== date) S.today = { date, tracks: {} };
    const t = S.today;
    if (!t.tracks) {
      // v3.45 只有一筆今日紀錄，舊欄位與快照只移至當時那一課。
      const p = App.profile(), g = t.prog?.goal || t.apGoal || (kanaMode(p) ? 'kana' : t.goal || curGoal(p));
      const prior = { ...t }; delete prior.date;
      let sv;
      try { sv = JSON.parse(localStorage.getItem('jpq-today-run') || 'null'); } catch (e) { }
      if (sv?.key === date + '|' + g && Array.isArray(sv.fresh)) prior.run = sv;
      t.tracks = { [trackKey(g, p)]: prior };
    }
    return t;
  }
  function dayRec(goal) {
    const t = todayState(), k = trackKey(goal || (kanaMode(App.profile()) ? 'kana' : curGoal()));
    return t.tracks[k] || (t.tracks[k] = {});
  }
  const dueAllNow = () => window.Learn ? Learn.dueCount() : Tracker.dueCount();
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
  const freshN = (lv, m) => {   // m：還沒存檔的每天分鐘數（首次問卷預覽用）
    const g = goalInfo(); if (g) return g.over ? Math.min(30, g.left) : g.daily; const p = App.profile(); if (p.fresh != null) return p.fresh; const b = ['n3', 'n2', 'n1'].includes(lv) ? 8 : lv === 'zero' ? 5 : 6, q = m || p.mins; return q <= 5 ? Math.min(b, 3) : q >= 15 ? b + (q >= 30 ? 6 : 3) : b; };
  const APPLY_TXT = { travel: '情境對話', exam: '日檢 5 題', fun: '歌曲跟唱', work: '商務會話', kana: '假名聽辨' };
  const APPLY_SEC = { travel: 180, exam: 75, fun: 180, work: 240, kana: 180 };
  // 先留時間給到期的詞和一小段實戰。目標超過單輪可用時間時，拆成多輪。
  function plan(goal, lv, dueAll, nFresh) {
    const B = (App.profile().mins || 8) * 60, ap = APPLY_SEC[goal] || 180;
    const reserve = Math.min(5, dueAll || 0);
    const capacity = Math.max(1, Math.floor((B - ap - reserve * 8) / 20));
    const n = Math.min(nFresh ?? freshN(lv), capacity, 30);
    const cap = Math.max(0, Math.min(15, Math.floor((B - n * 20 - ap) / 8)));
    const due = Math.min(cap, dueAll || 0);
    return { n, due, cap, min: Math.max(1, Math.ceil((due * 8 + n * 20 + ap) / 60)) };
  }
  function freshFor(goal, lv, dueAll) {
    const planned = plan(goal, lv, dueAll, freshN(lv));
    const count = Learn.freshBudget(planned.n, planned.due, dayRec(goal).done ? 0 : Math.min(2, planned.n));
    return goal === 'kana' ? Math.min(count, Math.max(0, KANA_N - kanaSeen())) : count;
  }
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
  // 實戰只認領按下去的那個任務。其他遊戲、翻卡或看文章取得的 XP 不能代替。
  function applyDone(d) {
    if (d.applied || !d.applyAt) return !!d.applied;
    const sn = d.apSnap || {};
    const ok = sn.biz && (bizDone(sn.biz) > sn.n || bizStars(sn.biz) > sn.st);
    if (ok) { d.applied = 1; App.save(); }
    return !!ok;
  }
  function applicationId(a) {
    const p = a.params || {};
    if (a.route === 'counter') return 'counter:' + p.id;
    if (a.route === 'menu') return 'menu:' + p.id + ':m' + (p.m || 0) + (p.lv ? '@' + p.lv : '');
    if (a.route === 'lesson') return 'lesson:'+p.id;
    if (a.route === 'path-unit') return 'path:' + p.id;
    if (a.route === 'biz-unit') return 'biz:' + p.id;
    if (a.route === 'song') return 'song:' + p.id;
    if (a.route === 'read-article') return 'read:' + (p.daily || 'doc:' + p.doc);
    return p.reward || '';
  }
  document.addEventListener('questcomplete', ev => {
    const id = ev.detail?.id, t = App.state.today;
    if (!id || !t || t.date !== App.today()) return;
    for (const [key, d] of Object.entries(t.tracks || {})) {
      if (!key.startsWith(App.profile().lv + ':') || !d.applyAt || d.applied) continue;
      if (d.apId === id || (d.apWorld && /^(w|world|shop):/.test(id)) || (d.apBizRead && id.startsWith('biz:r:'))) d.applied = 1;
    }
  });

  // 自訂區塊保留舊的 lay3 順序。未自訂時依照目的及實際待辦顯示。
  const BLK_NAME = { today: '主要任務', watch: '繼續看、主題單字', rv: '該複習的字', cont: '上次練習', quick: '旅途急用', scenes: '場景進度', song: '繼續跟唱', roll: '隨機練習', three: '工具與遊戲', all: '全部課程', sample: '今日一句' };
  const ALL_B = Object.keys(BLK_NAME);
  const defaultHidden = ['rv', 'cont', 'quick', 'scenes', 'song', 'roll', 'three', 'all'];
  // 3.45 以前的排列不含「今日一句」，保留原資料，讓使用者切回。
  function recommendedLayout() {
    const h = hst();
    return !h.lay3 || (h.layoutMode ? h.layoutMode === 'auto' : !h.lay3.order?.includes?.('sample'));
  }
  function homeLay() {
    const L = recommendedLayout() ? null : hst().lay3, selected = Array.isArray(L?.order) ? L.order : [];
    const order = [...new Set([...selected.filter(id => ALL_B.includes(id)), ...ALL_B])];
    const hide = Array.isArray(L?.hide) ? L.hide.filter(id => ALL_B.includes(id)) : defaultHidden.slice();
    return { order, hide };
  }
  function saveLay(H) { hst().layoutMode = 'custom'; hst().lay3 = { order: H.order.slice(), hide: H.hide.slice() }; App.save(); }
  let hmEdit = false;
  function sceneProg() {
    const P = window.NAV && NAV.packs ? NAV.packs() : [];
    const st = id => Learn.lessonDone('tr-' + id);
    return { total: P.length, done: P.filter(x => st(x[0])).length, next: P.find(x => !st(x[0])) || null };
  }
  function roll() {
    const P = window.NAV && NAV.packs ? NAV.packs() : [], r = Math.floor(Math.random() * 4);
    if (r === 0) return App.go('games');
    if (r === 1) return App.go('songs');
    if (r === 2 && P.length) return App.go('path-unit', { id: 'tr-' + P[Math.floor(Math.random() * P.length)][0] });
    const t = window.NAV && NAV.byId && NAV.byId('kana-test'); return t ? NAV.go(t) : App.go('games');
  }
  const levelLabels = { zero: '第一次學', n5: '會讀五十音', n4: '會說簡單句子', n3: '能日常對話', n2: '能看懂新聞', n1: '能讀長篇文章' };
  const levelCode = id => id === 'zero' ? '入門' : id.toUpperCase();
  const opts = (selected, name) => {
    const isMode = name === 'mode';
    const choice = (v, inner) => `<button type="button" data-${name}="${v}" aria-pressed="${selected === v}">${inner}</button>`;
    const buttons = isMode ? MODES.filter(m => !m[4] || m[0] === selected).map(([v, icon, title]) => choice(v, `${App.ico(icon)}<span>${title}</span>`))
      : App.LV_IDS.map(id => choice(id, `<b>${levelLabels[id]}</b><small>${levelCode(id)}</small>`));
    return `<div class="start-options ${isMode ? 'intent' : 'level'}" role="group" aria-label="${isMode ? '目的' : '級數'}">${buttons.join('')}</div>`;
  };
  // 每個入口都有可還原的實際目的地。標籤說明要做的事，路由仍使用既有模組。
  const actions = {
    kana: ['kana', '五十音表', 'path', { tab: 'kana' }], guide: ['book', '五十音講義', 'kana-guide'], pen: ['pen', '五十音訓練', 'kana-drill'],
    sos: ['sos', '緊急求助', 'phrasebook', { cat: 'emer' }],
    ktest: ['aiu', '假名小考', 'kana-quiz'], pre: ['travel', '旅遊', 'path', { tab: 'travel' }], map: ['play', '冒險地圖', 'play'],
    trip: ['book', '旅遊手冊', 'phrasebook', { cat: 'must' }], transport: ['move', '搭車問路', 'phrasebook', { cat: 'move' }],
    eat: ['eat', '點餐', 'phrasebook', { cat: 'eat' }], stay: ['stay', '住宿', 'phrasebook', { cat: 'stay' }],
    offline: ['offline', '離線準備', 'offline'], exam: ['exam', '日檢', 'path', { tab: 'exam' }], chal: ['trophy', '日檢考題', 'challenge'],
    dict: ['dict', '辭典', 'kb', { p: 'db', kind: 'word' }], gram: ['grammar', '文法', 'lookup', { view: 'gram' }], tree: ['tree', '3D 心智圖', 'mind3d'],
    work: ['work', '商務', 'path', { tab: 'work' }], biz: ['read', '商務閱讀', 'biz'], keigo: ['chat', '敬語', 'lookup', { view: 'keigo' }],
    read: ['read', '文章', 'read', { sec: 'art' }], news: ['read', '每日新聞', 'read', { mode: 'daily', sec: 'news', news: 'wp' }], song: ['song', '歌曲', 'songs'], mysong: ['song', '我的歌曲', 'songs', { tab: 'mine' }], video: ['video', '影片', 'videos'],
    games: ['games', '遊戲', 'games'], boot: ['listen', '聽力特訓', 'boot'], practice: ['drill', '練習', 'path', { tab: 'drill' }],
    cards: ['cards', '字卡', 'cards'], mine: ['star', '還不會的', 'review'], rv: ['review', '複習', 'review'],
    find: ['lookup', '查單字', 'lookup', { focus: 1 }], settings: ['settings', '設定', 'settings']
  };
  const favorites = {
    kana: ['kana', 'ktest', 'dict', 'song', 'pre'], pre: ['pre', 'trip', 'dict', 'song', 'sos'], trip: ['find', 'transport', 'eat', 'offline', 'sos'],
    exam: ['exam', 'dict', 'song', 'read', 'pre'], work: ['work', 'keigo', 'dict', 'biz', 'song'], read: ['news', 'read', 'dict', 'song', 'video'],
    song: ['song', 'video', 'mysong', 'dict', 'exam'], casual: ['games', 'map', 'video', 'song', 'dict']
  };
  const actionButton = (id, label) => {
    const [icon, title] = actions[id];
    return `<button type="button" data-open="${id}">${App.ico(icon)}<span>${esc(label || title)}</span></button>`;
  };
  function openAction(id) {
    if (!Object.hasOwn(actions, id)) return;
    const [, , route, params] = actions[id];
    return App.go(route, { ...params });
  }
  function focusTask(p, mode, sc, due) {
    const lv = levelCode(p.lv), song = App.state.songLast, km = kanaMode(p);
    const go = (title, desc, label, act) => ({ title, desc, label, act });
    const live=App.state.lessons?.live;
    if(live?.id && App.state.lessons.progress?.[live.id]){
      return {...go(live.title,(live.subject?live.subject+' · ':'')+'第 '+live.step+'／'+live.total+' 步','繼續上課',()=>App.go('lesson',{id:live.id,tab:live.tab,lv:live.lv})),progress:{done:live.step-1,tot:live.total}};
    }
    if (mode === 'trip') return go('現在想說什麼？', '放大日文給對方看', '開啟旅遊手冊', () => openAction('trip'));
    if (mode === 'song') return song?.id
      ? go(song.title || '上次的歌', '點歌詞查讀音', '繼續跟唱', () => App.go('song', { id: song.id }))
      : go('從喜歡的歌開始', '聽歌學單字', '挑一首歌', () => openAction('song'));
    if (mode === 'read') {
      const last = App.state.readLast;
      if (last?.title && (last.daily || last.doc) && last.lv === p.lv && !App.stars('read:' + (last.daily || 'doc:' + last.doc)))
        return go(last.title, last.paragraph > 0 ? `從第 ${last.paragraph + 1} 段繼續。` : '點單字查意思', '繼續閱讀', () => App.go('read-article', last.daily ? { daily: last.daily, resume: true } : { doc: last.doc, resume: true }));
      return go(lv + ' 的今日短文', '短文閱讀', '讀今日短文', () => App.go('read-article', { today: true }));
    }
    if (mode === 'casual') return go('今天來玩一局', '接龍、填字、聽寫', '挑一款遊戲', () => openAction('games'));
    // 順序固定：做到一半的複習 → 到期的字 → 課程的下一課。首頁不另外排一套新單字，學新內容都在課程裡
    const course = courseOf(p), d = dayRec(course.goal), pg = d.run && d.prog?.done ? d.prog : null, up = nextKnown(course);
    const review = () => App.go('today', { goal: course.goal });
    const name = course.name, count = up ? `${name} 第 ${up.no} 課 · 已完成 ${up.n}／${up.total}` : '接著你的進度';
    applyDone(d);
    if (pg) return { ...go('接著練完這一輪', `完成 ${pg.done}／${pg.tot} 步`, '繼續練習', review), progress: pg };
    const n = plan(course.goal, p.lv, due, 0).due;
    if (n && !d.done) return { ...go(`先複習 ${n} 個字`, up ? `接著上：${up.title}` : `接著上${name}課`, '開始複習', review), minutes: Math.max(1, Math.ceil(n * 8 / 60)), course, isReview: true };
    if (up && up.n >= up.total) return course.tab === 'kana'
      ? { ...go('五十音全部上完了', '試試看記得幾個', '挑戰假名小考', () => openAction('ktest')), course }
      : { ...go(name + '課程全部上完了', '挑一課再練一次', '選一課', () => App.go('path', { tab: course.tab, lv: course.lv })), course };
    return { ...go(up ? up.title : name + '課程', count, '開始上課', () => openNext(course)), course };
  }
  // 首頁接著上的那一科：依左上角的目的；五十音還沒學完先上五十音。歌曲、文章目的沒有自己的課，走日檢
  function courseOf(p) {
    const goal = kanaMode(p) || homeMode(p) === 'kana' ? 'kana' : curGoal(p), tab = goal === 'fun' ? 'exam' : goal;
    const lv = tab === 'exam' && LVS.includes(levelCode(p.lv)) ? levelCode(p.lv) : 'N5';
    return { goal, tab, lv, key: tab + ':' + lv, name: ({ kana: '五十音', travel: '旅遊', work: '商務', exam: lv + ' 日檢' })[tab] };
  }
  function nextKnown(course) {
    const up = App.state.lessons?.up;
    return up?.key === course.key && (up.n >= up.total || !Learn.lessonDone(up.id)) ? up : null;
  }
  const findNext = course => (course.tab === 'kana' && App.preloadScripts?.(['kana-data.js', 'js/kana-lesson.js']), need('path')).then(() => Lessons.next(course.tab, course.lv));
  const lessonParams = up => ({ id: up.id, tab: up.tab, lv: up.lv, ...(up.id === 'kana-k1' ? { intro: true } : {}) });
  function openNext(course) {
    const up = nextKnown(course);
    if (up) return App.go('lesson', lessonParams(up));
    const at = document.getElementById('main').firstElementChild;
    return findNext(course).then(x => { if (at?.isConnected) x ? App.go('lesson', lessonParams(x)) : App.go('path', { tab: course.tab }); })
      .catch(() => { if (at?.isConnected) App.go('path', { tab: course.tab }); });
  }
  // 再複習一輪：這輪練完還有到期的字，就重新排一輪
  function review() {
    const goal = courseOf(App.profile()).goal, d = dayRec(goal);
    App.go('today', { goal, ...(d.done && !d.run ? { more: 1 } : {}) });
  }
  // 練習、複習、學習成果的主按鈕都做首頁那顆按鈕要做的事
  function startNext() {
    const p = App.profile();
    if (!p.placed) return App.go('home');
    const course = courseOf(p), live = App.state.lessons?.live;
    if (live?.id && App.state.lessons.progress?.[live.id]) return App.go('lesson', { id: live.id, tab: live.tab, lv: live.lv });
    return dueAllNow() && !dayRec(course.goal).done ? App.go('today', { goal: course.goal }) : openNext(course);
  }
  const ART = { exam: 'fuji', kana: 'torii', pre: 'train', trip: 'city', work: 'city', song: 'sea', read: 'sea', casual: 'shop' };
  // 繼續看：最近的影片、歌曲、文章，最多兩張
  function recent() {
    const S = App.state, v = S.videoLast, s = S.songLast, r = S.readLast, L = [];
    if (v?.id) L.push([v.at || 0, '影片', v.title, 'video', { id: v.id }, v.yt, 'sea']);
    if (s?.id) L.push([s.at || 0, '歌曲', s.title, 'song', { id: s.id }, s.yt || (/^yt:/.test(s.id) ? s.id.slice(3) : ''), 'train']);
    if (r?.title && (r.daily || r.doc)) L.push([r.at || 0, '文章', r.title, 'read-article', r.daily ? { daily: r.daily, resume: true } : { doc: r.doc, resume: true }, '', 'city']);
    return L.sort((a, b) => b[0] - a[0]).slice(0, 2);
  }
  // 還沒看過影音：放三個主題，點了到辭典背（代號、名稱同 data/mind/taxonomy.js 的 M.SCENES；首頁不為此多載資料）
  const THEMES = [['food', '飲食料理', 'bowl'], ['shop', '購物金錢', 'shop'], ['trans', '交通移動', 'train']];
  function hero(task, profile, mode) {
    const pg = task.progress, target = goalInfo(profile);
    return `<section class="easy-lesson" aria-labelledby="hm-task">
      <div class="easy-picture">${App.pic(ART[mode])}</div>
      <div class="easy-copy">
        <div class="easy-kicker">${pg ? '上次的進度' : '今天的學習'}${task.minutes ? `<span>約 ${task.minutes} 分鐘</span>` : ''}</div>
        <h1 id="hm-task">${esc(task.title)}</h1>
        <p>${esc(task.desc)}</p>
        ${pg ? `<progress aria-label="目前進度" value="${pg.done}" max="${pg.tot}"></progress>` : ''}
        <button type="button" class="btn primary block easy-start" id="hm-main">${esc(task.label)}${App.ico('arrow')}</button>
      </div></section>
      ${target ? `<button type="button" class="hm-goalbar" id="hm-goalbar"><b>${esc(goalLine(target))}</b><small>${esc(scopeName(target.t.scope))} 已學 ${target.studied}／${target.t.words} 個</small><i style="--p:${target.pct}%" aria-hidden="true"></i></button>` : ''}`;
  }
  const PICK = ['dict', 'mysong', 'practice', 'sos', 'exam', 'chal', 'rv', 'kana', 'guide', 'ktest', 'pre', 'map', 'work', 'keigo', 'gram', 'read', 'news', 'biz', 'find', 'trip', 'transport', 'eat', 'stay', 'offline', 'song', 'video', 'games', 'boot'];
  function preferences(H, ids, auto) {
    return `<section class="hm-edp"><h2>自訂首頁</h2><p class="muted">常用</p><div class="hm-favs">${ids.map((id, k) => `<select data-fav="${k}" aria-label="常用 ${k + 1}">${(PICK.includes(id) ? PICK : [id].concat(PICK)).map(x => `<option value="${x}"${x === id ? ' selected' : ''}>${actions[x][1]}</option>`).join('')}</select>`).join('')}</div><p class="muted">區塊與順序</p>
      ${H.order.map((id, k) => `<div class="hm-edr"><label><input type="checkbox" data-hide="${id}"${H.hide.includes(id) ? '' : ' checked'}> ${BLK_NAME[id]}</label>
        <button type="button" data-mv="${id}:-1" aria-label="上移${BLK_NAME[id]}"${k ? '' : ' disabled'}>↑</button>
        <button type="button" data-mv="${id}:1" aria-label="下移${BLK_NAME[id]}"${k < H.order.length - 1 ? '' : ' disabled'}>↓</button></div>`).join('')}
      <div class="hm-edb"><button type="button" class="btn ghost sm" id="hm-reset">恢復預設</button>${hst().lay3 ? `<button type="button" class="btn ghost sm" id="hm-layout">${auto ? '用我排過的' : '用推薦的'}</button>` : ''}</div></section>`;
  }
  const openNews=()=>App.go('read',{mode:'daily',sec:'news',news:'wp'});
  // 首頁先顯示，利用空檔整理當天的公開摘要。省流量時只在使用者點開後下載。
  function prepareNews(){
    const button=document.querySelector('#hm-news, .journey-home [data-open="news"]');
    if(!button||document.hidden||navigator.connection?.saveData)return;
    idle(async()=>{
      if(!button.isConnected||document.hidden)return;
      try{
        await App.loadScript('js/daily-news.js');
        const old=DailyNews.peek();
        function label(data){
          if(!button.isConnected||!data?.items?.length)return;
          const n=DailyNews.pick(data.items)[0];
          const hint=button.querySelector('small');
          if(hint)hint.textContent=n.day.slice(5).replace('-','/')+' · '+DailyNews.label(n.src);
        }
        label(old);
        if(navigator.onLine===false||!button.isConnected)return;
        await App.loadScript('js/link-import.js');
        if(button.isConnected)label(await DailyNews.load());
      }catch{/* 連線問題留在新聞頁處理，首頁照常上課。 */}
    });
  }
  document.addEventListener('visibilitychange',prepareNews);
  window.addEventListener('online',prepareNews);
  function progressLine(course) {
    const up = App.state.lessons?.up, g = window.Partner?.status(), t = goalInfo();
    if (t && !t.done) {   // 設了字詞目標：直接看今天學了幾個、還差幾個
      const from = new Date().setHours(0, 0, 0, 0), n = Object.values(App.state.learn || {}).filter(e => e.reps && e.f >= from).length;
      return `${course.name}${up?.key === course.key ? ' ' + up.n + '／' + up.total + ' 課' : ''} · 今天新學 ${n}／${Math.min(30, t.raw)} 個`;
    }
    return [up?.key === course.key ? `${course.name} ${up.n}／${up.total} 課` : '', g?.answered ? `今天答對 ${g.answered} 題` : '今天還沒答題'].filter(Boolean).join(' · ');
  }
  function render(el, params = {}) {
    const p = App.profile();
    if (!p.placed) return params.choose ? onboard(el, false, { mode: 'pre', lv: 'zero', mins: 5 }) : firstVisit(el);
    const mode = homeMode(p), H = homeLay(), due = dueAllNow(), sc = sceneProg(), song = App.state.songLast;
    const task = focusTask(p, mode, sc, due);
    const show = id => !H.hide.includes(id);
    const auto = recommendedLayout();
    const c = window.NAV && NAV.cont();
    const previous = c && Date.now() - (c.t || 0) < 14 * DAY && !(mode === 'read' && c.name === 'read-article');
    const tile = (id, icon, title, desc) => `<button type="button" class="journey-link" id="hm-${id}">${App.ico(icon)}<span><b>${esc(title)}</b>${desc?`<small>${esc(desc)}</small>`:''}</span>${App.ico('arrow')}</button>`;
    const rec = recent();
    const blocks = {
      today: hero(task, p, mode),
      watch: rec.length ? `<h2 class="sh">繼續看<button type="button" id="hm-all">全部</button></h2><div class="tiles">${rec.map((x, i) => `<button type="button" data-rec="${i}">${x[5] ? `<img loading="lazy" alt="" src="https://i.ytimg.com/vi/${esc(x[5])}/mqdefault.jpg">` : App.pic(x[6])}<b lang="ja">${esc(x[2] || x[1])}</b><small>${x[1]}</small></button>`).join('')}</div>` : `<h2 class="sh">照主題背單字</h2><div class="tiles t3">${THEMES.map(([id, n, pic]) => `<button type="button" data-theme-sc="${id}">${App.pic(pic)}<b>${n}</b></button>`).join('')}</div>`,
      rv: due || !auto ? tile('rv', 'review', due ? `待複習 ${due} 個` : '複習', due ? `這輪先練 ${Math.min(15, due)} 個` : '現在沒有要複習的字') : '',
      cont: previous ? tile('cont', 'clock', '上次練習', c.title) : '',
      quick: `<div class="journey-tools">${['trip', 'find', 'transport', 'eat'].map(id => actionButton(id)).join('')}</div>${offBtn()}`,
      scenes: tile('scene', 'travel', `旅遊場景 ${sc.done}／${sc.total}`, sc.next ? '下一站 · ' + sc.next[2] : '重溫旅遊場景'),
      song: tile('song', 'song', song?.id ? '繼續跟唱' : '歌曲跟唱', song?.title || '跟著歌詞練習'),
      roll: tile('roll', 'games', '隨機練習', '從遊戲、歌曲、場景和假名中抽一個'),
      three: `<div class="journey-tools pair">${actionButton('find')}${actionButton('games')}</div>`,
      all: tile('learn', 'path', '全部課程', '五十音、日檢、旅遊、商務'),
      sample: '<div id="hm-sample"></div>'
    };
    const own = Array.isArray(hst().fav) && hst().fav.length >= 4 && hst().fav.every(id => Object.hasOwn(actions, id)) ? hst().fav : null;
    let ids = favorites[mode].slice();
    if (kanaMode(p) && ['exam', 'pre', 'work'].includes(mode)) ids = favorites.kana.slice();
    if (own) ids = own.concat(ids.filter(x => !own.includes(x))).slice(0, 5);   // V3.52.0 常用一排 5 格，以前排好的 4 個照舊排在前面
    // 自訂過的常用項目照舊顯示。預設首頁先呈現每日任務，再給兩個直接入口。
    const quick = `<section class="journey-quick"><div class="journey-heading"><h2>常用功能</h2><button type="button" id="hm-edit" aria-expanded="${hmEdit}">${hmEdit ? '完成編輯' : '編輯首頁'}</button></div>
      <div class="journey-tools">${ids.map(id => actionButton(id)).join('')}</div></section>`;
    // 主按鈕已經是複習時不再列一次
    const direct = `<section class="easy-rows" aria-label="新聞和進度">
      ${due && !task.isReview ? tile('review', 'review', `待複習 ${due} 個字`) : ''}
      ${tile('news', 'read', '每日新聞', '單字與生活例句')}
      ${tile('me', 'exam', '目前進度', progressLine(task.course || courseOf(p)))}
      ${previous && !['today', 'counter'].includes(c.name) ? tile('last', 'clock', '接著上次的練習', c.title) : ''}
    </section>`;
    const layout = H.order.filter(id => show(id) && blocks[id]);
    const panel = id => `<div data-b="${id}" class="journey-block">${blocks[id]}</div>`;
    const main = [];
    if (auto && !hmEdit) {
      // 預設首頁保留上課和常用操作，新聞只佔一列。看過的影音仍可直接接續。
      main.push(panel('today'), direct);
      if (own) main.push(quick);
      if (rec.length) main.push(panel('watch'));
      main.push(`<details class="easy-more hm-more"><summary>更多學習內容</summary>
        ${own ? '' : quick}${rec.length ? '' : panel('watch')}${panel('sample')}</details>`);
    } else {
      main.push(...layout.map(panel));
      main.splice(Math.max(0, layout.indexOf('today') + 1), 0, quick + (hmEdit ? preferences(H, ids, auto) : ''));
    }
    el.innerHTML = `<section class="hm journey-home"><div class="journey-layout">${main.join('')}</div></section>`;
    const q = s => el.querySelector(s);
    const on = (s, fn) => { const node = q(s); if (node) node.onclick = fn; };
    const redraw = selector => { render(el); if (selector) q(selector)?.focus({ preventScroll: true }); };
    el.querySelectorAll('[data-open]').forEach(btn => btn.onclick = () => openAction(btn.dataset.open));
    on('#hm-edit', () => { hmEdit = !hmEdit; redraw(hmEdit || own || !auto ? '#hm-edit' : '.easy-more summary'); });
    on('#hm-layout', () => { hst().layoutMode = auto ? 'custom' : 'auto'; App.save(); redraw('#hm-layout'); });
    el.querySelectorAll('[data-fav]').forEach(s => s.onchange = () => { const f = ids.slice(), k = +s.dataset.fav, dup = f.indexOf(s.value); if (dup >= 0) f[dup] = f[k]; f[k] = s.value; hst().fav = f; App.save(); redraw('[data-fav="' + s.dataset.fav + '"]'); });
    on('#hm-reset', () => { delete hst().fav; hst().layoutMode = 'auto'; App.save(); redraw('#hm-reset'); });
    el.querySelectorAll('[data-mv]').forEach(btn => btn.onclick = () => {
      const [id, d] = btn.dataset.mv.split(':'), i = H.order.indexOf(id), next = i + Number(d);
      if (next < 0 || next >= H.order.length) return;
      H.order.splice(i, 1); H.order.splice(next, 0, id);
      saveLay(H); redraw('[data-hide="' + id + '"]');
    });
    el.querySelectorAll('[data-hide]').forEach(btn => btn.onchange = () => {
      const id = btn.dataset.hide; H.hide = H.hide.filter(k => k !== id); if (!btn.checked) H.hide.push(id);
      saveLay(H); redraw('[data-hide="' + id + '"]');
    });
    on('#hm-main', task.act);
    on('#hm-news',openNews);
    prepareNews();
    on('#hm-me', () => App.go('me'));
    if (task.course && !nextKnown(task.course) && !hmEdit) {
      // 還不知道下一課是哪一課：教材載入後補上課名，不改變按鈕的位置
      const at = el.firstElementChild;
      findNext(task.course).then(x => {
        if (!x || !at.isConnected) return;
        const now = focusTask(p, mode, sc, due), put = (s, t) => { const n = q(s); if (n) n.textContent = t; };
        if (now.label === task.label) { put('#hm-task', now.title); put('.easy-copy>p', now.desc); put('#hm-me small', progressLine(task.course)); }
        else render(el);
      }).catch(() => { /* 沒有網路時，按鈕仍會到課程頁。 */ });
    }
    on('#hm-review', review);
    on('#hm-last', () => App.go(c.name, c.params || {}));
    on('#hm-all', () => window.NAV ? NAV.bar('media') : App.go('songs'));
    el.querySelectorAll('[data-rec]').forEach(b => b.onclick = () => { const x = rec[+b.dataset.rec]; App.go(x[3], x[4]); });
    el.querySelectorAll('[data-theme-sc]').forEach(b => b.onclick = () => { const x = THEMES.find(t => t[0] === b.dataset.themeSc), lv = /^n[1-5]$/.test(p.lv) ? p.lv.toUpperCase() : 'N5'; App.go('kb', { p: 'db', kind: 'word', lv, sc: x[0], t: x[1] }); });
    el.querySelectorAll('[data-rec] img').forEach(i => i.onerror = () => { i.outerHTML = App.pic('sea'); });
    on('#hm-goalbar', () => App.go('settings', { focus: 'daily' }));
    on('#hm-cont', () => App.go(c.name, c.params || {}));
    on('#hm-rv', () => openAction('rv'));
    on('#hm-scene', () => sc.next ? App.go('path-unit', { id: 'tr-' + sc.next[0] }) : openAction('pre'));
    on('#hm-song', () => song?.id ? App.go('song', { id: song.id }) : openAction('song'));
    on('#hm-roll', roll);
    on('#hm-learn', () => App.go('path', { tab: 'all' }));
    on('#hm-off', () => openAction('offline'));
    offAuto(el);
    const sample = q('#hm-sample');
    if (sample) {
      const showSample = () => needSrc(['js/encounter.js']).then(() => {
        if (sample.isConnected) return Encounter.show(sample, mode, p);
      }).catch(() => { if (sample.isConnected) sample.parentElement.remove(); });
      const more = q('.hm-more');
      if (more) more.addEventListener('toggle', showSample, { once: true });
      else showSample();
    }
  }
  /* V3.48.0 左上角「級數・目的」：全站唯一改級數和目的的地方，選了馬上套用，每一頁跟著變 */
  function modeName() { return App.profile().placed ? modes.get(homeMode()).name : ''; }
  function pick() {
    const p = App.profile();
    App.modal(`<div class="pk"><h2>你想學什麼？</h2>${opts(homeMode(p), 'mode')}<h2>你現在會多少？</h2>${opts(p.lv, 'lv')}<button type="button" class="pk-q">不確定？做小測驗</button></div>`, [{ label: '完成', cls: 'primary' }]);
    const bg = [...document.querySelectorAll('.modal-bg')].pop(); bg.classList.add('keep');   // 後面的頁面重畫時，這個視窗留著
    const mark = () => { const n = App.profile(); bg.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === homeMode(n))); bg.querySelectorAll('[data-lv]').forEach(b => b.setAttribute('aria-pressed', b.dataset.lv === n.lv)); };
    bg.querySelectorAll('[data-mode],[data-lv]').forEach(b => b.onclick = () => { if (b.dataset.mode) setMode(b.dataset.mode); else App.setProfile({ lv: b.dataset.lv }); App.render(); mark(); });
    bg.querySelector('.pk-q').onclick = () => { bg.remove(); App.go('home'); startQuiz(document.getElementById('main'), { from: 'home' }); };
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
  /* =========================================================
     今日練習 today：params {goal:'travel'|'exam'|'fun'|'work'|'kana'}
     ========================================================= */
  const SC = ['data/scenes-1.js', 'data/scenes-2.js', 'data/scene-ext.js'];
  const BIZ_JS = ['js/biz.js'];   // biz.js 的 BIZ.load() 再載入 data/biz/*
  const SRC = { kana: ['kana-data.js'].concat(SC), travel: SC.concat('js/counter-scenes.js'), exam: [], fun: ['data/reading/daily.js'].concat(SC), work: BIZ_JS };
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
    return App.loadScript('js/word-cards.js').then(()=>WordCards.analyse(need.map(it=>it.jp))).then(rows=>{
      need.forEach((it,i)=>{
        try{
          const tk = rows[i]; let ok = true;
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
  const ACT_JS = ['js/word-cards.js','data/course-practice.js','js/lesson-notes.js','js/phrase.js', 'js/activity.js', 'js/activities/flashcard.js', 'js/activities/choice.js', 'js/activities/wordbank.js', 'js/activities/listen.js'];
  // 零基礎＋旅遊的「用出來」：剛學的旅遊句所在的旅遊單元；沒有就下一個五十音單元（直接進單元，不停在路線分頁）
  function kanaApply(Q) {
    const P = window.Path; if (!P || !has(P, 'unit')) return null;
    if(Q.fresh.map(t=>t.id).join('|')==='kana:あ|kana:い|kana:う'&&!App.isCleared('lesson:kana-k1'))
      return {route:'lesson',params:{tab:'kana',lv:'N5',id:'kana-k1',intro:true},label:'接著學「え、お」',kana:1};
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
    return ku ? { route: 'path-unit', params: { id: ku.id }, label: '聽音選字 · ' + ku.title, kana: 1 } : null;   // 意見 C3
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
  // 今日練習＝複習到期的字，複習完接課程的下一課。新內容只在課程裡教；例外是第一次使用的「あ、い、う」
  function prepReview(goal) {
    const p = App.profile(), course = courseOf(p);
    return Promise.all([needSrc(['js/phrase.js']).then(() => Learn.prepare(goal, 0)), findNext(course).catch(() => null)]).then(([Q, up]) => {
      const due = (Q.due || []).slice(0, plan(goal, p.lv, dueAllNow(), 0).due);
      const apply = up ? { route: 'lesson', params: lessonParams(up), label: '接著上課：' + up.title } : null;
      return fillReading(due).then(() => ({ goal, fresh: [], due, apply }));
    });
  }
  function prepLesson(goal) {
    const p = App.profile();
    if (goal !== 'kana' || kanaSeen()) return prepReview(goal);
    const js = ['js/phrase.js'].concat(SRC[goal] || [], ['js/path.js'], goal === 'fun' ? SONG_JS : []);
    return needSrc(js).then(() => goal === 'work' && window.BIZ && has(BIZ, 'load') ? BIZ.load() : 0)
      .then(() => goal === 'kana' && window.Path && has(Path, 'load') ? Promise.all([Path.load('kana'), (p.goals || []).includes('travel') ? Path.load('travel') : 0]).catch(() => { }) : 0)
      .then(() => Learn.prepare(goal, freshFor(goal, p.lv, Math.min(15, dueAllNow())))).then(Q => {
      const dueAll = (Q.due || []).length, n = freshFor(goal, p.lv, Math.min(15, dueAll));
      Q = Object.assign({}, Q, { goal, fresh: (Q.fresh || []).slice(0, 30), due: (Q.due || []).slice(0, 15) });
      if (goal === 'travel') {
        // 課後先延續說到一半的情境，再換沒練過的。完整任務留在旅遊的進階選單。
        const scenes = window.CounterTalk?.list || [{id:'konbini', title:'便利商店'}], runs = App.state.counter?.runs || {};
        const next = scenes.find(x => runs[x.id]?.length > 0 && runs[x.id].length < 3)
          || scenes.find(x => !App.isCleared('counter:' + x.id)) || scenes[Math.floor(Date.now() / 864e5) % scenes.length];
        Q.apply = { route:'counter', params:{id:next.id,fromToday:true}, label:'練 3 句對話・' + next.title };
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
        Q.fresh = kn.slice(0, Math.max(0, n - ph.length)).concat(ph);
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
  // 進度隨 App.state 一起備份，按本地日期、等級及目的分開。切回原課不重排。
  let RUN = null, ticket = 0;
  function lesson(el, params = {}) {
    const p = App.profile();
    const goal = ['kana', 'travel', 'exam', 'work', 'fun'].includes(params.goal) ? params.goal : kanaMode(p) ? 'kana' : curGoal(p);
    const key = App.today() + '|' + trackKey(goal, p), d = dayRec(goal), token = ++ticket;
    applyDone(d);
    if (!params.more && RUN && RUN.key === key && RUN.day === d) return RUN.phase === 'end' ? endView(el) : runLesson(el);
    const pending = !params.more && d.done && !d.applied && !d.run;
    el.innerHTML = LOADING;
    Promise.all([prepLesson(goal), needSrc(ACT_JS)]).then(([Q]) => {
      if (!curIs('today') || ticket !== token || d !== dayRec(goal)) return;
      if (pending) {
        if (d.application) Q.apply = d.application;
        RUN = { key, day: d, goal, Q, phase: 'end', saved: 1, sum: d.lastSummary || { learned: d.learned || 0, rev: d.reviewed || 0 } };
        return endView(el);
      }
      const sv = !params.more && d.run;
      let cnt = {}, qg = {};
      if (sv && Array.isArray(sv.fresh) && Array.isArray(sv.due)) {
        const pool = new Map(Q.fresh.concat(Q.due).map(x => [x.id, x]));
        const restore = id => sv.items?.[id] || pool.get(id) || (window.Activity && Activity.resolve ? Activity.resolve(id) : null);
        Q.fresh = sv.fresh.map(restore).filter(Boolean); Q.due = sv.due.map(restore).filter(Boolean);
        if (sv.apply) Q.apply = sv.apply;
        const ok = new Set(Q.fresh.concat(Q.due).map(x => x.id));
        for (const id in (sv.cnt || {})) if (ok.has(id) && sv.cnt[id] > 0) cnt[id] = Math.min(2, +sv.cnt[id] || 0);
        for (const id in (sv.qg || {})) if (ok.has(id)) qg[id] = sv.qg[id];
      }
      RUN = { key, goal, day: d, Q, phase: 'run', cnt, qg, t0: Date.now(), due: new Set(Q.due.map(x => x.id)), neu: new Set(Q.fresh.map(x => x.id)) };
      if (!Q.due.length && !Q.fresh.length) {
        if (Q.apply?.route !== 'lesson') return finishLesson(el);
        RUN = null; App.replaceEntry('lesson', Q.apply.params); return App.go('lesson', Q.apply.params, true);   // 沒有字要複習：直接上課
      }
      d.run = { key, fresh: [...RUN.neu], due: [...RUN.due], items: Object.fromEntries(Q.fresh.concat(Q.due).map(x => [x.id, x])), cnt, qg, apply: Q.apply };
      if (params.more) {
        delete d.prog; delete d.applyAt; delete d.apId; delete d.application; delete d.apLabel;
        d.applied = 0;
        App.replaceEntry('today', { goal });
      }
      App.save();
      runLesson(el);
    }).catch(e => { if (curIs('today') && ticket === token) { console.error(e); loadFailure(el, () => lesson(el, params)); } });
  }
  const doneSets = R => {
    const fc = new Set(), qz = new Set();
    for (const id in R.cnt) { if (R.cnt[id] >= 1) fc.add(id); if (R.neu.has(id) && R.cnt[id] >= 2) qz.add(id); }
    return { fc, qz };
  };
  function answer(R, id, grade, kind) {
    if (R !== RUN || R.phase !== 'run' || !(R.due.has(id) || R.neu.has(id))) return;
    if (kind === 'flashcard' || (kind === 'choice' && R.due.has(id))) R.cnt[id] = Math.max(1, R.cnt[id] || 0);
    if (kind === 'choice' && R.neu.has(id)) { R.cnt[id] = 2; R.qg[id] = grade; }
    R.day.prog = progOf(R);
    App.save();
  }
  function progOf(R) {
    const Q = R.Q, { fc, qz } = doneSets(R);
    const rev = Q.due.filter(x => fc.has(x.id)).length, neu = Q.fresh.filter(x => fc.has(x.id)).length, qd = Q.fresh.filter(x => qz.has(x.id)).length;
    return { goal: R.goal, done: rev + neu + qd, tot: Q.due.length + Q.fresh.length * 2, rev, revN: Q.due.length, neu, neuN: Q.fresh.length };
  }
  // 今日練習＝活動框架：①複習（到期的先答題，答對才算記住；出不了題的才用字卡）→ ②新學字卡 → ③小測驗，結算由今日練習自己畫
  function runLesson(el) {
    const R = RUN, Q = R.Q, { fc, qz } = doneSets(R);
    const due = Q.due.filter(x => !fc.has(x.id)), cards = Q.fresh.filter(x => !fc.has(x.id)), quiz = Q.fresh.filter(x => !qz.has(x.id));
    const steps = [];
    if (due.length) steps.push({ type: 'choice', review:true, items: due, off: Q.due.length - due.length, params: { mode: 'mix' }, title: '複習' }, { type: 'flashcard', review:true, items: due, params: { teach: false, leftSince: Date.now() }, title: '複習' });
    if (cards.length) steps.push({ type: 'flashcard', items: cards, off: Q.fresh.length - cards.length, title: '新學', instruction: '看著字，跟著念一遍', params: { guided: App.profile().lv === 'zero' } });
    if (quiz.length) {
      const params = { mode: 'mix', retry: false };
      // 用整堂課的讀音出題。離開再回來時，剩下的題目也能選先前學過的音。
      if (App.profile().lv === 'zero' && Q.fresh.length >= 3 && Q.fresh.every(x => x.type === 'kana')) params.lessonKana = Q.fresh;
      steps.push({ type: 'choice', items: quiz, off: Q.fresh.length - quiz.length, params, title: '小測驗', instruction: '小測驗' });
    }
    if (!steps.length) return finishLesson(el);
    const my = R.run = {};
    Activity.session(el, steps, { title: '今日練習', end: false, onAnswer: (id, grade, kind) => { if (R.run === my) answer(R, id, grade, kind); }, k0: (Q.due.length && !due.length ? 2 : 0) + (Q.fresh.length && !cards.length ? 1 : 0) }).then(sm => {
      if (RUN !== R || R.run !== my) return;
      if (sm.quit) { if (R.day.run) R.day.prog = progOf(R); App.save(); return; }
      R.sm = sm;
      finishLesson(el);
    }).catch(e => { console.error(e); if (curIs('today')) loadFailure(el, () => runLesson(el)); });
  }
  function finishLesson(el) {
    const R = RUN, Q = R.Q;
    if (!R.saved && !Q.due.length && !Q.fresh.length) { R.saved = 1; R.sum = { learned: 0, rev: 0 }; Q.apply = R.day.done ? null : Q.apply; delete R.day.run; delete R.day.prog; }   // 空的一課（明天到期已滿）不算一堂
    if (!R.saved) {
      R.saved = 1;
      try { localStorage.removeItem('jpq-today-run'); } catch (e) { }   // 這一課結算了，續題快照作廢
      const { fc } = doneSets(R);
      R.sum = { learned: Q.fresh.filter(x => (R.qg[x.id] || 0) >= 1).length, rev: Q.due.filter(x => fc.has(x.id)).length };
      const d = R.day;
      delete d.prog; delete d.run;
      d.lastSummary = R.sum; d.application = Q.apply; d.applied = Q.apply?.route ? 0 : 1; delete d.applyAt;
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
    const sk = App.streakInfo(), A = Q.apply || {}, dd = R.day;
    applyDone(dd);
    const left = A.route && !dd.applied, more = dueAllNow(), empty = !Q.due.length && !Q.fresh.length;
    const first=A.route==='lesson'&&A.params?.intro;
    el.innerHTML = `<section class="td td-end">
      <h1>${empty ? '今天先休息一下' : first ? 'あ、い、う練完了！' : Q.fresh.length ? '這一課完成了！' : '複習完了！'}</h1>
      ${empty ? `<p class="td-left">目前沒有新字要練，明天再回來看看。</p>` : `<p class="td-left">${Q.fresh.length ? `新學 ${Q.fresh.length} 個，答對 ${sm.learned} 題。` : ''}${sm.rev ? `複習了 ${sm.rev} 個。` : ''}</p>`}
      ${!empty && sm.learned < Q.fresh.length ? '<p class="td-note">還不熟的字會再出現，之後可以到「今天複習」練習。</p>' : ''}
      <div class="td-sum">
        ${Q.fresh.length ? `<div><b>${sm.learned}／${Q.fresh.length}</b><small>新字答對</small></div>` : ''}
        <div><b>${m}</b><small>明天複習</small></div>
        <div><b>${sk.days} 天</b><small>連續學習</small></div>
      </div>
      ${window.Partner?.ribbon() || ''}
      ${left && first ? '<p class="td-next">再學兩個音，就能讀完第一行。</p>' : ''}
      <div class="td-endbtns">
      ${left ? `<button type="button" class="btn primary block" id="tdApply">${esc(A.label || '再練一次')}</button>` : '<button type="button" class="btn primary block" id="tdNext">接著上課</button>'}
      ${more ? `<button type="button" class="btn block" id="tdMore">再複習一輪（${more} 個）</button>` : ''}
      <button type="button" class="btn block" id="tdHome">回首頁</button>
      </div>
    </section>`;
    { const ts = el.querySelector('.td-sum'); if (ts && R.sm && window.Activity && Activity.celebrate) { const h = document.createElement('div'); ts.after(h); Activity.celebrate(h, R.sm, el.querySelector('.xpgain')); } }   // 星星、煙火、XP 往上跳
    const ap = el.querySelector('#tdApply');
    if (ap) ap.onclick = () => launchApplication(dd, R.goal, A);
    el.querySelector('#tdHome').onclick = () => App.go('home');
    const nx = el.querySelector('#tdNext'); if (nx) nx.onclick = () => openNext(courseOf(App.profile()));
    const mo = el.querySelector('#tdMore'); if (mo) mo.onclick = () => { RUN = null; lesson(el, { goal: R.goal, more: 1 }); };
  }

  function launchApplication(d, goal, a) {
    if (!d.applied) {
      d.applyAt = Date.now(); d.apGoal = goal; d.apId = applicationId(a);
      d.apWorld = !!a.world; d.apBizRead = a.route === 'biz';
      d.apSnap = a.biz ? { biz: a.biz, n: bizDone(a.biz), st: bizStars(a.biz) } : {};
      App.save();
    }
    if (!a.world) return App.go(a.route, a.params || {});
    const source = document.getElementById('main').firstElementChild;
    need('play').then(() => {
      if (!source?.isConnected) return;
      const nx = window.World && has(World, 'next') ? World.next() : null;
      App.go(nx?.route || 'play', nx?.params || {});
    }).catch(() => { if (source?.isConnected) App.go('play'); });
  }

  /* ---------- 首次開啟與定位小測驗 ---------- */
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
  const lvName = id => esc(App.LV_NAMES[id]);
  const quickHelp = () => '<div class="ob-help"><button type="button" class="btn" data-ob-help="emergency">🆘 緊急求助</button> <button type="button" class="btn" data-ob-help="lookup">🔎 立即查詞句</button></div>';
  function bindQuickHelp(el) {
    el.querySelectorAll('[data-ob-help]').forEach(b => b.onclick = () => {
      const help = b.dataset.obHelp;
      if (help === 'lookup') return openAction('find');
      openAction(help === 'emergency' ? 'sos' : 'trip');
    });
  }
  let quizFlow = null;
  function firstVisit(el) {
    document.body.classList.add('ob-mode');
    const row = (attr, icon, title, hint) => `<button type="button" class="journey-link" ${attr}>${App.ico(icon)}<span><b>${title}</b>${hint?`<small>${hint}</small>`:''}</span>${App.ico('go')}</button>`;
    el.innerHTML = `<section class="first-visit">
      <section class="easy-lesson" aria-labelledby="first-title">
        <div class="easy-picture">${App.pic('fuji')}</div>
        <div class="easy-copy">
          <div class="easy-kicker">第一課<span>約 5 分鐘</span></div>
          <h1 id="first-title">先學 3 個日文發音</h1>
          <p>跟著念<span lang="ja">「あ、い、う」</span></p>
          <button type="button" class="btn primary block easy-start" id="ob-first">開始第一課${App.ico('arrow')}</button>
        </div>
      </section>
      <section class="easy-rows" aria-label="其他選擇">
        ${row('id="ob-choose"', 'path', '自己選課程', '旅遊、日檢、商務、影音')}
        ${row('id="ob-trial"', 'games', '試玩日語遊戲', '接龍、填字、店員對話')}
        ${row('id="ob-news"', 'read', '每日新聞', '單字與生活例句')}
        ${row('data-ob-help="lookup"', 'lookup', '查單字', '中文、日文')}
        ${row('data-ob-help="trip"', 'book', '旅行常用句', '放大日文給對方看')}
      </section>
    </section>`;
    el.querySelector('#ob-first').onclick = () => {
      setMode('kana', { lv: 'zero', mins: 5 });
      App.go('today', { goal: 'kana' });
    };
    el.querySelector('#ob-trial').onclick = () => App.go('games');
    el.querySelector('#ob-news').onclick = openNews;
    el.querySelector('#ob-choose').onclick = () => App.go('home', { choose: true });
    bindQuickHelp(el);
  }
  function onboard(el, retake, draft) {
    document.body.classList.add('ob-mode');
    const p = App.profile();
    const saved = p.placed;
    const picks = draft || { mode: saved ? homeMode(p) : 'pre', lv: saved ? p.lv : 'zero', mins: p.mins || 5 };
    el.innerHTML = `<section class="ob easy-setup">
      <button type="button" class="ob-exit" id="ob-cancel">${App.ico('back')}${saved ? '保留原設定' : '回到第一課'}</button>
      <h1>自己選課程</h1>
      <div class="welcome-title"><h2>你想學什麼？</h2></div>
      ${opts(picks.mode, 'mode')}
      <div class="welcome-title"><h2>你現在會多少？</h2></div>
      ${opts(picks.lv, 'lv')}
      <button type="button" id="ob-quiz">不確定？做個小測驗</button>
      <details class="easy-more"><summary>每天練習時間<span id="ob-minutes"></span></summary>
        <div class="st-seg ob-min" role="group" aria-label="每天練習時間">${[5, 8, 15, 30].map(m => `<button type="button" data-min="${m}">${m} 分</button>`).join('')}</div>
      </details>
      <p class="ob-plan" id="ob-plan" role="status"></p>
      <div class="ob-confirm"><button class="btn primary block easy-start" type="button" id="ob-go"></button></div>
    </section>`;
    const go = el.querySelector('#ob-go');
    function update() {
      const m = picks.mode;
      el.querySelector('#ob-minutes').textContent = picks.mins + ' 分鐘';
      go.innerHTML = (saved ? '使用這個設定' : m === 'trip' ? '打開旅行常用句' : m === 'song' ? '挑選歌曲' : '進入' + modes.get(m).name + '課程') + App.ico('arrow');
      el.querySelectorAll('[data-mode],[data-lv]').forEach(btn => {
        const k = btn.dataset.mode ? 'mode' : 'lv';
        btn.setAttribute('aria-pressed', picks[k] === btn.dataset[k]);
      });
      el.querySelectorAll('[data-min]').forEach(b => { const on = +b.dataset.min === picks.mins; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
      el.querySelector('#ob-plan').textContent = saved ? '已學過的內容都會保留。' : '之後可以在首頁調整程度和課程。';
    }
    el.querySelectorAll('[data-mode],[data-lv]').forEach(btn => btn.onclick = () => {
      const k = btn.dataset.mode ? 'mode' : 'lv';
      picks[k] = btn.dataset[k]; update();
    });
    el.querySelectorAll('[data-min]').forEach(b => b.onclick = () => { picks.mins = +b.dataset.min; update(); });
    go.onclick = () => {
      if (go.disabled) return;
      setMode(picks.mode, { lv: picks.lv || 'zero', mins: picks.mins });
      document.body.classList.remove('ob-mode');
      if (saved) return App.go('home');
      // 首次自選時直接開啟剛選的課程，避免又回到入門推薦。
      openAction(picks.mode);
    };
    el.querySelector('#ob-quiz').onclick = () => startQuiz(el, { from: 'start', picks, retake });
    el.querySelector('#ob-cancel').onclick = () => saved ? App.go('home') : App.back();
    bindQuickHelp(el); update();
  }
  function startQuiz(el, flow) {
    quizFlow = flow;
    document.body.classList.add('ob-mode');
    window.scrollTo(0, 0);
    quiz(el, 0);
  }
  function exitQuiz(el, suggestion) {
    const flow = quizFlow || {}; quizFlow = null;
    document.body.classList.remove('ob-mode');
    if (flow.from === 'start') {
      if (suggestion) flow.picks.lv = suggestion;
      return onboard(el, flow.retake, flow.picks);
    }
    if (suggestion) App.setProfile({ lv: suggestion });
    if (flow.from === 'settings') return App.go('settings', { sec: 'lv' });
    App.go('home');
    if (!suggestion) pick();
  }
  function quiz(el, i) {
    if (i >= QUIZ.length) return result(el, 'n1');
    const Q = QUIZ[i], opts = App.shuffle(Q.a);
    el.innerHTML = `<section class="ob">
      <button type="button" class="ob-exit" id="ob-exit">← 返回選擇</button>
      <p class="lead">定位小測驗 ${i + 1}／${QUIZ.length}・不會就選「不知道」，沒關係</p>
      ${quickHelp()}
      <div class="bar"><div style="width:${i / QUIZ.length * 100}%"></div></div>
      <p class="ob-q"><span class="jp" lang="ja">${esc(Q.q)}</span><small>${esc(Q.sub)}</small></p>
      <div class="ob-list">${opts.map(a => `<button type="button" class="ob-opt" data-a="${esc(a)}"><span><b>${esc(a)}</b></span></button>`).join('')}
        <button type="button" class="ob-opt" data-a=""><span><b>不知道</b></span></button></div>
    </section>`;
    bindQuickHelp(el);
    el.querySelector('#ob-exit').onclick = () => exitQuiz(el);
    el.querySelectorAll('[data-a]').forEach(b => b.onclick = () => b.dataset.a === Q.a[0] ? quiz(el, i + 1) : result(el, FAIL_AT[Q.lv]));
  }
  function result(el, lv) {
    el.innerHTML = `<section class="ob center">
      <p class="ob-q">${LV_ICON[lv]}<small>建議起點</small></p>
      <h1>${lvName(lv)}</h1>
      <p class="lead">${esc(App.LV_DESC[lv])}</p>
      <p class="muted">只有幾題，是「從哪裡開始比較順」的建議，不是正式檢定；覺得太難或太簡單，隨時可以從左上角改。</p>
      <button type="button" class="btn primary block" id="ob-ok">用這個級數</button>
      <button type="button" class="btn ghost block" id="ob-back">我自己選</button>
    </section>`;
    el.querySelector('#ob-ok').onclick = () => exitQuiz(el, lv);
    el.querySelector('#ob-back').onclick = () => exitQuiz(el);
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
    return `<div class="st-box st-voice" id="st-voice"><h2>語音</h2>${App.voiceHTML()}
        <p class="st-lbl">語音包</p>
        <div class="ob-list">${App.voicePacks().map(k => `<button type="button" class="ob-opt${k.on ? ' on' : ''}" data-vpack="${k.id}" aria-pressed="${k.on}"><span aria-hidden="true">${k.icon}</span><span><b>${esc(k.name)}${k.missing ? `<em class="st-sim">${k.gender === 'm' ? '尚未安裝・點我看怎麼裝' : '沒有女聲'}</em>` : ''}</b><small>${esc(k.desc)}</small></span></button>`).join('')}</div>
        ${App.hasGender && list.length && !App.hasGender('m') ? `<p class="st-note">這台裝置還沒有日文男聲（不會用女聲假裝）。<button type="button" class="btn sm" id="st-mguide">看怎麼安裝男聲</button></p>` : ''}
        <div id="st-clip"></div>
        <p class="st-lbl">指定系統語音</p>
        <select class="st-sel" id="st-vuri"><option value="">自動（依語音包挑選）</option>${list.map(v => { const g = App.vGender ? App.vGender(v) : ''; return `<option value="${esc(v.voiceURI)}"${v.voiceURI === c.voiceURI ? ' selected' : ''}>${g === 'm' ? '👨 ' : g === 'f' ? '👩 ' : ''}${esc(v.name)}${/x-ja[a-z]|smt/i.test(v.voiceURI) && !v.voiceURI.includes(v.name) ? '（' + esc(v.voiceURI.replace(/^.*?(x-[a-z]+|smt\w+).*$/i, '$1')) + '）' : ''}</option>`; }).join('')}</select>
        ${list.some(v => v.voiceURI === c.voiceURI) || !c.voiceURI ? '' : '<p class="st-note">指定的語音在這台裝置找不到，改用自動。</p>'}
        <p class="st-lbl">微調</p>${rng('st-vrate', '速度', c.rate || 1)}${rng('st-vpitch', '音調', c.pitch || 1)}
        <div class="st-vbtns"><button type="button" class="btn primary" id="st-vtry">試聽</button><button type="button" class="btn" id="st-vreset">微調歸零</button></div>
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
      box.innerHTML = `<p class="st-lbl">預錄自然男聲（店員男聲、標準男聲用）</p>
        <div class="st-seg" role="group">${[['random', '隨機'], ['off', '關閉']].map(([v, n]) => `<button type="button" data-clip="${v}" class="${c.clip === v ? 'on' : ''}" aria-pressed="${c.clip === v}">${n}</button>`).join('')}</div>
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
    return `<div class="st-box" id="st-daily"><h2>每天練習時間</h2>
      <p class="st-lbl">每次練習長度</p>${seg('mins', p.mins, [[5, '5 分'], [8, '8 分'], [15, '15 分'], [30, '30 分']])}
      <p class="st-lbl">字詞目標（可以不設）</p>
      <p class="st-note">可不設。設了會依剩下天數算出每天要學幾個字，上課和練習學到的都算，首頁「目前進度」看得到。</p>
      <details class="st-note"><summary>進度怎麼算？</summary>學過幾個占 ${W_WORDS * 100}%、記得多牢占 ${W_FAM * 100}%（複習答對越多次越高）；直接閱讀或聽歌不計入，從中加入並練過的字詞會計入。範圍只決定計哪些字詞，不改你的程度或日檢練習等級。</details>
      ${g ? `<p class="st-goalnow"><b>${esc(goalLine(g))}</b>　已學 ${g.studied}／${g.t.words}・記得多牢 ${Math.round(g.famPct * 100)}%${g.left ? '・每天約 ' + Math.min(30, g.raw) + ' 個' : ''}</p>` : '<p class="st-goalnow">還沒設定目標</p>'}
      ${g && !g.done ? planWarn(g.raw, p.mins) : ''}
      <p class="st-lbl">要學幾個字詞</p>${seg('tw', t.words, [[100, '100'], [300, '300'], [500, '500'], [1000, '1000'], [2000, '2000']])}
      <label class="st-lbl">或自己填<input type="number" id="st-tw" min="10" max="20000" step="10" value="${t.words}" inputmode="numeric"></label>
      <p class="st-lbl">範圍 <small class="muted">只決定目標計哪些字詞；不改左上角的級數</small></p>${seg('ts', t.scope, [['all', '全部'], ['N5', 'N5'], ['N4', 'N4'], ['N3', 'N3'], ['N2', 'N2'], ['N1', 'N1']])}
      <label class="st-lbl">截止日<input type="date" id="st-tu" value="${esc(t.until)}" min="${ymd(new Date())}"></label>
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
    if (c) c.onclick = () => { App.setProfile({ target: null }); App.toast('已取消字詞目標，課程進度不變'); settings(el, { focus: 'daily' }); };
  }
  function settings(el, params) {
    const u = App.state.ui, p = App.profile(), G = window.Game;
    const seg = (name, cur, list) => `<div class="st-seg" role="group">${list.map(([v, n]) => `<button type="button" data-${name}="${v}" class="${cur === v ? 'on' : ''}" aria-pressed="${cur === v}">${n}</button>`).join('')}</div>`;
    const active = el.querySelector('.st-group[open] .st-box')?.id;
    const section = params?.focus === 'daily' ? 'daily' : params?.sec;
    const selected = section ? 'st-' + section : active;
    el.innerHTML = `<section class="st st-index">
      <h1 class="vh">設定</h1>
      ${targetBox(p)}
      <div class="st-box st-lv" id="st-lv"><h2>級數</h2>
        <button type="button" class="st-row" id="st-pick"><span>級數・目的</span><small>${esc(App.LV_NAMES[p.lv] + '・' + modeName())} ›</small></button>
        <p class="st-note">換級數時，讀音和中文提示會一起調整，之後還能自己改。</p>
        <p class="st-note">學過的紀錄都會留著。</p>
        <button type="button" class="btn block" id="st-quiz">做小測驗，看適合哪一級</button>
      </div>
      <div class="st-box" id="st-assist"><h2>讀音</h2>${seg('assist', p.assist, [['full', '全部顯示'], ['some', '只給讀音'], ['none', '不要提示']])}<p class="st-note">考題裡的讀音、中文和答案提示。</p></div>
      <div class="st-box" id="st-look"><h2>字</h2>${seg('fs', u.fs, [['s', '小'], ['m', '標準'], ['l', '大'], ['xl', '特大']])}</div>
      <div class="st-box" id="st-theme"><h2>深色</h2>${seg('theme', u.theme, [['system', '跟手機'], ['light', '淺色'], ['dark', '深色']])}
        <p class="st-lbl">按鈕顏色</p>
        <div class="st-dots">${App.PALETTES.map(k => `<button type="button" class="st-dot${u.palette === k ? ' on' : ''}" data-pal="${k}" aria-pressed="${u.palette === k}"><i></i>${PAL_NAMES[k]}</button>`).join('')}</div>
      </div>
      ${voiceBox()}
      <div class="st-box" id="st-other"><h2>文字與音效</h2>
        <p class="st-lbl">介面文字</p>${seg('jz', (App.state.ui || {}).jz || 'zh', [['zh', '只有中文'], ['mix', '中文＋小字日文'], ['ja', '日文為主']])}<div class="st-rows">
        ${G ? `<button type="button" class="st-row" id="st-sfx">音效<small>${G.sfxOn() ? '開' : '關'}</small></button>` : ''}

      </div>
        <p class="st-lbl">音量（分開調）</p>
        <label class="st-rng"><span>音效<b id="st-vs-v">${Math.round(App.vol('sfx') * 100)}%</b></span><input type="range" id="st-vs" min="0" max="1" step="0.1" value="${App.vol('sfx')}"></label>
        <label class="st-rng"><span>日語發音<b id="st-vt-v">${Math.round(App.vol('tts') * 100)}%</b></span><input type="range" id="st-vt" min="0.1" max="1" step="0.1" value="${App.vol('tts')}"></label>
        <p class="st-lbl">動態效果（粒子、彈跳、搖晃）</p>${seg('motion', u.motion === 'reduce' ? 'reduce' : 'normal', [['normal', '正常'], ['reduce', '減少']])}
      </div>
      <div class="st-box" id="st-remind"><h2>每日提醒</h2>
        <label class="st-lbl">時間<input type="time" id="st-rt" value="${esc(u.remind || '20:00')}"></label>
        <button type="button" class="btn block" id="st-rgo">加到手機行事曆</button>
        <p class="st-note">會下載一個行事曆檔，打開後加入，時間到由手機提醒。要取消就到行事曆刪掉「日語練習」。</p>
      </div>
      <div class="st-box" id="st-danger"><h2>清除進度</h2>
        <button type="button" class="btn block st-danger" id="st-clear">清除全部進度</button>
      </div>
      <p class="st-ver">日語冒險・版本 V${esc(App.VERSION || '')}</p>
    </section>`;
    const q = s => el.querySelector(s);
    el.querySelectorAll('[data-pal]').forEach(b => b.onclick = () => { App.setTheme(null, b.dataset.pal); settings(el); });
    el.querySelectorAll('[data-theme]').forEach(b => b.onclick = () => { App.setTheme(b.dataset.theme); settings(el); });
    el.querySelectorAll('[data-fs]').forEach(b => b.onclick = () => { App.setTheme(null, null, b.dataset.fs); settings(el); });
    q('#st-pick').onclick = pick;
    el.querySelectorAll('[data-assist]').forEach(b => b.onclick = () => { App.setProfile({ assist: b.dataset.assist }); settings(el); });
    el.querySelectorAll('[data-jz]').forEach(b => b.onclick = () => { App.setJz(b.dataset.jz); settings(el); });
    el.querySelectorAll('[data-mins]').forEach(b => b.onclick = () => { App.setProfile({ mins: +b.dataset.mins }); App.toast(`每次練習：${b.dataset.mins} 分鐘`, 'ok'); settings(el, { focus: 'daily' }); });
    bindTarget(el);
    q('#st-quiz').onclick = () => startQuiz(el, { from: 'settings' });
    const sections = [
      ['lv', '程度和學習目的', App.LV_NAMES[p.lv] + '・' + modeName()],
      ['daily', '每天練習時間', (p.mins || 8) + ' 分鐘' + (p.target ? '・' + p.target.words + ' 個字' : '')],
      ['remind', '每日提醒', u.remind || '沒設定'],
      ['look', '字的大小', { s: '小', l: '大', xl: '特大' }[u.fs] || '標準'],
      ['theme', '深色畫面', { light: '淺色', dark: '深色' }[u.theme] || '跟手機'],
      ['assist', '讀音和提示', { some: '只給讀音', none: '不顯示' }[p.assist] || '全部顯示'],
      ['voice', '聲音', ((App.voicePacks && App.voicePacks().find(k => k.on)) || {}).name || ''],
      ['offline', '離線下載', ''],
      ['home', '首頁編輯', ''],
      ['other', '文字與音效', ''],
      ['danger', '清除進度', '']
    ];
    const LINK = { offline: () => App.go('offline'), home: () => { hmEdit = true; App.go('home'); } };
    const footer = q('.st-ver');
    for (const [key, title, note] of sections) {
      if (LINK[key]) { const b = document.createElement('button'); b.type = 'button'; b.className = 'st-link'; b.innerHTML = `<b>${title}</b>${App.ico('go', 'wr-go')}`; b.onclick = LINK[key]; footer.before(b); continue; }
      const box = q('#st-' + key);
      if (!box) continue;
      const group = document.createElement('details');
      group.className = 'st-group';
      group.name = 'preferences';
      group.innerHTML = `<summary><b>${title}</b><small>${esc(note || '')}</small></summary>`;
      box.querySelector('h2')?.remove();
      group.append(box);
      footer.before(group);
      if (box.id === selected) {
        group.open = true;
        if (section) requestAnimationFrame(() => group.scrollIntoView({ block: 'start' }));
      }
    }
    bindVoice(el);
    const sf =q('#st-sfx'); if (sf) sf.onclick = () => { G.toggleSfx(); settings(el); };
    const vs = q('#st-vs'), vt = q('#st-vt');
    vs.oninput = () => { q('#st-vs-v').textContent = Math.round(vs.value * 100) + '%'; }; vs.onchange = () => { App.setVol('sfx', vs.value); if (G) G.sfx('ok'); };
    vt.oninput = () => { q('#st-vt-v').textContent = Math.round(vt.value * 100) + '%'; }; vt.onchange = () => { App.setVol('tts', vt.value); App.speak('こんにちは'); };
    el.querySelectorAll('[data-motion]').forEach(b => b.onclick = () => { App.state.ui.motion = b.dataset.motion === 'reduce' ? 'reduce' : ''; App.save(); App.applyTheme(); settings(el); });
    q('#st-rgo').onclick = () => {
      const [hh, mm] = (q('#st-rt').value || '20:00').split(':'), d = new Date(), z = n => String(n).padStart(2, '0'), day = d.getFullYear() + z(d.getMonth() + 1) + z(d.getDate());
      u.remind = hh + ':' + mm; App.save();
      const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Japanese-Adventure//ZH', 'BEGIN:VEVENT', 'UID:daily-practice@japanese-adventure', `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`, `DTSTART:${day}T${hh}${mm}00`, 'DURATION:PT10M', 'RRULE:FREQ=DAILY', 'SUMMARY:日語練習', 'DESCRIPTION:' + location.origin + location.pathname, 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:日語練習', 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
      const a = document.createElement('a'), url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })); a.href = url; a.download = '日語練習提醒.ics'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
      App.toast('打開下載的檔案，加入行事曆', 'ok');
    };

    q('#st-clear').onclick = () => {
      if (!clearArmed) { clearArmed = true; App.toast('⚠️ 會清除 XP、複習紀錄、所有進度。再點一次確定'); setTimeout(() => { clearArmed = false; }, 3000); return; }
      clearArmed = false; App.resetAll();
    };
  }


  App.register('home', { title: '首頁', icon: '🏠', nav: true, navOrder: 1, render });
  App.register('today', { title: '今日練習', icon: '▶', nav: false, navParent: 'home', render: lesson });
  App.register('settings', { title: '設定', icon: '⚙️', nav: false, navParent: 'me', render: settings });
  window.Home = { startNext, review, modeName, pick, render, settings, onboard, lazy, need, needSrc, loadCSS };
})();
