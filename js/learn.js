/* =========================================================
   日語冒險 — 統一學習進度 learn.js（window.Learn）
   Item id 以內容為鍵：kana:<平假名>、v:<辭書形>、p:<句子正規化>、g:<句型>（其他前綴原樣保留，如 num:、cnt:、cj:）
   單一進度：App.state.learn = { <id>: { s, due, stab, diff, reps, lapses, last, src, star?, fav?, ack?, str?, g?, m? } }
     s：'new'|'learning'|'review'|'mastered'；due：毫秒時間戳（0＝立刻）；stab：穩定度（天）；diff：難度 1–10
     reps：作答次數；lapses：答錯次數；last：最後作答；src：最後來源；star：使用者加入複習
     fav：知識庫收藏；ack：移出不會清單時的 lapses；str：連對次數；g：最後一次評分；m：顯示用資料 {jp,kana,romaji,zh,hint,emoji,source,lv}
     f／w／c：第一次作答、最近一次答錯、最近一次「沒先看答案就答對」的時間；sa：自己加入複習的時間；hand：1＝程度是自己標的
     pre：加入複習前的 {s,stab,due,str,hand}，移出時還原
   「不會清單」＝ star 或 lapses>ack 的項目（Tracker 是它的檢視）。
   依賴：core.js（App）；選用 KANA、SCENES、MIND、WORLD、BIZ。
   ========================================================= */
(function () {
  'use strict';
  const DAY = 864e5;
  const ST_ORDER = { new: 0, learning: 1, review: 2, mastered: 3 };
  const S = () => App.state;
  const L = () => { const st = S(); if (!st.learn || typeof st.learn !== 'object' || Array.isArray(st.learn)) st.learn = {}; return st.learn; };
  const G = n => { try { return window[n] !== undefined ? window[n] : (0, eval)('typeof ' + n + '!=="undefined"?' + n + ':undefined'); } catch (e) { return undefined; } };

  /* ---------------- id 轉換 ---------------- */
  // 詞庫欄位清理（全站唯一一份；評審 v15 P0）：「足; 脚」「回る、回す」「(花を〜) 生ける, 活ける」→ 主形；讀音「けっこん (する)」「いく; ゆく」「いただく|頂く」→ 主讀
  const SPLIT = /\s*[;；,，、|｜]\s*/;
  const strip = s => String(s || '').replace(/[（(][^）)]*[）)]/g, ' ').replace(/[〜～]/g, '').trim();
  const hira = s => String(s || '').replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
  function lexForm(r) {
    const raw = Array.isArray(r) ? r : [r];
    const js = strip(raw[0]).split(SPLIT).map(x => x.trim()).filter(Boolean);
    const ks = strip(raw[1]).split(SPLIT).map(x => x.replace(/\s+/g, '').trim()).filter(x => x && !/[一-龯々]/.test(x));
    const jp = js[0] || String(raw[0] || '').trim();
    return { jp, kana: ks[0] || '', alt: js.slice(1), altKana: ks.slice(1), note: (String(raw[1] || '').match(/[（(]([^）)]*)[）)]/) || [])[1] || '' };
  }
  const jp0 = s => lexForm([s]).jp || String(s || '');
  const kana0 = s => lexForm(['', s]).kana;
  // 學習 id：同形異讀（開く あく／ひらく、辛い からい／つらい、一日 いちにち／ついたち）分開記錄。
  //   該字面在詞庫只有一種讀音、或就是最低等級那筆的讀音 → 'v:字面'（舊紀錄照用）；其他讀音 → 'v:字面|讀音'
  let HOMO = null, HOMOsig = '';
  function homo() {
    const lex = (window.MIND && MIND.lex) || {}, sig = LVS.map(l => (lex[l] || []).length).join(',');
    if (HOMO && sig === HOMOsig) return HOMO;
    const all = new Map(), first = new Map();
    LVS.forEach(l => (lex[l] || []).forEach(r => { const f = lexForm(r), k = hira(f.kana); if (!f.jp || !k || f.jp === k) return; if (!first.has(f.jp)) first.set(f.jp, k); (all.get(f.jp) || all.set(f.jp, new Set()).get(f.jp)).add(k); }));
    HOMO = new Map(); all.forEach((ks, jp) => { if (ks.size > 1) HOMO.set(jp, first.get(jp)); });
    HOMOsig = sig; return HOMO;
  }
  function vid(jp, kana) {
    const j = jp0(jp), pk = homo().get(j), k = hira(kana0(kana) || kana || '');
    return pk && k && k !== pk ? 'v:' + j + '|' + k : 'v:' + j;
  }
  const rowId = r => { const f = lexForm(r); return vid(f.jp, f.kana); };
  const normP = s => String(s || '').replace(/[\s　]+/g, '').replace(/[。．.！!？?…]+$/, '');
  const GA = id => { const A = window.MIND && MIND.GALIAS; return (A && A[id]) || id; };
  const LVS = ['N5', 'N4', 'N3', 'N2', 'N1'];
  function lexRow(lv, i) { const a = window.MIND && MIND.lex && MIND.lex[lv]; return a ? a[+i] || null : null; }
  function gramOfLv(lv, i) { const g = window.MIND && MIND.gram; return g ? g.filter(x => x.lv === lv)[+i] || null : null; }
  // 學習 ID 別名（data/learn-alias.js，內容資料庫改字面時產生）：舊 id → 新 id
  const VA = id => { const A = window.LEARN_ALIAS; return (id && A && A[id]) || id; };
  function idOf(x, type) { return VA(idOf0(x, type)); }
  // 來源物件或舊 id → 新 id；無法解析（例如索引類但詞庫未載入）回傳 null
  function idOf0(x, type) {
    if (x == null) return null;
    if (typeof x === 'object') {
      if (type === 'chal') {   // {L, kind:'w'|'g', i}：挑戰舊索引，用當下詞庫查回
        if (x.kind === 'w') { const r = lexRow(x.L, x.i); return r ? rowId(r) : null; }
        const g = gramOfLv(x.L, x.i); return g ? 'g:' + GA(g.id).replace(/^gram:/, '') : null;
      }
      if (x.id) return idOf(x.id);
      if (!x.jp) return null;
      if (type === 'kana') return 'kana:' + String(x.kana || x.jp).split('・')[0];
      if (type === 'phrase' || type === 'p') return 'p:' + normP(x.jp);
      if (type === 'grammar' || type === 'g') return 'g:' + String(x.pat || x.jp);
      return vid(x.jp, x.kana);
    }
    const s = String(x);
    if (/^(kana|v|p|g|word|phrase|gram|w|num|cnt|cj|adj|idiom|proverb):/.test(s)) type = null;
    if (type === 'vocab' || type === 'v') return 'v:' + jp0(s);
    if (type === 'phrase' || type === 'p') return 'p:' + normP(s);
    if (type === 'grammar' || type === 'g') return 'g:' + s.replace(/^gram:/, '');
    if (type === 'kana') return 'kana:' + s;
    const i = s.indexOf(':'); if (i < 0) return s;
    const pre = s.slice(0, i), rest = s.slice(i + 1);
    switch (pre) {
      case 'v': case 'p': case 'g': case 'kana': return s;
      case 'word': case 'adj': return 'v:' + jp0(rest);
      case 'phrase': case 'idiom': case 'proverb': return 'p:' + normP(rest);
      case 'gram': return 'g:' + GA(s).replace(/^gram:/, '');
      case 'w': { const p = rest.split(':'); const r = lexRow(p[0], p[1]); return r ? rowId(r) : null; }
      default: return s;
    }
  }
  // 新 id → 知識庫 id（g:→gram:；v:→w:Lv:i 需詞庫已載入）
  const vIndex = {};
  function kbIdOf(id) {
    if (!id) return null;
    if (id.startsWith('g:')) return 'gram:' + id.slice(2);
    if (id.startsWith('cj:')) return id;
    if (id.startsWith('v:')) {
      const key = id, lex = (window.MIND && MIND.lex) || {};
      for (const lv of LVS) {
        const a = lex[lv]; if (!a) continue;
        if (!vIndex[lv] || vIndex[lv].n !== a.length) { const m = new Map(); a.forEach((r, i) => { const k = rowId(r); if (!m.has(k)) m.set(k, i); }); vIndex[lv] = { n: a.length, m }; }
        const i = vIndex[lv].m.get(key); if (i != null) return 'w:' + lv + ':' + i;
      }
    }
    return null;
  }

  /* ---------------- 排程（FSRS-lite） ---------------- */
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const META = ['jp', 'kana', 'romaji', 'zh', 'hint', 'emoji', 'source', 'lv', 'ex', 'exz', 'exw', 'from'];   // ex／exz／exw／from：在閱讀、歌曲裡遇到這個詞的原句、整句中文、原句裡的寫法、出處
  function putMeta(e, it, id) {
    if (!it || typeof it !== 'object') return;
    const m = e.m || (e.m = {}), isP = /^p:/.test(id || '');
    const own = typeof it.ex === 'string' && it.ex.trim();   // 使用者自己讀到的原句：整組換成最新一次
    META.forEach(k => {
      if (/^(ex|exz|exw|from)$/.test(k)) { if (own) { const v = it[k]; if (v != null && v !== '') m[k] = String(v).slice(0, k === 'ex' ? 160 : 80); else delete m[k]; } return; }
      const v = it[k]; if (v == null || v === '' || typeof v === 'object') return;
      // 空欄補上；來源一律換新；中文是佔位（（自填）（整句））就換成真的；句子卡的讀音／羅馬字以內建資料最新版為準（修正過的讀音不留舊的）
      if (m[k] == null || m[k] === '' || k === 'source' || (k === 'zh' && /^（(自填|整句)）/.test(m[k]) && !/^（(自填|整句)）/.test(v)) || (isP && (k === 'kana' || k === 'romaji') && !it.user)) m[k] = String(v);
    });
  }
  function blank(src) { return { s: 'new', due: 0, stab: 0, diff: 5, reps: 0, lapses: 0, last: 0, src: src || '' }; }
  function ensure(id, ctx) {
    const LL = L(); let e = LL[id];
    if (!e) { e = LL[id] = blank(ctx && ctx.src); e.add = Date.now(); }   // add：建立時間（我的頁判斷「隔天以上還記得」）
    if (ctx && ctx.item) putMeta(e, ctx.item, id);
    if (ctx && ctx.lv && !(e.m && e.m.lv)) putMeta(e, { lv: ctx.lv });
    return e;
  }
  const emit = (id, e, answered = false, self = false) => { try { document.dispatchEvent(new CustomEvent('learnchange', { detail: { id, e, answered, self } })); } catch (er) { } };
  // 分散到期：間隔 ≥1 天的卡，如果那天已排滿 DUE_CAP 張，往後順延（最多間隔的 3 成、至少 2 天），避免一次學 26 個隔天全部到期
  function spread(t, stab, self) {
    if (!(stab >= 0.5)) return t;
    const LL = L(), d0 = new Date(t); d0.setHours(0, 0, 0, 0);
    const day = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x.getTime(); };
    const load = {};
    for (const k in LL) { const e = LL[k]; if (k === self || !e || e.s === 'new' || !e.due) continue; const dd = day(e.due); load[dd] = (load[dd] || 0) + 1; }
    const max = Math.max(2, Math.round(stab * 0.3));
    for (let i = 0; i <= max; i++) { const dd = d0.getTime() + i * DAY; if ((load[dd] || 0) < DUE_CAP) return t + i * DAY; }
    return t;
  }
  // grade：0 忘了／答錯、1 困難、2 普通／答對、3 簡單；ctx.retryAt（答錯時的到期時間，毫秒）
  function record(id, grade, ctx) {
    ctx = ctx || {};
    id = idOf(id, ctx.type); if (!id) return null;
    const e = ensure(id, ctx), now = Date.now(), g = clamp(Math.round(+grade || 0), 0, 3), st0 = e.stab || 0;
    logDay(now);
    // 舊存檔沒有 c（最近一次真的答對的時間）：當時已算記住的，用最後作答時間補上
    if (e.c == null) e.c = learnedE(e) ? e.last || now : 0;
    if (e.s === 'new') { e.f = now; e.c = 0; delete e.w; }   // f：第一次作答時間；自己標回「沒學過」的也重新算
    else if (!e.reps && !e.f) e.f = now;
    delete e.savedNew; delete e.pre;
    e.reps++; e.g = g;
    if (g === 0) {
      e.lapses++; e.str = 0; e.w = now; delete e.hand;   // w：最近一次答錯的時間（複習篩「昨天答錯」）
      e.stab = clamp((e.stab || 0) * 0.3, 0.2, 1);   // 答錯後下一次間隔從 1 天重來
      e.diff = clamp((e.diff || 5) + 1.5, 1, 10);
      e.due = ctx.retryAt > now ? ctx.retryAt : 0; e.s = 'learning';   // retryAt：今日課答錯不當下到期，排到明天
    } else {
      // 有效的答對＝答題（不是自評），而且 6 小時內沒看過這個詞的答案；只有它會拉長間隔、算進「記住了」
      const gone = e.last ? now - e.last : Infinity;
      if (!ctx.self && gone >= COLD) {
        const early = e.due > now + 2 * 36e5, mult = [0, 1.2, 2.5, 3.5][g] * (1 + (5 - (e.diff || 5)) * 0.05);
        if (!st0) e.stab = [0, 0.6, 1, 3][g];
        else {
          const full = Math.max(st0 + [0, 0.2, 0.5, 1][g], st0 * mult);
          e.stab = early ? Math.max(st0, Math.min(full, gone / DAY * mult)) : full;   // 還沒到期就考：只證明記得了這麼多天
        }
        if (g >= 2) e.stab = Math.max(1, e.stab);
        e.c = now;
        e.due = spread(now + Math.max(0.02, e.stab) * DAY - (e.stab >= 1 ? 36e5 : 0), e.stab, id);
      } else {
        e.stab = Math.max(st0, Math.min(1, [0, 0.6, 1, 1][g]));
        if (!(e.due > now)) e.due = spread(now + DAY - 36e5, 1, id);   // 自評、剛看過答案才答對：最晚隔天再考
      }
      e.diff = clamp((e.diff || 5) - (g - 2) * 0.8, 1, 10);
      e.str = (e.str || 0) + 1;
      const proven = provenE(e);
      if (proven || !(e.hand && ST_ORDER[e.s] >= 2)) { delete e.hand; e.s = !proven ? 'learning' : e.stab >= 6 ? 'mastered' : 'review'; }
    }
    e.last = now; if (ctx.src) e.src = ctx.src;
    emit(id, e, true, !!ctx.self);   // 成長紀錄與本題一起存，批次作答仍遵守 nosave
    if (!ctx.nosave) App.save();
    return e;
  }
  // 練習日曆：每天作答幾次（只留最近 400 天）
  function logDay(t) {
    const d = new Date(t), k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const st = S(); if (!st.days || typeof st.days !== 'object') st.days = {};
    st.days[k] = (st.days[k] || 0) + 1;
    const ks = Object.keys(st.days); if (ks.length > 400) ks.sort().slice(0, ks.length - 400).forEach(x => delete st.days[x]);
  }
  // 遊戲、聽力答對：只更新已經在學的項目，不把聽過的句子全部塞進複習
  const right = (id, ctx) => get(id) ? record(id, 2, ctx) : null;
  // 手動設定狀態（知識庫三態）：'new'｜'learning'｜'review'｜'mastered'
  function setStatus(id, s, ctx) {
    ctx = ctx || {};
    id = idOf(id, ctx.type); if (!id || !(s in ST_ORDER)) return null;
    if (s === 'new' && !L()[id] && !ctx.item) return null;
    const e = ensure(id, ctx), now = Date.now();
    delete e.savedNew; delete e.pre; delete e.star; delete e.sa; delete e.hand; e.ack = e.lapses || 0;
    e.s = s;
    if (s === 'new') { e.stab = 0; e.due = 0; e.str = 0; }
    else {
      e.hand = 1; if (!e.f) e.f = now;
      if (s === 'learning') { e.stab = Math.min(e.stab || 1, 1.5); e.due = now; }
      else { e.stab = s === 'review' ? clamp(e.stab || 3, 2, 5.9) : Math.max(e.stab || 0, 7); e.due = spread(now + e.stab * DAY, e.stab, id); e.last = e.last || now; }
    }
    if (ctx.src) e.src = ctx.src;
    if (!ctx.nosave) App.save();
    emit(id, e);
    return e;
  }
  const get = id => { id = idOf(id); return id ? L()[id] || null : null; };
  const status = id => { const e = get(id); return e ? e.s : 'new'; };
  const atLeast = (id, s) => ST_ORDER[status(id)] >= ST_ORDER[s];
  function star(id, on, ctx) {
    ctx = ctx || {};
    id = idOf(id, ctx.type); if (!id) return null;
    const LL = L();
    if (on === false) {
      const e = LL[id]; if (!e) return null;
      if (e.pre) { delete e.hand; Object.assign(e, e.pre); }   // 加入後還沒作答：回到加入前的程度
      else if (e.savedNew && !e.reps && e.s === 'learning') e.s = 'new';
      delete e.pre; delete e.sa; delete e.savedNew; delete e.star; e.ack = e.lapses || 0;
      App.save(); emit(id, e); return e;
    }
    const e = ensure(id, ctx);
    // 自己加入複習＝說「還不會」：之後答對才往上走；加入前的程度留在 pre，移出時還原
    if (!e.star || levelE(e) !== 'no') {
      if (!e.pre) { e.pre = { s: e.s, stab: e.stab || 0, due: e.due || 0, str: e.str || 0 }; if (e.hand) e.pre.hand = 1; }
      if (e.s === 'new' && !e.reps) e.savedNew = 1;
      e.sa = Date.now(); delete e.hand;
      e.s = 'learning'; e.due = 0; e.str = 0; if (e.stab >= 2) e.stab = 1.5;
    }
    e.star = 1; delete e.ack; if (!e.add) e.add = Date.now();
    if (!ctx.nosave) App.save();
    emit(id, e);
    return e;
  }
  function fav(id, on, ctx) {
    id = idOf(id, ctx && ctx.type); if (!id) return null;
    const e = on === false ? L()[id] : ensure(id, ctx); if (!e) return null;
    if (on === false) delete e.fav; else e.fav = 1;
    App.save(); emit(id, e); return e;
  }
  // 我的字卡只是把詞留下來，不等同「還不會」。不更改排程、答題、自評、辭典收藏或過去原句。
  function cardId(it) {
    if (!it || typeof it.jp !== 'string' || !it.jp.trim() || /^(phrase|grammar|sentence|p|g)$/.test(it.type)) return null;
    const id = it.id && idOf(it.id);
    if (id && /^(p|g):/.test(id)) return null;
    if (id && /^(kana:|v:[^|]+\|)/.test(id)) return id;
    return idOf({jp:it.jp,kana:it.kana},it.type === 'kana' ? 'kana' : 'vocab');
  }
  function addToDeck(it) {
    const id = cardId(it);
    if (!id || typeof it.zh!=='string' || !it.zh.trim() || it.zh==='（自填）') return false;
    const target = L()[id];
    if (target?.card) return false;
    const e = ensure(id,{src:'card'});
    const example = Array.isArray(it.ex) ? it.ex[0] : null;
    const ex = example?.jp || (typeof it.ex==='string' ? it.ex : '');
    const item = {...it,ex,exz:example?.zh||it.exz,exw:it.exw||example?.focus?.s,from:it.from||it.source};
    // 保留在其他文章遇到的原文。這張卡的例句、意思與出處獨立保留。
    if (!e.m) e.m = {};
    const old = {...e.m};
    putMeta(e,item,id);
    Object.assign(e.m,old);
    const card = {at:Date.now()};
    for (const k of ['jp','kana','zh','ex','exw','exz','from','source','lv']) {
      if (typeof item[k] === 'string' && item[k]) card[k] = item[k].slice(0,k==='ex'?200:120);
    }
    e.card=card;
    return id;
  }
  // 批次收藏只存檔一次。保留每個字原有的學習資料，且不觸發作答獎勵。
  function saveCards(items) {
    const ids=[];
    for(const it of items){const id=addToDeck(it);if(id)ids.push(id);}
    if(ids.length){App.save();for(const id of ids)emit(id,L()[id]);}
    return ids.length;
  }
  function saveCard(it) { return saveCards([it])===1; }
  function removeCard(id) {
    id=idOf(id);
    const e=L()[id];if (!e?.card) return false;
    delete e.card;
    App.save();emit(id,e);return true;
  }
  function savedCards() {
    const entries=L();
    return Object.keys(entries).filter(id=>entries[id]?.card && /^(v|kana):/.test(id))
      .sort((a,b)=>entries[b].card.at-entries[a].card.at)
      .map(id=>{const c=entries[id].card,v=view(id);
        for(const k of ['jp','kana','zh','ex','exw','exz','from','source','lv']) if(typeof c[k]==='string') v[k]=c[k];
        return v;
      });
  }
  function carryCard(keep,other) {
    if (other.card && (!keep.card || keep.card.at < other.card.at)) keep.card=other.card;
  }
  const inList = e => !!e && (!!e.star || (e.lapses || 0) > (e.ack || 0));
  const isDue = (e, now) => e.s !== 'new' && (e.reps > 0 || e.star || e.lapses) && (e.due || 0) <= now;
  // 今天到期數：首頁、我的、導覽紅點共用這一個
  function dueCount() { const now = Date.now(), LL = L(); let n = 0; for (const id in LL) if (isDue(LL[id], now)) n++; return n; }
  // 「記住了」統一定義：答題答對（自評不算），而且距離第一次學、最近一次答錯、自己說不會都 ≥20 小時（＝隔天以上還記得）
  //   舊存檔沒有 c：照存檔當時的狀態＋最後作答時間
  const LEARN_GAP = 20 * 36e5, COLD = 6 * 36e5;
  const provenE = e => {
    const t = Math.max(e.f || 0, e.w || 0, e.sa || 0);
    return e.c != null ? e.c > 0 && e.c - t >= LEARN_GAP : ST_ORDER[e.s] >= 2 && (e.stab || 0) >= 1 && (!t || (e.last || 0) - t >= LEARN_GAP);
  };
  const learnedE = e => !!e && (e.hand ? ST_ORDER[e.s] >= 2 : provenE(e));
  // 全站同一套程度：new 沒學過｜no 還不會（最近一次答錯，或自己加入、還沒答對）｜mid 還不熟（答對過，還沒隔天再對）｜ok 記住了（隔天以上再答對，或自己標的）
  //   答錯後 10 分鐘內重做對的不算（剛看過答案）
  function levelE(e) {
    if (!e || (e.s === 'new' && !e.star)) return 'new';
    if (e.hand) return ST_ORDER[e.s] >= 2 ? 'ok' : 'mid';
    if (e.w && (e.last || 0) - e.w < 6e5) return 'no';
    if (e.sa && !(e.g > 0 && (e.last || 0) > e.sa)) return 'no';
    if (learnedE(e)) return 'ok';
    return e.reps > 0 && e.g !== 0 ? 'mid' : e.star || e.reps ? 'no' : 'mid';
  }
  const level = id => levelE(get(id));
  // 自己標程度（辭典）：四格與全站同名
  const setLevel = (id, lv, ctx) => lv === 'no' ? star(id, true, ctx) : setStatus(id, { new: 'new', mid: 'learning', ok: 'review' }[lv], ctx);
  const LEVELS = [['no', '還不會'], ['mid', '還不熟'], ['ok', '記住了'], ['new', '沒學過']];
  // V3.52.0 級數和熟度合成字左邊的一條直線：顏色＝級數（N5 綠、N4 藍、N3 紫、N2 黃、N1 紅、沒有級數灰），塗滿的高度＝熟度（沒學過 0、還不會 1/3、還不熟 2/3、記住了 滿）
  const FAM_N = { no: 1, mid: 2, ok: 3 };
  // o：k＝直接指定熟度；pct＝用百分比塗滿（主題、級數進度）；label＝說明文字
  function bar(lv, id, o) {
    o = o || {};
    const L0 = String(lv || '').toLowerCase(), c = /^n[1-5]$/.test(L0) ? L0 : 'nx', k = o.k || (o.pct == null && id ? level(id) : 'new');
    const h = o.pct != null ? Math.max(0, Math.min(100, Math.round(o.pct))) : [0, 33, 66, 100][FAM_N[k] || 0];
    const t = o.label || [c === 'nx' ? '' : c.toUpperCase(), o.pct != null ? '完成 ' + h + '%' : LEVELS.find(x => x[0] === k)[1]].filter(Boolean).join('・');
    return `<i class="lvbar ${c}" role="img" aria-label="${t}" title="${t}"><i style="height:${h}%"></i></i>`;
  }
  const barKey = () => `<p class="lvkey" aria-hidden="true">${LEVELS.slice(0, 3).map(([k, n]) => `<span>${bar((App.profile() || {}).lv, '', { k })}${n}</span>`).join('')}</p>`;
  function learnedCount(opt) {
    opt = opt || {}; const LL = L(); let n = 0;
    for (const id in LL) { const e = LL[id]; if (opt.type && !id.startsWith(opt.type + ':')) continue; if (opt.lv && !(e.m && e.m.lv === opt.lv)) continue; if (learnedE(e)) n++; }
    return n;
  }
  // 「明天到期」：到明天結束前會到期的數量（含今天還沒複習的）；各結算頁共用這一個
  function dueTomorrow() {
    const end = new Date(); end.setHours(0, 0, 0, 0); const tmr = end.getTime() + 2 * DAY, LL = L(); let n = 0;
    for (const id in LL) { const e = LL[id]; if (e.s !== 'new' && (e.reps || e.star || e.lapses) && (e.due || 0) < tmr) n++; }
    return n;
  }
  // 一天新學量：讓明天到期 ≤ DUE_CAP。plannedDue＝今天會複習掉的到期數；新學每個約讓明天 +1
  const DUE_CAP = 20;
  function freshBudget(base, plannedDue, min) {
    const left = DUE_CAP - Math.max(0, dueTomorrow() - (plannedDue || 0));
    return Math.max(min || 0, Math.min(base, left));
  }
  function due(n) {
    const now = Date.now(), LL = L();
    const ids = Object.keys(LL).filter(id => isDue(LL[id], now)).sort((a, b) => (LL[a].due || 0) - (LL[b].due || 0) || (LL[b].lapses || 0) - (LL[a].lapses || 0));
    return n ? ids.slice(0, n) : ids;
  }

  /* ---------------- 顯示資料（Tracker 檢視） ---------------- */
  function metaOf(id) {
    const e = L()[id], m = Object.assign({}, e && e.m);
    if (!m.jp) {
      const rest = id.slice(id.indexOf(':') + 1);
      if (id.startsWith('kana:')) { const K = G('BY_HIRA'), k = K && K[rest]; if (k) Object.assign(m, { jp: k[0] + '・' + k[1], kana: k[0], romaji: k[2], zh: '讀音 ' + k[2] + '（諧音：' + k[3] + '）', emoji: k[4], source: m.source || '五十音' }); else m.jp = rest; }
      else if (id.startsWith('g:')) { m.jp = rest; const g = window.MIND && MIND.gram && MIND.gram.find(x => x.id === 'gram:' + rest); if (g) { m.zh = m.zh || g.zh; m.lv = m.lv || g.lv; } m.source = m.source || '📐 文法'; }
      else m.jp = rest;
    }
    return m;
  }
  const SRC_NAME = { chal: '🏆 挑戰', card: '🎴 字卡', kb: '📘 辭典', world: '🗾 冒險', review: '📌 複習', mind: '📘 辭典' };
  function view(id) {
    id = idOf(id); if (!id) return null;
    const e = L()[id]; if (!e) return null;
    const m = metaOf(id);
    return {
      id, jp: m.jp || '', kana: m.kana || '', romaji: m.romaji || '', zh: m.zh || '', hint: m.hint || '', emoji: m.emoji || '',
      source: m.source || SRC_NAME[e.src] || '其他', lv: m.lv || '', ex: m.ex || '', exz: m.exz || '', exw: m.exw || '', from: m.from || '',
      added: e.add || e.last || 0, seen: e.last || 0, right: Math.max(0, (e.reps || 0) - (e.lapses || 0)), wrong: e.lapses || 0,
      streak: e.str || 0, mastered: e.s === 'mastered', due: e.due || 0, s: e.s, inList: inList(e), star: !!e.star
    };
  }
  const views = filter => { const LL = L(); return Object.keys(LL).filter(id => !filter || filter(LL[id], id)).map(view); };

  /* ---------------- 統計 ---------------- */
  function stats(opt) {
    opt = opt || {};
    const now = Date.now(), LL = L(), o = { total: 0, new: 0, learning: 0, review: 0, mastered: 0, due: 0, list: 0, known: 0 };
    for (const id in LL) {
      const e = LL[id];
      if (opt.type && !id.startsWith(opt.type + ':')) continue;
      if (opt.lv && !(e.m && e.m.lv === opt.lv)) continue;
      o.total++; o[e.s] = (o[e.s] || 0) + 1;
      if (isDue(e, now)) o.due++;
      if (inList(e) && e.s !== 'mastered') o.list++;
      if (learnedE(e)) o.known++;
    }
    return o;
  }

  /* 弱項圖的軸（「我的」和「日檢」同一套）：[名稱, 0–100 或 null, 說明]
     單字、文法＝記住了／（記住了＋還不會）；讀解、聽解＝該級最近 60 題答對率。少於 5 個不算（null）。Lv 省略＝不分級 */
  function axes(Lv) {
    const LL = L(), T = { v: [0, 0], g: [0, 0] }, ans = (S().chal || {}).ans || {};
    for (const id in LL) {
      const t = T[id.slice(0, id.indexOf(':'))], e = LL[id]; if (!t || !e || (Lv && !(e.m && e.m.lv === Lv))) continue;
      const k = levelE(e); if (k === 'ok') t[0]++; else if (k === 'no') t[1]++;
    }
    return [['v', '單字'], ['g', '文法']].map(([k, n]) => { const [a, b] = T[k]; return [n, a + b >= 5 ? Math.round(a / (a + b) * 100) : null, a + b >= 5 ? `記住 ${a}・還不會 ${b}` : '']; })
      .concat([['reading', '讀解'], ['listen', '聽解']].map(([k, n]) => { const s = (Lv ? [Lv] : LVS).map(l => ans[l + ':' + k] || '').join(''); return [n, s.length >= 5 ? Math.round((s.split('1').length - 1) / s.length * 100) : null, s.length >= 5 ? `最近 ${s.length} 題` : '']; }));
  }

  /* 背一批（辭典、字卡、歌曲、文章共用）：回傳 act 的 steps＝滑卡＋馬上考同一批
     順序：還不會 → 沒學過 → 還不熟 → 記住了；30 分鐘內練過的排最後。上一批中途離開、還沒考到的先補完（12 小時內） */
  const BATCH_Q = '馬上考';
  function memSteps(key, items, o) {
    o = o || {};
    const now = Date.now(), st = S(), M = st.mem && typeof st.mem === 'object' ? st.mem : (st.mem = {}), quiz = o.quiz !== false;
    const E = id => L()[id] || {}, by = new Map(items.map(x => [idOf(x.id) || x.id, x])), B = M[key], sig = o.sig || '', done = (id, t) => (E(id).last || 0) >= t;
    const step = (cards, ask) => (cards.length ? [{ type: 'swipe', items: cards }] : []).concat(quiz && ask.length ? [{ type: 'choice', items: ask, params: Object.assign({ mode: 'mix', retry: true }, o.params), title: BATCH_Q }] : []);
    // 篩「沒學過」背完會離開清單，所以整批存起來（B.it）；換了範圍（sig）就不接上一批
    if (quiz && B && B.sig === sig && now - B.at < DAY / 2 && B.n < 3) {
      const at = id => by.get(id) || (B.it || {})[id], left = B.ids.filter(id => at(id) && !(done(id, B.at) && E(id).src === BATCH_Q));
      if (left.length) { B.n++; App.save(); return step(left.filter(id => !done(id, B.at)).map(at), left.map(at)); }
    }
    const rank = { no: 0, new: 1, mid: 2, ok: 3 };
    const ids = [...by.keys()].map((id, i) => [rank[level(id)] + (E(id).last && now - E(id).last < 18e5 ? 10 : 0), i, id]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, o.n || 6).map(x => x[2]);
    const pick = ids.map(id => by.get(id)); M[key] = { ids, at: now, n: 1, sig, it: Object.fromEntries(ids.map((id, i) => [id, pick[i]])) };
    Object.keys(M).sort((a, b) => M[b].at - M[a].at).slice(6).forEach(k => delete M[k]); App.save(); return step(pick, pick);
  }

  /* ---------------- 今日課 queue ---------------- */
  const lvKey = () => { let p = 'zero'; try { p = App.profile().lv; } catch (e) { } return p === 'zero' ? 'N5' : String(p).toUpperCase(); };
  const isFresh = id => { const e = L()[id]; return !e || (e.s === 'new' && !e.reps); };
  const arr = a => Array.isArray(a) ? a : [];
  // 已學平假名（清音 46）：Learn 的 kana: 有作答或非 new，加上舊課程 kanaL.h；首頁與手冊共用
  const SEION = 'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん';
  function kanaLearned() {
    const LL = L(), out = new Set(((S().kanaL || {}).h || []).filter(c => SEION.includes(c)));
    for (const c of SEION) { const e = LL['kana:' + c]; if (e && (e.reps || (e.s !== 'new' && !e.savedNew))) out.add(c); }
    return [...SEION].filter(c => out.has(c));
  }
  function kanaFresh(n) {
    const K = G('KANA') || [], kl = new Set(kanaLearned());
    return K.filter(k => !kl.has(k[0]) && isFresh('kana:' + k[0])).slice(0, n).map(k => ({ id: 'kana:' + k[0], type: 'kana', jp: k[0] + '・' + k[1], kana: k[0], romaji: k[2], zh: '讀音 ' + k[2] + '（諧音：' + k[3] + '）', emoji: k[4], source: '五十音' }));
  }
  function travelFresh(n, lv) {
    const out = [], seen = new Set();
    const push = (w, t, src, ex) => {
      if (!w || !w.jp || out.length >= n) return;
      const id = idOf(w, t); if (seen.has(id) || !isFresh(id)) return; seen.add(id);
      out.push(Object.assign({ id, type: t === 'phrase' ? 'phrase' : 'vocab', jp: w.jp, kana: w.kana || '', romaji: w.romaji || '', zh: w.zh || '', hint: w.hint || '', emoji: w.emoji || '', source: src }, ex));
    };
    if (lv === 'zero') { const k = kanaFresh(n); if (k.length) return k; }
    if (['n3', 'n2', 'n1'].includes(lv)) travelLvFresh(lv.toUpperCase(), push);   // N3 以上：先學本級旅程情境的店員話（依程度）
    return out.length >= n ? out : sceneFresh(n, lv, push, out);
  }
  // 旅程九站（data/travel.js）本級情境：店員／站員說的話（日文＋讀音＋中文），N3～N1 才用
  const TRAVEL_HI = lv => ['n3', 'n2', 'n1'].includes(lv);
  function travelLvFresh(L, push) {
    const T = window.TravelData; if (!T || !Array.isArray(T.stops)) return;
    for (const st of T.stops) arr(st.events && st.events[L]).forEach(e => { if (Array.isArray(e) && e[1] && e[2]) push({ jp: e[1], kana: e[5] || '', zh: e[2], hint: st.name + '：' + e[0] }, 'phrase', '🧳 旅程 ' + L + '・' + st.name, { lv: L }); });
  }
  // 零基礎＋旅遊：五十音之外每堂混入 1–2 句旅遊必備句（短句、附讀音與羅馬字、中文）；學滿 10 個假名後 2 句
  const KANA_PH_PREF = ['すみません', 'これください', 'ありがとうございます', 'トイレはどこですか', 'いくらですか'];
  function kanaMix(n) {
    const out = kanaFresh(n);
    let goals = []; try { goals = App.profile().goals || []; } catch (e) { }
    if (!goals.includes('travel')) return out;
    const k = kanaLearned().length >= 10 ? 2 : 1, ph = [], cand = [];
    for (const s of arr(G('SCENES'))) for (const w of arr(s.phrases)) {
      if (!w || !w.jp || !w.kana || !w.zh || String(w.jp).length > 10) continue;
      cand.push([w, s]);
    }
    const rank = w => { const i = KANA_PH_PREF.findIndex(x => normP(w.kana).startsWith(x) || normP(w.jp).startsWith(x)); return i < 0 ? 99 : i; };
    cand.sort((x, y) => rank(x[0]) - rank(y[0]));
    for (const [w, s] of cand) {
      if (ph.length >= k) break;
      const id = idOf(w, 'phrase'); if (!isFresh(id) || ph.some(x => x.id === id)) continue;
      ph.push({ id, type: 'phrase', jp: w.jp, kana: w.kana, romaji: w.romaji || '', zh: w.zh || '', hint: w.use || w.hint || '', source: '🧳 旅遊必備句・' + s.name, scene: s.id || s.name });
    }
    return out.concat(ph);
  }
  function sceneFresh(n, lv, push, out) {
    const sc = arr(G('SCENES'));
    const phraseFirst = ['n4', 'n3', 'n2', 'n1'].includes(lv);
    const order = phraseFirst ? ['phrases', 'vocab'] : ['vocab', 'phrases'];
    for (const k of order) for (const s of sc) { arr(s[k]).forEach(w => push(w, k === 'vocab' ? 'vocab' : 'phrase', s.name)); if (out.length >= n) return out; }
    const W = window.WORLD;
    const X = window.SCENE_SHOP;   // 旅遊包店家品項（data/scene-ext.js）
    if (X) for (const k in X) { arr(X[k].vocab).forEach(w => push(w, 'vocab', '🧳 店家品項')); if (out.length >= n) return out; }
    if (W && W.shops) for (const sid in W.shops) { arr(W.shops[sid].items).forEach(it => push(it, 'vocab', W.shops[sid].name || '冒險')); if (out.length >= n) break; }
    return out;
  }
  function examFresh(n) {
    const Lv = lvKey(), M = window.MIND, out = [];
    if (!M) return out;
    const half = Math.ceil(n / 2);
    arr(M.gram).filter(g => g.lv === Lv).sort((a, b) => (a.ord || 0) - (b.ord || 0)).some(g => {
      const id = 'g:' + g.id.replace(/^gram:/, '');
      if (isFresh(id)) out.push({ id, type: 'grammar', jp: g.pat, kana: '', zh: g.zh, hint: g.conn ? '接續：' + g.conn : '', lv: g.lv, source: '📐 文法 ' + g.lv });
      return out.length >= Math.min(half, 3);
    });
    const lex = M.lex && M.lex[Lv];
    if (lex) for (const r of lex.filter(r => r[7]).concat(lex.filter(r => !r[7]))) {
      if (out.length >= n) break;
      const f = lexForm(r), id = rowId(r); if (!isFresh(id) || out.some(o => o.id === id)) continue;
      out.push({ id, type: 'vocab', jp: f.jp, kana: f.kana || f.jp, zh: r[2] || '', lv: Lv, source: 'JLPT ' + Lv });
    }
    return out.slice(0, n);
  }
  // 歌曲新聞：先用閱讀／歌曲收進來還沒學的詞 → 最後播放（或最近存的）那首歌的歌詞詞彙 → 今日短文的句子 → 同級其他短文；不用旅遊句補位
  function dailyPick() { let lv = 'zero'; try { lv = App.profile().lv; } catch (e) { } const R = window.READING; return R && typeof R.pick === 'function' ? R.pick(lv, App.today()) : null; }
  let SONG = null;   // prepare('fun') 時讀出的歌：{id, title, lines:[{jp,zh}]}；SONGS＝候選（上次那首 → 我的歌 → 熱門第一首）
  let SONGS = [];
  const okSong = s => s && Array.isArray(s.lines) && s.lines.length ? { id: s.id, title: s.title || '', lines: s.lines } : null;
  function loadSong() {
    const I = App.idb; SONGS = []; SONG = null;
    const last = S().songLast, SG = window.Songs;
    const getS = id => I ? I.get('song:' + id).catch(() => null) : Promise.resolve(null);
    const idx = I ? I.get('songs:index').then(a => Array.isArray(a) ? a.filter(x => !x.cat).map(x => x.id) : []).catch(() => []) : Promise.resolve([]);
    return idx.then(ids => {
      if (last && last.id) ids = [last.id].concat(ids.filter(x => x !== last.id));
      return Promise.all(ids.slice(0, 4).map(getS));
    }).then(list => {
      SONGS = list.map(okSong).filter(Boolean);
      // 還沒有歌：匯入熱門第一首（最多等 6 秒）
      if (SONGS.length || !SG || typeof SG.importHot !== 'function' || !Array.isArray(SG.HOT) || !SG.HOT[0]) return null;
      const imp = SG.importHot(0).then(id => id ? getS(id) : null).catch(() => null);
      return Promise.race([imp, new Promise(r => setTimeout(() => r(null), 6000))]).then(s => { s = okSong(s); if (s) SONGS.push(s); });
    }).then(() => {
      SONGS = SONGS.filter(Boolean);
      return (SONG = SONGS[0] || null);
    }).catch(() => (SONG = null));
  }
  const POS_OK = /^(n|v|i|na|adv)$/;
  // 函式詞不當單字出題（そう＝樣態／傳聞、よう、こと…）；て形後的補助動詞、連用形後的すぎる／やすい也不出（評審 v15 P0）
  const FUNC = /^(そう|よう|こと|もの|ところ|わけ|はず|ため|まま|ほど|くらい|ぐらい|だけ|ばかり|つもり|みたい|らしい)$/;
  function auxAfter(tk, t) {
    const p = tk[tk.indexOf(t) - 1]; if (!p) return false;
    if (/^(しまう|いる|おく|みる|くる|いく|ある|あげる|くれる|もらう|ほしい)$/.test(t.base) && /[てで]$/.test(p.s)) return true;
    if (/^(すぎる|やすい|にくい|始める|出す|続ける|終わる|合う)$/.test(t.base) && /^(v|i)$/.test(p.pos || '')) return true;
    return false;
  }
  function songWords(n) {
    const J = window.JPText, out = [];
    if (!SONGS.length || !J || typeof J.tokenize !== 'function' || !J.size) return out;
    for (const sg of SONGS) {
      for (const l of sg.lines) {
        const jp = String(l.jp || '').trim(); if (!jp || jp.length > 40) continue;
        let tk = []; try { tk = J.tokenize(jp); } catch (e) { }
        for (const t of tk) {
          if (out.length >= n) break;
          if (!t.known || !t.zh || t.gram || !POS_OK.test(t.pos || '') || String(t.base).length < 2 || FUNC.test(t.base) || auxAfter(tk, t) || (J.isFunc && J.isFunc(t, tk[tk.indexOf(t) - 1]))) continue;
          const id = vid(t.base, t.bkana); if (!isFresh(id) || out.some(x => x.id === id)) continue;
          out.push({ id, type: 'vocab', jp: t.base, kana: t.bkana || '', zh: String(t.zh).split(/[；;]/)[0], lv: t.lv || '', ex: [jp, l.zh || ''], source: '🎵 歌詞：' + sg.title, song: sg.id });
        }
        if (out.length >= n) break;
      }
      if (out.length >= n) break;
    }
    if (out.length) SONG = SONGS.find(x => x.id === out[0].song) || SONG;
    return out;
  }
  // 歌曲新聞：歌詞詞優先（上次那首 → 我的歌 → 熱門第一首）→ 閱讀／歌曲收進來還沒學的詞 → 今日短文的句子；不用旅遊句補位
  function funFresh(n) {
    const LL = L(), out = songWords(n);
    for (const id in LL) {
      if (out.length >= n) break;
      const e = LL[id], src = (e.m && e.m.source) || e.src || '';
      if (!e.reps && /歌|song|閱讀|文章|read|新聞|📰|🎵/.test(src) && !out.some(x => x.id === id)) { const v = view(id); v.type = id.startsWith('p:') ? 'phrase' : 'vocab'; out.push(v); }
    }
    const R = window.READING, a = dailyPick();
    let lv = 'zero'; try { lv = App.profile().lv; } catch (e) { }
    const arts = a ? [a] : [];
    if (R && Array.isArray(R.daily)) R.daily.filter(x => x.lv === (a ? a.lv : lv) && x !== a).forEach(x => arts.push(x));
    for (const art of arts) {
      if (out.length >= n) break;
      (art.p || []).forEach(([jp, zh]) => {
        if (out.length >= n || !jp || jp.length > 60) return;
        const id = idOf({ jp }, 'phrase');
        if (!id || !isFresh(id) || out.some(x => x.id === id)) return;
        out.push({ id, type: 'phrase', jp, kana: /^[ぁ-ゖァ-ヺー、。！？「」\s]+$/.test(jp) ? jp : '', zh, source: '📰 ' + (art === a ? '今日短文' : '短文') + '：' + art.title });
      });
    }
    return out.slice(0, n);
  }
  function bizList() {
    const B = window.BIZ; if (!B) return [];
    if (Array.isArray(B)) return B;
    if (Array.isArray(B.items)) return B.items;
    // data/biz/units-*.js：依單元順序取 單字 → 句子（路線未載入時的今日課新學來源）
    if (Array.isArray(B.units)) return [].concat(...B.units.map(u => arr(u.vocab).map(v => Object.assign({ type: 'vocab', lv: u.lv, source: '💼 ' + u.title }, v)).concat(arr(u.phrases).map(v => Object.assign({ type: 'phrase', lv: u.lv, hint: v.when || '', source: '💼 ' + u.title }, v)))));
    const o = []; Object.keys(B).forEach(k => { const v = B[k]; if (Array.isArray(v)) o.push(...v); else if (v && Array.isArray(v.items)) o.push(...v.items); });
    return o;
  }
  function workFresh(n) {
    const out = [];
    bizList().some(x => {
      if (!x || !x.jp) return false;
      const t = x.type === 'grammar' ? 'grammar' : x.type === 'vocab' || x.type === 'word' ? 'vocab' : x.type === 'phrase' ? 'phrase' : (String(x.jp).length > 6 ? 'phrase' : 'vocab');
      const id = x.id && /^(v|p|g):/.test(x.id) ? x.id : idOf(x, t);
      if (isFresh(id)) out.push({ id, type: t, jp: x.jp, kana: x.kana || '', romaji: x.romaji || '', zh: x.zh || '', hint: x.hint || x.note || '', emoji: x.emoji || '', lv: x.lv || '', source: x.source || '💼 商務' });
      return out.length >= n;
    });
    return out;
  }
  const APPLY = {
    travel: () => ({ route: 'play', params: {}, label: '到冒險地圖的店家實際說說看' }),
    exam: () => ({ route: 'challenge-play', params: { lv: lvKey(), t: 'mix' }, label: lvKey() + ' 綜合 10 題' }),
    // 歌曲新聞：固定唱一首歌（最後那首，沒有就公有領域歌曲）；不再依日期輪替，也不重複剛學過的短文
    // 今天學的歌詞詞出自哪首就唱哪首；公有領域歌曲沒匯入也能開（song 路由會自動匯入）
    fun: () => {
      if (SONG && SONG.id) return { route: 'song', params: { id: SONG.id }, label: '唱一首歌：' + (SONG.title || '今天那首') };
      const last = S().songLast, H = window.Songs && Array.isArray(Songs.HOT) && Songs.HOT[0];
      return last && last.id ? { route: 'song', params: { id: last.id }, label: '唱一首歌：' + (last.title || '上次那首') }
        : H ? { route: 'song', params: { id: 'yt:' + H[2] }, label: '唱一首歌：' + H[0] } : { route: 'songs', params: {}, label: '唱一首歌：熱門精選第一首' };
    },
    work: () => ({ route: 'biz', params: {}, label: '商務情境練習' })
  };
  function queue(goal, size) {
    let p = { lv: 'zero', goals: ['travel'] }; try { p = App.profile(); } catch (e) { }
    goal = goal || (p.goals && p.goals[0]) || 'travel';
    const n = Number.isInteger(size) ? Math.max(0, Math.min(30, size)) : ['n3', 'n2', 'n1'].includes(p.lv) ? 8 : p.lv === 'zero' ? 5 : 6;
    let fresh = goal === 'exam' ? examFresh(n) : goal === 'work' ? workFresh(n) : goal === 'fun' ? funFresh(n) : goal === 'kana' ? kanaMix(n) : travelFresh(n, p.lv);
    try {
      const pu = goal !== 'fun' && goal !== 'kana' && !(goal === 'travel' && TRAVEL_HI(p.lv)) && window.Path && typeof Path.nextUnit === 'function' ? Path.nextUnit(goal) : null;
      if (pu && Array.isArray(pu.items) && pu.items.length) {
        const fromUnit = pu.items.filter(x => x && x.id && isFresh(x.id)).map(x => Object.assign({ source: '🧭 ' + (pu.title || '路線') }, x));
        fresh = fromUnit.concat(fresh.filter(x => !fromUnit.some(y => y.id === x.id))).slice(0, n);
      }
    } catch (e) { }
    return { goal, due: due(15).map(view), fresh: fresh.slice(0, n), apply: (APPLY[goal] || APPLY.travel)() };
  }
  // 需要的內容先載入（日檢：文法＋當級詞庫）再回傳 queue
  function prepare(goal, size) {
    let p = { goals: ['travel'] }; try { p = App.profile(); } catch (e) { }
    goal = goal || (p.goals && p.goals[0]) || 'travel';
    const src = goal === 'exam' ? ['data/mind/grammar.js', 'data/mind/lex-' + lvKey().toLowerCase() + '.js'] : goal === 'fun' ? ['data/reading/daily.js'] : goal === 'travel' && TRAVEL_HI(p.lv) ? ['data/travel.js'] : [];
    let pr = src.reduce((pr, s) => pr.then(() => App.loadScript(s)), Promise.resolve()).catch(() => { });
    // 歌曲新聞：有存歌就讀歌詞，載入斷詞（JPText）取歌詞裡的詞
    // 用完整詞庫（同歌詞頁 songs.js:388）：冷啟動會把「飲み込んで」拆成「込む＝擁擠」並當新詞教（Claude 對抗 R10 P0-2）
    if (goal === 'fun') pr = pr.then(loadSong).then(s => s ? App.loadScript('js/jp-text.js').then(() => window.JPText && JPText.ready(true)) : 0).catch(() => { });
    if (window.Path && typeof Path.prepare === 'function' && goal !== 'fun' && goal !== 'kana') pr = pr.then(() => Path.prepare(goal)).catch(() => { });
    return pr.then(() => queue(goal, size));
  }

  /* ---------------- 知識庫狀態相容層（取代 localStorage jpq.mind.v1） ----------------
     Learn.mindST() 回傳與舊 ST 相同形狀的物件：learned／ing／fav 由 Learn 計算，done／best／toured／recent 存 App.state.mind */
  const mindData = () => { const st = S(); if (!st.mind || typeof st.mind !== 'object') st.mind = {}; const m = st.mind; m.done = m.done || {}; m.recent = Array.isArray(m.recent) ? m.recent : []; m.best = m.best || 0; return m; };
  function flagProxy(kind) {
    const test = e => !e ? false : kind === 'learned' ? learnedE(e) : kind === 'ing' ? e.s === 'learning' : !!e.fav;
    const keys = () => { const LL = L(), o = []; for (const id in LL) if (test(LL[id])) { const k = kbIdOf(id); if (k) o.push(k); } return o; };
    return new Proxy({}, {
      get(t, k) { if (typeof k !== 'string') return undefined; if (k === 'toJSON') return () => Object.fromEntries(keys().map(x => [x, 1])); const id = idOf(k); return id && test(L()[id]) ? 1 : undefined; },
      has(t, k) { const id = typeof k === 'string' && idOf(k); return !!(id && test(L()[id])); },
      set(t, k, v) {
        const id = idOf(k); if (!id) return true;
        if (kind === 'fav') { fav(id, !!v, { src: 'kb', item: kbItem(k) }); return true; }
        if (!v) return this.deleteProperty(t, k);
        const e = L()[id]; if (test(e)) return true;
        setStatus(id, kind === 'learned' ? 'review' : 'learning', { src: 'kb', item: kbItem(k) });
        return true;
      },
      deleteProperty(t, k) {
        const id = idOf(k); if (!id) return true; const e = L()[id];
        if (kind === 'fav') { if (e && e.fav) fav(id, false); return true; }
        if (test(e)) setStatus(id, 'new', { src: 'kb' });
        return true;
      },
      ownKeys() { return keys(); },
      getOwnPropertyDescriptor(t, k) { const id = idOf(k); return id && test(L()[id]) ? { value: 1, writable: true, enumerable: true, configurable: true } : undefined; }
    });
  }
  // 知識庫 id → 顯示資料（給 Learn 存 m）
  function kbItem(k) {
    if (!k) return null;
    if (k.startsWith('w:')) { const p = k.split(':'), r = lexRow(p[1], p[2]), f = r && lexForm(r); return r ? { jp: f.jp, kana: f.kana, zh: r[2] || '', lv: p[1], source: '辭典 ' + p[1] } : null; }
    if (k.startsWith('gram:')) { const g = window.MIND && MIND.gram && MIND.gram.find(x => x.id === k); return g ? { jp: g.pat, zh: g.zh, lv: g.lv, source: '📐 文法' } : { jp: k.slice(5), source: '📐 文法' }; }
    return null;
  }
  let MST = null;
  function mindST() {
    if (MST) return MST;
    const P = { learned: flagProxy('learned'), ing: flagProxy('ing'), fav: flagProxy('fav') };
    MST = new Proxy({}, {
      get(t, k) { if (k in P) return P[k]; if (k === 'toJSON') return () => Object.assign({}, mindData(), { learned: P.learned.toJSON(), ing: P.ing.toJSON(), fav: P.fav.toJSON() }); return mindData()[k]; },
      set(t, k, v) { if (k in P) return true; mindData()[k] = v; return true; },
      has(t, k) { return k in P || k in mindData(); },
      deleteProperty(t, k) { if (!(k in P)) delete mindData()[k]; return true; },
      ownKeys() { return [...new Set(Object.keys(mindData()).concat(Object.keys(P)))]; },
      getOwnPropertyDescriptor(t, k) { return (k in P || k in mindData()) ? { value: this.get(t, k), writable: true, enumerable: true, configurable: true } : undefined; }
    });
    return MST;
  }

  /* ---------------- 遷移（只做一次，App.state.learnV） ---------------- */
  const LEARN_V = 1;
  const MK = 'jpq.mind.v1';
  function readMindLS() { try { const o = JSON.parse(localStorage.getItem(MK) || 'null'); return o && typeof o === 'object' ? o : null; } catch (e) { return null; } }
  // 把舊格式合併進 learn；不動 xp、cleared（星星）
  function migrate(st) {
    if (!st || (st.learnV || 0) >= LEARN_V) return false;
    if (!st.learn || typeof st.learn !== 'object' || Array.isArray(st.learn)) st.learn = {};
    const LL = st.learn, now = Date.now(), pend = [];
    const put = (id, o, meta) => {
      if (!id) return null;
      const e = LL[id] || (LL[id] = blank(o && o.src));
      if (meta) putMeta(e, meta);
      if (o) {
        if (o.s && ST_ORDER[o.s] > ST_ORDER[e.s]) { e.s = o.s; e.stab = Math.max(e.stab || 0, o.stab || 0); e.due = o.due != null ? o.due : e.due; e.last = Math.max(e.last || 0, o.last || 0); }
        ['reps', 'lapses'].forEach(k => { if (o[k]) e[k] = Math.max(e[k] || 0, o[k]); });
        if (o.star) e.star = 1; if (o.fav) e.fav = 1; if (o.g != null && e.g == null) e.g = o.g; if (o.str != null) e.str = Math.max(e.str || 0, o.str);
        if (o.add && !e.add) e.add = o.add;
      }
      return e;
    };
    const spread = d => now + d * DAY * (0.8 + Math.random() * 0.4);
    // 1. 不會清單 tracked
    (Array.isArray(st.tracked) ? st.tracked : []).forEach(t => {
      if (!t || !t.id) return;
      const id = idOf(t.id); if (!id) return;
      const sk = t.streak || 0, stab = t.mastered ? 7 : [0.3, 1, 2.5, 6.25][Math.min(3, sk)];
      put(id, { s: t.mastered ? 'mastered' : sk >= 2 ? 'review' : 'learning', stab, due: t.mastered ? spread(7) : (t.due || 0), last: t.seen || t.added || now, reps: (t.right || 0) + (t.wrong || 0), lapses: t.wrong || 0, star: 1, str: sk, add: t.added, src: 'review' }, t);
    });
    // 2. 字卡自評 cardDiff（3 困難、2 普通、1 簡單）
    const CD = st.cardDiff && typeof st.cardDiff === 'object' ? st.cardDiff : {};
    Object.keys(CD).forEach(k => {
      const v = +CD[k]; if (!v) return;
      const id = idOf(k); if (!id) return;
      const g = { 3: 0, 2: 2, 1: 3 }[v];
      const o = v === 3 ? { s: 'learning', stab: 0.3, due: 0, reps: 1, lapses: 1, g, src: 'card' } : v === 2 ? { s: 'learning', stab: 1, due: spread(1), reps: 1, g, src: 'card' } : { s: 'review', stab: 3, due: spread(3), reps: 1, g, src: 'card' };
      const e = put(id, o); if (e && e.g == null) e.g = g;
    });
    // 3. 挑戰已掌握 chal.m（索引類：詞庫載入後再轉，先放 learnPend）
    const CM = st.chal && st.chal.m && typeof st.chal.m === 'object' ? st.chal.m : {};
    Object.keys(CM).forEach(Lv => ['w', 'g'].forEach(kind => (Array.isArray(CM[Lv][kind]) ? CM[Lv][kind] : []).forEach(i => pend.push(['chal', Lv, kind, i]))));
    // 4. 知識庫 jpq.mind.v1（learned／ing／fav；w:Lv:i 需要詞庫）
    const MS = readMindLS();
    if (MS) {
      [['learned', 'review'], ['ing', 'learning'], ['fav', 'fav']].forEach(([k, s]) => Object.keys(MS[k] || {}).forEach(kid => {
        if (!MS[k][kid]) return;
        if (kid.startsWith('w:')) { pend.push(['kb', kid, s]); return; }
        const id = idOf(kid); if (!id) return;
        put(id, s === 'fav' ? { fav: 1 } : { s, stab: s === 'review' ? 3 : 1, due: s === 'review' ? spread(3) : now, last: now, src: 'kb' }, kbItem(kid) || (kid.startsWith('gram:') ? { jp: kid.slice(5), source: '📐 文法' } : null));
      }));
      const md = st.mind && typeof st.mind === 'object' ? st.mind : (st.mind = {});
      if (MS.done && !md.done) md.done = MS.done;
      if (MS.best && !md.best) md.best = MS.best;
      if (MS.toured && !md.toured) md.toured = MS.toured;
      if (Array.isArray(MS.recent) && !md.recent) md.recent = MS.recent;
    }
    // 5. 冒險句卡 world.cards
    const WC = st.world && st.world.cards && typeof st.world.cards === 'object' ? st.world.cards : {};
    Object.keys(WC).forEach(k => { const c = WC[k]; if (!c || !c.jp) return; put('p:' + normP(c.jp), { s: 'learning', stab: 1, due: spread(1), reps: 1, last: now, src: 'world' }, { jp: c.jp, kana: c.kana, zh: c.zh, source: '冒險句卡' }); });
    if (pend.length) st.learnPend = (Array.isArray(st.learnPend) ? st.learnPend : []).concat(pend);
    // 舊欄位移除（進度已在 learn）；world.cards 保留當句卡收藏冊
    delete st.tracked; delete st.cardDiff;
    if (st.chal && st.chal.m) delete st.chal.m;
    st.learnV = LEARN_V;
    return true;
  }
  // 內容讀音修正後，已存卡片上的舊讀音一併更正（依序套用；st.learnFix 記到第幾筆）
  const META_FIX = [
    ['p:' + normP('確認いたしますので、少々お時間をいただけますでしょうか。'), { kana: 'かくにんいたしますので、しょうしょうおじかんをいただけますでしょうか。', romaji: '' }],   // V3.23.0 units-3 新句配舊讀音
    // R10 employment C2：同一句的舊鍵帶句點（p:…か。），第 1 筆對不到；learnFix=1 的人也要再套一次
    ['p:' + normP('確認いたしますので、少々お時間をいただけますでしょうか。'), { kana: 'かくにんいたしますので、しょうしょうおじかんをいただけますでしょうか。', romaji: '' }]
  ];
  function fixMeta(st) {
    const LL = st && st.learn; if (!LL || typeof LL !== 'object') return false;
    const from = +st.learnFix || 0; if (from >= META_FIX.length) return false;
    // 鍵比對用 normP（舊卡的 p: 鍵可能帶句點、空白），原鍵與排程、人工中文都不動，只改讀音欄
    const keys = Object.keys(LL).filter(k => /^p:/.test(k));
    META_FIX.slice(from).forEach(([id, f]) => keys.filter(k => k === id || 'p:' + normP(k.slice(2)) === id).forEach(kk => { const e = LL[kk]; if (!e || !e.m) return; Object.keys(f).forEach(k => { if (f[k]) e.m[k] = f[k]; else delete e.m[k]; }); }));
    st.learnFix = META_FIX.length; return true;
  }
  // 索引類舊進度：載入需要的詞庫後轉成新 id（一次性）
  let pendBusy = null;
  function resolvePending() {
    const st = S(), P = Array.isArray(st.learnPend) ? st.learnPend : [];
    if (!P.length) { delete st.learnPend; return Promise.resolve(0); }
    if (pendBusy) return pendBusy;
    const lvs = new Set(); let needG = false;
    P.forEach(p => { if (p[0] === 'chal') { if (p[2] === 'w') lvs.add(p[1]); else needG = true; } else lvs.add(p[1].split(':')[1]); });
    const src = (needG ? ['data/mind/grammar.js'] : []).concat([...lvs].filter(l => LVS.includes(l)).map(l => 'data/mind/lex-' + l.toLowerCase() + '.js'));
    pendBusy = src.reduce((pr, s) => pr.then(() => App.loadScript(s)), Promise.resolve()).then(() => {
      const LL = L(), now = Date.now(), cur = Array.isArray(S().learnPend) ? S().learnPend : [];
      let n = 0;
      cur.forEach(p => {
        let id, s, meta;
        if (p[0] === 'chal') {
          id = idOf({ L: p[1], kind: p[2], i: p[3] }, 'chal'); s = 'review';
          if (p[2] === 'w') { const r = lexRow(p[1], p[3]), f = r && lexForm(r); meta = r && { jp: f.jp, kana: f.kana, zh: r[2], lv: p[1], source: '🏆 挑戰 ' + p[1] }; }
          else { const g = gramOfLv(p[1], p[3]); meta = g && { jp: g.pat, zh: g.zh, lv: g.lv, source: '📐 文法' }; }
        } else { id = idOf(p[1]); s = p[2]; meta = kbItem(p[1]); }
        if (!id) return;
        const e = LL[id] || (LL[id] = blank(p[0]));
        if (meta) putMeta(e, meta);
        if (s === 'fav') e.fav = 1;
        else if (ST_ORDER[s] > ST_ORDER[e.s]) { e.s = s; e.stab = Math.max(e.stab || 0, s === 'review' ? 3 : 1); e.due = s === 'review' ? now + 3 * DAY * (0.8 + Math.random() * 0.4) : now; e.last = e.last || now; e.reps = e.reps || 1; }
        n++;
      });
      delete S().learnPend; App.save(); emit('*', null);
      return n;
    }).catch(() => 0).finally(() => { pendBusy = null; });
    return pendBusy;
  }

  /* ---------------- Tracker 匯入／匯出 ---------------- */
  function importList(list) {
    let n = 0;
    (Array.isArray(list) ? list : []).forEach(t => {
      if (!t || !t.id) return; const id = idOf(t.id); if (!id) return;
      const ex = L()[id]; if (ex && inList(ex)) return;
      star(id, true, { item: t, nosave: true, src: 'review' }); n++;
    });
    App.save(); return n;
  }

  /* ---------------- 啟動 ---------------- */
  // 存檔換掉（還原、雲端、IndexedDB 備援）時 core 會呼叫 migrate 鉤子
  // 舊版外籍店員把「〜ますでしょうか」改成不合法的「〜ますですか」、京都年長把「〜くださいました」拼成「〜おくれやすました」，那些句曾被加進卡片 → 改回「〜ますか」（同句已存在就合併，保留練習較多的那筆）
  function fixBroken(st) {
    const LL = st && st.learn; if (!LL || typeof LL !== 'object') return false;
    // 只修內建店家句（冒險句卡、場景、旅遊…）；自填、閱讀、歌曲引用的是使用者自己的原文，不改（R10 colloquial／R11 language L3）
    const own = e => !!(e && (e.src === 'user' || (e.m && (e.m.user || /(自填|閱讀|歌曲|歌詞|新聞|我的文章|匯入)/.test(String(e.m.source || ''))))));
    const bad = Object.keys(LL).filter(k => k.startsWith('p:') && /ますですか|おくれやすました/.test(k) && !own(LL[k])); if (!bad.length) return false;
    const fx = v => typeof v === 'string' ? v.replace(/ますですか/g, 'ますか').replace(/masu desu ka/g, 'masu ka').replace(/おくれやすました/g, 'くださいました').replace(/okureyasumashita/g, 'kudasaimashita') : v;
    bad.forEach(k => {
      const e = LL[k], nk = fx(k); delete LL[k];
      if (e && e.m) ['jp', 'kana', 'romaji'].forEach(f => { if (e.m[f]) e.m[f] = fx(e.m[f]); });
      const o = LL[nk]; if (!o) { LL[nk] = e; return; }
      // 與 migrateAlias 同規則：狀態較前（mastered > review…）優先，同狀態比 reps
      const keep = ST_ORDER[e.s] > ST_ORDER[o.s] || (ST_ORDER[e.s] === ST_ORDER[o.s] && (e.reps || 0) > (o.reps || 0)) ? e : o, other = keep === e ? o : e;
      if (other.star) keep.star = 1; if (other.fav) keep.fav = 1; carryCard(keep,other);
      keep.m = Object.assign({}, other.m || {}, keep.m || {}); LL[nk] = keep;
    });
    return true;
  }
  // V3.47.0：單字本、備註的字卡以前記在 ul:／note:，併到和辭典同一筆（v:）；兩邊都有就留程度比較差的那筆
  function fixOldIds(st) {
    const LL = st && st.learn; if (!LL || typeof LL !== 'object') return false;
    const old = Object.keys(LL).filter(k => /^(ul|note):/.test(k)), R = { no: 0, mid: 1, ok: 2, new: 3 };
    old.forEach(k => {
      const e = LL[k], jp = k.slice(k.indexOf(':') + 1), nk = LL['p:' + normP(jp)] ? 'p:' + normP(jp) : 'v:' + jp0(jp), t = LL[nk]; delete LL[k]; if (!e) return;
      if (!t) { LL[nk] = e; return; }
      const keep = R[levelE(e)] < R[levelE(t)] ? e : t, other = keep === e ? t : e;
      if (other.fav) keep.fav = 1; carryCard(keep,other); keep.m = Object.assign({}, other.m || {}, keep.m || {}); LL[nk] = keep;
    });
    return old.length > 0;
  }
  // V3.47.0：「下る（さがる）」詞條改成標準寫法「下がる」。舊的 v:下る 是さがる，只搬一次；之後 v:下る 是くだる（其他改寫法的詞走 data/learn-alias.js）
  function fixSagaru(st) {
    const LL = st && st.learn; if (!LL || typeof LL !== 'object' || st.fixSp) return false; st.fixSp = 1;
    if (LL['v:下る']) { if (!LL['v:下がる']) LL['v:下がる'] = LL['v:下る']; delete LL['v:下る']; }
    if (LL['v:下る|くだる']) { LL['v:下る'] = LL['v:下る|くだる']; delete LL['v:下る|くだる']; }
    return true;
  }
  const migrateAll = st => { const a = migrate(st), b = fixMeta(st), c = fixBroken(st), d = fixOldIds(st), e = fixSagaru(st); return a || b || c || d || e; };
  if (App.onMigrate) App.onMigrate(migrateAll);
  else if (migrateAll(App.state)) App.save();
  // 有索引類舊進度 → 閒置時載詞庫轉換
  const kick = () => { if (Array.isArray(S().learnPend) && S().learnPend.length) resolvePending(); };
  setTimeout(kick, 2500);
  let kickT = null;
  App.onChange(() => { if (!kickT && !pendBusy && Array.isArray(S().learnPend) && S().learnPend.length) kickT = setTimeout(() => { kickT = null; kick(); }, 2500); });
  // 學習 ID 別名：閒置時載入（不在首次載入清單），把舊 id 的進度搬到新 id；之後還原、雲端換存檔時再搬一次
  function migrateAlias() {
    const A = window.LEARN_ALIAS; if (!A) return 0;
    const LL = L(); let n = 0;
    for (const o of Object.keys(A)) {
      const nw = A[o], e = LL[o]; if (!e || o === nw) continue;
      const t = LL[nw];
      if (!t) LL[nw] = e;
      else {   // 新舊都有：留進度較多的那筆，合併星號、收藏與顯示資料
        const keep = ST_ORDER[e.s] > ST_ORDER[t.s] || (ST_ORDER[e.s] === ST_ORDER[t.s] && (e.reps || 0) > (t.reps || 0)) ? e : t, other = keep === e ? t : e;
        if (other.star) keep.star = 1; if (other.fav) keep.fav = 1; carryCard(keep,other);
        keep.m = Object.assign({}, other.m || {}, keep.m || {}); LL[nw] = keep;
      }
      delete LL[o]; n++;
    }
    if (n) { App.save(); emit('*', null); }
    return n;
  }
  if (App.loadScript) setTimeout(() => App.loadScript('data/learn-alias.js').then(migrateAlias).catch(() => { }), 3000);
  if (App.onMigrate) App.onMigrate(() => { if (window.LEARN_ALIAS) migrateAlias(); return false; });

  // 一課算不算上完：上課、單元練習、店員對話、講義小考，哪一邊做完都算。課程頁、首頁、講義清單共用這一個判斷
  function lessonDone(id) {
    if (!id) return false;
    const c = S().cleared || {}, read = S().gcourse?.read || {}, shop = /^tr-([a-z]+)$/.exec(id);
    return !!(c['lesson:' + id] || c['path:' + id] || read[id] || shop && c['counter:' + shop[1]]);
  }
  window.Learn = {
    lessonDone,
    cardId, saveCard, saveCards, removeCard, savedCards,
    idOf, kbIdOf, jp0, normP, lexForm, vid, rowId,
    record, right, level, LEVELS, bar, barKey, FAM_N, setLevel, setStatus, get, status, atLeast, star, fav, inList: id => inList(get(id)),
    due, dueCount, dueTomorrow, freshBudget, DUE_CAP, learnedCount, isLearned: id => learnedE(get(id)), queue, prepare, stats, axes, memSteps, view, views, kanaLearned,
    mindST, kbItem, resolvePending, migrate, migrateAlias, importList,
    ORDER: ST_ORDER
  };
})();
