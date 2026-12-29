/* =========================================================
   日語冒險 — 核心框架 core.js
   提供：App（路由/存檔/經驗值/工具）、Tracker（不會清單）
   其他模組只透過這裡公開的 API 溝通，不得直接改 localStorage。
   ========================================================= */
(function () {
  const KEY = 'jpQuest.v1';
  // App 版本（V主.次.修）：和 sw.js 的 VERSION（'jpq-v' + 版本）必須一致，tools/check-version.mjs 會檢查；規則見 CONTRACT.md「版本編號」
  const APP_VERSION = '3.58.0';
  const SCHEMA = 2;
  const MIGS = [];
  const DEF = { v: SCHEMA, xp: 0, cleared: {}, learn: {}, log: [], streak: { last: null, days: 0, freezeWeek: null }, sceneDone: {} };
  const fresh = () => JSON.parse(JSON.stringify(DEF));
  /* ---- 單一程度 profile（取代 world.lv、trip.level、L1–L4）與外觀 ui ---- */
  const LV_IDS = ['zero', 'n5', 'n4', 'n3', 'n2', 'n1'];
  const LV_NAMES = { zero: '入門', n5: 'N5', n4: 'N4', n3: 'N3', n2: 'N2', n1: 'N1' };   // V3.48.0 級數只有這一套說法（入門、N5–N1）
  const LV_HINT = { N5: '日檢入門', N4: '初級會話', N3: '日常對話', N2: '進階閱讀', N1: '高階閱讀' };
  const LV_DESC = { zero: '從五十音開始，每個字都有讀音和中文', n5: '看得懂假名，想學旅行常用句', n4: '會說簡單的句子，想更自然', n3: '能日常對話，想聽懂店員的各種說法', n2: '能用敬語，想練交涉與正式場合', n1: '幾乎沒問題，想挑戰言外之意' };
  const ASSIST_DEF = { zero: 'full', n5: 'full', n4: 'some', n3: 'some', n2: 'none', n1: 'none' };   // N3 仍給讀音（N2 以上漢字多），中文收在提示
  const OLD2LV = { K0: 'zero', N5: 'n5', N4: 'n4', N3: 'n3', N2: 'n2', N1: 'n1' };
  const PALETTES = ['mono', 'coral', 'sakura', 'matcha', 'ocean', 'lavender'];
  const UI_KEY = 'jpQuest.ui';
  function normProfile(p) {
    p = p && typeof p === 'object' ? p : {};
    if (!LV_IDS.includes(p.lv)) p.lv = 'zero';
    if (!Array.isArray(p.goals) || !p.goals.length) p.goals = ['travel'];
    if (!['full', 'some', 'none'].includes(p.assist)) p.assist = ASSIST_DEF[p.lv];
    // 每日目標（使用者自訂）：mins＝每天幾分鐘（今日課長度、每日任務量都依這個調）；fresh＝每天新學幾個（null＝依程度自動）
    if (![5, 8, 15, 30].includes(p.mins)) p.mins = 8;
    if (p.fresh != null && !(Number.isInteger(p.fresh) && p.fresh >= 0 && p.fresh <= 15)) p.fresh = null;
    // 字詞目標（可選；沒設也有今日練習）：{words 目標字詞量, scope 'all'|'N5'…'N1', until 截止日 YYYY-MM-DD, since 設定日}
    const t = p.target;
    if (t && !(t && Number.isInteger(t.words) && t.words >= 10 && t.words <= 20000 && /^\d{4}-\d{2}-\d{2}$/.test(String(t.until || '')) && ['all', 'N5', 'N4', 'N3', 'N2', 'N1'].includes(t.scope))) p.target = null;
    return p;
  }
  // 舊存檔：冒險世界有進度就用 world.lv，否則用舊旅程 trip.level；都沒有＝新玩家（要做首次定位）
  function profileFromOld(st) {
    const wl = st.world && OLD2LV[st.world.lv], tl = st.trip && OLD2LV[st.trip.level];
    const worldUsed = st.world && (st.world.at || Object.keys(st.world.stamps || {}).length);
    const lv = (worldUsed && wl) || tl || wl || null;
    // 舊玩家已有 XP（玩過舊版其他模組）也視為已定位，不再要求重選程度
    return normProfile({ lv: lv || 'zero', placed: !!lv || (Number(st.xp) > 0) });
  }
  // 舊模組暫時還讀 world.lv／trip.level：一律由 profile 同步過去（程度不再分開存）
  function syncOld(st) {
    const p = st.profile, up = p.lv === 'zero' ? 'N5' : p.lv.toUpperCase();
    if (st.world && typeof st.world === 'object') st.world.lv = up;
    if (st.trip && typeof st.trip === 'object' && st.trip.level) st.trip.level = p.lv === 'zero' ? 'K0' : up;
  }
  // 存檔升級：舊版缺欄位補齊、型別修正
  function migrate(o) {
    const st = Object.assign(fresh(), o && typeof o === 'object' ? o : {});
    st.xp = Number.isFinite(+st.xp) ? Math.max(0, Math.round(+st.xp)) : 0;   // 字串、NaN、負數 → 修正，避免 S.xp += n 變成字串相加
    if (Array.isArray(st.cleared)) st.cleared = {};
    if (st.tracked != null && !Array.isArray(st.tracked)) delete st.tracked;   // 舊不會清單：由 learn.js 遷移到 learn
    if (!st.learn || typeof st.learn !== 'object' || Array.isArray(st.learn)) st.learn = {};
    if (!Array.isArray(st.log)) st.log = [];
    ['cleared', 'sceneDone'].forEach(k => { if (!st[k] || typeof st[k] !== 'object') st[k] = {}; });
    if (!st.streak || typeof st.streak !== 'object') st.streak = fresh().streak;
    if (typeof st.streak.days !== 'number') st.streak.days = 0;
    if ((st.v || 1) < 2 && st.tracked) st.tracked.forEach(t => { if (t && t.due == null) t.due = 0; });   // v1 → v2：不會清單加複習排程
    if (!st.profile || typeof st.profile !== 'object') st.profile = profileFromOld(st); else normProfile(st.profile);
    if (!st.profile.placed && st.xp > 0) st.profile.placed = true;
    syncOld(st);
    st.ui = Object.assign({ theme: 'system', palette: 'mono', fs: 'm' }, st.ui && typeof st.ui === 'object' ? st.ui : {});
    if (!['system', 'light', 'dark'].includes(st.ui.theme)) st.ui.theme = 'system';
    if (!PALETTES.includes(st.ui.palette) || (!st.ui.v3 && st.ui.palette === 'coral')) st.ui.palette = 'mono';   // V3.52.0 新預設：原本用舊預設（珊瑚）的換成黑白一次，之後自己選的不動
    st.ui.v3 = 1;
    if (!['s', 'm', 'l', 'xl'].includes(st.ui.fs)) st.ui.fs = 'm';
    // 交接包（V3.32.0 本機版）的個人備註 App.state.wordNotes {id:{text,jp,kana,zh}} → 併入 S.wnote（jp|kana）；同一字兩邊都有就合併文字，不丟任何一邊
    if (st.wordNotes && typeof st.wordNotes === 'object' && !Array.isArray(st.wordNotes)) {
      if (!st.wnote || typeof st.wnote !== 'object' || Array.isArray(st.wnote)) st.wnote = {};
      Object.values(st.wordNotes).forEach(n => {
        if (!n || !n.jp || !String(n.text || '').trim()) return;
        const k = String(n.jp) + '|' + String(n.kana || ''), t = String(n.text).trim(), o = st.wnote[k];
        st.wnote[k] = o ? Object.assign({}, o, { t: o.t.includes(t) ? o.t : (o.t + ' ／ ' + t).slice(0, 2000) }) : { t: t.slice(0, 2000), jp: String(n.jp), kana: String(n.kana || ''), zh: String(n.zh || '').slice(0, 120), at: Date.now() };
      });
      delete st.wordNotes;
    }
    st.v = SCHEMA;
    MIGS.forEach(f => { try { f(st); } catch (e) { console.error(e); } });   // 其他模組的存檔遷移（learn.js）
    return st;
  }
  const hasProgress = st => !!(st && (st.xp || Object.keys(st.learn || {}).length || (st.tracked || []).length));
  const LS = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { } }, del(k) { try { localStorage.removeItem(k); } catch (e) { } } };
  let S;
  try { S = migrate(JSON.parse(LS.get(KEY) || '{}')); }
  catch (e) { S = fresh(); }

  // 等級門檻：第 n 級需要 LEVELS[n-1] XP
  const LEVELS = [0, 60, 150, 280, 450, 670, 940, 1260, 1640, 2080, 2600, 3200, 3900, 4700, 5600];
  // 稱號依目的與程度：零基礎（還在學假名）用五十音稱號；其他依第一個目的；沒有目的用中性稱號
  const TITLE_SETS = {
    kana: ['五十音新手', '五十音學徒', '假名見習生', '片假名探險家', '日語起步者', '單字收集者', '句子練習生', '日常會話新秀', '日語旅人', '溝通小達人', '日本通', '準日本人', '日語達人', '日語大師', '傳說學習者'],
    travel: ['新手旅人', '點餐入門', '問路小幫手', '車站通', '便利商店常客', '拉麵達人', '電車通勤者', '購物高手', '觀光老手', '日語旅人', '街頭溝通王', '日本通', '準日本人', '日語大師', '傳說旅人'],
    exam: ['日檢起步', '單字收集者', '文法入門', '穩紮穩打', '讀解挑戰者', '聽解練習生', '模擬考常客', '文法達人', '讀解高手', '日檢衝刺者', '合格候補', '日檢老手', '準合格者', '日檢大師', '傳說考生'],
    work: ['商務新人', '名片交換者', '敬語入門', '電話應對者', 'Email 寫手', '會議參與者', '客戶接待者', '報連相達人', '簡報能手', '談判新秀', '商務溝通者', '職場日語通', '部門骨幹', '商務大師', '傳說社長'],
    fun: ['歌詞新手', '跟唱入門', '歌詞解讀者', '字幕挑戰者', '新聞初讀者', '卡拉 OK 常客', '動漫通', '歌詞翻譯者', '新聞讀者', 'J-pop 達人', '日本文化通', '準日本人', '日語達人', '日語大師', '傳說歌手'],
    any: ['日語新手', '日語學習者', '每日練習者', '單字收集者', '句子練習生', '穩定進步中', '日語溝通者', '日語好手', '閱讀達人', '日語進階者', '日語高手', '日本通', '準日本人', '日語大師', '傳說學習者']
  };

  const KANA_SEION = 'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん';
  function titleKey() {
    const p = (S && S.profile) || {}, g = Array.isArray(p.goals) && p.goals[0];
    if ((p.lv || 'zero') === 'zero') {
      const L = window.Learn && Learn.kanaLearned ? Learn.kanaLearned().length : [...KANA_SEION].filter(c => ((S.kanaL || {}).h || []).includes(c)).length;
      if (L < 46) return 'kana';
    }
    return TITLE_SETS[g] ? g : 'any';
  }
  const titles = () => TITLE_SETS[titleKey()];


  function levelOf(xp) { let l = 1; for (let i = 1; i < LEVELS.length; i++) if (xp >= LEVELS[i]) l = i + 1; return l; }

  const listeners = [];
  /* ---- 存檔：本機 localStorage ＋ 雲端（Claude 網站 db：data/users/<id>/save） ---- */
  const lsOK = (() => { try { localStorage.setItem('__t', '1'); localStorage.removeItem('__t'); return true; } catch (e) { return false; } })();
  const CL = { ref: null, status: lsOK ? 'local' : 'none', busy: false, dirty: false, timer: null };
  function cloudPush() {
    if (!CL.ref) return;
    if (CL.busy) { CL.dirty = true; return; }
    CL.busy = true; CL.dirty = false;
    CL.ref.set({ s: JSON.stringify(S), t: S._t || Date.now() })
      .then(() => { CL.status = 'cloud'; })
      .catch(e => { if (e && e.code === 'invalid_argument') { CL.ref = null; } CL.status = lsOK ? 'local' : 'none'; })
      .finally(() => { CL.busy = false; renderNav(); if (CL.dirty) cloudPush(); });
  }
  /* ---- IndexedDB：存檔備援（localStorage 被清掉時可救回）＋給大型資料用的 key-value 儲存 App.idb ---- */
  const IDB = (() => {
    let dbp = null;
    const open = () => dbp || (dbp = new Promise((res, rej) => {
      try { const r = indexedDB.open('jpQuest', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }
      catch (e) { rej(e); }
    }));
    const tx = (mode, fn) => open().then(db => new Promise((res, rej) => { const t = db.transaction('kv', mode), rq = fn(t.objectStore('kv')); t.oncomplete = () => res(rq && rq.result); t.onerror = () => rej(t.error); }));
    // entries()：全部 key-value（備份用；'save' 是存檔備援本身，不重複放）
    const entries = () => open().then(db => new Promise((res, rej) => {
      const out = {}, t = db.transaction('kv', 'readonly'), rq = t.objectStore('kv').openCursor();
      rq.onsuccess = () => { const c = rq.result; if (c) { if (c.key !== 'save' && c.key !== 'undo') out[c.key] = c.value; c.continue(); } };
      t.oncomplete = () => res(out); t.onerror = () => rej(t.error);
    })).catch(() => null);   // 讀取失敗回 null（R10 daily-life：不能和「成功但空」混成 {}）
    return { get: k => tx('readonly', s => s.get(k)).catch(() => undefined), set: (k, v) => tx('readwrite', s => s.put(v, k)).catch(() => { }), del: k => tx('readwrite', s => s.delete(k)).catch(() => { }), entries };
  })();
  let idbT = null;
  function save() {
    S._t = Date.now();
    LS.set(KEY, JSON.stringify(S));
    clearTimeout(idbT); idbT = setTimeout(() => IDB.set('save', JSON.stringify(S)), 800);
    if (CL.ref) { clearTimeout(CL.timer); CL.timer = setTimeout(cloudPush, 1500); }
    listeners.forEach(f => { try { f(S); } catch (e) { console.error(e); } });
  }
  async function cloudInit() {
    try {
      if (!(window.claude && typeof claude.use === 'function')) return;
      const db = await claude.use('db'), u = await claude.use('user');
      if (!db || !u) return;
      const id = await u.id(); if (!id) return;
      const ref = db.doc('data/users/' + id + '/save');
      const snap = await Promise.race([ref.get(), new Promise((_, r) => setTimeout(() => r(new Error('timeout')), 10000))]);
      CL.ref = ref;
      const d = snap.exists ? snap.data() : null;
      if (d && d.s && (d.t || 0) > (S._t || 0)) {
        try { S = migrate(JSON.parse(d.s)); LS.set(KEY, JSON.stringify(S)); CL.status = 'cloud'; applyTheme(); render(); toast('☁️ 已載入雲端存檔', 'ok'); } catch (e) { }
      } else if (hasProgress(S) || Object.keys(S.cleared).length) cloudPush();
      else CL.status = 'cloud';
      renderNav();
    } catch (e) { }
  }

  // 連續學習天數：用本地日期；真的有練習（拿到 XP）才算；每週 1 次斷一天自動保護
  const dayKey = d => { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const dayAgo = n => dayKey(new Date(Date.now() - n * 864e5));
  const weekKey = () => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return dayKey(d); };
  function touchStreak() {
    const st = S.streak, today = dayKey();
    if (st.last === today) return;
    if (st.last === dayAgo(1)) st.days++;
    else if (st.last === dayAgo(2) && st.days > 0 && st.freezeWeek !== weekKey()) { st.days++; st.freezeWeek = weekKey(); setTimeout(() => toast('🧊 連勝保護：昨天沒練，幫你保住了（每週 1 次）', 'ok'), 1200); }
    else st.days = 1;
    st.last = today;
  }
  // 連勝狀態：done 今天已練；risk 今天還沒練、再不練會斷
  function streakInfo() {
    const st = S.streak, today = dayKey();
    const alive = st.last === today || st.last === dayAgo(1) || (st.last === dayAgo(2) && st.freezeWeek !== weekKey());
    const days = alive ? st.days || 0 : 0;
    return { days, done: st.last === today, risk: days > 0 && st.last !== today };
  }

  /* ---------------- 工具 ---------------- */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  /* 讀音一律標在字的上方，不另外列一行（V3.52.1）
     - 只標漢字、數字和英文字母（ICカード 的 IC）；平假名、片假名、標點不標
     - rubySegs：拆成 [[文字, 讀音或空字串], …]。以句子裡的假名當定位點，把讀音分給各段漢字
     - 對不起來的長句改用斷詞（JPText 已載入時），仍不行就只顯示原文
     - cuts：可換行的詞組陣列（大字、手冊用），換行點落在讀音段中間時略過 */
  const RB_K = 'ぁ-ゖァ-ヴヷ-ヺー', RB_P = '\\s、。！？!?,.・「」『』（）()〜～~…：:／/';
  const RB_NEED = /[㐀-鿿々〆ヶヵ0-9０-９A-Za-zＡ-Ｚａ-ｚ]/, RB_RUN = new RegExp(`[${RB_K}]+|(?:[0-9０-９]+(?:[,.，．][0-9０-９]+)*|[^${RB_K}${RB_P}])+|[${RB_P}]+`, 'g');
  const RB_ISK = new RegExp(`^[${RB_K}]`), RB_ISP = new RegExp(`^[${RB_P}]`), RB_PG = new RegExp(`[${RB_P}]`, 'g');
  const RB_KNOWN = { 部屋: 'へや', 日本語: 'にほんご', 日本: 'にほん' };   // 讀音特別短、後面又接同音助詞的詞：直接指定
  const hira = s => String(s).replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
  // 一段文字配一段讀音：兩邊相同的頭尾（3番／3ばん 的 3）不標
  function rubyPair(t, y) {
    let a = 0, b = 0; const h = hira(t);
    while (a < t.length - 1 && a < y.length - 1 && h[a] === y[a]) a++;
    while (b < t.length - a - 1 && b < y.length - a - 1 && h[t.length - 1 - b] === y[y.length - 1 - b]) b++;
    const m = t.slice(a, t.length - b), r = y.slice(a, y.length - b);
    return [[t.slice(0, a), ''], [m, RB_NEED.test(m) && r !== hira(m) ? r : ''], [t.slice(t.length - b), '']].filter(x => x[0]);
  }
  function rubySegs(S, R) {
    S = String(S || ''); if (!R || !RB_NEED.test(S) || /[㐀-鿿]/.test(R)) return [[S, '']];   // 讀音裡有漢字＝拿到的是中文，不是讀音：不標
    const lit = x => RB_ISK.test(x) || RB_ISP.test(x), run = S.match(RB_RUN) || [];
    const full = hira(/[（(]/.test(S) ? R : String(R).replace(/[（(][^）)]*[）)]/g, '')).replace(/([0-9０-９])[,，](?=[0-9０-９])/g, '$1').replace(/\s/g, ''), r = full.replace(RB_PG, '');
    // 所有切法裡選每個漢字讀音長度最平均的一種（昨日の朝＝きのう／あさ，不是 き／うのあさ）；讀音不會用 ん、っ、小字開頭
    const fit = (txt, rn) => {
      const memo = new Map(), isP = c => c && RB_ISP.test(c);
      const at = (i, p) => {
        const id = i * 512 + p; if (memo.has(id)) return memo.get(id);
        let best = null; const x = rn[i];
        if (i === rn.length) { while (isP(txt[p])) p++; best = p >= txt.length ? { c: 0 } : null; }
        else if (RB_ISK.test(x)) { const h = hira(x); if (txt.startsWith(h, p)) { const n = at(i + 1, p + h.length); best = n && { c: n.c, y: '', n }; } }
        else if (RB_ISP.test(x)) { let e = p; while (isP(txt[e])) e++; const n = at(i + 1, e); best = n && { c: n.c, y: txt.slice(p, e), n }; }
        else if (!/[んっーゃゅょぁぃぅぇぉ]/.test(txt[p] || 'っ')) for (let L = 1; L <= x.length * 6 + 4 && p + L <= txt.length && !isP(txt[p + L - 1]); L++) {
          const n = at(i + 1, p + L), c = n && n.c + (/[0-9０-９]/.test(x) ? .5 : RB_KNOWN[x] === txt.slice(p, p + L) ? 0 : (L / x.length - 1.9) ** 2 * x.length); if (n && (!best || c < best.c)) best = { c, y: txt.slice(p, p + L), n };
        }
        memo.set(id, best); return best;
      };
      let m = at(0, 0); if (!m) return null;
      const got = rn.map(() => { const y = m.y; m = m.n; return y; });
      // 漢字、漢字 而讀音沒寫標點：切在哪裡不確定，不猜，併成一段標
      const i = rn.findIndex((x, j) => j && rn[j + 1] && RB_ISP.test(x) && !got[j] && !lit(rn[j - 1]) && !lit(rn[j + 1]));
      if (i > 0) return fit(txt.replace(RB_PG, ''), [...rn.slice(0, i - 1), rn[i - 1] + rn[i] + rn[i + 1], ...rn.slice(i + 2)]);
      return rn.flatMap((x, j) => lit(x) ? [[x, '']] : rubyPair(x, got[j]));
    };
    const hit = fit(full, run) || fit(r, run);
    if (hit) return hit;
    if (S.length > 10) {
      try { if (window.JPText && JPText.tokenize) { const o = JPText.tokenize(S).flatMap(t => t.kana && !/[㐀-鿿]/.test(t.kana) ? rubySegs(t.s, t.kana) : [[t.s, '']]); if (o.map(x => x[0]).join('') === S) return o; } } catch (e) { }
      return [[S, '']];
    }
    // 讀音有連濁等變化（醤油タレ＝しょうゆだれ）：頭尾相同的假名不標，中間整段標
    const h = hira(S); let a = 0, b = 0;
    while (a < S.length && (RB_ISP.test(S[a]) || h[a] === r[a] && !RB_NEED.test(S[a]))) a++;
    let e = S.length; while (e > a && RB_ISP.test(S[e - 1])) e--;
    const lead = (S.slice(0, a).match(RB_PG) || []).length, ra = a - lead;
    while (b < e - a && b < r.length - ra && h[e - 1 - b] === r[r.length - 1 - b] && !RB_NEED.test(S[e - 1 - b])) b++;
    const mid = S.slice(a, e - b), mr = r.slice(ra, r.length - b);
    return mid && mr ? [[S.slice(0, a), ''], [mid, mr], [S.slice(e - b), '']].filter(x => x[0]) : [[S, '']];
  }
  // 羅馬字只給零基礎或開「全部提示」的人看；其他人只看漢字上方的讀音
  const showRoma = () => { try { const p = profile(); return p.lv === 'zero' || p.assist === 'full'; } catch (e) { return true; } };
  function ruby(S, R, cuts) {
    const at = new Set(); if (cuts) { let n = 0; cuts.forEach(x => { if (n) at.add(n); n += x.length; }); }
    let i = 0;
    return rubySegs(S, R).map(([t, y]) => {
      let h = at.has(i) ? '<wbr>' : '';
      if (y) { i += t.length; return h + `<ruby>${esc(t)}<rt>${esc(y)}</rt></ruby>`; }
      for (let k = 0; k < t.length; k++) h += (k && at.has(i + k) ? '<wbr>' : '') + esc(t[k]);
      i += t.length; return h;
    }).join('');
  }
  const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const sample = (a, n) => shuffle(a).slice(0, n);

  // 日文語音：voiceOK() → true 有／false 沒有／null 還不知道（語音清單尚未載入）
  const jaVoice = () => { try { return speechSynthesis.getVoices().find(v => /^ja|jpn|japan/i.test(v.lang + ' ' + v.name)) || null; } catch (e) { return null; } };
  function voiceOK() {
    if (!window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') return false;
    let n = 0; try { n = speechSynthesis.getVoices().length; } catch (e) { }
    return n ? !!jaVoice() : (Date.now() - T0 > 3000 ? false : null);
  }
  const T0 = Date.now();
  let warned = false;
  const VOICE_TIP = '🔇 這台裝置沒有<b>日文語音</b>，聽力題會改成看文字。<details class="vw-how"><summary>怎麼安裝日文語音</summary>Android「設定→語言→文字轉語音→Google 語音→安裝日文」；iPhone「設定→輔助使用→朗讀內容→聲音→日文」；Windows「設定→時間與語言→語音→新增日文」。</details>';   // V3.36.3：安裝步驟收合，不佔半個畫面
  function voiceWarn() {
    if (voiceOK() !== false) return;
    const inline = document.querySelector('.ac-voice');
    if (inline) {
      inline.textContent = '這台裝置沒有日文語音，可以先看文字練習。';
      inline.hidden = false;
      return;
    }
    if (warned) return;
    warned = true;
    toast('沒有日文語音，聽力題會改用文字。');
  }
  function voiceHTML() { return voiceOK() === false ? `<div class="voice-warn">${VOICE_TIP}</div>` : ''; }
  /* ---- 語音包：S.voice = {pack, voiceURI, rate, pitch}（rate／pitch 是使用者微調倍率，預設 1） ---- */
  const VOICE_PACKS = [
    { id: 'std_f', icon: '👩', name: '標準女聲', desc: '清楚自然的女聲', g: 'f', rate: 1, pitch: 1 },
    { id: 'std_m', icon: '👨', name: '標準男聲', desc: '沉穩的男聲', g: 'm', rate: 1, pitch: 1 },
    { id: 'slow', icon: '🐢', name: '慢速教學', desc: '0.7 倍速，逐句停頓', g: 'f', rate: 0.7, pitch: 1, chunk: true },
    { id: 'news', icon: '📺', name: '播音員', desc: '略快、音調平穩', g: '', rate: 1.15, pitch: 0.95 },
    { id: 'kid', icon: '🧒', name: '可愛童聲', desc: '高音調、活潑', g: 'f', rate: 1.05, pitch: 1.6 },
    { id: 'elder', icon: '👴', name: '長輩友善', desc: '慢速＋畫面大字提示', g: 'f', rate: 0.75, pitch: 0.95, chunk: true, cap: true }
  ];
  const V_F = /haruka|ayumi|nanami|kyoko|o-?ren|sayaka|mizuki|aoi|shiori|mayu|nanako|female|女/i;
  const V_M = /ichiro|keita|otoya|hattori|takumi|daichi|naoki|kenji|male|男/i;
  // Android（Google TTS）名稱都叫「日本語」：看 voiceURI 的聲線代碼（ja-jp-x-jac／jad＝男、jab／htm＝女）；Samsung SMTm／SMTf
  const U_M = /x-ja[cd]\b|x-ja[cd]-|smtm\d|[-_]male|#male/i, U_F = /x-jab|x-htm|smtf\d|[-_]female|#female/i;
  const vGender = v => { const n = v.name || '', u = v.voiceURI || ''; return V_F.test(n) ? 'f' : V_M.test(n) ? 'm' : U_M.test(u) ? 'm' : U_F.test(u) ? 'f' : /google|android/i.test(n + ' ' + u) ? 'f' : ''; };
  // 自然度排序：雲端／神經網路語音（Edge「Online (Natural)」、Android network、iOS 加強版）優先，精簡版最後；不用調音調冒充男聲
  const vQual = v => { const t = (v.name || '') + ' ' + (v.voiceURI || ''); return (/natural|neural|online|network|enhanced|premium|siri/i.test(t) ? 0 : 2) + (/compact|local|eloquence/i.test(t) ? 1 : 0); };
  const clampN = (x, a, b, d) => { x = +x; return Number.isFinite(x) ? Math.min(b, Math.max(a, x)) : d; };
  function vcfg() {
    const v = S.voice && typeof S.voice === 'object' ? S.voice : (S.voice = {});
    if (!VOICE_PACKS.some(p => p.id === v.pack)) v.pack = 'std_f';
    if (typeof v.voiceURI !== 'string') v.voiceURI = '';
    v.rate = clampN(v.rate, 0.5, 1.5, 1); v.pitch = clampN(v.pitch, 0.5, 1.5, 1);
    return v;
  }
  const jaVoices = () => { try { return speechSynthesis.getVoices().filter(v => /^ja|jpn|japan/i.test(v.lang + ' ' + v.name)).map((v, i) => [v, i]).sort((a, b) => vQual(a[0]) - vQual(b[0]) || a[1] - b[1]).map(x => x[0]); } catch (e) { return []; } };
  // 依語音包挑語音：指定語音 > 同性別 > 任何日文語音。找不到同性別的就照實標 missing（不用音調假裝男聲／女聲）
  function pickVoice(pk, uri) {
    const all = jaVoices();
    if (uri) { const v = all.find(x => x.voiceURI === uri); if (v) return { voice: v, missing: false }; }
    if (!pk.g) return { voice: all[0] || null, missing: false };
    const m = all.find(x => vGender(x) === pk.g);
    return m ? { voice: m, missing: false } : { voice: all[0] || null, missing: all.length > 0 };
  }
  // 這台裝置有沒有真的日文男聲／女聲
  const hasGender = g => jaVoices().some(v => vGender(v) === g);
  const MALE_TIP = '這台裝置沒有日文男聲。Android：設定 › 文字轉語音輸出 › Google 語音服務 › 安裝語音資料 › 日本語，下載後選男聲（聲音 III／IV）；Windows：設定 › 時間與語言 › 語音 › 新增「日本語」（內含男聲 Ichiro）；Edge 瀏覽器內建男聲 Keita；iPhone：設定 › 輔助使用 › 朗讀內容 › 聲音 › 日文，下載 Otoya';
  // 沒有男聲時：依裝置給安裝步驟（不拿女聲調音調冒充）
  function maleGuide(onDone) {
    const ua = navigator.userAgent || '', os = /android/i.test(ua) ? 'and' : /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1) ? 'ios' : /windows/i.test(ua) ? 'win' : /mac os/i.test(ua) ? 'mac' : '';
    const G = {
      and: ['Android 手機', ['設定 › 系統 › 語言與輸入 › 文字轉語音輸出', '「偏好的引擎」選 Google 語音服務（三星手機請從三星 TTS 改成 Google）', '按 ⚙ › 安裝語音資料 › 日本語 › 下載', '回到本 App，設定 › 語音「指定系統語音」選標 👨 的聲音']],
      ios: ['iPhone／iPad', ['設定 › 輔助使用 › 朗讀內容 › 聲音 › 日本語', '下載 Otoya（加強版）或 Hattori', '回到本 App 重新整理']],
      win: ['Windows 電腦', ['最自然：用 Microsoft Edge 開本站，內建自然男聲 Keita（Online Natural）', '或：設定 › 時間與語言 › 語音 › 新增語音 › 日本語（含男聲 Ichiro）']],
      mac: ['Mac', ['系統設定 › 輔助使用 › 朗讀內容 › 系統聲音 › 管理聲音', '勾選日文 Otoya（加強版）下載', '回到本 App 重新整理']]
    };
    const one = G[os], list = one ? [one] : Object.values(G);
    modal(`<h2>👨 這台裝置還沒有日文男聲</h2><p class="muted">本 App 用裝置內建的語音朗讀，不會拿女聲降低音調假裝男聲。照下面步驟裝一次（免費、約 1 分鐘），就有自然的男聲。</p>
      ${list.map(([n, st]) => `<h3>${n}</h3><ol>${st.map(x => `<li>${esc(x)}</li>`).join('')}</ol>`).join('')}`,
      [{ label: '🔄 我裝好了，重新偵測', cls: 'primary', onClick: () => { const ok = hasGender('m'); toast(ok ? '✅ 找到男聲了' : '還沒偵測到男聲：裝好後請重新整理頁面', ok ? 'ok' : ''); onDone && onDone(ok); } }, { label: '關閉' }]);
  }
  // 店員等角色用：指定性別挑真的語音（不調音調冒充）；rate／pitch 是角色的小幅倍率，最後再乘使用者微調
  function voiceFor(o) {
    o = o || {};
    const c = vcfg(), all = jaVoices(), g = o.g === 'm' ? 'm' : 'f';
    const pref = c.voiceURI && all.find(x => x.voiceURI === c.voiceURI && vGender(x) === g);
    const v = pref || all.find(x => vGender(x) === g) || null;
    return { voice: v || all[0] || null, missing: !v, g, rate: clampN((o.rate || 0.85) * c.rate, 0.1, 3, 0.85), pitch: clampN((o.pitch || 1) * c.pitch, 0, 2, 1) };
  }
  function voicePacks() {
    const c = vcfg();
    return VOICE_PACKS.map(p => ({ id: p.id, icon: p.icon, name: p.name, desc: p.desc, gender: p.g, rate: p.rate, pitch: p.pitch, on: c.pack === p.id, missing: pickVoice(p, '').missing }));
  }
  function setVoice(patch) {
    const c = vcfg();
    if (patch && typeof patch === 'object') ['pack', 'voiceURI', 'rate', 'pitch'].forEach(k => { if (k in patch) c[k] = patch[k]; });
    vcfg(); save();
    document.dispatchEvent(new CustomEvent('voicechange', { detail: Object.assign({}, S.voice) }));
    return Object.assign({}, S.voice);
  }
  // 給自己建 SpeechSynthesisUtterance 的模組用：u.voice = t.voice; u.rate = 原本速度 × t.rate; u.pitch = t.pitch
  function ttsVoice(baseRate) {
    const c = vcfg(), pk = VOICE_PACKS.find(p => p.id === c.pack), r = pickVoice(pk, c.voiceURI);
    const pitch = pk.pitch * c.pitch;
    return { voice: r.voice, rate: clampN((baseRate || 1) * pk.rate * c.rate, 0.1, 3, 1), pitch: clampN(pitch, 0, 2, 1), missing: r.missing, pack: pk.id, chunk: !!pk.chunk, caption: !!pk.cap };
  }
  /* ---- 預錄自然男聲（data/voice/voices.json＋data/voice/<id>.json 句子雜湊清單；音檔 audio/voice/<id>/<雜湊>.mp3）
     S.voice.clip：'random'（預設：排除不要的、其餘隨機，每個店家固定一位）｜聲音 id｜'off'；S.voice.clipNo：不要的聲音 id 陣列。
     只用在男聲（店員男聲、標準男聲語音包）；沒錄到的句子照常用裝置語音 ---- */
  const vhash = s => { s = String(s).normalize('NFKC').trim(); let h = 0x811c9dc5; for (const c of s) { h ^= c.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); };
  const CLIP = { voices: null, idx: {}, set: {}, p: null, au: null, pickKey: '', pick: '', req: 0, blob: {} };
  function clipLoad() {
    return CLIP.p || (CLIP.p = fetch('data/voice/voices.json').then(r => r.ok ? r.json() : []).then(v => { CLIP.voices = Array.isArray(v) ? v : []; return CLIP.voices; }).catch(() => (CLIP.voices = [])));
  }
  const clipIdx = id => CLIP.idx[id] || (CLIP.idx[id] = fetch('data/voice/' + id + '.json').then(r => r.ok ? r.json() : []).then(a => (CLIP.set[id] = new Set(a))).catch(() => (CLIP.set[id] = new Set())));
  function clipCfg() { const c = vcfg(); if (typeof c.clip !== 'string') c.clip = 'random'; if (!Array.isArray(c.clipNo)) c.clipNo = []; return c; }
  function clipVoice() {
    const c = clipCfg(), V = CLIP.voices || [];
    if (c.clip === 'off' || !V.length) return null;
    const fixed = V.find(v => v.id === c.clip); if (fixed) return fixed;
    const ok = V.filter(v => !c.clipNo.includes(v.id)); if (!ok.length) return null;
    const key = JSON.stringify(CUR || {});   // 同一頁（同一家店）固定同一位店員
    if (CLIP.pickKey !== key || !ok.some(v => v.id === CLIP.pick)) { CLIP.pickKey = key; CLIP.pick = ok[Math.floor(Math.random() * ok.length)].id; }
    return ok.find(v => v.id === CLIP.pick);
  }
  // V3.36.0 iOS：播放一定要在點擊當下同步呼叫（先 await 下載再播會被擋，退回的裝置語音也會無聲）。
  //   開頁後背景預載聲音清單與句子索引 → 點擊時同步判斷有沒有預錄 → 用同一個已解鎖的 <audio> 直接播網址；沒有就同步改用裝置語音。
  // 別名（data/voice/alias.json）：畫面用假名或少了句尾標點念的句子，對到已錄的漢字句（手冊、店員多半念 kana）
  const clipAlias = () => CLIP.ap || (CLIP.ap = fetch('data/voice/alias.json').then(r => r.ok ? r.json() : {}).then(o => (CLIP.alias = o || {})).catch(() => (CLIP.alias = {})));
  function clipWarm() { clipAlias(); clipLoad().then(V => V.forEach(v => clipIdx(v.id))).catch(() => { }); }
  const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
  function audioEl() { if (!CLIP.au) { CLIP.au = new Audio(); CLIP.au.preload = 'auto'; try { CLIP.au.setAttribute('playsinline', ''); } catch (e) { } } return CLIP.au; }
  let unlocked = false;
  function unlockAudio() {
    if (unlocked) return; unlocked = true;
    try { const a = audioEl(); a.src = SILENT; const p = a.play(); if (p && p.catch) p.catch(() => { unlocked = false; }); } catch (e) { unlocked = false; }
    try { if (window.speechSynthesis && !speechSynthesis.speaking) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; u.lang = 'ja-JP'; speechSynthesis.speak(u); } } catch (e) { }
  }
  ['pointerdown', 'touchend', 'keydown'].forEach(ev => { try { document.addEventListener(ev, unlockAudio, { capture: true, passive: true }); } catch (e) { } });
  setTimeout(clipWarm, 1200);
  function clipFor(text, voiceId) {   // 同步：{v, url} 或 null（索引還沒載完也回 null，並觸發載入）
    if (!CLIP.voices) { clipWarm(); return null; }
    const v = voiceId ? CLIP.voices.find(x => x.id === voiceId) : clipVoice(); if (!v) return null;
    const S2 = CLIP.set[v.id]; if (!S2) { clipIdx(v.id); return null; }
    let h = vhash(text);
    if (!S2.has(h)) { const A = CLIP.alias || {}, t2 = String(text).normalize('NFKC').trim().replace(/[。．.！!？?…]+$/, ''); h = A[h] || A[vhash(t2)] || (S2.has(vhash(t2 + '。')) ? vhash(t2 + '。') : h); if (!CLIP.alias) clipAlias(); }
    return S2.has(h) ? { v, url: 'audio/voice/' + v.id + '/' + h + '.mp3' } : null;
  }
  // 同步開始播放；回傳 Promise<boolean>（true＝真的播出來了）。onFail：播放失敗（離線沒快取、被擋）時呼叫
  function startClip(hit, rate, onFail, onEnd) {
    const my = ++CLIP.req, a = audioEl();
    try { a.pause(); } catch (e) { }
    a.onerror = null; a.onended = onEnd ? () => { if (my === CLIP.req) onEnd(true); } : null; a.src = CLIP.blob[hit.url] || hit.url;
    a.preservesPitch = true; a.playbackRate = clampN((rate || 0.85) / 0.85 * vcfg().rate, 0.5, 2, 1); a.volume = vol('tts');
    const fail = () => { if (my === CLIP.req && onFail) onFail(); return false; };
    a.onerror = () => { fail(); };
    let p; try { p = a.play(); } catch (e) { return Promise.resolve(fail()); }
    if (!CLIP.blob[hit.url]) fetch(hit.url).then(r => r.ok ? r.blob() : null).then(b => { if (b) CLIP.blob[hit.url] = URL.createObjectURL(b); }).catch(() => { });   // 讓 Service Worker 快取整檔、這次開著時也能重播
    return Promise.resolve(p).then(() => true, () => fail());
  }
  // 設定頁試聽用；回傳 Promise<boolean>
  function playClip(text, rate, voiceId) {
    const hit = clipFor(text, voiceId);
    if (hit) return startClip(hit, rate);
    return clipLoad().then(() => clipIdx(voiceId || (clipVoice() || {}).id || '')).then(() => { const h2 = clipFor(text, voiceId); return h2 ? startClip(h2, rate) : false; });
  }
  const clipList = () => clipLoad().then(V => V.map(v => Object.assign({}, v)));
  function setClip(patch) { const c = clipCfg(); if (patch && 'clip' in patch) c.clip = String(patch.clip); if (patch && Array.isArray(patch.clipNo)) c.clipNo = patch.clipNo.slice(); save(); }
  // opts：{g:'f'|'m', pitch}＝指定角色聲音（店員）；不給就用使用者的語音包
  /* V3.36.5 對話選項鑑別度（使用者回報：選項常是「謝謝／好的／可以」，或兩三個都對）
     tuneChoices(step, pool) → { opts, goal, auto }
       auto：正解全是萬用應答（ありがとうございます、わかりました、はい、お願いします…）→ 不出選擇題，直接當「你說」帶過
       goal：兩個以上正解 → 隨機定一個「你想做的事」，另一個正解變成「說得通但不是你要的」
       不相干的固定寒暄（顧客說いらっしゃいませ、對店員說お大事に）→ 換成同段對話別句的回答（答非所問，要聽懂才分得出） */
  const GENERIC_RE = /^(?:(?:はい|ええ|いいえ|いえ|あ|じゃあ)[、，]?\s*)?(?:(?:ありがとうございます|ありがとうございました|ありがとう|どうも|わかりました|分かりました|かしこまりました|お願いします|おねがいします|どうぞ|いただきます|大丈夫です|結構です|けっこうです|いいですよ|いえいえ|はい|いいえ|すみません)[。！!、\s]*)+$/;
  // V3.43.0 U19：資料的 kana 欄常把片假名寫成平假名（かーど）；顯示讀音時依原文的片假名還原（カードではらえますか）
  function kataKana(jp, kana) {
    if (!kana) return '';
    let out = String(kana), pos = 0;
    (String(jp || '').match(/[ァ-ヺー]+/g) || []).forEach(run => {
      if (/^ー+$/.test(run)) return;
      const h = run.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60)), i = out.indexOf(h, pos);
      if (i >= 0) { out = out.slice(0, i) + run + out.slice(i + h.length); pos = i + run.length; }
    });
    return out;
  }
  const isGenericReply = t => GENERIC_RE.test(String(t || '').trim());
  const SET_PHRASE = /^(ごちそうさま(でした)?|いただきます|いらっしゃいませ|おやすみなさい|お大事に|どういたしまして|はじめまして|初めまして|おかえりなさい|いってきます|いってらっしゃい(ませ)?|お邪魔します|お先に失礼します|お疲れ様でした|おはようございます|こんにちは|こんばんは|さようなら|ただいま|お世話になりました|お世話になります|よろしくお願いします)[。！!]?$/;
  const PHRASE_FAM = [/いただきます|ごちそうさま/, /いってきます|いってらっしゃい/, /お世話にな/, /おはよう|こんにちは|こんばんは|おやすみ/, /お疲れ様|お先に失礼/, /はじめまして|初めまして/];
  function tuneChoices(st, pool) {
    const cs = (Array.isArray(st && st.choices) ? st.choices : []).filter(c => c && c.jp);
    const good = cs.filter(c => c.correct);
    if (!good.length) return { opts: cs.slice(), goal: '', auto: null };
    if (good.every(c => isGenericReply(c.jp))) return { opts: cs.slice(), goal: '', auto: good[0] };
    const said = cs.map(c => c.jp).concat(String(st.jp || ''));
    const used = new Set(cs.map(c => c.jp));
    const cand = shuffle((pool || []).filter(c => c && c.jp && !used.has(c.jp) && !isGenericReply(c.jp) && !SET_PHRASE.test(c.jp)));
    let opts = cs.map(c => {
      if (c.correct || !SET_PHRASE.test(c.jp)) return Object.assign({}, c);
      if (PHRASE_FAM.some(f => f.test(c.jp) && said.some(x => x !== c.jp && f.test(x)))) return Object.assign({}, c);   // 時機對比（吃前／吃後、出門／送行）有教學意義，保留
      const r = cand.shift();
      return r ? { jp: r.jp, kana: r.kana, zh: r.zh, romaji: r.romaji, correct: false, feedback: '這句是在回別的問題，和對方剛剛說的對不上' } : Object.assign({}, c);
    });
    let goal = '';
    const g2 = opts.filter(c => c.correct);
    if (g2.length >= 2) {
      // V3.43.0 U03：nofit＝「說得通，但對方下一句接不上」的正解，不當目標（問廁所→「在冰箱裡」）
      const fit = g2.filter(c => c.zh && !c.nofit), p0 = fit.filter(c => !isGenericReply(c.jp)), pick = p0;
      if (fit.length && !p0.length) return { opts: cs.slice(), goal: '', auto: fit[0] };   // 接得上的只剩萬用應答：不出選擇題
      const tgt = pick.length ? pick[Math.floor(Math.random() * pick.length)] : null;
      if (tgt) {
        goal = String(tgt.zh).replace(/[。！!]$/, '');
        opts = opts.map(c => c.correct && c !== tgt ? Object.assign({}, c, { correct: false, feedback: '這句也說得通，但你想說的是：「' + goal + '」' }) : c);
      }
    }
    return { opts, goal, auto: null };
  }
  function speakJP(text, rate, opts) {
    if (!text) return;
    const male = opts && opts.g ? opts.g === 'm' : (VOICE_PACKS.find(p => p.id === vcfg().pack) || {}).g === 'm';
    if (male && !(opts && opts.noClip) && clipCfg().clip !== 'off') {
      const hit = clipFor(text);   // 同步判斷（iOS 要在點擊當下開始播放）
      if (hit) {
        try { speechSynthesis.cancel(); } catch (e) { }
        startClip(hit, rate, () => speakJP(text, rate, Object.assign({}, opts, { noClip: true })), opts && opts.onEnd);
        return;
      }
    }
    CLIP.req++; if (CLIP.au) try { CLIP.au.pause(); } catch (e) { }
    if (voiceOK() === false) { voiceWarn(); if (opts && opts.onEnd) opts.onEnd(false); return; }
    speechSynthesis.cancel();
    const t = opts && opts.g ? Object.assign({ chunk: false, caption: false }, voiceFor({ g: opts.g, rate: rate || 0.85, pitch: opts.pitch })) : ttsVoice(rate || 0.85);
    // 慢速／長輩：在標點處切成短句逐句念，停頓更明顯
    const parts = t.chunk ? String(text).split(/(?<=[、。！？!?，,…\n])/).map(s => s.trim()).filter(Boolean) : [String(text)];
    parts.forEach((s, i) => {   // opts.onEnd(true 念完／false 被打斷)
      const u = new SpeechSynthesisUtterance(s);
      if (opts && opts.onEnd && i === parts.length - 1) { u.onend = () => opts.onEnd(true); u.onerror = () => opts.onEnd(false); }
      u.lang = 'ja-JP'; u.rate = t.rate; u.pitch = t.pitch; u.volume = vol('tts');
      if (t.voice) u.voice = t.voice;
      speechSynthesis.speak(u);
    });
    if (t.caption) document.querySelectorAll('.toast.tts-cap').forEach(e => e.remove());
    if (t.caption) toast(`🔊 ${esc(text)}`, 'tts-cap');
  }
  try { speechSynthesis.addEventListener('voiceschanged', () => {
    const note = document.querySelector('.ac-voice');
    if (note && voiceOK()) note.hidden = true;
    document.dispatchEvent(new CustomEvent('voiceschange'));
  }); } catch (e) { }

  function stopSpeak() { CLIP.req++; try { if (CLIP.au) CLIP.au.pause(); } catch (e) { } try { speechSynthesis.cancel(); } catch (e) { } }

  function toast(msg, type) {
    let box = document.getElementById('toastBox');
    if (!box) { box = document.createElement('div'); box.id = 'toastBox'; document.body.appendChild(box); }
    const t = document.createElement('div');
    t.className = 'toast ' + (type || '');
    t.innerHTML = msg;
    box.appendChild(t);
    setTimeout(() => t.classList.add('out'), 2200);
    setTimeout(() => t.remove(), 2700);
  }

  // 彈窗：buttons = [{label, cls, onClick}]；回傳 close()
  function modal(html, buttons) {
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = `<div class="modal">${html}<div class="modal-btns"></div></div>`;
    const close = () => bg.remove();
    bg.onclick = e => { if (e.target === bg) close(); };
    const bb = bg.querySelector('.modal-btns');
    (buttons || [{ label: '關閉' }]).forEach(b => {
      const el = document.createElement('button');
      el.className = 'btn ' + (b.cls || '');
      el.textContent = b.label;
      el.onclick = () => { if (!b.keepOpen) close(); b.onClick && b.onClick(); };
      bb.appendChild(el);
    });
    document.body.appendChild(bg);
    return close;
  }
  /* V3.43.0 U28：所有彈窗（.modal-bg）與全螢幕浮層（layer）共用的鍵盤／讀屏行為：
     role=dialog＋名稱、打開時焦點移進去、Tab 鎖在裡面、Esc＝關閉（等同點背景或 ✕）、關掉後焦點回到原本的按鈕 */
  const DLG = [];   // 開著的視窗：{el, box, prev}
  const isDlg = n => n && n.nodeType === 1 && (n.classList.contains('modal-bg') || n._layer);
  const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),summary,[tabindex]:not([tabindex="-1"])';
  function dlgOpen(el) {
    if (DLG.some(d => d.el === el)) return;
    const box = el.querySelector('.modal') || el, a = document.activeElement;
    if (!el.querySelector('[role=dialog]') && el.getAttribute('role') !== 'dialog') box.setAttribute('role', 'dialog');
    const dl = el.getAttribute('role') === 'dialog' ? el : el.querySelector('[role=dialog]') || box;
    dl.setAttribute('aria-modal', 'true');
    if (!dl.getAttribute('aria-label') && !dl.getAttribute('aria-labelledby')) { const h = box.querySelector('h1,h2,h3,.big'); dl.setAttribute('aria-label', h ? h.textContent.trim().slice(0, 60) : '視窗'); }
    DLG.push({ el, box, prev: a && a !== document.body && !el.contains(a) ? a : null });
    if (!el.contains(a)) { if (!box.hasAttribute('tabindex')) box.setAttribute('tabindex', '-1'); try { box.focus({ preventScroll: true }); } catch (e) { } }
  }
  function dlgClosed(el) {
    const k = DLG.findIndex(d => d.el === el); if (k < 0) return;
    const d = DLG.splice(k, 1)[0], a = document.activeElement;
    if (d.prev && d.prev.isConnected && (!a || a === document.body)) try { d.prev.focus({ preventScroll: true }); } catch (e) { }
  }
  if (typeof MutationObserver !== 'undefined' && document.body) new MutationObserver(list => list.forEach(m => {
    m.removedNodes.forEach(n => { if (isDlg(n) && !n.isConnected) dlgClosed(n); });
    m.addedNodes.forEach(n => { if (isDlg(n) && n.isConnected) dlgOpen(n); });
  })).observe(document.body, { childList: true });
  document.addEventListener('keydown', e => {
    const d = DLG[DLG.length - 1]; if (!d || !d.el.isConnected || e.isComposing) return;
    if (e.key === 'Escape') {
      e.preventDefault(); e.stopPropagation();
      if (d.el._layer) return d.el._layer();
      const x = d.el.querySelector('[data-x]'); if (x) return x.click();
      d.el.click();   // 同點背景：各視窗自己的關閉規則
    } else if (e.key === 'Tab') {
      const f = [...d.box.querySelectorAll(FOCUSABLE)].filter(x => x.offsetParent !== null || x.getClientRects().length);
      if (!f.length) { e.preventDefault(); return; }
      const a = document.activeElement, i = f.indexOf(a);
      if (e.shiftKey ? i <= 0 : i === f.length - 1 || !d.box.contains(a)) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
    }
  }, true);

  /* ---------------- 經驗值 / 關卡 ---------------- */
  function addXP(n, reason) {
    n = Math.round(n || 0); if (n <= 0) return { gained: 0, levelUp: false };
    const before = levelOf(S.xp);
    S.xp += n;
    touchStreak();
    S.log.unshift({ t: Date.now(), xp: n, reason: reason || '' });
    S.log = S.log.slice(0, 50);
    const after = levelOf(S.xp);
    save();
    // V3.48.0 Lv.、XP 只在「我的」看，作答中不再跳 +XP、升級視窗
    // 升級彈窗等其他彈窗（結果畫面）關掉後才出現，避免兩個主按鈕疊在一起
    const page = CUR, start = Date.now();
    const lvModal = () => {
      if (S.xp <= 0) return;
      if (CUR !== page || document.querySelector('#main .ac-stage, .route-challenge-play, .route-game') || Date.now() - start > 8000) {
        toast(`升到 Lv.${after}！${esc(titles()[after - 1] || '')}`, 'ok'); return;
      }
      if (document.querySelector('.modal-bg')) return setTimeout(lvModal, 400);
      modal(`<div class="lvup">${mascot('cheer', 88)}</div><h2>升級！Lv.${after}</h2><p>獲得稱號：<b>${esc(titles()[after - 1] || titles()[titles().length - 1])}</b></p>${unlockHTML(after)}`, [{ label: '太棒了！', cls: 'primary' }]);
    };
    if (after > before) remindBackup(`升到 Lv.${after} 了`);
    return { gained: n, levelUp: after > before };
  }
  // 升級解鎖說明：各模組用 App.addUnlock(fn(lv) → 字串陣列) 登記
  const unlockFns = [];
  function unlockHTML(lv) {
    const items = unlockFns.flatMap(f => { try { return f(lv) || []; } catch (e) { return []; } });
    return items.length ? `<p>🔓 解鎖：<b>${items.map(esc).join('、')}</b></p>` : '';
  }
  // 備份提醒：非雲端存檔時，每升一級、每完成 5 關提醒一次
  function remindBackup(why) {
    if (CL.status === 'cloud') return;
    setTimeout(() => toast(`💾 ${esc(why)}！記得到「我的」→「💾 備份」保存進度${CL.status === 'none' ? '（這裡無法自動存檔）' : '（進度只存在這台裝置）'}`), 2600);
  }
  function noteClear() {
    S.clearN = (S.clearN || 0) + 1; save();
    if (S.clearN % 5 === 0) remindBackup(`已完成 ${S.clearN} 關`);
  }

  /**
   * 完成關卡
   * @param {string} id 關卡 id
   * @param {number} stars 0–3（0＝未通過，不記錄）
   * @param {number} baseXP 首次通關的 XP；重玩只給 30%，刷新星數再補差額
   */
  function completeQuest(id, stars, baseXP) {
    stars = Math.max(0, Math.min(3, stars | 0));
    const prev = S.cleared[id] || 0;
    let xp = 0;
    if (stars > 0) {
      xp = prev ? Math.round(baseXP * 0.3) : baseXP;
      if (stars > prev) { S.cleared[id] = stars; xp += (stars - prev) * 5; }
    }
    if (stars > 0) document.dispatchEvent(new CustomEvent('questcomplete', { detail: { id: String(id), stars } }));
    save();
    const r = xp ? addXP(xp, '關卡完成') : { gained: 0, levelUp: false };
    if (!prev && stars > 0) noteClear();
    return { stars, prevStars: prev, gained: r.gained, levelUp: r.levelUp, firstClear: !prev && stars > 0 };
  }

  /**
   * 全站統一獎勵：首次過關依星數 10／15／20，首次三星再 +10；刷新最佳星數只補差額；重玩沒進步給 3 XP
   * 星數存 S.cleared[id]；回傳 {stars, prevStars, gained, levelUp, firstClear}
   */
  const XPS = [0, 10, 15, 20];
  function reward(id, stars, reason) {
    stars = Math.max(0, Math.min(3, stars | 0));
    const prev = S.cleared[id] || 0;
    if (!S.lastDone || typeof S.lastDone !== 'object') S.lastDone = {};
    S.lastDone[String(id).split(':')[0]] = dayKey(); S.lastDoneAt = Date.now();
    if (stars) document.dispatchEvent(new CustomEvent('questcomplete', { detail: { id: String(id), stars } }));
    if (!stars) { save(); return { stars, prevStars: prev, gained: 0, levelUp: false, firstClear: false }; }
    let xp = 3;
    if (stars > prev) { xp = XPS[stars] - XPS[prev] + (stars === 3 ? 10 : 0); S.cleared[id] = stars; }
    save();
    const r = addXP(xp, reason || '委託完成');
    if (!prev) noteClear();
    return { stars, prevStars: prev, gained: r.gained, levelUp: r.levelUp, firstClear: !prev };
  }

  /**
   * 標準結果畫面（另支援 note：額外說明 HTML；ok：沒有 back/next 時的確定鈕文字）
   * opts: {title, stars, correct, total, gained, wrong:[trackerItem], retry:fn, next:{label, route, params}, back:{label, route, params}}
   */
  //   和活動框架的結算（Activity endScreen）同一套版面：大表情＋標題＋答對／答對率／明天到期／連勝＋星星＋XP＋要再記的字
  const wrongRow = w => `<div class="wr">${window.Learn && Learn.bar ? Learn.bar(w.lv, w.id) : ''}<span class="wr-t"><b lang="ja">${w.type === 'kana' ? esc(w.kana || w.jp) : ruby(w.jp, w.kana)}</b><span>${esc(w.type === 'kana' ? w.romaji || w.zh || '' : w.zh || w.romaji || '')}</span></span></div>`;
  function showResult(opts) {
    const wrong = (opts.wrong || []), n = opts.stars || 0, tot = opts.total, rate = tot ? Math.round((opts.correct || 0) / tot * 100) : null;
    if (!document.querySelector('link[href="css/activity.css"]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'css/activity.css'; document.head.insertBefore(l, document.getElementById('themeCss')); }
    let dueT = 0; try { dueT = window.Learn && Learn.dueTomorrow ? Learn.dueTomorrow() : 0; } catch (e) { }
    const sk = (window.App && App.streakInfo) ? App.streakInfo().days : 0;
    const html = `<div class="result ac-end${n >= 3 ? ' ac-gold' : ''}">
      <h2>${esc(opts.title || (n ? '過關！' : '再試一次'))}</h2>
      ${rate != null ? `<div class="sc"><b>${rate}<small>%</small></b><span>${opts.prev != null ? '上次 ' + opts.prev + '%' : `答對 ${opts.correct}／${tot}`}</span></div>` : ''}
      <p class="sum-why">明天要複習 ${dueT} 個・連續 ${sk} 天</p>
      ${opts.top || ''}
      ${opts.note ? `<div class="result-note">${opts.note}</div>` : ''}
      ${wrong.length ? `<h3 class="sh">先補這些<small>錯 ${wrong.length} 個，已放進複習</small></h3><div class="rows">${wrong.slice(0, 6).map(wrongRow).join('')}</div>` : ''}
    </div>`;
    const btns = [];
    if (opts.retry) btns.push({ label: '再做一次', onClick: opts.retry });
    if (opts.back) btns.push({ label: opts.back.label || '返回', onClick: () => opts.back.route ? go(opts.back.route, opts.back.params) : back() });
    if (opts.next) btns.push({ label: opts.next.label || '下一站 ➜', cls: 'primary', onClick: () => go(opts.next.route, opts.next.params) });
    if (opts.ok || !btns.length) btns.push({ label: opts.ok || '確定', cls: opts.next ? '' : 'primary' });
    return modal(html, btns);
  }

  /* ---------------- 路由 ---------------- */
  const routes = {};
  const order = [];
  function register(name, def) { routes[name] = def; if (!order.includes(name)) order.push(name); if (started) { renderNav(); } }
  // 路由：狀態放在 history.state（不改網址，相容 Claude 網站沙盒）；手機返回鍵＝回上一頁。
  // 路由定義 transient:true 表示「只負責轉址」的頁面，不留在歷史紀錄。
  let CUR = null, IDX = 0, canHist = false;
  const HIST = [];   // history API 不能用時的備援
  const STK = {};    // 各筆歷史紀錄的路由（i → {name, params}），給 backTo 判斷上一頁是誰
  // 返回攔截（活動進行中）：頂列 ← 與手機返回鍵都交給 onBack（例：問「要離開嗎？」）；換頁時呼叫 onDrop
  let GUARD = null;
  function guardBack(onBack, onDrop) {
    const g = { onBack, onDrop };
    GUARD = g;
    return () => { if (GUARD === g) GUARD = null; };
  }
  // 回到指定頁：上一筆歷史就是它 → history.back()（不重複堆疊）；否則把目前這筆換成它（返回不會回到剛離開的頁）
  function backTo(name, params) {
    params = params || {};
    const prev = canHist ? (IDX > 0 ? STK[IDX - 1] : null) : HIST[HIST.length - 1];
    const pp = (prev && prev.params) || {};
    if (prev && prev.name === name && Object.keys(params).every(k => JSON.stringify(pp[k]) === JSON.stringify(params[k]))) return back();
    if (canHist) try { history.replaceState({ jpq: 1, i: IDX, name, params }, ''); STK[IDX] = { name, params }; } catch (e) { }
    CUR = { name, params };
    render();
  }
  // 只換掉目前這筆歷史紀錄（不重繪）：之後按返回／從下一頁回來會落到 name，而不是目前畫面
  function replaceEntry(name, params) {
    params = params || {};
    if (CUR?.name === name) CUR = { name, params };
    if (canHist) try { history.replaceState({ jpq: 1, i: IDX, name, params }, ''); STK[IDX] = { name, params }; } catch (e) { }
    else if (CUR) { CUR = { name, params }; }
  }
  function parseHash() { return CUR || { name: 'home', params: {} }; }
  function entryRoute() {
    if (new URLSearchParams(location.search).has('share')) return 'read';
    return { '#mind3d': 'mind3d', '#read': 'read', '#songs': 'songs', '#videos': 'videos' }[location.hash] || 'home';
  }
  function go(name, params, isBack) {
    params = params || {};
    const same = CUR && CUR.name === name && JSON.stringify(CUR.params) === JSON.stringify(params);
    const fromTransient = CUR && routes[CUR.name] && routes[CUR.name].transient;
    if (!isBack && !same && CUR) {
      if (fromTransient) { if (canHist) try { history.replaceState({ jpq: 1, i: IDX, name, params }, ''); STK[IDX] = { name, params }; } catch (e) { } }
      else if (canHist) { try { history.pushState({ jpq: 1, i: IDX + 1, name, params }, ''); IDX++; STK[IDX] = { name, params }; } catch (e) { canHist = false; HIST.push(CUR); } }
      else { HIST.push(CUR); if (HIST.length > 30) HIST.shift(); }
    }
    CUR = { name, params };
    render();
  }
  function back() {
    if (GUARD) { try { GUARD.onBack(); } catch (e) { console.error(e); GUARD = null; } return; }
    if (canHist && IDX > 0) { history.back(); return; }
    const p = HIST.pop();
    if (p) go(p.name, p.params, true); else go('home', null, true);
  }
  function initHistory() {
    try {
      history.replaceState({ jpq: 1, i: IDX, name: CUR.name, params: CUR.params }, '');
      STK[IDX] = { name: CUR.name, params: CUR.params };
      canHist = true;
      window.addEventListener('popstate', e => {
        const st = e.state;
        // 浮層（大字畫面等）：返回鍵＝關掉浮層，留在原頁
        if (skipPop) { skipPop = false; if (st && st.jpq) IDX = st.i || 0; return; }
        const top = LAYERS[LAYERS.length - 1];
        if (top) { LAYERS.pop(); top.remove(); if (st && st.jpq) IDX = st.i || 0; return; }
        // 活動進行中按手機返回鍵：補回這一筆、留在原頁，交給活動問「要離開嗎？」
        if (GUARD && CUR) {
          IDX = st && st.jpq ? st.i || 0 : 0;
          try { history.pushState({ jpq: 1, i: IDX + 1, name: CUR.name, params: CUR.params }, ''); IDX++; STK[IDX] = { name: CUR.name, params: CUR.params }; } catch (e) { }
          try { GUARD.onBack(); } catch (e) { console.error(e); GUARD = null; }
          return;
        }
        if (st && st.jpq) STK[st.i || 0] = { name: st.name || 'home', params: st.params || {} };
        if (!st || !st.jpq) { IDX = 0; CUR = { name: entryRoute(), params: {} }; render(); return; }
        // 轉址頁（transient）不重跑，順著方向再跳一格，避免返回時重開已完成的關卡
        if (routes[st.name] && routes[st.name].transient && (st.i || 0) > 0) { const fwd = (st.i || 0) > IDX; IDX = st.i || 0; fwd ? history.forward() : history.back(); return; }
        IDX = st.i || 0;
        CUR = { name: st.name || 'home', params: st.params || {} };
        render();
      });
    } catch (e) { canHist = false; }
  }
  // 浮層：layer(el) 放到畫面上並佔一筆歷史，手機返回鍵會先關掉它；回傳 close()
  const LAYERS = [];
  let skipPop = false;
  function layer(el) {
    const shown = !el.hidden;
    let close;
    if (shown) el._layer = () => close();
    document.body.appendChild(el);
    let pushed = false;
    if (canHist && CUR) try { history.pushState({ jpq: 1, i: IDX + 1, name: CUR.name, params: CUR.params, ov: 1 }, ''); IDX++; STK[IDX] = { name: CUR.name, params: CUR.params }; pushed = true; } catch (e) { }
    if (pushed) LAYERS.push(el);
    return close = () => {
      const k = LAYERS.indexOf(el);
      el.remove();
      if (k >= 0) { LAYERS.splice(k, 1); skipPop = true; history.back(); }
    };
  }
  let started = false, ERR = false;
  function render() {
    if (window.speechSynthesis) speechSynthesis.cancel();
    document.querySelectorAll('.modal-bg:not(.keep)').forEach(m => m.remove());
    LAYERS.splice(0).forEach(m => m.remove());
    if (GUARD) { const g = GUARD; GUARD = null; try { g.onDrop && g.onDrop(); } catch (e) { console.error(e); } }   // 換頁：進行中的活動以「未完成」結束，等待中的呼叫端不會卡住

    const { name, params } = parseHash();
    const r = routes[name] || routes.home;
    const main = document.getElementById('main');
    main.innerHTML = '';
    main.className = 'route-' + (routes[name] ? name : 'home');
    document.body.classList.remove('ob-mode');   // 首次程度選擇模式（home.js 設定）：換頁就解除
    window.scrollTo(0, 0);
    renderNav(); jzWatch();
    ERR = false;
    try { r.render(main, params); }
    catch (e) { ERR = true; console.error(e); main.innerHTML = `<div class="panel"><h2>😵 頁面發生錯誤</h2><pre>${esc(e.stack || e)}</pre></div>`; }
    try { document.dispatchEvent(new CustomEvent('routechange', { detail: { name: routes[name] ? name : 'home', params: params || {} } })); } catch (e) { }   // 側邊樹、麵包屑、繼續上次（js/nav.js）
  }
  // 導覽圖示：線條 SVG（stroke=currentColor，跟主題變色）；沒列在這裡的路由用 emoji
  const NAV_SVG = {
    home: 'M3 11l9-8 9 8M5 9.5V20h5v-6h4v6h5V9.5',
    path: 'M6.500 19a2 2 0 1 0 0-.01M8.500 19H15a3 3 0 0 0 0-6.500H9a3 3 0 0 1 0-6.500h6.500M17.500 6a2 2 0 1 0 0-.01',
    back: 'M15 5l-7 7 7 7', x: 'M6 6l12 12M18 6L6 18', go: 'M9 5l7 7-7 7', dots: 'M5.500 12h.01M12 12h.01M18.500 12h.01', caret: 'M6 9l6 6 6-6', heart: 'M12 20s-7-4.500-7-10a4 4 0 0 1 7-2.500A4 4 0 0 1 19 10c0 5.500-7 10-7 10z',
    mic: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v4', doc: 'M6 3h9l4 4v14H6zM9 11h7M9 15h7', pic: 'M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5', sort: 'M5 7h5v4H5zM13 7h6v4h-6zM5 14h8v4H5z', sign: 'M12 3v18M6 5h11l3 3-3 3H6z', aiu: 'M5 7h14M10 4c0 9 .5 12-3 15M16 10c-2 6-6 9-9 8s-1-6 4-6 8 2 7 6', list: 'M9 6h11M9 12h11M9 18h11M4.500 6h.01M4.500 12h.01M4.500 18h.01',
    lookup: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5L20 20',
    games: 'M6 9h12a3 3 0 0 1 3 3v3a3 3 0 0 1-5.2 2L14 15h-4l-1.8 2A3 3 0 0 1 3 15v-3a3 3 0 0 1 3-3zM8 11v3M6.5 12.5h3M15.5 12h.01M17.5 14h.01',
    me: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 20c1.5-3.5 4.5-5 8-5s6.5 1.5 8 5',
    play: 'M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14',
    read: 'M4 5h11v14H6.5A2.5 2.5 0 0 1 4 16.5V5zM15 9h5v8a2 2 0 0 1-2 2h-3M7 9h5M7 12.5h5M7 16h3',
    kb: 'M12 3l9 5-9 5-9-5 9-5zM3 12.5l9 5 9-5M3 17l9 5 9-5',
    review: 'M4 12a8 8 0 0 1 13.7-5.6L20 8.7M20 4v4.7h-4.7M20 12a8 8 0 0 1-13.7 5.6L4 15.3M4 20v-4.7h4.7',
    // V3.41.0（介面對照 P1④）全站同一套線性圖示（24 格、2px 線、圓端點），取代當圖示用的系統 emoji
    song: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM9 9l11-2',
    video: 'M4 5h16v14H4zM10 9v6l5-3z',
    exam: 'M9 4h6v3H9zM9 5.5H6.5A1.5 1.5 0 0 0 5 7v12.5A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V7a1.5 1.5 0 0 0-1.5-1.5H15M8.5 13l2.5 2.5 4.5-5',
    travel: 'M5 8h14a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM9 8V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V8M8 8v12M16 8v12',
    book: 'M12 6c-2-1.5-5-2-8-1.5v14c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5v-14c-3-.5-6 0-8 1.5zM12 6v14',
    kana: 'M4 5h16v14H4zM8.5 9h5M11 7v6.5c0 1.5-1 2.5-2.5 2.5S6.5 15 7.5 13.5 11 11 13.5 11s3 1.5 3 2.5-1 2.5-3 2.5',
    work: 'M4 8h16v11H4zM9 8V6a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M4 13h16M11 13v2h2v-2',
    sos: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM5.6 5.6l3.6 3.6M14.8 14.8l3.6 3.6M18.4 5.6l-3.6 3.6M9.2 14.8l-3.6 3.6',
    offline: 'M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19h14',
    drill: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2z',
    dict: 'M6 4h11a1 1 0 0 1 1 1v15H7a2 2 0 0 1-2-2V5a1 1 0 0 1 1-1zM5 18a2 2 0 0 1 2-2h11M9 8h6',
    chat: 'M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-4 4v-4H6a2 2 0 0 1-2-2zM8 9h8M8 12h5',
    plus: 'M12 5v14M5 12h14',
    // V3.44.1 分類圖示（旅遊手冊、首頁練習等）
    star: 'M12 3.5l2.6 5.3 5.9.9-4.25 4.1 1 5.8L12 16.9l-5.25 2.7 1-5.8L3.5 9.7l5.9-.9z',
    move: 'M7 4h10a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM5 11h14M8.5 14h.01M15.5 14h.01M8 17l-2 3M16 17l2 3',
    eat: 'M4 11h16a8 8 0 0 1-16 0zM9 3v5M12 3v5M15 3v5M8 21h8',
    shop: 'M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2',
    stay: 'M3 18V7M3 13h18v5M21 18v-5a3 3 0 0 0-3-3h-7v3M7 11.5a1.5 1.5 0 1 0 0-.01',
    see: 'M3 6h18M5 9h14M7 9v11M17 9v11M4 6l1-2h14l1 2',
    speaker: 'M4 9h4l5-4v14l-5-4H4zM16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11',
    show: 'M4 7V4h3M17 4h3v3M20 17v3h-3M7 20H4v-3M8 9h8M8 12h8M8 15h5',
    listen: 'M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v6H5a1 1 0 0 1-1-1zM20 14h-3v6h2a1 1 0 0 0 1-1z',
    grammar: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM16.5 13v7M13 16.5h7',
    paste: 'M9 4h6v3H9zM9 5.5H6.5A1.5 1.5 0 0 0 5 7v12.5A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V7a1.5 1.5 0 0 0-1.5-1.5H15M9 12h6M9 16h4',
    link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
    cards: 'M6 6h14v15H6zM3 16V3h14M10 11h6M10 15h4',
    arrow: 'M5 12h14m-6-6 6 6-6 6',
    tune: 'M3 7h5m4 0h9M3 17h9m4 0h5M8 4v6m8 4v6',
    clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M12 7v5l3 2',
    check: 'm5 12 4 4L19 6',
    tree: 'M9 4h6v5H9zM3 15h6v5H3zm12 0h6v5h-6zM6 15v-3h12v3m-6-3V9',
    swap: 'M4 8h16l-4-4m4 12H4l4 4',
    settings: 'M3 7h5m4 0h9M3 17h9m4 0h5M8 4v6m8 4v6',
    tri: 'M8 5l11 7-11 7z', pause: 'M8 5v14M16 5v14', stop: 'M7 7h10v10H7z', bulb: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.500 10.900c.6.5 1 1.200 1 2.100h5c0-.9.4-1.600 1-2.100A6 6 0 0 0 12 3z', pen: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3', slow: 'M12 5v7l4 3M4.500 9a8 8 0 1 1-.5 3.500', trash: 'M5 7h14M10 7V4.500h4V7M7 7l1 13h8l1-13',
    practice: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2z'
  };
  const ico = (n, cls) => NAV_SVG[n] ? `<svg class="ico${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="${NAV_SVG[n]}"/></svg>` : '';
  // V3.41.0 吉祥物「富士爪」：Logo 的富士山肉球加上臉；mood＝ok（笑）、ng（加油）、cheer（舉手）、idle
  // V3.52.0 介面不用 emoji：單獨當圖示的換成同一套線條圖示（沒有對應的就不顯示），夾在文字裡的拿掉。畫面更新時同一刻處理，不會閃。
  // 不動的地方：本身就是圖的內容（看圖選字、冒險地圖、遊戲畫面、情境人物，或標了 data-emo 的區塊）
  const EMO_ICO = { '🔤': 'kana', '🧩': 'grammar', '📄': 'read', '🎧': 'listen', '📝': 'exam', '📋': 'paste', '🔗': 'link', '🧳': 'travel', '💼': 'work', '🎵': 'song', '🎬': 'video', '📺': 'video', '📖': 'book', '🎮': 'games', '🔍': 'lookup', '🔎': 'lookup',
    '🔊': 'speaker', '🔈': 'speaker', '🔉': 'speaker', '📢': 'speaker', '🔇': 'speaker', '🎤': 'mic', '🎙': 'mic', '🗣': 'mic', '▶': 'tri', '⏸': 'pause', '⏹': 'stop', '🔁': 'review', '🔄': 'review', '⟳': 'review', '♥': 'heart', '♡': 'heart', '❤': 'heart', '📘': 'dict', '📗': 'dict', '📕': 'dict', '📚': 'dict',
    '⏱': 'clock', '⏰': 'clock', '🕘': 'clock', '🕒': 'clock', '🏆': 'trophy', '🏅': 'trophy', '🗺': 'play', '🗾': 'play', '🚃': 'move', '🚉': 'move', '🍜': 'eat', '🍱': 'eat', '🛍': 'shop', '🛒': 'shop', '🏪': 'shop', '🏨': 'stay', '⛩': 'see', '🆘': 'sos', '💬': 'chat', '🧭': 'path', '👤': 'me', '💾': 'offline', '📥': 'offline',
    '💡': 'bulb', '✏': 'pen', '✍': 'pen', '🖋': 'pen', '🐢': 'slow', '✕': 'x', '⋯': 'dots', '＋': 'plus', '⭐': 'star', '🔢': 'list', '📰': 'read', '🗞': 'read', '📇': 'cards', '🎴': 'cards', '🎯': 'drill', '🌳': 'tree', '⚙': 'settings', '🪧': 'sign', '🏮': 'sign', '📌': 'plus', '🗑': 'trash', '☎': 'chat', '✉': 'chat' };
  const EMO_RX = /[\u{1F300}-\u{1FAFF}\u2600-\u2712\u2716\u2728\u2733-\u2764\u2795-\u2797\u2B50\u2B55\u23E9-\u23FA\u231A\u231B\u25B6\u25C0]/u, EMO_ALL = /(?:[\u{1F300}-\u{1FAFF}\u2600-\u2712\u2716\u2728\u2733-\u2764\u2795-\u2797\u2B50\u2B55\u23E9-\u23FA\u231A\u231B\u25B6\u25C0][\uFE0F\u200D\u{1F3FB}-\u{1F3FF}]*)+[ \u3000]?/gu;
  const EMO_SOLO = /^(?:[♥♡⟳✕⋯＋★☆])$/, EMO_KEEP = '[data-emo],[lang=ja],.ac-pic,.sc-who,svg,script,style,textarea,#main.route-play,#main.route-town,#main.route-event,#main.route-world,#main.route-games-play,.wd,.gm-stage,.stamp';
  function deco(root) {
    if (!root || root.nodeType === 3) root = root && root.parentElement; if (!root || root.nodeType !== 1 || !root.isConnected || root.closest(EMO_KEEP)) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), L = []; while (w.nextNode()) { const v = w.currentNode.nodeValue; if (EMO_RX.test(v) || EMO_SOLO.test(v.trim())) L.push(w.currentNode); }
    L.forEach(t => {
      const p = t.parentElement; if (!p || p.closest(EMO_KEEP)) return;
      const s = t.nodeValue.replace(/[\uFE0F]/g, ''), solo = s.trim(), n = p.childNodes.length === 1 || p.matches('button,a,summary,span,i') ? EMO_ICO[solo] : '';
      if (n && NAV_SVG[n]) { const b = document.createElement('i'); b.className = 'emo-i' + (solo === '♥' ? ' fill' : ''); b.setAttribute('aria-hidden', 'true'); b.innerHTML = ico(n); t.replaceWith(b); return; }
      if (EMO_SOLO.test(solo)) return;
      const out = s.replace(/✅/g, '✓').replace(/❌/g, '✕').replace(EMO_ALL, '');
      if (out === t.nodeValue) return;
      t.nodeValue = out; if (!p.textContent.trim() && !p.children.length && !p.matches('button,a,td,th,li')) p.classList.add('emo-0');
    });
  }
  // V3.45.0 使用者：「功能提示在右上角以燈泡顯示即可」——頁面裡的操作說明收起來，頂列出現 💡，點了才看
  const HINT_SEL = '.rd-hint, .sg-help, [data-hint]';
  function hintScan() {
    const main = document.getElementById('main'), box = document.querySelector('#top .nv-fix'); if (!main || !box) return;
    const tips = [...main.querySelectorAll(HINT_SEL)].map(e => { e.classList.add('hint-off'); return (e.dataset.hint || e.textContent || '').trim(); }).filter(Boolean);
    let b = document.getElementById('nvHint');
    if (!b) { b = document.createElement('button'); b.type = 'button'; b.id = 'nvHint'; b.className = 'icon-btn nv-fb nv-hint'; b.setAttribute('aria-label', '小提示'); b.textContent = '💡'; box.insertBefore(b, box.firstChild);
      b.onclick = () => { const t = [...new Set([...document.querySelectorAll('#main .hint-off')].map(e => (e.dataset.hint || e.textContent || '').trim()).filter(Boolean))]; modal(`<h2>💡 小提示</h2><ul class="hint-list">${t.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`, [{ label: '知道了', cls: 'primary' }]); }; }
    b.hidden = !tips.length;
  }
  let icoT = 0; try { new MutationObserver(ms => { ms.forEach(m => m.addedNodes.forEach(n => deco(n))); clearTimeout(icoT); icoT = setTimeout(hintScan, 30); }).observe(document.documentElement, { childList: true, subtree: true }); } catch (e) { }
  function mascot(mood, size) {
    const m = mood || 'idle', z = size || 64;
    const face = m === 'ng' ? '<path d="M25 42l4 2M39 42l-4 2" style="stroke:var(--card);stroke-width:2.4;stroke-linecap:round;fill:none"/><circle cx="27" cy="46" r="2.2" style="fill:var(--card)"/><circle cx="37" cy="46" r="2.2" style="fill:var(--card)"/><path d="M28.5 53c2-1.5 5-1.5 7 0" style="stroke:var(--card);stroke-width:2.2;stroke-linecap:round;fill:none"/>'
      : '<path d="M24.5 46c1-2 4-2 5 0M34.5 46c1-2 4-2 5 0" style="stroke:var(--card);stroke-width:2.4;stroke-linecap:round;fill:none"/><path d="M28 51c2 2.5 6 2.5 8 0" style="stroke:var(--card);stroke-width:2.4;stroke-linecap:round;fill:none"/><circle cx="22" cy="50" r="2.2" style="fill:var(--pri);opacity:.6"/><circle cx="42" cy="50" r="2.2" style="fill:var(--pri);opacity:.6"/>';
    const toes = m === 'cheer' ? '<circle cx="10" cy="14" r="6.5"/><circle cx="24" cy="8" r="6.5"/><circle cx="40" cy="8" r="6.5"/><circle cx="54" cy="14" r="6.5"/>' : '<circle cx="15" cy="20" r="6.5"/><circle cx="26" cy="11" r="6.5"/><circle cx="38" cy="11" r="6.5"/><circle cx="49" cy="20" r="6.5"/>';
    return `<svg class="mascot m-${m}" width="${z}" height="${z}" viewBox="0 0 64 64" role="img" aria-label="富士爪"><g style="fill:var(--pri)">${toes}</g><path d="M32 24c-4 0-6 3-8.5 7.5L12 50c-2 4 0 8 5 8h30c5 0 7-4 5-8L40.5 31.5C38 27 36 24 32 24z" style="fill:var(--text)"/><path d="M32 24c-4 0-6 3-8.5 7.5l-3.2 5.3 4.2-2.6 3.5 3 4-3.4 4 3.4 3.5-3 4.2 2.6-3.2-5.3C38 27 36 24 32 24z" style="fill:var(--card)"/>${face}</svg>`;
  }
  function renderNav() {
    const nav = document.getElementById('nav');
    if (!nav) return;
    const cur0 = parseHash().name;
    let cur = '';
    try { const L = window.NAV && NAV.locate(cur0, parseHash().params); if (L && L.sec) cur = L.sec.id; } catch (e) { }   // 底部亮燈＝麵包屑同一來源（NAV.locate）
    // V3.52.0 底列五格：首頁／課程／辭典／練習／影音（NAV.BAR）；我的、搜尋在右上角
    const bar = ((window.NAV && NAV.BAR) || []).map(([n, ic, title, route]) => {
      const r = { title };
      return `<a href="#${route}" data-bar="${n}" class="${cur === n ? 'on' : ''}"${cur === n ? ' aria-current="page"' : ''}><span class="ni"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${NAV_SVG[ic]}"/></svg></span><span${jzMode() === 'ja' && JA_UI[r.title] ? ` lang="ja" title="${esc(r.title)}"` : ''}>${jzMode() === 'ja' && JA_UI[r.title] ? esc(JA_UI[r.title]) : esc(r.title)}</span></a>`;   // 底部導覽空間小：N2／N1 只顯示日文（中文放 title）
    }).join('');
    // 背景載入教材時也會走到這裡。內容沒變就不重畫，正要點下去的按鈕才不會消失
    if (nav._bar !== bar) { nav.innerHTML = nav._bar = bar; }
    nav.querySelectorAll('a[data-bar]').forEach(a => a.onclick = e => { e.preventDefault(); NAV.bar(a.dataset.bar); });
    const logo = document.querySelector('#top .logo'); if (logo) logo.onclick = e => { e.preventDefault(); go('home'); };
    const pc = document.getElementById('playerChip');
    if (pc) {
      // V3.48.0 左上角只有一顆：級數・目的，選一次全站跟著變。Lv.、XP、連續天數只在「我的」
      const mn = window.Home && Home.modeName ? Home.modeName() : '', now = LV_NAMES[(S.profile || {}).lv] + (mn ? '・' + mn : '');
      const chip = `<button class="pc-lv" id="lvBtn" type="button" aria-haspopup="dialog" aria-label="級數與目的，目前 ${esc(now)}"><b>${esc(LV_NAMES[(S.profile || {}).lv])}${mn ? `<span class="pc-mode">${esc(mn)}</span>` : ''}</b><i aria-hidden="true"></i></button>`;
      if (pc._chip !== chip) pc.innerHTML = pc._chip = chip;
      document.getElementById('lvBtn').onclick = () => window.Home && Home.pick && Home.pick();
      let bk = document.getElementById('backBtn');
      if (!bk) { bk = document.createElement('button'); bk.id = 'backBtn'; bk.className = 'icon-btn'; bk.title = '回上一頁'; bk.setAttribute('aria-label', '回上一頁'); bk.innerHTML = ico('back') + '<b>返回</b>'; const top = document.querySelector('#top .in'); top.insertBefore(bk, top.firstChild); bk.onclick = back; }
      bk.hidden = window.NAV && NAV.isMain ? NAV.isMain(cur0, parseHash().params) : !!routes[cur0]?.nav;   // 首頁不顯示（不留空位，logo 貼齊左緣）；#backBtn 是全站唯一返回鍵，頁內不再放 ←
    }
  }
  /* ---------------- 外觀：主題色、淺深色、字級 ---------------- */
  // 音量分層（設定頁）：sfx＝答對答錯等音效、tts＝日語發音；0～1，預設 1。motion＝'reduce' 時全站減少動態（和系統設定同效果）
  function vol(k) { const v = ((S.ui || {}).vol || {})[k]; return typeof v === 'number' && v >= 0 && v <= 1 ? v : 1; }
  function setVol(k, v) { const u = S.ui || (S.ui = {}); u.vol = Object.assign({}, u.vol, { [k]: Math.max(0, Math.min(1, +v || 0)) }); save(); }
  /* ---- 介面日中比例：依程度自動（零基礎～N4 中文、N3 中文＋小字日文、N2／N1 日文為主＋小字中文）；設定可改 S.ui.jz ---- */
  const JA_UI = { '首頁': 'ホーム', '學習': '学習', '課程': 'コース', '辭典': '辞書', '查詢': '調べる', '練習': '練習', '影音': '動画・歌', '查詞句': '辞書', '工具': 'ツール', '遊戲': 'ゲーム', '我的': 'マイページ', '五十音': 'ひらがな', '旅遊場景': '旅行', '旅遊': '旅行', '旅遊手冊': '旅行ガイド', '日檢': 'JLPT', '商務': 'ビジネス', '閱讀': '読解', '歌曲': '歌', '查單字': '辞書', '複習': '復習', '設定': '設定', '今日練習': '今日の練習', '繼續上次': '続きから', '冒險地圖': '冒険マップ', '單字': '単語', '文法': '文法', '句子': '例文', '延伸詞典': '辞書', '我的備註': 'メモ', '語音': '音声', '常用句': 'よく使う表現', '緊急': '緊急' };
  // V3.42.0（介面對照 P2⑧）雙語副標（JLPT、ビジネス、今日の練習）預設關閉，所有程度都只顯示中文；想要日文到設定開
  const JZ_DEF = { zero: 'zh', n5: 'zh', n4: 'zh', n3: 'zh', n2: 'zh', n1: 'zh' };
  function jzMode() { const m = S.ui && S.ui.jz; return ['zh', 'mix', 'ja'].includes(m) ? m : JZ_DEF[(S.profile || {}).lv] || 'zh'; }
  function bi(zh) {
    const ja = JA_UI[zh], m = jzMode();
    if (!ja || m === 'zh') return esc(zh);
    return m === 'mix' ? `${esc(zh)}<small class="bi-ja" lang="ja">${esc(ja)}</small>` : `<span lang="ja">${esc(ja)}</span><small class="bi-zh">${esc(zh)}</small>`;
  }
  // V3.38.0 話10：日中比例也套到首頁與內容（標題、按鈕、題目提示）。整段文字和下表完全相同才換，句子本體不動
  const JA_CT = Object.assign({}, JA_UI, {
    '今天的練習': '今日の練習', '你現在想…': '今、何をしたい？', '查・用': '調べる・使う', '玩': '遊ぶ', '緊急求助': '緊急ヘルプ',
    '開始今日練習': '今日の練習を始める', '繼續今日練習': '今日の練習を続ける', '再練一次': 'もう一度', '完成最後的實戰練習': '最後の実践練習へ',
    '重選程度與目的': 'レベルと目的を選び直す', 
    '繼續': '次へ', '開始': 'スタート', '關閉': '閉じる', '取消': 'キャンセル', '確定': 'OK', '看答案': '答えを見る', '下一題': '次の問題', '跳過': 'スキップ',
    '你要怎麼回？': 'どう答える？', '看整段對話': '会話全体を見る', '怎麼念？': '読み方は？', '這是什麼意思？': 'どういう意味？', '聽懂了！': '聞き取れた！',
    '說得好！': 'いいね！', '走進店裡': '店に入る', '繼續學': '続ける', '回首頁': 'ホームへ', '學習地圖': '学習マップ',
    '旅途中': '旅行中', '外來語': '外来語', '熱門歌': '人気の歌', '相關功能': '関連機能', '語言單位': '文法・表現', '詞族': '関連語', '地名・景點': '地名・観光地',
    '日檢考題': 'JLPT問題', '文章': '文章', '我的文章與歌曲': 'マイ記事と歌', '跟唱': '一緒に歌う', '對時': 'タイミング合わせ', '讀音': '読み', '羅馬字': 'ローマ字', '中文': '中国語訳',
    '自動捲動': '自動スクロール', '整首翻譯': '全文翻訳', '入門講義': '入門講義', '50 音訓練表': '五十音練習表', '五十音講義': '五十音の解説', '五十音訓練': '五十音の練習', '文法講義': '文法解説', '五十音表': '五十音表', '假名測驗': '仮名テスト'
  });
  const JZ_SKIP = '[lang="ja"],input,textarea,select,script,style,code,pre,[data-jzt],.bi-ja,.bi-zh,.jp';
  const JZ_RE = /^(\s*[^\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}A-Za-z0-9]*?)([\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}A-Za-z0-9][^]*?)(\s*[›▶➜→]*\s*)$/u;
  function jzApply(root) {
    const m = jzMode(); if (m === 'zh' || !root) return;
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), hit = [];
    for (let n = tw.nextNode(); n; n = tw.nextNode()) {
      const t = n.nodeValue; if (!t || t.length > 40 || !/[\u4e00-\u9fff]/.test(t)) continue;
      const pe = n.parentElement; if (!pe || pe.closest(JZ_SKIP)) continue;
      const r = t.match(JZ_RE); if (!r) continue;
      const zh = r[2].replace(/\s+$/, ''), ja = JA_CT[zh]; if (!ja || ja === zh) continue;
      hit.push([n, r[1], zh, ja, r[3]]);
    }
    hit.forEach(([n, pre, zh, ja, suf]) => {
      const sp = document.createElement('span'); sp.dataset.jzt = '1';
      sp.innerHTML = esc(pre) + (m === 'ja' ? `<span lang="ja">${esc(ja)}</span><small class="bi-zh">${esc(zh)}</small>` : `${esc(zh)}<small class="bi-ja" lang="ja">${esc(ja)}</small>`) + esc(suf);
      n.parentNode.replaceChild(sp, n);
    });
  }
  let JZ_OB = null, JZ_Q = 0;
  function jzWatch() {
    const main = document.getElementById('main'); if (!main || JZ_OB || typeof MutationObserver === 'undefined') return;
    JZ_OB = new MutationObserver(() => { if (JZ_Q || jzMode() === 'zh') return; JZ_Q = requestAnimationFrame(() => { JZ_Q = 0; try { jzApply(main); } catch (e) { } }); });
    JZ_OB.observe(main, { childList: true, subtree: true });
  }
  function setJz(m) { S.ui = S.ui || {}; if (['zh', 'mix', 'ja'].includes(m)) S.ui.jz = m; else delete S.ui.jz; applyTheme(); save(); renderNav(); }
  function applyTheme() {
    const u = S.ui || {}, h = document.documentElement;
    if (u.motion === 'reduce') h.dataset.motion = 'reduce'; else delete h.dataset.motion;
    if (u.theme === 'light' || u.theme === 'dark') h.dataset.theme = u.theme; else delete h.dataset.theme;
    h.dataset.palette = u.palette || 'mono';
    h.dataset.jz = jzMode(); h.dataset.lv = (S.profile || {}).lv || 'zero';
    if (u.fs && u.fs !== 'm') h.dataset.fs = u.fs; else delete h.dataset.fs;
    LS.set(UI_KEY, JSON.stringify({ theme: u.theme, palette: u.palette, fs: u.fs }));
    const m = document.querySelector('meta[name=theme-color]');
    if (m) try { m.content = getComputedStyle(h).getPropertyValue('--bg').trim() || m.content; } catch (e) { }
  }
  function setTheme(theme, palette, fs) {
    const u = S.ui;
    if (theme && ['system', 'light', 'dark'].includes(theme)) u.theme = theme;
    if (palette && PALETTES.includes(palette)) u.palette = palette;
    if (fs && ['s', 'm', 'l', 'xl'].includes(fs)) u.fs = fs;
    save(); applyTheme();
    document.dispatchEvent(new CustomEvent('themechange', { detail: Object.assign({}, u) }));
  }
  try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (S.ui.theme === 'system') { applyTheme(); document.dispatchEvent(new CustomEvent('themechange', { detail: Object.assign({}, S.ui) })); } }); } catch (e) { }
  /* ---------------- 單一程度 ---------------- */
  function profile() { const p = normProfile(S.profile || (S.profile = {})); return { lv: p.lv, goals: p.goals.slice(), assist: p.assist, placed: !!p.placed, mins: p.mins, fresh: p.fresh, target: p.target ? Object.assign({}, p.target) : null }; }
  function setProfile(patch) {
    patch = patch || {};
    const p = S.profile || (S.profile = {}), was = p.lv;
    Object.assign(p, patch);
    if (patch.lv && !patch.assist && patch.lv !== was) p.assist = ASSIST_DEF[patch.lv] || p.assist;
    if (patch.lv) p.placed = true;
    normProfile(p); syncOld(S); applyTheme(); save();
    document.dispatchEvent(new CustomEvent('profilechange', { detail: profile() }));
    return profile();
  }
  // V3.43.0 U11：重新整理留在原頁（history.state 記著頁面與參數）；轉址頁、找不到的頁回首頁。fresh／more＝「重新開一份」的參數，重新整理時不帶，才能接著做
  function reloadRoute() {
    let st = null; try { st = history.state; } catch (e) { }
    if (new URLSearchParams(location.search).has('share') || !st || !st.jpq || !routes[st.name] || routes[st.name].transient || st.name === 'home') return null;
    const params = Object.assign({}, st.params || {}); delete params.fresh; delete params.more;
    return { name: st.name, params, i: Math.max(0, st.i | 0) };
  }
  function start() { started = true; applyTheme(); const rl = reloadRoute(); if (rl) IDX = rl.i; CUR = rl ? { name: rl.name, params: rl.params } : { name: entryRoute(), params: {} }; initHistory(); onChange(renderNav); render(); if (rl && ERR) { CUR = { name: 'home', params: {} }; replaceEntry('home', {}); render(); } cloudInit(); idbRestore(); }
  // localStorage 沒資料（被清除、私密模式切換）但 IndexedDB 有較新的存檔 → 還原
  function idbRestore() {
    IDB.get('save').then(v => {
      if (!v) { if (S._t) IDB.set('save', JSON.stringify(S)); return; }
      let o; try { o = migrate(JSON.parse(v)); } catch (e) { return; }
      if ((o._t || 0) > (S._t || 0) && hasProgress(o)) { S = o; LS.set(KEY, JSON.stringify(S)); applyTheme(); render(); toast('💾 已從備援存檔還原進度', 'ok'); }
    });
  }
  // 延遲載入：先登記路由外殼，第一次進入時才依序載入 scripts，載完自動重畫
  const loadedJS = {};
  // 先讓瀏覽器一起下載已確定會用到的同站腳本。仍由 loadScript 依相依順序執行，
  // 其中一個資源失敗時，未執行的模組不會以半套相依狀態註冊。
  const loadingHints = new Map();
  function preloadScripts(list) {
    if (typeof document==='undefined'||!document.head||typeof location==='undefined'||location.protocol==='file:') return;
    for (const src of list) {
      if (loadedJS[src]||loadingHints.has(src)||!/^([\w.-]+\/)*[\w.-]+\.js$/.test(src)) continue;
      const hint=document.createElement('link');
      hint.rel='preload';hint.as='script';hint.href=src;
      hint.onerror=()=>{hint.remove();loadingHints.delete(src);};
      loadingHints.set(src,hint);
      document.head.appendChild(hint);
    }
  }
  function loadScript(src) {
    return loadedJS[src] || (loadedJS[src] = new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = src;
      const clearHint = () => {loadingHints.get(src)?.remove();loadingHints.delete(src);};
      s.onload = () => { clearHint(); res(); };
      s.onerror = () => { clearHint(); delete loadedJS[src]; rej(new Error(src)); };
      document.head.appendChild(s);
    }));
  }
  // 筆順：把容器裡的 <div data-stk="字"> 換成動畫（js/stroke.js 用到才載）；收合區塊打開時才載
  function stroke(root) {
    const a = root ? [...root.querySelectorAll('[data-stk]:not(.stk-box)')].filter(x => !x.closest('details:not([open])')) : [];
    if (a.length) loadScript('js/stroke.js').then(() => a.forEach(x => { if (x.isConnected && !x.classList.contains('stk-box')) Stroke.mount(x); })).catch(() => a.forEach(x => { x.innerHTML = '<p class="stk-msg">筆順載入失敗，請連網後重開這一頁</p>'; }));
  }
  document.addEventListener('toggle', e => { if (e.target.open) stroke(e.target); }, true);
  const strokeFold = jp => { const k = [...new Set(String(jp || '').match(/[㐀-鿿々]/g) || [])].join(''); return k ? `<details class="stk-d"><summary>✍️ 漢字筆順</summary><div data-stk="${esc(k)}"></div></details>` : ''; };
  function lazy(defs, srcs) {
    const load = () => srcs.reduce((p, s) => p.then(() => loadScript(s)), Promise.resolve());
    defs.forEach(([name, def]) => register(name, Object.assign({}, def, {
      lazy: true,
      render(el) {
        el.innerHTML = '<div class="skel" role="status" aria-busy="true"><span class="vh">載入中…</span><i class="sk-h"></i><i></i><i></i><i class="sk-b"></i><i></i></div>';
        const pending = el.firstElementChild;
        load().then(() => {
          if (!pending.isConnected || CUR?.name !== name) return;
          if (routes[name] && !routes[name].lazy) render();
          else el.innerHTML = failHTML();
        }).catch(() => { if (pending.isConnected && CUR?.name === name) el.innerHTML = failHTML(); });
      }
    })));
    return load;
  }
  function onChange(fn) { listeners.push(fn); }

  /* ---------------- Tracker：不會清單（Learn 的檢視） ----------------
     item: {id, jp, kana?, romaji?, zh, hint?, emoji?, source}
     舊 id（'word:<jp>'、'phrase:<jp>'、'gram:<句型>'）會由 Learn.idOf 轉成新 id（v:、p:、g:）；kana:、num:、cnt: 原樣
     清單＝ App.state.learn 中 star 或 lapses>ack 的項目；排程與掌握全部走 Learn.record
  ---------------------------------------------------- */
  const LN = () => window.Learn;
  const Tracker = {
    add(item, silent) {
      if (!item || !item.id || !LN()) return false;
      const ex = LN().get(item.id), was = !!(ex && LN().inList(item.id) && ex.s !== 'mastered');
      if (was) return false;
      LN().star(item.id, true, { item, src: 'review' });
      if (!S.trackHelp) { S.trackHelp = 1; save(); setTimeout(() => toast('📌 答錯的字會自動記下來，回首頁按「今天複習」就能再練', 'ok'), 1500); }
      if (!silent) toast(`📌 已加入複習：${esc(item.jp)}`);
      return true;
    },
    remove(id) { if (LN()) LN().star(id, false); },
    has(id) { const e = LN() && LN().get(id); return !!(e && LN().inList(id) && e.s !== 'mastered'); },
    // 任何有進度的項目都回傳（含不在清單、已掌握）；欄位與舊版相同：mastered、due、right、wrong、streak、added、source…
    get(id) { return LN() ? LN().view(id) : null; },
    list(includeMastered) { return LN() ? LN().views((e, id) => LN().inList(id) && (includeMastered || e.s !== 'mastered')).sort((a, b) => b.added - a.added) : []; },
    count() { return LN() ? LN().stats().list : 0; },
    // 複習時呼叫：走 Learn 排程（答對拉長間隔、答錯立刻再練）；達到穩定度＝mastered
    mark(id, correct) {
      if (!LN()) return null;
      const before = LN().status(id);
      LN().record(id, correct ? 2 : 0, { src: 'review' });
      const t = LN().view(id);
      if (t && t.mastered && before !== 'mastered') toast(`🎓 已掌握：${esc(t.jp)}`, 'ok');
      return t;
    },
    // 今天該複習的：所有到期的學習項目（不限不會清單）
    dueList() { return LN() ? LN().due().map(id => LN().view(id)) : []; },
    dueCount() { return LN() ? LN().due().length : 0; },
    clearMastered() { if (!LN()) return; this.list(true).filter(t => t.mastered).forEach(t => LN().star(t.id, false)); },
    exportJSON() { return JSON.stringify(this.list(true), null, 2); },
    importJSON(txt) { const arr = JSON.parse(txt); if (!Array.isArray(arr)) throw new Error('格式錯誤'); return LN() ? LN().importList(arr) : 0; }
  };

  // 單字直接存卡，句子先選詞。只有文法或題型沿用原有的複習標記。
  const TB = new Map();
  function trackBtn(item, small) {
    if (!item?.id) return '';
    TB.set(item.id,item);
    const phrase=/^(p|phrase|sentence):/.test(item.id) || item.type==='phrase';
    const card=!phrase && !/^(g|gram|cj):/.test(item.id) && item.type!=='grammar' && LN()?.cardId?.(item);
    const on=card?!!LN().get(card)?.card:!phrase && Tracker.has(item.id);
    const label=phrase?'選單字':card?(on?'✓ 已加入字卡':'＋ 加入字卡'):(on?'✓ 在複習中':'＋ 加入複習');
    return `<button type="button" class="track-btn${on?' on':''}${small?' sm':''}" data-track="${esc(item.id)}"${phrase?' data-pick-word':card?` data-card-id="${esc(card)}"`:''}>${label}</button>`;
  }
  document.addEventListener('click', async e => {
    const b=e.target.closest?.('.track-btn[data-track]');if(!b)return;
    e.stopPropagation();
    const id=b.dataset.track,item=TB.get(id);
    if(b.hasAttribute('data-pick-word') || b.dataset.cardId) {
      if(!item)return;
      if(b.dataset.cardId && item.zh && item.zh!=='（自填）' && LN().saveCard(item)){
        for(const btn of document.querySelectorAll('[data-card-id]')) if(btn.dataset.cardId===b.dataset.cardId){
          btn.classList.add('on');btn.textContent='✓ 已加入字卡';
        }
        toast('已加入我的字卡');return;
      }
      try{if(!window.WordCards)await loadScript('js/word-cards.js');}
      catch{toast('無法載入單字，請檢查離線下載。');return;}
      if(!b.isConnected)return;
      return b.dataset.cardId ? WordCards.show({...item,zh:item.zh==='（自填）'?'':item.zh}) : WordCards.choose(item);
    }
    if (Tracker.has(id)) { Tracker.remove(id); toast('已從複習移除'); }
    else if(item) Tracker.add(item);
    const on=Tracker.has(id);
    document.querySelectorAll('.track-btn[data-track]').forEach(x=>{if(x.dataset.track===id){x.classList.toggle('on',on);x.textContent=on?'✓ 在複習中':'＋ 加入複習';}});
  });

  // 單字備註（使用者自己寫；存 S.wnote，隨存檔與備份走；查詞句可搜尋備註內容）
  const nkey = w => String(w.jp || '') + '|' + String(w.kana || '');
  const nnorm = s => String(s || '').normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96)).replace(/\s+/g, '');
  const NB = new Map();
  const Notes = {
    key: nkey,
    get(w) { const n = w && S.wnote && S.wnote[nkey(w)]; return n ? n.t : ''; },
    set(w, t) {
      t = String(t || '').trim().slice(0, 2000); const k = nkey(w);
      if (!S.wnote || typeof S.wnote !== 'object') S.wnote = {};
      if (t) S.wnote[k] = { t, jp: String(w.jp || ''), kana: String(w.kana || ''), zh: String(w.zh || '').slice(0, 120), at: Date.now() }; else delete S.wnote[k];
      save();
      document.querySelectorAll('[data-wnote]').forEach(x => {
        if (x.dataset.wnote !== k) return;
        x.classList.toggle('on', !!t); x.textContent = t ? '📝 我的備註' : '📝 加備註';
        let sh = x.nextElementSibling && x.nextElementSibling.classList.contains('wnote-show') ? x.nextElementSibling : null;
        if (t) { if (!sh) { sh = document.createElement('p'); sh.className = 'wnote-show'; x.after(sh); } sh.textContent = '📝 ' + t; } else if (sh) sh.remove();
      });
    },
    all() { return Object.entries(S.wnote || {}).map(([k, n]) => ({ k, ...n })).sort((a, b) => (b.at || 0) - (a.at || 0)); },
    search(q) { const x = nnorm(q); if (!x) return []; return this.all().filter(n => [n.t, n.jp, n.kana, n.zh].some(v => nnorm(v).includes(x))); },
    edit(w, after) {
      const cur = this.get(w);
      modal(`<h2>📝 備註：<span lang="ja">${ruby(w.jp, w.kana)}</span></h2>${w.zh ? `<p class="muted">${esc(String(w.zh).slice(0, 80))}</p>` : ''}
        <textarea class="wnote-ta" rows="4" maxlength="2000" placeholder="寫下你的記法、例句、在哪裡看到……（查詞句可搜尋）" aria-label="備註內容" style="width:100%;font:inherit">${esc(cur)}</textarea>`,
        [{ label: '儲存', cls: 'primary', onClick: () => { Notes.set(w, ta.value); toast(ta.value.trim() ? '📝 已存備註' : '已刪除備註', 'ok'); after && after(); } },
         ...(cur ? [{ label: '刪除備註', onClick: () => { Notes.set(w, ''); toast('已刪除備註'); after && after(); } }] : []),
         { label: '取消' }]);
      const ta = [...document.querySelectorAll('.wnote-ta')].pop(); if (ta) ta.focus();
    }
  };
  // V3.39.1（UI/UX 審查 #9）：單字自訂清單（S.wlists＝{lists:[{id,name,at}], items:{清單id:{備註鍵:{jp,kana,zh,at}}}}，隨備份）
  const WLists = {
    st() { if (!S.wlists || typeof S.wlists !== 'object') S.wlists = { lists: [], items: {} }; if (!Array.isArray(S.wlists.lists)) S.wlists.lists = []; if (!S.wlists.items) S.wlists.items = {}; return S.wlists; },
    lists() { return this.st().lists.slice(); },
    add(name) { name = String(name || '').trim().slice(0, 30); if (!name) return null; const L = { id: 'l' + Date.now().toString(36), name, at: Date.now() }; this.st().lists.push(L); save(); return L; },
    rename(id, name) { const L = this.st().lists.find(x => x.id === id); name = String(name || '').trim().slice(0, 30); if (L && name) { L.name = name; save(); } },
    remove(id) { const s = this.st(); s.lists = s.lists.filter(x => x.id !== id); delete s.items[id]; save(); },
    has(id, w) { const m = this.st().items[id]; return !!(m && m[nkey(w)]); },
    toggle(id, w) { const s = this.st(), k = nkey(w); s.items[id] = s.items[id] || {}; if (s.items[id][k]) delete s.items[id][k]; else s.items[id][k] = { jp: String(w.jp || ''), kana: String(w.kana || ''), zh: String(w.zh || '').slice(0, 120), at: Date.now() }; save(); return !!s.items[id][k]; },
    items(id) { return Object.entries(this.st().items[id] || {}).map(([k, v]) => Object.assign({ k }, v)).sort((a, b) => (b.at || 0) - (a.at || 0)); },
    count(w) { const k = nkey(w), s = this.st(); return s.lists.filter(L => s.items[L.id] && s.items[L.id][k]).length; },
    pick(w) {
      const draw = () => {
        const Ls = WLists.lists();
        return `<h2>📂 加入單字本：<span lang="ja">${esc(w.jp)}</span></h2>${w.zh ? `<p class="muted">${esc(String(w.zh).slice(0, 80))}</p>` : ''}
          <div class="wl-list">${Ls.length ? Ls.map(L => `<label class="wl-row"><input type="checkbox" data-wl="${esc(L.id)}"${WLists.has(L.id, w) ? ' checked' : ''}> <span>${esc(L.name)}</span><small class="muted">${WLists.items(L.id).length} 個</small></label>`).join('') : '<p class="muted">還沒有單字本，先在下面新增一個。</p>'}</div>
          <div class="wl-new"><input class="rd-in wl-in" maxlength="30" placeholder="新單字本名稱（例：拉麵店、N4 動詞）" aria-label="新單字本名稱"><button type="button" class="btn sm" data-wlnew>＋ 新增</button></div>`;
      };
      modal(draw(), [{ label: '完成', cls: 'primary', onClick: () => document.querySelectorAll('[data-wlist="' + nkey(w) + '"]').forEach(x => { const n = WLists.count(w); x.classList.toggle('on', !!n); x.textContent = n ? '📂 清單 ' + n : '📂 加入單字本'; }) }]);
      const box = [...document.querySelectorAll('.modal')].pop();
      const bind = () => {
        box.querySelectorAll('[data-wl]').forEach(c => c.onchange = () => { WLists.toggle(c.dataset.wl, w); });
        const nb = box.querySelector('[data-wlnew]'), inp = box.querySelector('.wl-in');
        const mk = () => { const L = WLists.add(inp.value); if (!L) { inp.focus(); return; } WLists.toggle(L.id, w); const btns = box.querySelector('.modal-btns'); const tmp = document.createElement('div'); tmp.innerHTML = draw(); [...box.children].forEach(ch => { if (ch !== btns) ch.remove(); }); [...tmp.children].forEach(ch => box.insertBefore(ch, btns)); bind(); toast('📂 已加入「' + L.name + '」', 'ok'); };
        nb.onclick = mk; inp.onkeydown = e => { if (e.key === 'Enter') mk(); };
      };
      bind();
    }
  };
  const WB = new Map();
  function noteBtn(w, after) {
    if (!w || !w.jp) return '';
    const k = nkey(w); NB.set(k, { w, after });
    const has = !!Notes.get(w);
    WB.set(k, w); const ln = WLists.count(w);
    return `<button type="button" class="track-btn wnote-btn${has ? ' on' : ''}" data-wnote="${esc(k)}">${has ? '📝 我的備註' : '📝 加備註'}</button><button type="button" class="track-btn wlist-btn${ln ? ' on' : ''}" data-wlist="${esc(k)}">${ln ? '📂 清單 ' + ln : '📂 加入單字本'}</button>${has ? `<p class="wnote-show">📝 ${esc(Notes.get(w))}</p>` : ''}`;
  }
  document.addEventListener('click', e => {
    const lb = e.target.closest && e.target.closest('[data-wlist]');
    if (lb) { e.stopPropagation(); const w = WB.get(lb.dataset.wlist); if (!w) return; const pm = lb.closest('.modal-bg'); if (pm) pm.remove(); WLists.pick(w); return; }
    const b = e.target.closest && e.target.closest('[data-wnote]');
    if (!b) return;
    e.stopPropagation();
    const o = NB.get(b.dataset.wnote); if (!o) return;
    const pm = b.closest('.modal-bg'); if (pm) pm.remove();   // 彈窗一次只開一個（game.js 佇列）：先關單字卡再開備註
    Notes.edit(o.w, o.after);
  });

  // 把 KANA 陣列的一列轉成清單項目
  function kanaItem(k) {
    return { id: 'kana:' + k[0], jp: k[0] + '・' + k[1], kana: k[0], romaji: k[2], zh: '讀音 ' + k[2] + '（諧音：' + k[3] + '）', hint: k[5], emoji: k[4], source: '五十音' };
  }
  // 把場景單字/句子轉成清單項目
  function wordItem(w, sceneName, kind) {
    return { id: (kind || 'word') + ':' + w.jp, jp: w.jp, kana: w.kana || '', romaji: w.romaji || '', zh: w.zh, hint: w.hint || '', emoji: w.emoji || '', source: sceneName || '其他', ex: w.ex || '', exz: w.exz || '', exw: w.exw || '', from: w.from || '' };
  }

  /* ---------------- 備份／還原（原在 practice.js） ---------------- */
  function parseBackup(txt) {
    txt = String(txt || '').trim();
    let o = null;
    try { o = JSON.parse(txt); } catch (e) { try { o = JSON.parse(decodeURIComponent(escape(atob(txt)))); } catch (e2) { } }
    if (o && o.state) o = o.state;
    if (!o || typeof o.xp !== 'number') throw new Error('bad');
    return o;
  }
  // 備份裡的音檔（ArrayBuffer／Uint8Array）用 base64 包起來，還原時再解回來（R10／R11：原本 JSON 變成 {}，音檔還原不了）
  const binOut = (k, v) => {
    if (v instanceof ArrayBuffer || ArrayBuffer.isView(v)) {
      const u = v instanceof ArrayBuffer ? new Uint8Array(v) : new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
      let b = ''; for (let i = 0; i < u.length; i += 0x8000) b += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
      return { __bin: v instanceof ArrayBuffer ? 'ab' : 'u8', b64: btoa(b) };
    }
    return v;
  };
  const binIn = (k, v) => {
    if (v && typeof v === 'object' && typeof v.__bin === 'string' && typeof v.b64 === 'string') {
      try { const s = atob(v.b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return v.__bin === 'ab' ? u.buffer : u; } catch (e) { return v; }
    }
    return v;
  };
  // 整句翻譯：使用者點了才開 Google 翻譯新分頁（日→繁中）；程式本身不連線（docs/資料來源.md 使用者指定例外）
  const trUrl = s => 'https://translate.google.com/?sl=ja&tl=zh-TW&op=translate&text=' + encodeURIComponent(String(s || '').slice(0, 500));
  const trLink = (s, cls) => `<a class="${cls || 'btn sm'}" href="${trUrl(s)}" target="_blank" rel="noopener noreferrer" aria-label="用 Google 翻譯看整句（開新分頁）">🌐 整句翻譯</a>`;
  const brief = o => { const t = o && o._t ? new Date(o._t) : null; return `Lv.${levelOf((o && o.xp) || 0)}・${(o && o.xp) || 0} XP・${t ? `${t.getFullYear()}/${t.getMonth() + 1}/${t.getDate()} ${t.getHours()}:${String(t.getMinutes()).padStart(2, '0')}` : '沒有日期'}`; };
  async function doRestore(o, extra) {
    const keys = extra ? Object.keys(extra).filter(k => k !== 'save' && k !== 'undo') : [], old = {};
    for (const k of keys) old[k] = await IDB.get(k);
    await IDB.set('undo', { t: Date.now(), state: JSON.parse(JSON.stringify(S)), idb: old });
    App.loadState(o);
    await Promise.all(keys.map(k => IDB.set(k, extra[k])));
    modal(`<h2>✅ 已還原</h2><p><b>${esc(brief(S))}</b>${keys.length ? `<br>另含文章與歌曲 ${keys.length} 筆` : ''}</p><p class="muted">不是你要的？按「復原」換回還原前的進度（之後也能在備份視窗裡復原）。</p>`, [{ label: '↩ 復原', onClick: undoRestore }, { label: '確定', cls: 'primary' }]);
  }
  async function undoRestore() {
    const u = await IDB.get('undo'); if (!u || !u.state) return toast('沒有可以復原的進度');
    for (const k in (u.idb || {})) { if (u.idb[k] === undefined) await IDB.del(k); else await IDB.set(k, u.idb[k]); }
    await IDB.del('undo'); App.loadState(u.state); toast(`↩ 已復原：${esc(brief(S))}`, 'ok');
  }
  function backup() {
    const st = App.state, code = btoa(unescape(encodeURIComponent(JSON.stringify(st))));
    const d = new Date(), stamp = d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
    const fname = '日語冒險備份-' + stamp + '.json';
    // 檔案／分享備份另含 IndexedDB 裡的資料（自己匯入的文章、歌曲）；備份碼只含進度（避免太長）
    let IDBALL = {};
    const json0 = () => JSON.stringify({ app: '日語冒險', v: 2, t: Date.now(), state: st, idb: IDBALL }, binOut);
    let json = json0();
    // 檔案／分享要等 IndexedDB 讀完才能按，避免立刻按到只有進度、沒有文章的備份
    const idbReady = IDB.entries().then(x => {
      if (x == null) return 'fail';   // 讀取失敗：不能當成「沒有文章歌曲」的完整備份
      IDBALL = x; json = json0();
      const nd = Object.keys(IDBALL).filter(k => /^doc:/.test(k)).length, ns = Object.keys(IDBALL).filter(k => /^song:(?!vf?:)/.test(k)).length, nv = Object.keys(IDBALL).filter(k => /^song:vf?:/.test(k)).length;
      const el = document.querySelector('#bkIdb'); if (el && (nd || ns || nv)) el.textContent = `檔案與分享備份另含：自己匯入的文章 ${nd} 篇、歌曲 ${ns} 首、影片字幕 ${nv} 支（備份碼只含進度）`;
      return true;
    });
    // 讀太久（8 秒）就放行，並明說檔案備份可能沒有文章
    const idbOk = Promise.race([idbReady, new Promise(r => setTimeout(() => r(false), 8000))]).then(ok => { if (ok !== true) { const el = document.querySelector('#bkIdb'); if (el) el.textContent = ok === 'fail' ? '⚠️ 讀取自己匯入的文章／歌曲失敗，檔案備份只含進度（文章歌曲沒有備份到）' : '⚠️ 讀不到自己匯入的文章／歌曲，檔案備份只含進度'; } return ok === true; });
    App.modal(`<h2>💾 備份／還原進度</h2>
      <p class="muted" style="font-size:.85em;margin:.3em 0">目前：Lv.${App.level}・${st.xp} XP・複習中 ${Tracker.count()} 個</p>
      <p class="muted" id="bkIdb" style="font-size:.8em;margin:.2em 0"></p>
      <div class="sec-t" style="margin:10px 0 6px">備份</div>
      <div class="bk-g">
        <button class="btn primary" id="bkShare">📤 分享備份<small>選 iCloud 雲碟、Google 雲端、LINE…</small></button>
        <button class="btn" id="bkSave">📁 存成檔案<small>自己選要放的位置</small></button>
        <button class="btn" id="bkCopy">📋 複製備份碼<small>貼到備忘錄／Keep</small></button>
      </div>
      <p id="bkMsg" class="bk-msg" role="status" aria-live="polite" hidden></p>
      <textarea id="bkOut" readonly style="width:100%;height:46px;font-size:.65em;margin-top:6px">${code}</textarea>
      <div class="sec-t" style="margin:10px 0 6px">還原</div>
      <div class="bk-g">
        <label class="btn" style="margin:0">📂 從檔案還原<small>選先前存的 .json</small><input type="file" id="bkFile" accept=".json,.txt,application/json,text/plain" style="display:none"></label>
      </div>
      <textarea id="bkIn" aria-label="備份碼" placeholder="或在這裡貼上備份碼，再按「還原」" style="width:100%;height:46px;font-size:.65em;margin-top:6px"></textarea>
      <style>.bk-g{display:grid;gap:6px}.bk-g .btn{margin:0;flex-direction:column;line-height:1.25;min-height:50px}.bk-g .btn small{font-weight:normal;font-size:.75em;opacity:.85}</style>`,
      [{ label: '關閉' }, { label: '還原', cls: 'primary' }]);
    const bg = [...document.querySelectorAll('.modal-bg')].pop(), $ = q => bg.querySelector(q);
    // V3.43.0 U07：視窗開著時全站通知會排隊，結果直接寫在視窗裡
    const say = (m, cls) => { const p = $('#bkMsg'); if (!p || !bg.isConnected) return App.toast(m, cls); p.hidden = false; p.textContent = m; p.className = 'bk-msg' + (cls === 'ng' ? ' ng' : ''); try { p.scrollIntoView({ block: 'nearest' }); } catch (e) { } };
    IDB.get('undo').then(u => { if (!u || !u.state || !bg.isConnected) return; const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.id = 'bkUndo'; b.innerHTML = `↩ 回到還原前的進度<small>${esc(brief(u.state))}</small>`; $('#bkFile').closest('.bk-g').appendChild(b); b.onclick = () => { bg.remove(); undoRestore(); }; });
    ['#bkShare', '#bkSave'].forEach(q => { const b = $(q); b.disabled = true; b.dataset.t = b.firstChild.textContent; b.firstChild.textContent = '⏳ 準備中…'; });
    idbOk.then(() => ['#bkShare', '#bkSave'].forEach(q => { const b = $(q); b.disabled = false; b.firstChild.textContent = b.dataset.t; }));
    const copy = () => {
      const out = $('#bkOut'); out.focus(); out.select(); let ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { }
      if (!ok && navigator.clipboard) navigator.clipboard.writeText(code).then(() => say('📋 已複製備份碼', 'ok')).catch(() => say('請長按上方文字框，手動全選複製'));
      else say(ok ? '📋 已複製備份碼，貼到備忘錄或 Keep 保存' : '請長按上方文字框，手動全選複製');
    };
    const download = () => {
      try {
        const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
        const aEl = document.createElement('a'); aEl.href = url; aEl.download = fname; document.body.appendChild(aEl); aEl.click(); aEl.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        say('📁 已送出下載（若沒反應，請改用「複製備份碼」）');
      } catch (e) { copy(); }
    };
    $('#bkShare').onclick = async () => {
      try {
        const file = typeof File === 'function' ? new File([json], fname, { type: 'application/json' }) : null;
        if (file && navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: '日語冒險備份' }); say('✅ 已分享備份', 'ok'); return; }
        if (navigator.share) { await navigator.share({ title: '日語冒險備份碼', text: code }); say('✅ 已分享備份碼', 'ok'); return; }
        say('這裡不支援分享，已改用複製'); copy();
      } catch (e) {
        if (e && e.name === 'AbortError') return;     // 使用者自己取消
        say('分享被瀏覽器擋住，已改用複製'); copy();
      }
    };
    $('#bkSave').onclick = async () => {
      if (window.showSaveFilePicker) {
        try {
          const h = await showSaveFilePicker({ suggestedName: fname, types: [{ description: '日語冒險備份', accept: { 'application/json': ['.json'] } }] });
          const w = await h.createWritable(); await w.write(json); await w.close();
          say('✅ 已存到你選的位置', 'ok'); return;
        } catch (e) { if (e && e.name === 'AbortError') return; }
      }
      download();
    };
    $('#bkCopy').onclick = copy;
    // V3.43.0 U06：先比對現在與備份、確認才覆蓋；還原前的進度存一份（IndexedDB undo），可以復原
    const restore = txt => {
      let o, extra = null;
      try { o = parseBackup(txt); } catch (e) { return say(String(txt || '').trim() ? '❌ 備份內容不正確，目前進度沒有變動' : '請先貼上備份碼', 'ng'); }
      try { const j = JSON.parse(txt, binIn); if (j && j.idb && typeof j.idb === 'object') extra = j.idb; } catch (e) { }
      const older = (o._t || 0) < (S._t || 0) && (o.xp || 0) < (S.xp || 0);
      bg.remove();
      App.modal(`<h2>用備份覆蓋目前的進度？</h2>
        <div class="bk-cmp"><p><small>目前</small><b>${esc(brief(S))}</b></p><p><small>備份</small><b>${esc(brief(o))}</b></p></div>
        ${older ? '<p class="bk-msg ng">⚠️ 這份備份比目前的進度舊，還原後進度會變少。</p>' : ''}
        <p class="muted">覆蓋前會先留一份目前的進度，之後可以按「復原」換回來。</p>`,
        [{ label: '取消', cls: 'primary' }, { label: '用備份覆蓋', onClick: () => doRestore(o, extra) }]);
    };
    $('#bkFile').onchange = e => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      const r = new FileReader(); r.onload = () => restore(r.result); r.onerror = () => say('❌ 讀不到這個檔案', 'ng'); r.readAsText(f);
    };
    [...bg.querySelectorAll('.modal-btns .btn')].pop().onclick = () => restore($('#bkIn').value);
  }


  // 載入失敗：給可按的下一步（重新載入、先看已下載的旅遊手冊），不只說「檢查網路」
  const failHTML = (msg, cls) => `<div class="center ${cls || ''}" style="margin:48px 0" role="alert"><p>😵 ${esc(msg || '載入失敗，可能是網路中斷')}</p><p class="ld-fail"><button type="button" class="btn primary" data-ldfail="retry">🔄 重新載入</button> <button type="button" class="btn" data-ldfail="offline">📖 先看已下載的旅遊手冊</button></p></div>`;
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-ldfail]'); if (!b) return; if (b.dataset.ldfail === 'retry') location.reload(); else go('phrasebook', {}); });

  window.App = {
    get state() { return S; },
    VERSION: APP_VERSION, failHTML, ruby, rubySegs, showRoma, wrongRow,
    LEVELS, get TITLES() { return titles(); }, TITLE_SETS, titleKey, levelOf,
    get level() { return levelOf(S.xp); },
    save, onChange, register, go, start, render,
    addXP, completeQuest, reward, showResult, modal, toast,
    speak: speakJP, kataKana, tuneChoices, isGenericReply, playClip, clipReady: () => !!(CLIP.voices && CLIP.voices.length), clipList, setClip, clipCfg, vhash, maleGuide, bi, jzMode, setJz, JA_UI, vGender, voiceOK, voiceHTML, voicePacks, setVoice, ttsVoice, voiceFor, hasGender, MALE_TIP, jaVoices, layer, esc, shuffle, sample, kanaItem, wordItem,
    isCleared: id => !!S.cleared[id], stars: id => S.cleared[id] || 0,
    back, backTo, replaceEntry, guardBack, stopSpeak,
    resetAll() { LS.del('jpq-today-run'); LS.del(KEY); IDB.del('save'); S = migrate({}); save(); if (CL.ref) cloudPush(); go('home'); },
    get saveStatus() { return CL.status; },
    noteClear,
    loadState(o) { S = migrate(JSON.parse(JSON.stringify(o))); save(); if (CL.ref) cloudPush(); applyTheme(); render(); },
    ico, mascot, profile, setProfile, setTheme, applyTheme, vol, setVol, LV_IDS, LV_NAMES, LV_DESC, LV_HINT, PALETTES,
    trackBtn, noteBtn, Notes, WLists, trUrl, trLink, streakInfo, today: dayKey, backup, lazy, loadScript, preloadScripts, stroke, strokeFold, idb: IDB,
    addUnlock(fn) { unlockFns.push(fn); },
    store: { get: LS.get, del: LS.del, set(k, v) { if (k === 'jpq.mind.v1') { save(); return; } LS.set(k, v); } },   // 知識庫狀態已併入 App.state（learn、mind）
    onMigrate(fn) { MIGS.push(fn); let ch = false; try { ch = fn(S); } catch (e) { console.error(e); } if (ch) save(); }
  };
  window.Tracker = Tracker;
})();
