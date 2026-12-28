// 知識庫（路由 kb、kb-page；舊 mind 轉址）：Notion 式資料庫，資料源 data/mind/*.js
// 依賴：data/mind/{taxonomy,conj,grammar}.js（＋grammar-ex.js：更多例句、易混淆比較，選用）；詞彙 data/mind/lex-n*.js 用到才載入
(function () {
  'use strict';
  const M = window.MIND, esc = App.esc;
  const LV = M.LEVELS;
  const SCc = Object.fromEntries(M.SCENES.map(s => [s.id, s]));
  const KIND = { word: { name: '單字', icon: '📘' }, gram: { name: '文法', icon: '📗' }, conj: { name: '動詞變化', icon: '🔁' } };
  const ST_KEY = ['new', 'no', 'mid', 'ok'], ST_NAME = ['沒學過', '還不會', '還不熟', '記住了'], KNOWN = 3;   // 與全站程度同一套（Learn.LEVELS）
  const TRAVEL = M.TRAVEL || ['trans', 'travel', 'food', 'shop', 'med'];
  const DESK = () => innerWidth >= 960;

  /* ---------------- 狀態：統一進度 Learn（App.state.learn；收藏、最近開啟在 App.state.mind） ----------------
     M.ST 保留舊形狀給 3D／任務用：ST.learned／ing／fav 由 Learn 計算，done／best／recent 存 App.state.mind（跟著備份） */
  const ST = M.ST = Learn.mindST();
  const saveST = () => App.save();
  // 文法重複條目已合併：learned／ing／fav 由 Learn.idOf 依 GALIAS 對應；最近開啟清單直接換 id
  (() => { const A = M.GALIAS || {}; if (ST.recent.some(id => A[id])) { ST.recent = [...new Set(ST.recent.map(id => A[id] || id))]; saveST(); } })();
  const stOf = id => ST_KEY.indexOf(Learn.level(id));
  function setSt(id, s, nosave) { if (stOf(id) === s) return; Learn.setLevel(id, ST_KEY[s], { src: 'kb', item: Learn.kbItem(id), nosave }); if (s === 1 && !nosave) App.toast('已放進複習'); }
  // 最近開啟：單字存穩定 ID「vs:等級:詞 ID」，不存會隨詞表增刪而錯開的位置 w:等級:序號（R10 daily-life／native-testing）
  // 舊的 w: 位置紀錄沒有版本，不猜是哪個詞：保留在資料裡，畫面上不顯示
  function stableOf(id) { if (!id || !id.startsWith('w:')) return id; const it = getItem(id); return it && it.raw ? 'vs:' + it.lv + ':' + Learn.rowId(it.raw) : null; }
  function touch(id) { const sid = stableOf(id); if (!sid) return; ST.recent = [sid].concat(ST.recent.filter(x => x !== sid)).slice(0, 40); saveST(); }
  const vsLv = id => id.split(':')[1];
  function recentIds() { return ST.recent.map(x => x.startsWith('vs:') ? Learn.kbIdOf(x.slice(4 + vsLv(x).length)) : x.startsWith('w:') ? null : x).filter(Boolean); }
  const PK = 'jpq.kb.v1';
  const PR = (() => { try { return JSON.parse(App.store.get(PK) || '{}'); } catch (e) { return {}; } })();
  PR.v = PR.v || {}; PR.grp = PR.grp || {};
  const savePR = () => { const w = PR.v.word; if (TOPIC && w) { const f = w.f; w.f = TOPIC.f; App.store.set(PK, JSON.stringify(PR)); w.f = f; } else App.store.set(PK, JSON.stringify(PR)); };
  // V3.47.0 程度篩選全站同一套（Learn.level）：還不會／還不熟／記住了／沒學過
  const lvlOf = it => Learn.level(it.id);
  // 「只看」：程度、核心、收藏、最近看過收在同一個選單
  const onlyOpts = kind => [['', '全部'], ['todo', '還沒記住'], ...Learn.LEVELS.map(([k, n]) => [k, n]), ...(kind === 'word' ? [['core', '常用字']] : []), ['fav', '收藏'], ['recent', '最近看過']];
  const wide = f => f.only === 'fav' || f.only === 'recent';
  const defV = kind => ({ view: 'list', sort: 'ord', group: kind === 'gram' ? 'cat' : 'sc', f: {} });
  const VS = kind => {
    // 舊存檔的篩選值（多選詞類、狀態排序、分組、看板…）畫面上看不到也清不掉：一律換成現在選單裡有的，沒有就回預設
    const v = PR.v[kind] = Object.assign(defV(kind), PR.v[kind] || {}), d = defV(kind), f = v.f && typeof v.f === 'object' ? v.f : (v.f = {});
    const one = (a, ok) => Array.isArray(a) && a.length === 1 && ok(a[0]) ? a : [];
    f.only = [f.only, f.k, f.fav && 'fav', f.core && 'core'].find(x => x && onlyOpts(kind).some(o => o[0] === x)) || '';
    f.sc = kind === 'word' ? one(f.travel ? ['*tr'] : f.sc, x => x === '*tr' || !!SCc[x]) : []; f.pos = kind === 'word' ? one(f.pos, x => !!M.POS[x]) : []; f.cat = kind === 'gram' ? one(f.cat, x => M.GCAT.includes(x)) : [];
    if (Array.isArray(f.lv) && f.lv.length && f.lv.length !== 1 && f.lv.length !== LV.length) f.lv = profLvs();
    Object.keys(f).forEach(k => { if (!['only', 'sc', 'pos', 'cat', 'lv', 'lv0'].includes(k)) delete f[k]; });
    v.group = d.group; if (!['list', 'table'].includes(v.view)) v.view = 'list'; if (v.view === 'list') v.sort = 'ord';
    return v;
  };

  function profLv() {
    let p = null; try { p = App.profile && App.profile(); } catch (e) { }
    const l = String((p && p.lv) || 'zero').toUpperCase();
    return LV.includes(l) ? l : 'N5';
  }

  // V3.45.0 使用者：辭典直接依「使用者程度＋往上一級」顯示（N5→N5・N4；N1 只有 N1）
  function profLvs() { const D = ['N5', 'N4', 'N3', 'N2', 'N1'], me = profLv(), up = D[D.indexOf(me) + 1]; return up && LV.includes(up) ? [me, up] : [me]; }

  /* ---------------- 資料 → Item ---------------- */
  const jp0 = s => window.Learn && Learn.jp0 ? Learn.jp0(s) : (String(s).split(/[;；]/)[0].replace(/[（(][^）)]*[）)]/g, '').replace(/[〜～]/g, '').trim()) || s;   // 全站同一份清理（js/learn.js lexForm）
  const WORDS = {};
  function words(lv) {
    if (WORDS[lv]) return WORDS[lv];
    const raw = M.lex && M.lex[lv]; if (!raw) return null;
    return (WORDS[lv] = raw.map((a, i) => {
      const kana = (a[1] || '').replace(/\s*[（(].*?[）)]/g, '');
      return { id: 'w:' + lv + ':' + i, kind: 'word', lv, ord: i, raw: a[0], jp: jp0(a[0]), kana: kana || jp0(a[0]), zh: a[2] || '', pos: a[3], grp: a[4], sc: String(a[6] || 'abs').split(','), core: !!a[7] };
    }));
  }
  // 相關詞：意思相近（中文釋義有同一個詞、詞性相同）、相反、自動詞／他動詞（data/word-pairs.js）
  let NEAR = null, PAIR = null;
  const zhKeys = w => [...new Set(String(w.zh).replace(/[（(][^）)]*[）)]/g, '').split(/[；;，,、／/]/).map(s => s.trim().replace(/[的地]$/, '')).filter(s => s.length >= 2))];
  function near(it) {
    if (!NEAR || NEAR.n !== LV.filter(l => words(l)).length) { NEAR = { n: LV.filter(l => words(l)).length, m: new Map() }; LV.forEach(l => (words(l) || []).forEach(w => zhKeys(w).forEach(k => { const a = NEAR.m.get(k); if (a) a.push(w); else NEAR.m.set(k, [w]); }))); }
    const hit = new Map(); zhKeys(it).forEach(k => (NEAR.m.get(k) || []).forEach(w => { if (w !== it && w.jp !== it.jp && w.pos === it.pos) hit.set(w, (hit.get(w) || 0) + 1); }));
    const d = w => Math.abs(LV.indexOf(w.lv) - LV.indexOf(it.lv));
    return [...hit].sort((a, b) => b[1] - a[1] || d(a[0]) - d(b[0])).slice(0, 6).map(x => x[0].id);
  }
  function pairs(it) {   // → {anti:[寫法], tr:[他動詞], intr:[自動詞]}
    const D = window.WORD_PAIRS; if (!D) return { anti: [], tr: [], intr: [] };
    if (!PAIR) {
      PAIR = new Map(); const at = k => PAIR.get(k) || (PAIR.set(k, { anti: [], tr: [], intr: [] }), PAIR.get(k)), put = (k, t, v) => { const a = at(k)[t]; if (!a.includes(v)) a.push(v); };
      D.anti.split('|').forEach(s => { const [a, b] = s.split(','); put(a, 'anti', b); put(b, 'anti', a); });
      D.vt.split('|').forEach(s => { const [a, b] = s.split(','); put(a, 'tr', b); put(b, 'intr', a); });
    }
    return PAIR.get(it.jp) || { anti: [], tr: [], intr: [] };
  }
  const chipJp = jp => { for (const l of LV) { const w = (words(l) || []).find(x => x.jp === jp); if (w) return relChip(w.id); } return `<span class="kb-rel off">${esc(jp)}</span>`; };
  // 相關詞可能在別的級數：先出頁面，五級都載好再補上
  function relHTML(it) {
    const P = pairs(it), rl = (t, h) => h ? `<div class="kb-relh">${t}</div><div class="kb-rels">${h}</div>` : '';
    return rl('相反', P.anti.map(chipJp).join('')) + rl('對應的他動詞（做這件事）', P.tr.map(chipJp).join('')) + rl('對應的自動詞（自然發生）', P.intr.map(chipJp).join('')) + rl('意思相近', near(it).filter(id => !P.anti.concat(P.tr, P.intr).includes(getItem(id).jp)).map(relChip).join(''));
  }
  function relSoon() {
    Promise.all([loadLvs(LV), window.WORD_PAIRS ? 0 : App.loadScript('data/word-pairs.js')]).catch(() => { }).then(() => document.querySelectorAll('[data-relx]').forEach(d => { const it = getItem(d.dataset.relx); if (it) { d.innerHTML = relHTML(it); d.removeAttribute('data-relx'); } }));
  }
  const loadLv = lv => words(lv) ? Promise.resolve(words(lv)) : App.loadScript('data/mind/lex-' + lv.toLowerCase() + '.js').then(() => words(lv));
  const loadLvs = lvs => Promise.all(lvs.map(loadLv));
  const GRAM = M.gram.map(g => ({ id: g.id, kind: 'gram', lv: g.lv, ord: g.ord, jp: g.pat, kana: '', zh: g.zh, cat: g.cat, ref: g }));
  const G_BY = new Map(GRAM.map(g => [g.id, g]));
  const POST = new Map(); M.gram.forEach(g => g.pre.forEach(p => { if (!POST.has(p)) POST.set(p, []); POST.get(p).push(g.id); }));
  const BYCONJ = {}; M.gram.forEach(g => (g.conj || []).forEach(c => (BYCONJ[c] = BYCONJ[c] || []).push(g.id)));
  const CONJ = M.CONJ.map((c, i) => ({ id: 'cj:' + c.id, kind: 'conj', lv: '', ord: i, jp: c.name, kana: '', zh: c.rule, ref: c }));
  const C_BY = new Map(CONJ.map(c => [c.id, c]));
  function getItem(id) {
    if (!id) return null;
    if (id.startsWith('w:')) { const p = id.split(':'); const ws = words(p[1]); return ws ? ws[+p[2]] || null : null; }
    if (id.startsWith('gram:')) return G_BY.get(id) || null;
    if (id.startsWith('cj:')) return C_BY.get(id) || null;
    return null;
  }
  const needFor = id => id && id.startsWith('w:') ? loadLv(id.split(':')[1]) : Promise.resolve();
  const romaji = k => { try { if (!/^[ぁ-ゟ゠-ヿー・\s]+$/.test(k)) return ''; if (window.Phrase && Phrase.romaji) return Phrase.romaji(k); return window.ReviewAPI ? ReviewAPI.kanaToRomaji(k) : ''; } catch (e) { return ''; } };
  const isVerb = w => w.pos === 'v' || w.grp === 's';
  const trackItem = it => it.kind === 'word' ? { id: 'word:' + it.jp, jp: it.jp, kana: it.kana, zh: it.zh, source: '辭典 ' + it.lv }
    : { id: 'gram:' + it.jp, jp: it.jp, zh: it.zh, source: '辭典 ' + (it.lv || '') + ' 文法' };

  /* ---------------- 篩選／排序／分組 ---------------- */
  function filterList(list, f, kind) {
    const o = f.only, RI = o === 'recent' ? new Set(recentIds()) : null;
    return list.filter(it => {
      if (f.lv && f.lv.length && !f.lv.includes(it.lv)) return false;
      if (o && !(o === 'fav' ? ST.fav[it.id] : RI ? RI.has(it.id) : o === 'core' ? it.core : o === 'todo' ? lvlOf(it) !== 'ok' : lvlOf(it) === o)) return false;
      if (kind === 'word') {
        if (f.pos && f.pos.length && !f.pos.includes(it.pos)) return false;
        if (f.sc && f.sc.length && !it.sc.some(s => f.sc[0] === '*tr' ? TRAVEL.includes(s) : f.sc.includes(s))) return false;
      } else if (kind === 'gram') {
        if (f.cat && f.cat.length && !f.cat.includes(it.cat)) return false;
      }
      return true;
    });
  }
  const LVI = Object.fromEntries(LV.map((l, i) => [l, i]));
  function sortList(list, sort, dir) {
    const a = list.slice(), d = dir === -1 ? -1 : 1;
    const RI = recentIds(), rIdx = id => { const i = RI.indexOf(id); return i < 0 ? 999 : i; };
    const k = {
      ord: x => (LVI[x.lv] || 0) * 1e5 + x.ord,
      kana: x => String(x.kana || x.jp).replace(/^[〜～~]/, ''), jp: x => x.jp, zh: x => x.zh,
      lv: x => (LVI[x.lv] || 0) * 1e5 + x.ord, st: x => -stOf(x.id) * 1e5 + x.ord,
      recent: x => rIdx(x.id) * 1e5 + x.ord,
      grp: x => x.kind === 'gram' ? x.cat : (SCc[x.sc[0]] ? SCc[x.sc[0]].name : '')
    }[sort] || (x => x.ord);
    const str = sort === 'kana' || sort === 'jp' || sort === 'zh' || sort === 'grp';
    a.sort((x, y) => { const p = k(x), q = k(y); return d * (str ? String(p).localeCompare(String(q), 'ja') : p - q); });
    return a;
  }
  const SC_ORDER = Object.fromEntries(M.SCENES.map((s, i) => [s.id, s.id === 'abs' ? 999 : i]));
  const CAT_ORDER = Object.fromEntries(M.GCAT.map((c, i) => [c, c === '其他' ? 999 : i]));
  function groupList(list, by, kind) {
    if (by === 'none') return [{ key: 'all', name: '全部', icon: '', items: list }];
    const m = new Map();
    const keyOf = it => by === 'sc' ? it.sc[0] : by === 'cat' ? it.cat : by === 'st' ? String(stOf(it.id)) : by === 'pos' ? it.pos || '-' : by === 'lv' ? it.lv : 'all';
    list.forEach(it => { const k = keyOf(it); if (!m.has(k)) m.set(k, []); m.get(k).push(it); });
    const out = [...m.entries()].map(([k, items]) => {
      let name = k, icon = '';
      if (by === 'sc') { name = SCc[k] ? SCc[k].name : k; icon = SCc[k] ? SCc[k].icon : ''; }
      else if (by === 'st') { name = ST_NAME[+k]; }
      else if (by === 'pos') name = M.POS[k] || '其他';
      return { key: by + ':' + k, k, name, icon, items };
    });
    const ord = g => by === 'sc' ? (SC_ORDER[g.k] ?? 500) : by === 'cat' ? (CAT_ORDER[g.k] ?? 500) : by === 'lv' ? LVI[g.k] : by === 'st' ? +g.k : by === 'pos' ? Object.keys(M.POS).indexOf(g.k) : 0;
    return out.sort((a, b) => ord(a) - ord(b));
  }

  /* ---------------- 共用片段 ---------------- */
  const lvB = lv => lv ? `<span class="kb-lv ${lv.toLowerCase()}">${lv}</span>` : '';
  const sayB = (t, sm) => `<button type="button" class="kb-ib${sm ? ' sm' : ''}" data-say="${esc(t)}" aria-label="發音">${App.ico('speaker')}</button>`;
  const favB = id => `<button type="button" class="kb-ib kb-fav${ST.fav[id] ? ' on' : ''}" data-fav="${esc(id)}" aria-label="收藏" aria-pressed="${!!ST.fav[id]}">${ST.fav[id] ? '♥' : '♡'}</button>`;
  const stB = id => { const s = stOf(id); return `<button type="button" class="kb-ib kb-st s${s}" data-st="${esc(id)}" aria-label="狀態：${ST_NAME[s]}" title="${ST_NAME[s]}（點擊切換）">${ST_NAME[s]}</button>`; };
  const bar = (n, t) => `<span class="kb-bar"><i style="width:${t ? Math.round(n / t * 100) : 0}%"></i></span>`;
  const relChip = id => { const it = getItem(id); return it ? `<button type="button" class="kb-rel${ST.learned[id] ? ' done' : ''}" data-open="${esc(id)}">${ST.learned[id] ? '✓ ' : ''}${esc(it.jp)}${it.lv ? ` <small>${it.lv}</small>` : ''}</button>` : ''; };
  const scName = s => SCc[s] ? SCc[s].icon + ' ' + SCc[s].name : '';
  const subOf = it => it.kind === 'word' ? scName(it.sc[0]) : it.kind === 'gram' ? it.cat : '變化';
  function rowHTML(it) {
    const k = it.kind === 'conj' ? 'new' : lvlOf(it);
    return `<div class="kb-row wr" data-open="${esc(it.id)}" role="button" tabindex="0">${Learn.bar(it.lv, it.id, { k })}
      <span class="kb-tx"><span class="kb-l1"><b class="kb-jp jp" lang="ja">${App.ruby ? App.ruby(it.jp, it.kana) : esc(it.jp)}</b></span>
      <span class="kb-zh">${esc(it.zh)}</span></span>
      ${it.kind === 'word' ? sayB(it.jp) : ''}</div>`;   // V3.52.0 左邊直線＝級數＋熟度，右邊只有發音
  }
  function learnedCount(lv, kind) {
    if (kind === 'gram') return GRAM.filter(g => g.lv === lv && stOf(g.id) === KNOWN).length;
    const ws = words(lv);
    return ws ? ws.filter(w => stOf(w.id) === KNOWN).length : Learn.stats({ lv, type: 'v' }).known;
  }
  const total = (lv, kind) => (M.STATS[kind === 'gram' ? 'gram' : 'lex'] || {})[lv] || 0;

  /* ---------------- 學習路線（等級→先修拓撲；grammar.js 的 ord 已是拓撲序） ---------------- */
  // 推薦一律先補齊未學會（未標「已掌握」）的先修，再學目標條目
  const RAW = new Map(M.gram.map(g => [g.id, g])), WHY = new Map();
  // floor：低於此等級（使用者程度以下）的先修視為已會，不再往回推薦
  function missingPre(g, out, floor) { for (const p of g.pre) { const x = RAW.get(p); if (x && !ST.learned[p] && !out.has(p) && LVI[x.lv] >= (floor || 0)) { out.add(p); missingPre(x, out, floor); } } return out; }
  function gramPath(lvs, n, floor) {
    const res = [], inRes = new Set();
    for (const g of M.gram) {
      if (res.length >= n) break;
      if (ST.learned[g.id] || inRes.has(g.id) || (lvs && !lvs.includes(g.lv))) continue;
      const chain = [...missingPre(g, new Set(), floor)].map(id => RAW.get(id)).filter(x => !inRes.has(x.id)).sort((a, b) => a.ord - b.ord);
      chain.forEach(x => WHY.set(x.id, g.id)); WHY.delete(g.id);
      for (const x of chain.concat(g)) { inRes.add(x.id); res.push(x); }
    }
    return res.slice(0, n);
  }
  const preLeft = g => (g.pre || []).filter(p => !ST.learned[p]).length;
  /* ---------------- 下一步 ---------------- */
  // 依所在等級頁（沒有就用使用者程度）推薦；使用者程度以下的先修視為已會
  function nextGram(lv) {
    const me = LVI[profLv()];
    const g = lv ? gramPath([lv], 1, Math.min(me, LVI[lv]))[0] : (gramPath(LV.slice(me), 1, me)[0] || gramPath(null, 1, me)[0]);
    return g ? G_BY.get(g.id) : null;
  }
  function nextWords(n, at) {
    const lv = at || profLv(), ws = words(lv); if (!ws) return [];
    const todo = ws.filter(w => !stOf(w.id));
    const tr = w => w.sc.some(s => TRAVEL.includes(s));
    return todo.filter(w => w.core && tr(w)).concat(todo.filter(w => w.core && !tr(w)), todo.filter(w => !w.core)).slice(0, n);
  }
  function nextCard(compact, at) {
    const g = nextGram(at), ws = nextWords(compact ? 0 : 6, at);
    if (!g && !ws.length) return `<div class="kb-next done">🎉 ${at ? at + ' ' : '這一級'}都學完了，可以挑戰下一級！</div>`;
    const idx = g ? GRAM.filter(x => x.lv === g.lv).indexOf(g) + 1 : 0;
    const why = g && WHY.get(g.id), wt = why && G_BY.get(why), low = g && wt && LVI[g.lv] < LVI[wt.lv];
    return `<div class="kb-next${compact ? ' compact' : ''}">
      <div class="kb-next-h">▶ 下一步該學什麼</div>
      ${g ? `<button type="button" class="kb-next-main" data-open="${esc(g.id)}"><span><b class="jp">${esc(g.jp)}</b><small>${esc(g.zh)}</small></span><em>${g.lv} 文法 #${idx}　開始 ›</em></button>${wt ? `<div class="kb-next-pre">要學「<b class="jp">${esc(wt.jp)}</b>」（${wt.lv}）得先會這條${low ? `<button type="button" class="kb-qc" data-a="lvknown" data-lv="${g.lv}">我已會 ${g.lv} 以下文法</button>` : ''}</div>` : ''}` : ''}
      ${ws.length ? `<div class="kb-next-w"><span class="muted">先學這幾個字：</span>${ws.map(w => `<button type="button" class="kb-rel" data-open="${w.id}">${esc(w.jp)} <small>${esc(w.zh.split(/[；;]/)[0])}</small></button>`).join('')}</div>` : ''}
    </div>`;
  }

  /* ---------------- 側邊欄樹 ---------------- */
  function treeOpen(lv) { if (!PR.tree) return lv === profLv(); return !!PR.tree[lv]; }
  function treeHTML(cur) {
    const on = k => cur === k ? ' on' : '';
    const lvRow = lv => {
      const o = treeOpen(lv), wl = learnedCount(lv, 'word'), gl = learnedCount(lv, 'gram');
      return `<div class="kb-tn">
        <button type="button" class="kb-tg" aria-label="${lv} 分類" data-tree="${lv}" aria-expanded="${o}">${o ? '▾' : '▸'}</button>
        <button type="button" class="kb-ti${on(lv)}" data-nav="lv" data-lv="${lv}"><i class="kb-dot ${lv.toLowerCase()}"></i>${lv}<small>${wl + gl}/${total(lv, 'word') + total(lv, 'gram')}</small></button></div>
        ${o ? `<div class="kb-tsub">
          <button type="button" class="kb-ti${on(lv + '/word')}" data-nav="db" data-kind="word" data-lv="${lv}">📘 單字<small>${total(lv, 'word')}</small></button>
          <button type="button" class="kb-ti${on(lv + '/gram')}" data-nav="db" data-kind="gram" data-lv="${lv}">📗 文法<small>${total(lv, 'gram')}</small></button></div>` : ''}`;
    };
    return `<div class="kb-tree">
      <div class="kb-th">等級</div>${LV.map(lvRow).join('')}
      <div class="kb-th">其他</div>
      <button type="button" class="kb-ti${on('conj')}" data-nav="conj">🔁 動詞變化<small>${CONJ.length}</small></button>
      <button type="button" class="kb-ti" data-nav="fav">♥ 收藏<small>${Learn.views(e => e.fav).length}</small></button>
      <button type="button" class="kb-ti" data-nav="recent">🕘 最近看過</button>
      <button type="button" class="kb-ti" data-nav="3d">🌳 關聯圖</button>
    </div>`;
  }

  /* ---------------- 版面 ---------------- */
  let ROOT = null, CUR = null, PEEK = null, LIM = {}, PAGE = 0, SCROLL = {};
  const curKey = p => p.p === 'db' ? (p.lv || 'all') + '/' + p.kind : p.p === 'lv' ? p.lv : (p.p || 'home');
  function crumbs(list) {
    return `<nav class="kb-crumb" aria-label="位置"><button type="button" class="kb-menu" data-a="drawer" aria-label="辭典目錄" aria-expanded="false" aria-controls="kb-directory">📑 目錄</button>${list.map((c, i) =>
      i < list.length - 1 ? `<button type="button" class="kb-cb" data-go='${esc(JSON.stringify(c[1]))}'>${esc(c[0])}</button><span class="kb-sep">/</span>` : `<span class="kb-cb cur">${esc(c[0])}</span>`).join('')}</nav>`;
  }
  function shell(el, key, crumb) {
    el.innerHTML = `<div class="kb">
      <aside class="kb-side" id="kb-directory" aria-label="辭典目錄">${treeHTML(key)}</aside>
      <div class="kb-scrim" data-a="drawer"></div>
      <div class="kb-main">${crumb ? crumbs(crumb) : ''}<div class="kb-content"></div></div>
      <aside class="kb-peek" aria-label="詳情"></aside></div>`;
    ROOT = el.querySelector('.kb');
    ROOT.addEventListener('click', onClick);
    ROOT.addEventListener('keydown', e => {
      if (e.key === 'Escape' && ROOT.classList.contains('drawer')) {
        e.preventDefault(); closeDrawer(); ROOT.querySelector('.kb-menu')?.focus();
      }
    });
    ROOT.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.kb-row')) { e.preventDefault(); e.target.click(); } });
    ROOT.addEventListener('change', onChange);
    return el.querySelector('.kb-content');
  }
  const C = () => ROOT && ROOT.querySelector('.kb-content');

  /* ---------------- 等級頁 ---------------- */
  function renderLv(el, lv) {
    const c = shell(el, lv, [['辭典', {}], [lv, { p: 'lv', lv }]]);
    const wl = learnedCount(lv, 'word'), gl = learnedCount(lv, 'gram'), wt = total(lv, 'word'), gt = total(lv, 'gram');
    c.innerHTML = `<h1 class="kb-h1"><i class="kb-dot ${lv.toLowerCase()}"></i>${lv}</h1>
      <div class="kb-lvc open"><div class="kb-lvb">
        <button type="button" class="kb-lvl" data-nav="db" data-kind="word" data-lv="${lv}"><span>📘 單字</span><span>${wl}/${wt}</span>${bar(wl, wt)}</button>
        <button type="button" class="kb-lvl" data-nav="db" data-kind="gram" data-lv="${lv}"><span>📗 文法</span><span>${gl}/${gt}</span>${bar(gl, gt)}</button></div></div>
      ${nextCard(true, lv)}
      ${lv === 'N3' ? '<p class="muted">N3 單字較多（2,140），建議先開「核心」篩選，只看本站常出現的字。</p>' : ''}`;
  }

  /* ---------------- 資料庫頁 ---------------- */
  let DB = null; // {kind, special}
  let TOPIC = null;   // 從「課程 › 照主題學」進來：只在這次看這個主題，不改辭典原本的篩選
  const VIEWS = [['list', '清單'], ['table', '表格'], ['tree', '關聯圖'], ['mind3d', '3D 心智圖']];
  // 種類只放內容；收藏、最近看過在「只看」，關聯圖、心智圖在「顯示」
  const TYPES = [['word', '單字'], ['gram', '文法'], ['keigo', '敬語'], ['conj', '動詞變化'], ['phrase', '會話句'], ['adj', '形容詞'], ['idiom', '片語'], ['proverb', '諺語']];
  function openType(t) {
    if (t === 'word' || t === 'gram') return App.go('kb', { p: 'db', kind: t });
    if (t === 'keigo') return App.go('lookup', { view: 'keigo' });
    if (t === 'conj') return App.go('kb', { p: t });
    App.go('cards', { deck: t });
  }
  function typeTabs(cur) {
    const tab = ([k, name]) => `<button type="button" data-type="${k}"${k === cur ? ' class="on" aria-current="page"' : ''}>${name}</button>`;
    const more = TYPES.slice(2), open = more.some(([k]) => k === cur);
    return `<nav class="tabl kb-types" aria-label="種類">
      ${TYPES.slice(0, 2).map(tab).join('')}
      <button type="button" data-a="types" aria-expanded="${open}" aria-controls="kb-more-types">更多分類</button>
      <div id="kb-more-types"${open ? '' : ' hidden'}>${more.map(tab).join('')}</div>
    </nav>`;
  }
  const N_MEM = 6, N_QUIZ = 10;
  // 收藏、最近看過跨級數：選了就把級數放到「全部」，離開時換回原來的
  function setOnly(f, val) {
    const was = wide(f); f.only = val;
    if (wide(f) && !was) { f.lv0 = f.lv; f.lv = LV.slice(); }
    else if (!wide(f) && was) { if (f.lv.length === LV.length && f.lv0) f.lv = f.lv0; delete f.lv0; }
  }
  const here = kind => { const o = VS(kind).f.only; return Object.assign({ p: 'db', kind }, TOPIC && kind === 'word' ? { lv: TOPIC.lv, sc: TOPIC.sc, t: TOPIC.t } : {}, o === 'fav' || o === 'recent' ? { only: o } : {}); };   // 這一頁的網址參數
  const lvCur = f => f.lv.length === 1 ? f.lv[0] : f.lv.length >= LV.length ? 'all' : 'me';
  function renderDB(el, p) {
    const kind = p.kind === 'gram' ? 'gram' : 'word', v = VS(kind);
    if (!v.f.lv || !v.f.lv.length) v.f.lv = profLvs();
    setOnly(v.f, p.only || (wide(v.f) ? '' : v.f.only));   // 收藏、最近看過只在這次看，下次進辭典不留著
    if (TOPIC && !(p.sc && kind === 'word')) { VS('word').f = TOPIC.f; TOPIC = null; return renderDB(el, p); }
    if (p.sc && kind === 'word' && SCc[p.sc]) { if (!TOPIC) TOPIC = { f: JSON.parse(JSON.stringify(v.f)) }; Object.assign(TOPIC, { lv: p.lv, sc: p.sc, t: p.t }); v.f = { lv: [p.lv || profLv()], sc: [p.sc], pos: [], cat: [], only: v.f.only && FL.some(x => x[0] === v.f.only) ? v.f.only : '' }; }
    else if (p.lv) v.f.lv = [p.lv];
    if (!TOPIC) savePR();
    DB = { kind, special: null };
    LIM = {}; PAGE = 0;
    const mine = profLvs(), cur = lvCur(v.f);
    const lvO = [...(mine.length > 1 ? [['me', mine.join('・')]] : []), ...LV.map(l => [l, l]), ['all', '全部']];
    const c = shell(el, (v.f.lv.length === 1 ? v.f.lv[0] : 'all') + '/' + kind, null);
    DB.lvO = lvO;
    const search = `<button type="button" class="easy-search" data-a="find">${App.ico('lookup')}<span><b>查單字和句子</b><small>輸入中文或日文</small></span>${App.ico('go', 'wr-go')}</button>`;
    c.innerHTML = `${TOPIC ? '' : search + typeTabs(kind)}
      <div class="kb-top"><button type="button" class="kb-fbtn" data-a="fpanel" aria-expanded="false" aria-controls="kb-filter"></button><span class="kb-cnt"></span></div>
      <div class="kb-fp" id="kb-filter" hidden></div>
      <div class="kb-body"><p class="muted center">載入中…</p></div>
      <div class="kb-do" hidden><button type="button" class="btn primary" data-a="mem"></button></div>
      <p class="kb-foot muted">詞彙清單：open-anki-jlpt-decks（MIT，源自 tanos.co.uk JLPT 清單，CC BY）。JLPT 官方 2010 年後未公布清單，分級僅供參考。「核心」＝在本站出現過的字。</p>`;
    chips(); body();
    if (p.go === 'mem' || p.go === 'quiz') run(p.go, c);
  }
  // 目前篩出來的這一批
  function current() {
    const kind = DB.kind, v = VS(kind), lvs = v.f.lv && v.f.lv.length ? v.f.lv : LV;
    return (wide(v.f) ? loadLvs(LV) : kind === 'gram' ? Promise.resolve() : loadLvs(lvs)).then(() => {
      const base = kind === 'gram' ? GRAM : lvs.reduce((a, l) => a.concat(words(l) || []), []);
      return sortList(filterList(base, v.f, kind), v.f.only === 'recent' && v.view === 'list' ? 'recent' : v.sort);
    });
  }
  const actItem = it => it.kind === 'gram'
    ? { id: it.id, type: 'grammar', jp: it.jp, zh: it.zh, lv: it.lv, source: '辭典 ' + it.lv + ' 文法', ex: it.ref.ex && it.ref.ex[0] ? [{ jp: it.ref.ex[0], zh: it.ref.ex[1] || '' }] : [] }
    : { id: it.id, type: 'vocab', jp: it.jp, kana: it.kana, zh: it.zh, lv: it.lv, source: '辭典 ' + it.lv };
  // 背：順序與「沒考完先補考」都在 Learn.memSteps；考：先考學過的，不夠才補沒學過的
  // at：按下當時畫面上的節點；詞庫載入期間已經換頁就不再跳過去
  const rangeSig = kind => { const f = Object.assign({}, VS(kind).f); delete f.only; return JSON.stringify(f); };   // 級數、場景、詞類…；「只看」不算
  function run(what, at) {
    const kind = DB.kind;
    current().then(list => {
      if (at && !at.isConnected) return;
      if (!list.length) return App.toast('這個篩選沒有項目');
      const back = { route: 'kb', params: here(kind), label: '回辭典' };
      const name = KIND[kind].name;
      if (what === 'mem') {
        return App.go('act', { title: '背' + name, steps: Learn.memSteps('kb:' + kind, list.map(actItem), { n: N_MEM, sig: rangeSig(kind) }), back, next: { label: '再背 ' + N_MEM + ' 張', route: 'kb-run', params: { kind, what } } });
      }
      const seen = App.shuffle(list.filter(it => lvlOf(it) !== 'new')), fresh = App.shuffle(list.filter(it => lvlOf(it) === 'new'));
      const pick = App.shuffle(seen.concat(fresh).slice(0, N_QUIZ)).map(actItem);
      App.go('act', { title: '考' + name, steps: [{ type: 'choice', items: pick, params: { mode: 'mix', retry: false }, title: '考' + name }], back, next: { label: '再考 ' + N_QUIZ + ' 題', route: 'kb-run', params: { kind, what } } });
    }).catch(() => App.toast('詞彙載入失敗，請確認連線'));
  }
  // 只看收藏／最近看過：同一頁下面列出其他種類（文法、句子…），不必換選單找
  function extras(kind, only) {
    const ids = only === 'fav' ? Object.keys(ST.fav) : recentIds(), other = ids.map(getItem).filter(it => it && it.kind !== kind), row = other.length ? `<h2 class="kb-h2">其他種類 <small class="muted">${other.length}</small></h2><div class="kb-list">${other.slice(0, 60).map(rowHTML).join('')}</div>` : '';
    const legacy = ST.recent.filter(i => i.startsWith('w:')).length;
    if (only !== 'fav') return row + (legacy ? `<p class="muted kb-note">另有 ${legacy} 筆舊版紀錄無法確認是哪個詞，先不顯示（進度與收藏不受影響）。</p>` : '');
    // 辭典找不到的收藏（詞已刪、換寫法、句子等）：用卡片上存的資料列出來，可以只取消收藏（R10 native-testing C2）
    const o = Learn.views(e => e.fav).filter(v => !Learn.kbIdOf(v.id));
    return row + (o.length ? `<h2 class="kb-h2">其他收藏 <small class="muted">${o.length}</small></h2><div class="kb-list">${o.slice(0, 60).map(v => `<div class="kb-row kb-orph"><span class="kb-tx"><span class="kb-l1"><b class="kb-jp jp" lang="ja">${App.ruby(v.jp || v.id.replace(/^[a-z]+:/, ''), v.kana)}</b></span>
      <span class="kb-zh">${esc(v.zh || '（辭典裡找不到這一項）')}</span></span><button type="button" class="btn sm" data-unfav="${esc(v.id)}" aria-label="取消收藏">♥ 取消收藏</button></div>`).join('')}</div>` : '');
  }
  // 熟度直接點；級數、場景、詞類、顯示方式收在「篩選」面板，有篩就列出條件
  const FL = [['', '全部'], ...Learn.LEVELS.slice(0, 3)];
  function levelBar() {
    const h = ROOT && ROOT.querySelector('.flt-in'); if (!h || !DB || DB.special) return;
    const kind = DB.kind, v = VS(kind), lvs = v.f.lv && v.f.lv.length ? v.f.lv : LV, n = { '': 0, no: 0, mid: 0, ok: 0 };
    const base = kind === 'gram' ? GRAM : lvs.reduce((a, l) => a.concat(words(l) || []), []);
    filterList(base, Object.assign({}, v.f, { only: '' }), kind).forEach(it => { n['']++; const k = lvlOf(it); if (k in n) n[k]++; });
    h.innerHTML = FL.map(([k, t]) => `<button type="button" data-lk="${k}"${(v.f.only || '') === k ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"'}>${t}<small>${n[k]}</small></button>`).join('');
  }
  function chips() {
    const b = ROOT && ROOT.querySelector('.kb-fbtn'); if (!b || !DB || DB.special) return;
    const f = VS(DB.kind).f, on = [f.only && onlyOpts(DB.kind).find(o => o[0] === f.only)?.[1], f.sc[0] && (f.sc[0] === '*tr' ? '旅遊' : SCc[f.sc[0]].name), f.pos[0] && M.POS[f.pos[0]], f.cat[0]].filter(Boolean);
    const ls = ROOT.querySelector('[data-lvsel]'); if (ls && f.lv) ls.value = lvCur(f);
    const level = wide(f) || lvCur(f) === 'all' ? '全部程度' : f.lv.join('、');
    const label = ['篩選', ...on, level].join(' · ');
    b.innerHTML = App.ico('tune') + `<span>${esc(label)}</span>`;
    b.classList.toggle('on', !!on.length);
    const fp = ROOT.querySelector('.kb-fp'); if (fp && !fp.hidden) fpanel(fp);
  }
  function fpanel(fp) {
    const kind = DB.kind, v = VS(kind), f = v.f;
    const sel = (k, name, opts, cur) => `<label>${name}<select class="kb-s" data-f="${k}">${opts.map(o => `<option value="${esc(o[0])}"${String(o[0]) === String(cur || '') ? ' selected' : ''}>${esc(o[1])}</option>`).join('')}</select></label>`;
    const all = [['', '全部']];
    fp.innerHTML = `<div class="flt"><span class="flt-in" role="group" aria-label="記得多少"></span></div>
      <div class="kb-fg"><label>級數<select class="kb-s" data-lvsel>${(DB.lvO || []).map(o => `<option value="${o[0]}"${o[0] === lvCur(f) ? ' selected' : ''}>${o[0] === 'me' ? o[1] + '（預設）' : o[1]}</option>`).join('')}</select></label>${sel('only', '記得多少', onlyOpts(kind), f.only)}
      ${kind === 'word' ? sel('sc', '場景', [...all, ['*tr', '旅遊必備'], ...M.SCENES.map(s => [s.id, s.name])], f.sc[0]) + sel('pos', '詞類', [...all, ...Object.keys(M.POS).map(k => [k, M.POS[k]])], f.pos[0])
        : sel('cat', '類別', [...all, ...M.GCAT.map(c => [c, c])], f.cat[0])}
      ${sel('view', '顯示', VIEWS, v.view)}</div>
      <div class="kb-fe"><button type="button" class="btn sm ghost" data-a="freset">清除</button><button type="button" class="btn sm ghost" data-a="quiz">直接測驗 ${N_QUIZ} 題</button><button type="button" class="btn sm primary" data-a="fpanel">看結果 <span class="kb-cnt"></span></button></div>`;
    cnt(); levelBar();
  }
  let CNT = 0;
  const cnt = () => {
    if (!ROOT) return;
    ROOT.querySelectorAll('.kb-cnt').forEach(e => { e.textContent = CNT + ' 個'; });
    const d = ROOT.querySelector('.kb-do'); if (!d) return;
    d.hidden = !CNT;   // 篩出 0 個：沒東西可背、可考
    d.querySelector('[data-a="mem"]').textContent = `用字卡學 ${Math.min(N_MEM, CNT)} 個${DB.kind === 'gram' ? '文法' : '單字'}`;
  };
  function body() {
    if (!ROOT || !DB || DB.special) return;
    const b = ROOT.querySelector('.kb-body'); if (!b) return;
    const kind = DB.kind, v = VS(kind), f = v.f, w = wide(f);
    current().then(list => {
      if (!b.isConnected || DB.kind !== kind) return;
      CNT = list.length; cnt(); levelBar();
      b.className = 'kb-body v-' + v.view;
      const ex = w ? extras(kind, f.only) : '';
      if (!list.length && !ex) b.innerHTML = `<p class="kb-empty">${f.only === 'fav' ? '還沒有收藏。點任一項右邊的 ♡ 就會收進這裡。' : f.only === 'recent' ? '還沒有看過任何項目。' : '沒有符合的項目。'}<button type="button" class="kb-qc" data-a="freset">清除篩選</button></p>`;
      else b.innerHTML = (!list.length ? '' : v.view === 'table' ? tableHTML(list, kind) : listHTML(groupList(list, w ? 'none' : v.group, kind))) + ex;
      b.querySelectorAll('[data-unfav]').forEach(x => x.onclick = () => { Learn.fav(x.dataset.unfav, false); App.toast('已取消收藏'); body(); });
    }).catch(() => { b.innerHTML = App.failHTML('詞彙載入失敗，可能是網路中斷', 'kb-empty'); });
  }
  function listHTML(groups) {
    let first = true;
    return groups.map(g => {
      const k = DB.kind + '|' + g.key;
      const open = PR.grp[k] !== undefined ? PR.grp[k] : (first || groups.length === 1);
      first = false;
      const done = g.items.filter(x => stOf(x.id) === KNOWN).length, lim = LIM[k] || 20;
      return `<section class="kb-grp${open ? ' open' : ''}">
        <button type="button" class="kb-gh" data-grp="${esc(k)}" aria-expanded="${open}"><span class="kb-gn">${esc(g.name)}</span><span class="kb-gc">${done ? done + '／' : ''}${g.items.length}</span><span class="kb-car" aria-hidden="true">${App.ico('caret')}</span></button>
        ${open ? `<div class="kb-list">${g.items.slice(0, lim).map(rowHTML).join('')}</div>${g.items.length > lim ? `<button type="button" class="kb-more" data-more="${esc(k)}">顯示更多（還有 ${g.items.length - lim}）</button>` : ''}` : ''}</section>`;
    }).join('');
  }
  const PER = 50;
  function tableHTML(list, kind) {
    const pages = Math.ceil(list.length / PER); if (PAGE >= pages) PAGE = pages - 1;
    const rows = list.slice(PAGE * PER, PAGE * PER + PER), v = VS(kind);
    const th = (k, n, c) => `<th${c ? ` class="${c}"` : ''}><button type="button" class="kb-th-b${v.sort === k ? ' on' : ''}" data-sortby="${k}">${n}${v.sort === k ? ' ▴' : ''}</button></th>`;
    return `<div class="kb-tw"><table class="kb-tb"><thead><tr>${th(kind === 'word' ? 'kana' : 'jp', '日文')}${th('zh', '中文')}${th('lv', '等級', 'kb-wide')}${th('grp', kind === 'gram' ? '類別' : '場景', 'kb-wide')}${th('st', '狀態', 'kb-ts')}<th class="kb-tf">收藏</th></tr></thead><tbody>
      ${rows.map(it => `<tr data-open="${esc(it.id)}"><td class="jp"><span class="kb-tj">${Learn.bar(it.lv, it.id, { k: lvlOf(it) })}<b lang="ja">${App.ruby(it.jp, it.kana)}</b></span></td><td>${esc(it.zh)}</td><td class="kb-wide">${lvB(it.lv)}</td><td class="kb-wide">${esc(subOf(it))}</td><td>${stB(it.id)}</td><td>${favB(it.id)}</td></tr>`).join('')}
      </tbody></table></div>
      ${pages > 1 ? `<div class="kb-pager"><button type="button" class="kb-qc" data-page="${PAGE - 1}"${PAGE ? '' : ' disabled'}>‹ 上一頁</button><span>${PAGE + 1} / ${pages}</span><button type="button" class="kb-qc" data-page="${PAGE + 1}"${PAGE < pages - 1 ? '' : ' disabled'}>下一頁 ›</button></div>` : ''}`;
  }
  /* ---------------- 動詞變化頁 ---------------- */
  function renderConj(el) {
    DB = { kind: 'conj', special: 'conj' };
    const c = shell(el, 'conj', null);
    const KN = { form: '變化形', tense: '時態', aspect: '體貌' };
    c.innerHTML = `${typeTabs('conj')}
      ${['form', 'tense', 'aspect'].map((k, i) => { const items = CONJ.filter(x => x.ref.kind === k); return items.length ? `<section class="kb-grp open"><div class="kb-gh static"><span class="kb-gn">${KN[k]}</span><span class="kb-gc">${items.length}</span></div><div class="kb-list">${items.map(rowHTML).join('')}</div></section>` : ''; }).join('')}`;
  }

  /* ---------------- 項目頁 ---------------- */
  const tog = (key, title, inner, open) => inner ? `<details class="kb-tog"${open ? ' open' : ''}><summary>${title}</summary><div class="kb-togb">${inner}</div></details>` : '';
  function formTable(f) { return `<table class="kb-ft">${M.CONJ.filter(c => f[c.id]).map(c => `<tr><th><button type="button" class="kb-lnk" data-open="cj:${c.id}">${esc(c.name)}</button></th><td class="jp">${esc(f[c.id])}${sayB(f[c.id], 1)}</td></tr>`).join('')}</table>`; }
  function itemHTML(it, mode) {
    const s = stOf(it.id), r = it.ref;
    const crumb = mode === 'full' ? crumbs([['辭典', {}], ...(it.lv ? [[it.lv, { p: 'lv', lv: it.lv }]] : []), [KIND[it.kind].name, it.kind === 'conj' ? { p: 'conj' } : { p: 'db', kind: it.kind, lv: it.lv }], [it.jp, {}]]) : '';
    let props = '', main = '', more = '';
    if (it.kind === 'word') {
      props += `<span class="kb-pp">${it.lv}</span>${it.sc.filter(x => SCc[x]).map(x => `<span class="kb-pp">${esc(SCc[x].name)}</span>`).join('')}<span class="kb-pp">${esc(M.POS[it.pos] || '')}${it.grp ? '・' + esc(M.GRP[it.grp] || '') : ''}</span>${it.core ? '<span class="kb-pp core">核心常用</span>' : ''}`;
      const ro = App.showRoma && App.showRoma() ? romaji(it.kana) : '';
      const og = window.Loan ? Loan.get(it.jp) : null;
      main = `<dl class="kb-dl">${ro ? `<dt>羅馬字</dt><dd>${esc(ro)}</dd>` : ''}${og && og.src ? `<dt>語源</dt><dd>${esc(og.name)}：<b lang="en">${esc(og.src)}</b>${og.note ? `<small class="muted">（${esc(og.note)}）</small>` : ''}</dd>` : ''}${it.raw !== it.jp ? `<dt>寫法</dt><dd class="jp">${esc(it.raw)}</dd>` : ''}</dl>`;
      // 例句先挑基本用法：文法級數低（N5 起）、句子短的優先，不拿高級句型的例句當第一句
      const ex = it.jp.length >= 2 ? M.gram.filter(g => g.ex && g.ex[0] && g.ex[0].includes(it.jp)).map(g => [(['N5', 'N4', 'N3', 'N2', 'N1'].indexOf(g.lv) + 1 || 6) * 100 + g.ex[0].length, g]).sort((a, b) => a[0] - b[0]).map(x => x[1])[0] || null : null;
      if (ex) main += `<h2 class="kb-h2">例句</h2><div class="kb-ex"><div class="kb-exj jp">${esc(ex.ex[0])}${sayB(ex.ex[0], 1)}</div><div class="muted">${esc(ex.ex[1] || '')}</div><button type="button" class="kb-lnk" data-open="${esc(ex.id)}">出自文法 ${esc(ex.pat)}</button></div>`;
      more += App.strokeFold(it.jp);
      if (isVerb(it) && M.conjugate) { const f = M.conjugate(it.jp, it.grp); if (f) more += tog('conj', '🔁 動詞變化表', formTable(f), false); }
      else if (M.adjForms) { const a = M.adjForms(it.jp, it.pos); if (a) more += tog('adj', '🔁 形容詞變化', `<table class="kb-ft">${Object.keys(a).map(k => `<tr><th>${esc(k)}</th><td class="jp">${esc(a[k])}</td></tr>`).join('')}</table>`, false); }
      const kan = (it.jp.match(/[一-鿿]/g) || []).slice(0, 2), rel = [];
      kan.forEach(ch => { for (const lv of LV) for (const w of words(lv) || []) { if (rel.length >= 12) break; if (w !== it && w.jp.includes(ch) && !rel.includes(w)) rel.push(w); } });
      const same = (words(it.lv) || []).filter(w => w !== it && w.sc[0] === it.sc[0]).sort((a, b) => Math.abs(a.ord - it.ord) - Math.abs(b.ord - it.ord)).slice(0, 10);
      more = `<div data-relx="${esc(it.id)}"></div>` + more; relSoon();
      more += tog('rel', '同漢字、同場景的詞', (rel.length ? `<div class="kb-relh">同漢字</div><div class="kb-rels">${rel.map(w => relChip(w.id)).join('')}</div>` : '')
        + (same.length ? `<div class="kb-relh">同場景（${esc(scName(it.sc[0]))}）</div><div class="kb-rels">${same.map(w => relChip(w.id)).join('')}</div>` : ''), false);
    } else if (it.kind === 'gram') {
      props += `<span class="kb-pp">${it.lv}</span><span class="kb-pp">${esc(it.cat)}</span>`;
      main = r.conn ? `<dl class="kb-dl"><dt>接續</dt><dd class="jp">${esc(r.conn)}</dd></dl>` : '';
      if (r.ex && r.ex[0]) main += `<div class="kb-ex"><div class="kb-exj jp">${esc(r.ex[0])}${sayB(r.ex[0], 1)}</div><div class="muted">${esc(r.ex[1] || '')}</div></div>`;
      if (r.note) main += `<div class="kb-note">💡 ${esc(r.note)}</div>`;
      // grammar-ex.js：更多例句（GEX）、易混淆比較（GCMP）
      const gx = (M.GEX && M.GEX[it.id]) || [];
      if (gx.length) main += tog('gex', `📝 更多例句（${gx.length}）`, gx.map(e => `<div class="kb-ex"><div class="kb-exj jp">${esc(e[0])}${sayB(e[0], 1)}</div><div class="muted">${esc(e[1] || '')}</div></div>`).join(''), true);
      const cmp = (M.GCMP || []).filter(c => c[0] === it.id || c[1] === it.id);
      if (cmp.length) more += tog('cmp', `⚖️ 易混淆比較（${cmp.length}）`, cmp.map(c => `<div class="kb-rels">${relChip(c[0] === it.id ? c[1] : c[0])}</div><div class="kb-note">${esc(c[2])}</div>`).join(''), true);
      const post = POST.get(it.id) || [];
      main += `<div class="kb-steps">
        <div class="kb-step"><div class="kb-relh">⬅ 先學${preLeft(r) ? `<small class="kb-left">還差 ${preLeft(r)} 條</small>` : ''}</div><div class="kb-rels">${r.pre.length ? r.pre.map(relChip).join('') : '<span class="muted">無（可直接學）</span>'}</div></div>
        <div class="kb-step"><div class="kb-relh">學完可接 ➡</div><div class="kb-rels">${post.length ? post.slice(0, 12).map(relChip).join('') : '<span class="muted">—</span>'}</div></div></div>`;
      more += tog('rel', '↔ 相近／對比', r.rel.length ? `<div class="kb-rels">${r.rel.map(relChip).join('')}</div>` : '', true);
      more += tog('cj', '🔁 用到的變化', (r.conj || []).length ? `<div class="kb-rels">${r.conj.map(c => relChip('cj:' + c)).join('')}</div>` : '', false);
      more += `<p class="muted kb-tip">「下一步」會先推薦還沒記住的先修；已經會的可以直接標「記住了」。</p>`;
    } else {
      const c = r, KN = { form: '變化形', tense: '時態', aspect: '體貌' };
      props += `<span class="kb-pp">${KN[c.kind] || ''}</span>`;
      const VB = [['書く', '1', '寫'], ['食べる', '2', '吃'], ['する', '3', '做'], ['来る', '3', '來']];
      const ex = M.conjugate ? VB.map(v => { const f = M.conjugate(v[0], v[1]) || {}; return f[c.id] ? `<tr><th class="jp">${v[0]}<small>（${v[2]}）</small></th><td class="jp">${esc(f[c.id])}${sayB(f[c.id], 1)}</td></tr>` : ''; }).join('') : '';
      main = `<dl class="kb-dl"><dt>規則</dt><dd>${esc(c.rule)}</dd><dt>例</dt><dd class="jp">${esc(c.ex)}</dd></dl>${ex ? `<table class="kb-ft">${ex}</table>` : ''}`;
      const list = BYCONJ[c.id] || [];
      more += c.from ? `<div class="kb-relh">⬅ 由這一形變來</div><div class="kb-rels">${relChip('cj:' + c.from)}</div>` : '';
      const kids = M.CONJ.filter(x => x.from === c.id);
      more += kids.length ? `<div class="kb-relh">可再變成 ➡</div><div class="kb-rels">${kids.map(x => relChip('cj:' + x.id)).join('')}</div>` : '';
      more += tog('use', `📗 用到此形的文法（${list.length}）`, list.length ? `<div class="kb-rels">${list.slice(0, 40).map(relChip).join('')}</div>` : '', true);
    }
    const sayT = it.kind === 'word' ? it.jp : it.kind === 'gram' && r.ex && r.ex[0] ? r.ex[0] : '';
    return `${crumb}<article class="kb-item${mode === 'peek' ? ' peek' : ''}">
      ${mode === 'peek' ? `<div class="kb-peekt"><button type="button" class="kb-ib" data-a="peekx" aria-label="關閉">✕</button><button type="button" class="kb-qc" data-full="${esc(it.id)}">⤢ 開成整頁</button></div>` : ''}
      <div class="kb-ih">${it.kind === 'conj' ? '' : Learn.bar(it.lv, it.id, { k: lvlOf(it) })}<h1 class="kb-it jp${it.jp.length > 7 ? ' long' : ''}" lang="ja">${it.kind === 'word' && App.ruby ? App.ruby(it.jp, it.kana) : esc(it.jp)}</h1>${sayT ? sayB(sayT) : ''}${favB(it.id)}</div>
      ${it.kind === 'conj' ? '' : `<p class="kb-mean">${esc(it.zh)}</p>`}
      <div class="flt kb-seg" role="group" aria-label="記得多少">${[1, 2, 3, 0].map(i => `<button type="button" class="kb-sg${s === i ? ' on' : ''}" data-setst="${esc(it.id)}" data-s="${i}" aria-pressed="${s === i}">${ST_NAME[i]}</button>`).join('')}</div>
      ${it.kind === 'word' || it.kind === 'adj' ? App.trackBtn(trackItem(it)) : ''}${main}${more}
      <div class="kb-props">${props}</div>
      <div class="kb-iact">${it.kind !== 'conj' && App.noteBtn ? App.noteBtn(trackItem(it)) : ''}<button type="button" class="btn sm" data-a="to3d" data-id="${esc(it.id)}">🌳 先學／後續</button></div>
    </article>`;
  }
  function openItem(id) {
    if (!DESK()) { if (ROOT) SCROLL[JSON.stringify(CUR)] = scrollY; App.go('kb-page', { id }); return; }
    needFor(id).then(() => {
      const it = getItem(id); if (!it || !ROOT) return;
      touch(id); PEEK = id;
      const pk = ROOT.querySelector('.kb-peek');
      pk.innerHTML = itemHTML(it, 'peek'); pk.classList.add('open'); pk.scrollTop = 0;
      ROOT.classList.add('has-peek');
    });
  }
  function closePeek() { PEEK = null; if (!ROOT) return; const pk = ROOT.querySelector('.kb-peek'); pk.classList.remove('open'); pk.innerHTML = ''; ROOT.classList.remove('has-peek'); }
  function refreshItem() {
    if (!ROOT) return;
    const art = ROOT.querySelector('.kb-content .kb-item');
    if (art && CUR && CUR.page) { const it = getItem(CUR.page); if (it) { const c = C(); c.innerHTML = itemHTML(it, 'full'); } }
    if (PEEK) { const it = getItem(PEEK), pk = ROOT.querySelector('.kb-peek'); if (it && pk) { const t = pk.scrollTop; pk.innerHTML = itemHTML(it, 'peek'); pk.scrollTop = t; } }
  }
  function renderPage(el, p) {
    const id = p && p.id;
    CUR = { page: id };
    el.innerHTML = '<p class="center muted" style="margin:48px 0">載入中…</p>';
    const ld = el.firstElementChild;   // 載入期間換到別頁就不要蓋過去
    needFor(id).then(() => {
      if (!ld.isConnected) return;
      const it = getItem(id);
      const c = shell(el, it ? (it.lv ? it.lv + '/' + it.kind : it.kind) : '', [['辭典', {}]]);
      ROOT.classList.add('full');
      if (!it) { c.innerHTML = '<p class="kb-empty">找不到這個項目。</p>'; return; }
      touch(id);
      ROOT.querySelector('.kb-main .kb-crumb').remove();
      c.innerHTML = itemHTML(it, 'full');
    }).catch(() => { if (ld.isConnected) el.innerHTML = App.failHTML(); });
  }

  /* ---------------- 事件 ---------------- */
  function rerender() { App.render(); }
  function onChange(e) {
    const t = e.target, d = t.dataset;
    if (!DB || DB.special) return;
    const v = VS(DB.kind), f = v.f;
    if (d.lvsel !== undefined) f.lv = t.value === 'me' ? profLvs() : t.value === 'all' ? LV.slice() : [t.value];
    else if (d.f === 'view') { if (t.value === 'tree' || t.value === 'mind3d') return App.go(t.value); v.view = t.value; }
    else if (d.f === 'only') { setOnly(f, t.value); CUR = here(DB.kind); App.replaceEntry('kb', CUR); }
    else if (d.f) f[d.f] = t.value ? [t.value] : [];
    else return;
    savePR(); LIM = {}; PAGE = 0; chips(); body();
  }
  function onClick(e) {
    const t = e.target.closest('[data-say],[data-fav],[data-st],[data-setst],[data-open],[data-nav],[data-tree],[data-go],[data-a],[data-grp],[data-more],[data-page],[data-sortby],[data-full],[data-type],[data-lk]');
    if (!t || !ROOT.contains(t)) return;
    if (e.target.closest('.track-btn')) return;
    const d = t.dataset;
    if (d.say) { e.stopPropagation(); return App.speak(d.say); }
    if (d.fav) { if (ST.fav[d.fav]) delete ST.fav[d.fav]; else ST.fav[d.fav] = 1; saveST(); document.querySelectorAll(`[data-fav="${CSS.escape(d.fav)}"]`).forEach(b => { b.classList.toggle('on', !!ST.fav[d.fav]); b.textContent = ST.fav[d.fav] ? '♥' : '♡'; b.setAttribute('aria-pressed', !!ST.fav[d.fav]); }); return; }
    if (d.st) { const s = (stOf(d.st) + 1) % 4; setSt(d.st, s); document.querySelectorAll(`[data-st="${CSS.escape(d.st)}"]`).forEach(b => { b.className = 'kb-ib kb-st s' + s; b.textContent = ST_NAME[s]; b.title = ST_NAME[s]; b.setAttribute('aria-label', '狀態：' + ST_NAME[s]); }); refreshItem(); return; }
    if (d.setst) { setSt(d.setst, +d.s); document.querySelectorAll(`[data-st="${CSS.escape(d.setst)}"]`).forEach(b => { b.className = 'kb-ib kb-st s' + d.s; b.textContent = ST_NAME[+d.s]; }); refreshItem(); return; }
    if (d.type) return openType(d.type);
    if (d.lk !== undefined) { const v = VS(DB.kind); setOnly(v.f, d.lk); CUR = here(DB.kind); App.replaceEntry('kb', CUR); savePR(); LIM = {}; PAGE = 0; chips(); return body(); }
    if (d.open) { closeDrawer(); return openItem(d.open); }
    if (d.full) return App.go('kb-page', { id: d.full });
    if (d.tree) { PR.tree = PR.tree || Object.fromEntries(LV.map(l => [l, l === profLv() ? 1 : 0])); PR.tree[d.tree] = PR.tree[d.tree] ? 0 : 1; savePR(); const s = ROOT.querySelector('.kb-side'); s.innerHTML = treeHTML(curKey(CUR || {})); return; }
    if (d.nav) {
      closeDrawer();
      if (d.nav === 'home') return App.go('kb', {});
      if (d.nav === 'lv') return App.go('kb', { p: 'lv', lv: d.lv });
      if (d.nav === 'db') return App.go('kb', Object.assign({ p: 'db', kind: d.kind, lv: d.lv }, d.preset ? { preset: d.preset } : {}));
      if (d.nav === '3d') return App.go('tree', {});
      return App.go('kb', { p: d.nav });
    }
    if (d.go) { let p = {}; try { p = JSON.parse(d.go); } catch (er) { } return App.go('kb', p); }
    if (d.grp) { const sec = t.closest('.kb-grp'), open = !sec.classList.contains('open'); PR.grp[d.grp] = open; savePR(); return body(); }
    if (d.more) { LIM[d.more] = (LIM[d.more] || (+d.step || 20)) + (+d.step || 40); return body(); }
    if (d.page) { PAGE = +d.page; body(); const b = ROOT.querySelector('.kb-body'); if (b) b.scrollIntoView({ block: 'start' }); return; }
    if (d.sortby) { VS(DB.kind).sort = d.sortby; savePR(); return body(); }
    const a = d.a;
    if (a === 'types') {
      const group = ROOT.querySelector('#kb-more-types');
      group.hidden = !group.hidden; t.setAttribute('aria-expanded', String(!group.hidden));
      return;
    }
    if (a === 'find') return App.go('lookup', { focus: 1 });
    if (a === 'drawer') {
      const open = ROOT.classList.toggle('drawer');
      ROOT.querySelector('.kb-menu')?.setAttribute('aria-expanded', String(open));
      ROOT.querySelector(open ? '.kb-side button' : '.kb-menu')?.focus({ preventScroll: true });
      return;
    }
    if (a === 'peekx') return closePeek();
    if (a === 'mem' || a === 'quiz') return run(a, t);
    if (a === 'fpanel') {
      const fp = ROOT.querySelector('.kb-fp'), btn = ROOT.querySelector('.kb-fbtn');
      fp.hidden = !fp.hidden; btn.setAttribute('aria-expanded', String(!fp.hidden));
      if (!fp.hidden) {
        fpanel(fp);
        if (fp.getBoundingClientRect().top > window.innerHeight / 2) btn.scrollIntoView({ block: 'start' });
      } else if (fp.contains(t)) btn.focus();
      return;
    }
    if (a === 'freset') { const v = VS(DB.kind); setOnly(v.f, ''); Object.assign(v, defV(DB.kind), { f: { lv: v.f.lv } }); CUR = here(DB.kind); App.replaceEntry('kb', CUR); savePR(); LIM = {}; PAGE = 0; chips(); return body(); }
    if (a === 'to3d') return App.go('tree', { focus: d.id });
    if (a === 'lvknown') {
      // 不跳 confirm：直接標記，提供一鍵復原
      const LL = App.state.learn, ch = GRAM.filter(g => LVI[g.lv] <= LVI[d.lv] && stOf(g.id) !== KNOWN).map(g => { const k = Learn.idOf(g.id); return [g.id, k, LL[k] ? JSON.stringify(LL[k]) : '']; });
      ch.forEach(([id]) => setSt(id, KNOWN, true)); saveST(); rerender();
      App.toast(`✓ 已把 ${d.lv} 以下 ${ch.length} 條文法標為記住了 <button type="button" class="kb-undo">復原</button>`, 'ok');
      const u = document.querySelector('#toastBox .toast:last-child .kb-undo');
      if (u) u.onclick = () => { ch.forEach(([, k, old]) => { if (old) App.state.learn[k] = JSON.parse(old); else delete App.state.learn[k]; }); saveST(); rerender(); u.closest('.toast').remove(); };
      return;
    }
  }
  function closeDrawer() {
    if (!ROOT) return;
    ROOT.classList.remove('drawer');
    ROOT.querySelector('.kb-menu')?.setAttribute('aria-expanded', 'false');
  }

  /* ---------------- 路由 ---------------- */
  function render(el, p) {
    p = p || {};
    CUR = p; PEEK = null;
    if (p.page) return renderPage(el, { id: p.page });
    if (p.p === 'db') renderDB(el, p);
    else if (p.p === 'lv' && LV.includes(p.lv)) renderLv(el, p.lv);
    else if (p.p === 'conj') renderConj(el);
    else if (p.p === 'fav' || p.p === 'recent') renderDB(el, { p: 'db', kind: 'word', only: p.p });
    else renderDB(el, { p: 'db', kind: 'word' });
    const y = SCROLL[JSON.stringify(p)];
    if (y) setTimeout(() => scrollTo(0, y), 60);
  }
  if (!render.bound) {
    render.bound = 1;
    document.addEventListener('profilechange', () => { const m = document.getElementById('main'); if (m && /route-kb/.test(m.className)) App.render(); });
  }
  M.kb = { ST, saveST, stOf, setSt, getItem, words, loadLv, gramPath, why: id => WHY.get(id) || null, open: id => App.go('kb-page', { id }) };
  App.register('kb', { title: '辭典', icon: '📘', nav: false, navParent: 'path', render });
  // 結算頁「再背／再考」：只負責出下一批
  App.register('kb-run', { title: '辭典', icon: '📘', nav: false, navParent: 'kb', transient: true, render(el, p) { el.innerHTML = '<p class="center muted">載入中…</p>'; DB = { kind: (p || {}).kind === 'gram' ? 'gram' : 'word', special: null }; run((p || {}).what === 'quiz' ? 'quiz' : 'mem', el.firstElementChild); } });
  App.register('kb-page', { title: '辭典', icon: '📘', nav: false, navParent: 'kb', render: renderPage });
  // 舊路由 mind：轉址（{focus} 進相依樹，其餘進知識庫）
  App.register('mind', { title: '辭典', icon: '📘', nav: false, navParent: 'kb', transient: true, render(el, p) { p = p || {}; App.go(p.focus ? 'tree' : 'kb', p.focus ? { focus: p.focus } : {}); } });
})();
