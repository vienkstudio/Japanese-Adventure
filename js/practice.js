/* =========================================================
   日語冒險 — 字卡與情境任務 practice.js
   路由：cards（分級字卡：五十音／日檢／場景／不會清單，自評難度可儲存）、menu（情境任務小遊戲，params {id, m}）
   依賴：App、Tracker、TownAPI（town.js，render 時才取用）、MENUS、CARDS
   ========================================================= */
(function () {
  'use strict';
  const esc = App.esc;
  (function css() {
    if (document.getElementById('css-practice')) return;
    const st = document.createElement('style'); st.id = 'css-practice';
    st.textContent = `
/* 首頁 */
@keyframes hpulse{0%,100%{transform:none}50%{transform:scale(1.015)}}
/* 場景關卡地圖 */
.p-stage{position:relative;overflow:hidden;border-radius:22px;padding:16px;color:var(--text);margin-bottom:8px;background:var(--card);box-shadow:var(--shadow)}
.p-sbig{position:absolute;right:14px;top:12px;font-size:3em;width:72px;height:72px;border-radius:50%;background:var(--paper);display:flex;align-items:center;justify-content:center}
.p-stt small{color:var(--muted)}
.p-stt h2{margin:0;color:var(--text);font-size:1.5em}
.p-sdesc{font-size:.8em;color:var(--muted);max-width:70%;line-height:1.4}
.p-sbar{display:flex;align-items:center;gap:8px;margin:12px 0 8px;font-weight:700;font-size:.9em}
.p-sbar .bar{flex:1}
.p-sbtn{display:flex;gap:6px;flex-wrap:wrap}
.p-sbtn .btn{margin:0}
.p-nsub{font-size:.66em;color:var(--muted);margin-top:1px}
.q-nd.todo .q-circ{background:var(--chip)}
/* 情境遊戲 HUD */
.g-hud{display:flex;align-items:center;gap:8px}
.g-hud .btn{margin:0;min-width:40px;padding:5px 10px}
.g-ttl{flex:1;min-width:0;line-height:1.25}
.g-ttl b{display:block;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.g-ttl small{color:var(--muted);font-size:.82em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block}
.g-st{display:flex;flex-direction:column;align-items:flex-end;font-weight:800;font-size:.88em;line-height:1.3}
.g-hit{animation:qshake .4s}
.g-queue{display:flex;gap:4px;justify-content:space-between;margin:6px 0 4px;padding:4px 6px;max-height:44px;overflow:hidden;background:var(--card);border-radius:18px;box-shadow:var(--shadow)}
.g-f{flex:1;text-align:center;color:var(--muted);opacity:.45;line-height:1.1}
.g-f span{font-size:1.45em;display:block}
.g-f small{display:none}
.g-f.cur{opacity:1;color:var(--text)}
.g-f.cur span{animation:float 1.2s ease-in-out infinite}
.g-f.done{opacity:.9}
.g-f.done small{color:var(--acc-d);font-weight:800}
.g-pat{display:flex;align-items:center;gap:6px;font-weight:800}
.g-patb{flex:1;height:8px;border:none;border-radius:4px;background:var(--line);overflow:hidden}
.g-patb div{height:100%;background:var(--acc);border-radius:4px;transition:width .2s linear}
.g-patb div.mid{background:var(--gold)}
.g-patb div.low{background:var(--pri);animation:fade .5s infinite alternate}
.g-patb div.relax{background:var(--line2)}
.g-combo{background:var(--pri);color:var(--on-pri);border-radius:999px;padding:0 8px;font-size:.85em;animation:pop .25s}
.g-opt{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
.g-ask{display:flex;gap:10px;align-items:center;background:var(--pri-t);border:none;border-radius:18px;padding:10px 12px}
.g-av{font-size:2.1em;line-height:1;animation:float 2s ease-in-out infinite}
.g-say{flex:1;font-size:.95em}
.g-say small{color:var(--muted);display:block}
.g-react{margin-top:6px;font-size:.9em;font-weight:700}
/* 看板（ask／pref） */
.m-board{border:none;border-radius:18px;background:var(--paper);padding:10px;margin-top:8px}
.m-board h3{margin:2px 0 8px;color:var(--text);text-align:center;font-size:.95em}
.m-items{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.m-it{position:relative;background:var(--card);border:none;border-radius:14px;padding:10px 6px;cursor:pointer;text-align:center;font-family:inherit;color:var(--text);box-shadow:var(--shadow);transition:transform .1s}
.m-it:active{transform:scale(.96)}
.m-it .e{font-size:1.4em;line-height:1}
.m-it .j{font-weight:800;font-size:1.02em;line-height:1.3}
.m-it .k{font-size:.82em;color:var(--muted)}
.m-it .z{font-size:.82em;color:var(--acc-d)}
.m-it.sel{box-shadow:0 0 0 2px var(--pri)}
.m-noz .z{display:none}
/* QR 點餐（像點餐 App：白底列表，左品名、右價格與 − 數量 ＋） */
.m-list{margin:4px 0 0;padding-left:1.1em;line-height:1.5}
.m-list b{font-size:1.06em}
.g-first{position:relative}
.g-arrow{position:absolute;right:10px;top:-10px;background:var(--pri);color:var(--on-pri);font-size:.72em;font-weight:800;border-radius:999px;padding:1px 10px;animation:float 1.2s ease-in-out infinite}
.m-situ{margin:8px 0 0;padding:8px 12px;border-radius:14px;background:var(--paper);font-size:.9em}
.m-menu{margin-top:10px;border:none;border-radius:18px;background:var(--card);box-shadow:var(--shadow);overflow:hidden}
.m-head{background:var(--card);color:var(--text);text-align:left;font-weight:800;padding:12px 14px 6px;font-size:1em}
.m-tabs{display:flex;gap:6px;overflow-x:auto;padding:4px 12px 8px;border-bottom:1px solid var(--line);scrollbar-width:none}
.m-tabs::-webkit-scrollbar{display:none}
.m-tabs button{flex:none;border:none;border-radius:999px;background:var(--paper);padding:6px 14px;font-weight:700;color:var(--muted);cursor:pointer;min-height:44px;font-family:inherit}
.m-tabs button.on{background:var(--pri);color:var(--on-pri)}
.m-rows{}
.m-row{display:flex;align-items:center;gap:8px;padding:10px 14px;border-bottom:1px solid var(--line)}
.m-row.sel{background:var(--pri-t)}
.m-nm{flex:1;min-width:0;line-height:1.25}
.m-nm b{display:block;font-size:1em;font-weight:700}
.m-nm small{display:block;font-size:.82em;color:var(--muted)}
.m-nm small.z{color:var(--acc-d)}
.m-e{float:left;font-size:1.3em;margin-right:6px}
.m-pr{font-weight:700;color:var(--text);white-space:nowrap;font-size:.95em;text-align:right;line-height:1.2}
.m-pr small{display:block;font-size:.66em;font-weight:400;color:var(--muted)}
.m-q{display:flex;align-items:center;gap:4px;flex:none}
.m-q button{width:44px;height:44px;border-radius:50%;border:1px solid var(--line2);background:var(--card);font-size:1.15em;font-weight:700;cursor:pointer;color:var(--text);line-height:1;padding:0;transition:transform .1s}
.m-q button[data-d="1"]{background:var(--pri);border-color:var(--pri);color:var(--on-pri)}
.m-q button:active{transform:scale(.88)}
.m-q span{min-width:22px;text-align:center;font-weight:800;font-size:1.05em}
.m-cart{position:sticky;bottom:calc(var(--navH, 64px) + var(--safeB, 0px) + 8px);z-index:5;margin-top:10px;padding:10px 12px;border:none;border-radius:20px;background:var(--card);box-shadow:0 6px 24px var(--shade2)}
.m-cl{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:8px}
.m-cb{display:flex;align-items:center;justify-content:space-between;gap:8px}
.m-cb b{color:var(--text);font-size:1.1em}
.m-cb .btn{margin:0}
/* 券売機 */
.k-mac{margin-top:10px;border:none;border-radius:20px;background:var(--card);padding:12px;box-shadow:var(--shadow)}
.k-top{text-align:center;font-weight:800;color:var(--muted);font-size:.85em}
.k-disp{background:var(--sg-k);color:var(--acc-k);font-family:ui-monospace,monospace;text-align:right;padding:8px 12px;border-radius:12px;margin:8px 0;font-size:1.1em}
.k-btns{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
.k-b{border:none;border-radius:14px;background:var(--chip);padding:8px 2px;font-family:inherit;color:var(--muted);cursor:pointer;line-height:1.2;min-height:70px;transition:transform .1s}
.k-b:active{transform:scale(.95)}
.k-b small{display:block;font-size:.64em}
.k-b b{display:block;font-size:.88em}
.k-b.lit{background:var(--pri-t);color:var(--text);box-shadow:0 0 0 2px var(--pri)}
.k-money{display:flex;gap:6px;margin:10px 0}
.k-money button{flex:1;border:1px solid var(--line2);border-radius:999px;background:var(--card);padding:9px 0;font-weight:700;cursor:pointer;font-family:inherit;transition:transform .1s}
.k-money button:active{transform:scale(.95)}
.k-tix{min-height:28px;margin-bottom:6px}
/* 家系客製 */
.o-board{margin-top:10px;border:none;border-radius:20px;background:var(--card);padding:12px;box-shadow:var(--shadow)}
.o-row{margin-bottom:10px}
.o-name{font-weight:800;margin-bottom:6px;font-size:.92em}
.o-opts{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
.o-opts button{border:none;border-radius:999px;background:var(--chip);padding:9px 2px;font-size:1em;font-weight:700;cursor:pointer;line-height:1.2;color:var(--text);transition:transform .1s}
.o-opts button:active{transform:scale(.95)}
.o-opts button small{display:block;font-size:.62em;font-weight:400;color:var(--muted)}
.o-opts button.on{background:var(--pri);color:var(--on-pri)}
.o-opts button.on small{color:var(--on-pri-2)}
.g-steps{text-align:left;padding-left:1.3em;line-height:1.8}
.g-note{text-align:left;font-size:.85em;background:var(--acc-t);border-radius:14px;padding:8px 12px}
/* 字卡 */
.c-card{perspective:1000px;max-width:440px;margin:8px auto;height:300px;cursor:pointer}
.c-in{position:relative;width:100%;height:100%;transition:transform .5s;transform-style:preserve-3d}
.c-card.flip .c-in{transform:rotateY(180deg)}
.c-face{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden;border:none;border-radius:24px;background:var(--card);box-shadow:var(--shadow2);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:16px;text-align:center}
.c-back{transform:rotateY(180deg);background:var(--card)}
.c-face .c-jp{font-size:2.3em;font-weight:800;line-height:1.35;word-break:break-all}
.c-face .c-top{position:absolute;top:12px;left:14px;right:14px;display:flex;justify-content:space-between;font-size:.8em;color:var(--muted)}
.c-ex{margin-top:8px;font-size:.9em;background:var(--paper);border:none;border-radius:12px;padding:6px 10px}
.c-rate{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;max-width:440px;margin:10px auto}
.c-rate .btn{margin:0;flex-direction:column;line-height:1.2;font-size:.88em;border-radius:18px}
.c-rate .btn.on{background:var(--pri);color:var(--on-pri);border-color:var(--pri)}
.c-rate .c-rlab{grid-column:1/-1;text-align:center;font-size:.8em;color:var(--muted)}
.c-nav{display:flex;justify-content:space-between;align-items:center;max-width:440px;margin:4px auto}
@media(max-width:640px){.c-card{height:230px}.c-face .c-jp{font-size:2em}}
@media(min-width:769px){.h-worlds{grid-template-columns:repeat(4,1fr)}}
.gs-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:12px 0;padding:4px}
.gs-cell{display:flex;flex-direction:column;align-items:center;gap:4px}
.gs-seal{width:72px;height:72px;border-radius:50%;background:var(--chip);display:flex;flex-direction:column;align-items:center;justify-content:center;opacity:.6;filter:grayscale(1)}
.gs-cell.ok .gs-seal{opacity:1;filter:none;background:var(--pri);color:var(--on-pri);transform:rotate(-6deg);box-shadow:0 4px 12px color-mix(in srgb,var(--pri) 35%,transparent)}
.gs-ic{font-size:1.6em;line-height:1}
.gs-nm{font-weight:800;font-size:.6em;line-height:1.1;text-align:center;max-width:62px}
.gs-cell small{font-size:.66em;color:var(--muted)}
.gs-cell.ok small{color:var(--pri);font-weight:800}
#playerChip .sv{font-size:1em;cursor:pointer;border:1px solid var(--line);background:var(--card);border-radius:50%;width:32px;height:32px;display:inline-flex;align-items:center;justify-content:center}
`;
    document.head.appendChild(st);
  })();

  const arr = a => (Array.isArray(a) ? a : []);
  const scenes = () => arr(window.SCENES).filter(s => s && s.id);
  const findScene = id => scenes().find(s => s.id === id) || null;
  const starsOf = r => r >= 0.9 ? 3 : r >= 0.7 ? 2 : r >= 0.4 ? 1 : 0;
  const lvBadge = lv => (window.CARDS ? CARDS.badge(lv) : '');
  const lvCls = lv => (lv || 'x').toLowerCase();
  const T = () => window.TownAPI || {};

  const UI = { lv: '', deck: (() => { try { return App.profile && App.profile().lv === 'zero' ? 'hira' : 'word'; } catch (e) { return 'word'; } })(), lvF: 'all', dF: 'all', ci: 0 };
  const sitStars = key => /^q:/.test(key) ? App.stars(key.slice(2)) : ((App.state.sit || {})[key] || 0);
  function setSit(key, stars) {
    if (!key) return;
    if (!App.state.sit) App.state.sit = {};
    const prev = App.state.sit[key] || 0;
    if ((stars | 0) > prev) { App.state.sit[key] = stars | 0; App.save(); if (!prev && App.noteClear) App.noteClear(); }
  }
  const menusOf = id => { const m = (window.MENUS || {})[id]; return Array.isArray(m) ? m : m ? [m] : []; };
  /* ---- 🎴 分級字卡 ---- */
  const DECKS = [['hira', 'あ', '平假名'], ['kata', 'ア', '片假名'], ['daku', '゛', '濁音・拗音'], ['mine', '😵', '不會（全部）'], ['sent', '🃏', '冒險句卡'], ['jlpt', '📗', 'N5–N1 單字'], ['word', '📚', '場景單字'], ['phrase', '💬', '會話句'], ['adj', '🎨', '形容詞'], ['idiom', '🧩', '片語'], ['proverb', '📜', '諺語']];
  const KANA_DECK = { hira: 1, kata: 1, daku: 1 };
  // 五十音字卡：正面假名，背面讀音、諧音、聯想、字源
  function kanaCards(k) {
    const K = typeof KANA !== 'undefined' ? KANA : [], D = typeof DAKU !== 'undefined' ? DAKU : [], Y = typeof YOON !== 'undefined' ? YOON : [];
    if (k === 'hira' || k === 'kata') return K.filter(x => x && x[0]).map(x => {
      const h = k === 'hira';
      return { id: 'kana:' + x[0], kind: 'kana', jp: h ? x[0] : x[1], kana: h ? x[1] : x[0], romaji: x[2], zh: '讀音 ' + x[2] + '・諧音「' + x[3] + '」', hint: (h ? x[5] : x[6]) || '', ex: (h ? x[7] : x[8]) ? '字源：' + (h ? x[7] : x[8]) : '', exzh: '', emoji: x[4] || '', lv: 'x', source: h ? '平假名' : '片假名' };
    });
    return D.concat(Y).filter(x => x && x[0]).map(x => ({ id: 'kana:' + x[0], kind: 'kana', jp: x[0], kana: x[1], romaji: x[2], zh: '讀音 ' + x[2] + (x[3] ? '・諧音「' + x[3] + '」' : ''), hint: '', ex: '', exzh: '', emoji: '', lv: 'x', source: x[0].length > 1 ? '拗音' : '濁音・半濁音' }));
  }
  // N5–N1 單字：知識庫詞庫（第一次用時載入）
  let jlptLoading = null, jlptError = false;
  function jlptCards() {
    const L = window.MIND && MIND.lex;
    if (!L || !['N5','N4','N3','N2','N1'].every(k => L[k])) {
      if (jlptError) return [];
      if (!jlptLoading) jlptLoading = Promise.all(['N5', 'N4', 'N3', 'N2', 'N1'].map(l => App.loadScript('data/mind/lex-' + l.toLowerCase() + '.js'))).then(() => { const b = document.querySelector('#pBody'); if (b && UI.deck === 'jlpt') cardsView(b); }).catch(() => {
        jlptLoading = null; jlptError = true;
        const b = document.querySelector('.route-cards #pBody');
        if (b && UI.deck === 'jlpt') cardsView(b);
      });
      return [];
    }
    const out = [];
    ['N5', 'N4', 'N3', 'N2', 'N1'].forEach(lv => (L[lv] || []).forEach(e => { const f = window.Learn && Learn.lexForm ? Learn.lexForm(e) : { jp: e[0], kana: e[1] || '' }; out.push({ id: window.Learn && Learn.rowId ? Learn.rowId(e) : 'word:' + f.jp, kind: 'word', jp: f.jp, kana: f.kana, romaji: '', zh: e[2], hint: window.Loan && Loan.label(f.jp, 1) ? Loan.label(f.jp, 1) : '', ex: '', exzh: '', emoji: '', lv, source: 'JLPT ' + lv }); }));
    return out;
  }
  // V3.39.1（UI/UX 審查 #9）：自訂清單（App.WLists）與自動清單「📝 有備註」也是牌組
  const allDecks = () => DECKS.concat(App.Notes && App.Notes.all().length ? [['notes', '📝', '有備註']] : [], App.WLists ? App.WLists.lists().map(L => ['ul:' + L.id, '📂', L.name]) : []);
  const noteCard = (n, kind) => ({ id: (kind || 'note') + ':' + n.jp + '|' + (n.kana || ''), kind: 'mine', jp: n.jp, kana: n.kana || '', romaji: '', zh: n.zh || '', hint: n.t || '', ex: '', exzh: '', emoji: '', lv: 'x' });
  function deckCards(k) {
    if (k === 'notes') return App.Notes ? App.Notes.all().map(n => noteCard(n)) : [];
    if (String(k).startsWith('ul:')) return App.WLists ? App.WLists.items(k.slice(3)).map(n => Object.assign(noteCard(n, 'ul'), { hint: App.Notes ? App.Notes.get(n) : '' })) : [];
    if (KANA_DECK[k]) return kanaCards(k);
    if (k === 'mine') return Tracker.list().map(t => ({ id: t.id, kind: 'mine', jp: t.jp, kana: t.kana || '', romaji: t.romaji || '', zh: t.zh || '', hint: t.hint || '', ex: '', exzh: '', emoji: t.emoji || '', lv: (window.CARDS && CARDS.levelOf ? CARDS.levelOf(t.jp, 'word') : 'x') || 'x', source: t.source || '不會清單' }));
    if (k === 'jlpt') return jlptCards();
    if (k === 'sent') return Object.values(((App.state.world || {}).cards) || {}).reverse().map(c => ({ id: 'phrase:' + c.jp, kind: 'sent', jp: c.jp, kana: c.kana || '', romaji: '', zh: c.zh || '', hint: '', ex: '', exzh: '', emoji: '', lv: 'x', source: '冒險句卡' }));
    if (window.CARDS && CARDS.decks[k]) return CARDS.decks[k].cards;
    const seen = new Set(), out = [];
    scenes().forEach(s => arr(k === 'word' ? s.vocab : s.phrases).forEach(w => {
      if (!w || !w.jp || seen.has(w.jp)) return; seen.add(w.jp);
      out.push({ id: k + ':' + w.jp, kind: k, jp: w.jp, kana: w.kana, romaji: w.romaji, zh: w.zh, hint: w.hint || '', ex: w.use ? '使用時機：' + w.use : '', exzh: '', emoji: w.emoji || '', lv: window.CARDS ? CARDS.levelOf(w.jp, k) : 'x', source: s.name });
    }));
    return out;
  }
  // 自評難度＝ Learn 最後一次評分（0 忘了/1 困難→😵3、2 普通→🤔2、3 簡單→😊1；沒評過＝0）
  // V3.44.0 使用者「不會清單跟字卡重複、不會／輕鬆篩不出來」：😵 不會＝在不會清單裡（同一份），其他依最後一次評分：簡單＝😊 輕鬆、其餘＝🤔 普通
  const diffOf = id => { if (window.Tracker && Tracker.has(id)) return 3; const e = window.Learn && Learn.get(id); return !e || e.g == null ? 0 : e.g === 3 ? 1 : 2; };
  // 今日翻卡數（首頁「翻 10 張字卡」用）：翻面或自評都算一張
  function countCard() {
    const t = App.today(), d = App.state.cardDay && App.state.cardDay.d === t ? App.state.cardDay : { d: t, n: 0 };
    d.n++; App.state.cardDay = d; App.save();
  }
  function cardsView(body) {
    const all = deckCards(UI.deck);
    const levelCards = UI.lvF === 'all' ? all : all.filter(c => c.lv === UI.lvF);
    const groups = [[], [], [], []];
    for (const card of levelCards) groups[diffOf(card.id)].push(card);
    const list = UI.dF === 'all' ? levelCards : groups[+UI.dF];
    if (UI.ci >= list.length) UI.ci = 0;
    const cnt = lv => all.filter(c => c.lv === lv).length;
    const c = list[UI.ci];
    const LVS = ['N5', 'N4', 'N3', 'N2', 'N1', 'x'];
    const decks = allDecks();
    const canLevel = !KANA_DECK[UI.deck] && !['mine','sent','notes'].includes(UI.deck) && !String(UI.deck).startsWith('ul:');
    const state = () => ({ deck: UI.deck, lv: UI.lvF, familiarity: UI.dF, index: UI.ci });
    const pickers = `<div class="card-pickers">
      <label>牌組<select id="deck-picker">${decks.map(([k, , name]) => `<option value="${esc(k)}"${UI.deck === k ? ' selected' : ''}>${esc(name)}</option>`).join('')}</select></label>
      ${!canLevel ? '' : `<label>程度<select id="level-picker"><option value="all">全部（${all.length}）</option>${LVS.filter(l => cnt(l) || l === UI.lvF).map(l => `<option value="${l}"${UI.lvF === l ? ' selected' : ''}>${l === 'x' ? '未分級' : l}（${cnt(l)}）</option>`).join('')}</select></label>`}
    </div>`;
    const empty = jlptError && UI.deck === 'jlpt'
      ? '詞庫載入失敗，請確認連線或離線準備。<button type="button" id="cRetry" class="btn block">重新載入</button>'
      : UI.deck === 'jlpt' && !all.length ? '載入詞庫中…'
      : UI.dF !== 'all' || UI.lvF !== 'all' ? '沒有符合的字卡。<button type="button" id="cReset" class="btn block">清除篩選</button>'
      : UI.deck === 'sent' ? '到冒險地圖的店裡說對一句，就能收集句卡。'
      : '還沒有字卡。查詞時按「＋ 不會清單」就能收進來。<button type="button" id="cFind" class="btn block">去查詞</button>';
    body.innerHTML = `${pickers}${String(UI.deck).startsWith('ul:') ? `<div class="wl-ctl"><button type="button" class="btn sm" id="wlRen">✏️ 改名</button><button type="button" class="btn sm ghost" id="wlDel">🗑 刪除這個清單</button><small class="muted">在任何單字卡按「📂 加入清單」就會加進來</small></div>` : ''}
      <div class="tabs c-df" role="group" aria-label="依熟悉度篩選">${[['all', '全部'], ['3', '😵 不會'], ['2', '🤔 普通'], ['1', '😊 輕鬆'], ['0', '未評']].map(([k, n]) => `<button data-df="${k}" class="${UI.dF === k ? 'on' : ''}" aria-pressed="${UI.dF === k}">${n} ${k === 'all' ? levelCards.length : groups[+k].length}</button>`).join('')}</div>
      ${list.length ? `<div class="c-go"><button type="button" class="btn primary" id="cRev">▶ 複習這 ${Math.min(20, list.length)} 張</button>${all.length >= 4 ? `<button type="button" class="btn" id="cQuiz">✏️ 考 ${Math.min(10, list.length)} 題</button>` : ''}</div>` : ''}
      ${c ? `<div class="c-card" id="cCard" role="button" tabindex="0" aria-label="${esc(c.jp)}，翻面並聽讀音" aria-pressed="false"><div class="c-in">
          <div class="c-face"><div class="c-top"><span>${UI.ci + 1} / ${list.length}</span>${c.kind === 'kana' ? '' : lvBadge(c.lv)}</div>
            ${c.emoji ? `<div style="font-size:2em">${esc(c.emoji)}</div>` : ''}
            <div class="c-jp jp"><span class="lv-u ${lvCls(c.lv)}">${esc(c.jp)}</span></div>
            <div class="muted" style="margin-top:12px;font-size:.85em">👆 點卡片翻面・🔊 自動發音</div></div>
          <div class="c-face c-back" aria-hidden="true"><div class="c-top"><span>${esc(c.source || '')}</span>${c.kind === 'kana' ? '' : lvBadge(c.lv)}</div>
            ${c.kana && c.kana !== c.jp ? `<div class="jp" style="font-size:1.4em">${esc(c.kana)}</div>` : ''}
            <div class="muted">${esc(c.romaji || '')}</div>
            <div style="font-size:1.3em;font-weight:900;margin:4px 0">${esc(c.zh)}</div>
            ${c.hint ? `<div style="font-size:.85em;color:var(--warn)">${esc(c.hint)}</div>` : ''}
            ${c.ex ? `<div class="c-ex"><span class="jp">${esc(c.ex)}</span>${c.exzh ? `<br><small class="muted">${esc(c.exzh)}</small>` : ''}</div>` : ''}
          </div></div></div>
        <div class="c-rate" role="group" aria-label="標這張的難度"><span class="c-rlab">標記</span>${[[3, '😵', '不會'], [2, '🤔', '普通'], [1, '😊', '輕鬆']].map(([v, e, n]) => `<button class="btn${diffOf(c.id) === v ? ' on' : ''}" data-rate="${v}"><span style="font-size:1.4em">${e}</span>${n}</button>`).join('')}</div>
        <div class="c-nav"><button class="btn sm" id="cPrev">◀ 上一張</button>
          <span><button class="btn sm ghost" id="cSay" aria-label="播放讀音">🔊</button></span>
          <button class="btn sm" id="cNext">下一張 ▶</button></div>
          ${canLevel && window.CARDS?.NOTE ? `<details class="c-filt"><summary>程度標示說明</summary><div class="lv-legend">${LVS.map(lvBadge).join('')}</div><p class="muted">${esc(CARDS.NOTE)}</p></details>` : ''}
`
        : `<div class="panel center muted" role="status">${empty}</div>`}`;
    const re = selector => {
      cardsView(body);
      App.replaceEntry('cards', state());
      if (selector) body.querySelector(selector)?.focus({ preventScroll: true });
    };
    const wid = String(UI.deck).startsWith('ul:') ? UI.deck.slice(3) : null;
    if (wid) {
      const L = App.WLists.lists().find(x => x.id === wid);
      body.querySelector('#wlRen').onclick = () => { App.modal(`<h2>清單改名</h2><input class="rd-in wl-rn" maxlength="30" value="${esc(L ? L.name : '')}" aria-label="清單名稱" style="width:100%">`, [{ label: '儲存', cls: 'primary', onClick: () => { const v = [...document.querySelectorAll('.wl-rn')].pop(); App.WLists.rename(wid, v && v.value); re(); } }, { label: '取消' }]); };
      body.querySelector('#wlDel').onclick = () => { App.modal(`<h2>刪除「${esc(L ? L.name : '')}」？</h2><p>只刪清單，單字本身、備註、不會清單都不受影響。</p>`, [{ label: '刪除', cls: 'primary', onClick: () => { App.WLists.remove(wid); UI.deck = 'mine'; UI.ci = 0; re(); } }, { label: '取消' }]); };
    }
    const change = deck => {
      UI.deck = deck;
      const lv = App.profile().lv;
      UI.lvF = deck === 'jlpt' && lv !== 'zero' ? lv.toUpperCase() : 'all';
      UI.dF = 'all'; UI.ci = 0; re('#deck-picker');
    };
    body.querySelector('#deck-picker').onchange = e => change(e.target.value);
    const lvPick = body.querySelector('#level-picker');
    if (lvPick) lvPick.onchange = () => { UI.lvF = lvPick.value; UI.ci = 0; re('#level-picker'); };
    const reset = body.querySelector('#cReset');
    if (reset) reset.onclick = () => { UI.lvF = 'all'; UI.dF = 'all'; UI.ci = 0; re('#cCard'); };
    const find = body.querySelector('#cFind');
    if (find) find.onclick = () => App.go('lookup', { focus: 1 });
    const retry = body.querySelector('#cRetry');
    if (retry) retry.onclick = () => { jlptError = false; re(); };
    const asItem = x => ({ id: x.id, jp: x.jp, kana: x.kana, romaji: x.romaji, zh: x.zh, hint: x.hint, emoji: x.emoji || '', lv: x.lv && x.lv !== 'x' ? x.lv : '', type: x.kind === 'kana' ? 'kana' : x.kind === 'phrase' || x.kind === 'sent' || x.kind === 'idiom' || x.kind === 'proverb' ? 'phrase' : 'vocab', source: x.source || '字卡' });
    const dn = { all: '', 3: '😵 不會', 2: '🤔 普通', 1: '😊 輕鬆', 0: '未評' }[UI.dF] || '';
    const rv = body.querySelector('#cRev');   // V3.44.0：篩出來的牌直接複習（翻卡自評，記進複習排程；答「忘了」留在不會）
    if (rv) rv.onclick = () => App.go('act', { steps: [{ type: 'flashcard', items: App.shuffle(list.slice()).slice(0, 20).map(asItem), title: '字卡複習' + (dn ? '・' + dn : '') }], title: '🎴 字卡複習', back: { route: 'cards', params: state(), label: '回字卡' } });
    body.querySelectorAll('[data-df]').forEach(b => b.onclick = () => { UI.dF = b.dataset.df; UI.ci = 0; re('[data-df].on'); });
    if (!c) return;
    const say = () => App.speak(c.kind === 'kana' ? c.jp : (c.kana || c.jp));
    body.querySelector('#cCard').onkeydown = e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click(); }
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        UI.ci = (UI.ci + (e.key === 'ArrowRight' ? 1 : -1) + list.length) % list.length;
        re('#cCard');
      }
    };
    body.querySelector('#cCard').onclick = e => {
      e.currentTarget.setAttribute('aria-pressed', e.currentTarget.getAttribute('aria-pressed') !== 'true');
      const cc = body.querySelector('#cCard'); const flipped = cc.classList.toggle('flip');
      cc.setAttribute('aria-label', flipped ? [c.kana, c.zh, '回到正面'].filter(Boolean).join('，') : c.jp + '，翻面並聽讀音');
      cc.querySelector('.c-face').setAttribute('aria-hidden', String(flipped));
      cc.querySelector('.c-back').setAttribute('aria-hidden', String(!flipped));
      if (!cc.classList.contains('flip')) return;
      say(); countCard();
    };
    body.querySelector('#cSay').onclick = say;
    // 作答題：從目前篩選的牌抽 10 張四選一；干擾選項從整副牌抽，篩出來只有 1～3 張也能考
    const qz = body.querySelector('#cQuiz');
    if (qz) qz.onclick = () => {
      const pick = App.shuffle(list.slice()).slice(0, 10).map(asItem);
      App.go('act', { steps: [{ type: 'choice', items: pick, params: { mode: KANA_DECK[UI.deck] ? 'kana' : 'mix', retry: false, pool: levelCards.length > 160 ? App.shuffle(levelCards.slice()).slice(0, 160) : levelCards.length >= 4 ? levelCards : all }, title: '字卡小考' + (dn ? '・' + dn : '') }], title: '🎴 字卡小考', back: { route: 'cards', params: state(), label: '回字卡' } });
    };
    if (!c) return;
    body.querySelector('#cPrev').onclick = () => { UI.ci = (UI.ci - 1 + list.length) % list.length; re('#cPrev'); };
    body.querySelector('#cNext').onclick = () => { UI.ci = (UI.ci + 1) % list.length; re('#cNext'); };
    body.querySelectorAll('[data-rate]').forEach(b => b.onclick = () => {
      const v = +b.dataset.rate;
      const cc = body.querySelector('#cCard');
      if (!cc || !cc.classList.contains('flip')) countCard();
      const wasIn = Tracker.has(c.id);
      // 自評直接記進統一進度：😵 不會＝忘了（進不會清單）、🤔 普通＝答對、😊 輕鬆＝很熟
      Learn.record(c.id, { 3: 0, 2: 2, 1: 3 }[v], { src: 'card', item: { jp: c.jp, kana: c.kana, romaji: c.romaji, zh: c.zh, hint: c.hint, emoji: c.emoji || '', source: c.source || '字卡', lv: c.lv && c.lv !== 'x' ? c.lv : '' } });
      const it = { id: c.id, jp: c.jp, kana: c.kana, romaji: c.romaji, zh: c.zh, hint: c.hint, emoji: c.emoji || '', source: c.source || '字卡' };
      if (v === 3 && !Tracker.has(c.id)) Tracker.add(it, true);   // 😵 不會＝不會清單（同一份）
      if (v !== 3 && Tracker.has(c.id)) Tracker.remove(c.id);
      let msg = `已標記「${b.textContent.trim()}」`;
      if (v !== 3 && wasIn) msg += '・移出不會';
      App.toast(msg);
      const stillIn = (UI.deck !== 'mine' || v === 3) && (UI.dF === 'all' || +UI.dF === v);
      if (stillIn) UI.ci = (UI.ci + 1) % Math.max(1, list.length);
      re();
    });
  }

  App.register('cards', { title: '字卡', icon: '🎴', nav: false, navParent: 'review', render(el, p) {
    const req = p || {};
    const profile = App.profile();
    const defaultDeck = () => profile.goals[0] === 'kana' || profile.lv === 'zero' ? 'hira' : profile.goals[0] === 'exam' ? 'jlpt' : 'word';
    const decks = allDecks();
    if (decks.some(d => d[0] === req.deck) || !decks.some(d => d[0] === UI.deck) || UI.owner !== profile.lv + ':' + profile.goals[0]) {
      UI.deck = decks.some(d => d[0] === req.deck) ? req.deck : defaultDeck();
      UI.lvF = /^(N[1-5]|x|all)$/.test(req.lv) ? req.lv : UI.deck === 'jlpt' && profile.lv !== 'zero' ? profile.lv.toUpperCase() : 'all';
      UI.dF = /^(all|[0-3])$/.test(req.familiarity) ? req.familiarity : 'all';
      UI.ci = Number.isInteger(req.index) && req.index >= 0 ? req.index : 0;
    }
    UI.owner = profile.lv + ':' + profile.goals[0];
    const dn = window.Learn ? Learn.dueCount() : 0; el.innerHTML = '<div class="sec-t" style="margin-top:4px">🎴 字卡</div><button type="button" class="my-due' + (dn ? ' hot' : '') + '" id="cdRv"><span class="i" aria-hidden="true">🔁</span><span><b>今日待複習 ' + dn + '</b><small>' + (dn ? '到期的字在這裡一起複習（字卡只是作答方式）' : '今天沒有到期的；下面牌組可自由翻看') + '</small></span><span aria-hidden="true">›</span></button><div id="pBody"></div>'; el.querySelector('#cdRv').onclick = () => App.go('review'); cardsView(el.querySelector('#pBody')); } });

  /* =========================================================
     路由：menu — 互動情境遊戲（params {id, m}）
     玩法：旅伴一個個拜託你用日文幫忙 → ①看日文菜單/看板選對 ②選或說出日文 ③聽懂對方回答
     ❤️ 3 顆（答錯或旅伴等太久會扣）、⏳ 耐心條、🔥 連擊加分、💯 分數；5 位旅伴＝1 關
     ========================================================= */
  const CNT = {
    tsu: { jp: ['', '一つ', '二つ', '三つ'], k: ['', 'ひとつ', 'ふたつ', 'みっつ'] },
    mai: { jp: ['', '一枚', '二枚', '三枚'], k: ['', 'いちまい', 'にまい', 'さんまい'] },
    hon: { jp: ['', '一本', '二本', '三本'], k: ['', 'いっぽん', 'にほん', 'さんぼん'] },
    zen: { jp: ['', '一膳', '二膳', '三膳'], k: ['', 'いちぜん', 'にぜん', 'さんぜん'] },
    soku: { jp: ['', '一足', '二足', '三足'], k: ['', 'いっそく', 'にそく', 'さんぞく'] },
    nin: { jp: ['', '一人前', '二人前', '三人前'], k: ['', 'いちにんまえ', 'ににんまえ', 'さんにんまえ'] },
    kai: { jp: ['', '一回', '二回', '三回'], k: ['', 'いっかい', 'にかい', 'さんかい'] }
  };
  function yomi(n) {
    const D = ['', 'いち', 'に', 'さん', 'よん', 'ご', 'ろく', 'なな', 'はち', 'きゅう'];
    let s = '';
    const man = Math.floor(n / 10000), sen = Math.floor(n / 1000) % 10, hy = Math.floor(n / 100) % 10, ju = Math.floor(n / 10) % 10, ic = n % 10;
    if (man) s += D[man] + 'まん';
    if (sen) s += sen === 1 ? 'せん' : sen === 3 ? 'さんぜん' : sen === 8 ? 'はっせん' : D[sen] + 'せん';
    if (hy) s += hy === 1 ? 'ひゃく' : hy === 3 ? 'さんびゃく' : hy === 6 ? 'ろっぴゃく' : hy === 8 ? 'はっぴゃく' : D[hy] + 'ひゃく';
    if (ju) s += ju === 1 ? 'じゅう' : D[ju] + 'じゅう';
    if (ic) s += ic === 4 ? 'よ' : D[ic];
    return (s || 'ぜろ') + 'えん';
  }
  const yen = n => '¥' + n.toLocaleString('en-US');
  const cOf = (m, it) => { const c = it.c || m.c; return CNT[c] ? c : 'tsu'; };
  const hasQty = m => m.type === 'order' || m.type === 'ticket' || m.type === 'request';
  const ASK_TAILS = [
    { jp: 'はどこですか', kana: 'はどこですか', fb: '「どこですか」是問在哪裡' },
    { jp: 'は何ですか', kana: 'はなんですか', fb: '「何ですか」是問「這是什麼」' },
    { jp: 'をください', kana: 'をください', fb: '「ください」是「請給我」，這裡是要詢問' },
    { jp: 'はいくらですか', kana: 'はいくらですか', fb: '「いくらですか」是問價錢' }
  ];
  const PREF_WRONG = [
    { jp: 'をください', kana: 'をください', fb: '說明做法／需求要用「〜でお願いします」' },
    { jp: 'はどこですか', kana: 'はどこですか', fb: '這是問在哪裡' },
    { jp: 'はいくらですか', kana: 'はいくらですか', fb: '這是問價錢' }
  ];

  // 產生正確句與干擾句
  // 說出口的品名：去掉括號註記（例：生ビール（中）→ 生ビール），或用資料裡的 sp／spk
  const spJ = it => it.sp || String(it.jp).replace(/（[^）]*）/g, '');
  const spK = it => it.spk || String(it.kana).replace(/（[^）]*）/g, '').replace(/\s.*$/, '');
  // 依程度換句型：N3 請求（〜お願いできますか）、N2 敬語（〜いただけますか／恐れ入りますが）、N1 委婉（差し支えなければ〜でしょうか）
  // rude：干擾選項用的失禮說法（命令口氣／朋友口語）
  const REG_LV = { N3: 1, N2: 2, N1: 3 };
  function reg(r, type, lv, rude) {
    let jp = r.jp, kana = r.kana;
    const end = (a, b, ak, bk) => { if (!jp.endsWith(a)) return false; jp = jp.slice(0, -a.length) + b; if (kana.endsWith(ak)) kana = kana.slice(0, -ak.length) + bk; return true; };
    const pre = (j, k) => {
      if (jp.startsWith('すみません、')) { jp = jp.slice(6); kana = kana.replace(/^すみません、/, ''); }
      jp = j + jp; kana = k + kana;
    };
    if (rude) {
      end('ください', 'くれ', 'ください', 'くれ') || end('お願いします', '頼む', 'おねがいします', 'たのむ') || end('ですか', '？', 'ですか', '？');
      return { jp, kana };
    }
    const L = REG_LV[lv] || 0;
    if (!L) return r;
    if (type === 'ask') {
      if (L >= 2) { end('ですか', 'でしょうか', 'ですか', 'でしょうか'); pre(L === 3 ? 'お忙しいところ恐れ入りますが、' : '恐れ入りますが、', L === 3 ? 'おいそがしいところおそれいりますが、' : 'おそれいりますが、'); }
      else { end('ですか', 'か教えてもらえますか', 'ですか', 'かおしえてもらえますか'); if (!jp.startsWith('すみません、')) pre('すみません、', 'すみません、'); }
      return { jp, kana };
    }
    const E = [null, ['お願いできますか', 'おねがいできますか'], ['いただけますか', 'いただけますか'], ['いただけますでしょうか', 'いただけますでしょうか']][L];
    if (!end('ください', E[0], 'ください', E[1])) end('お願いします', L === 1 ? 'お願いできますか' : 'お願いできますでしょうか', 'おねがいします', L === 1 ? 'おねがいできますか' : 'おねがいできますでしょうか');
    if (L === 3) { if (type === 'pref' || type === 'request') pre('差し支えなければ、', 'さしつかえなければ、'); else pre('恐れ入りますが、', 'おそれいりますが、'); }
    else if (L === 2 && type === 'request') pre('恐れ入りますが、', 'おそれいりますが、');
    return { jp, kana };
  }
  const RUDE_FB = { ask: '「〜どこ？」是朋友間的口語，對店員、陌生人不夠禮貌', def: '「くれ／頼む」是命令口氣，對店員很失禮' };
  function build(m, t, o) {
    o = o || {};
    const r0 = build0(m, t, o);
    return reg(r0, m.type, o.lv, o.rude);
  }
  function build0(m, t, o) {
    const x = Object.assign({}, t[0], o.item ? { it: o.item } : {}, o.qty ? { n: o.qty } : {});
    const tt = [x].concat(t.slice(1));
    const q = (y, f) => CNT[cOf(m, y.it)][f][y.n];
    if (m.type === 'ticket') return { jp: `${x.it.jp}${o.kara ? 'から' : 'まで'}、大人${q(x, 'jp')}ください`, kana: `${x.it.kana}${o.kara ? 'から' : 'まで'}、おとな${q(x, 'k')}ください` };
    if (m.type === 'ask') { const tl = o.tail || m.tail || ASK_TAILS[0]; return { jp: `すみません、${x.it.jp}${tl.jp}`, kana: `すみません、${x.it.kana}${tl.kana}` }; }
    if (m.type === 'pref') { const tl = o.tail || m.tpl || { jp: 'でお願いします', kana: 'でおねがいします' }; return { jp: `${x.it.jp}${tl.jp}`, kana: `${x.it.kana}${tl.kana}` }; }
    const pre = m.pre || '', end = o.give ? 'あげます' : m.type === 'request' ? 'お願いします' : 'ください', endK = o.give ? 'あげます' : m.type === 'request' ? 'おねがいします' : 'ください';
    const pr = y => (y.it.np ? '' : pre);
    const sm = m.type === 'request' ? 'すみません、' : '';   // 主動拜託店員時先說「すみません」   // np：不加「もう」（例：充電器是借，不是「再一個」）
    return { jp: sm + tt.map(y => `${spJ(y.it)}を${pr(y)}${q(y, 'jp')}`).join('と、') + end, kana: sm + tt.map(y => `${spK(y.it)}を${pr(y)}${q(y, 'k')}`).join('と、') + endK };
  }
  function sayChoices(m, t, lv) {
    const out = [Object.assign(build(m, t, { lv }), { correct: true })];
    const other = App.shuffle(m.items.filter(i => !t.some(x => x.it === i)))[0];
    const add = (o, fb) => { const s = build(m, t, Object.assign({ lv }, o)); if (!out.some(z => z.jp === s.jp)) out.push(Object.assign(s, { fb })); };
    if (m.type === 'ask') {
      // 有自訂句尾（問月台、問時間）時，「〜はどこですか」也說得通，不能當錯誤選項
      const pool = m.tail ? App.sample(ASK_TAILS.filter(a => a.jp !== 'はどこですか'), 2) : ASK_TAILS.filter(a => a.jp !== ASK_TAILS[0].jp);
      pool.forEach(a => add({ tail: a }, a.fb));
      if (m.tail && other) add({ item: other }, `問錯地方了：${other.jp} 是「${other.zh}」`);
    } else if (m.type === 'pref') {
      (m.wrong || PREF_WRONG).forEach(w => add({ tail: w }, w.fb));
      if (other) add({ item: other }, `說錯了：${other.jp} 是「${other.zh}」`);
    } else {
      const n0 = t[0].n;
      add({ qty: n0 === 1 ? 2 : n0 - 1 }, `數量不對，要的是 ${CNT[cOf(m, t[0].it)].jp[n0]}`);
      if (m.type === 'ticket') add({ kara: true }, '「から」是「從…出發」，到某地要用「まで」');
      else add({ give: true }, '「あげます」是「我給你」，要東西要說「ください／お願いします」');
      if (other) add({ item: other }, `品項錯了：${other.jp} 是「${other.zh}」`);
    }
    if (REG_LV[lv] >= 2) {   // N2／N1：加一個失禮說法當干擾，練「場合」
      add({ rude: true }, m.type === 'ask' ? RUDE_FB.ask : RUDE_FB.def);
      const r = out.pop(); out.splice(1, 0, r);
    }
    return App.shuffle(out.slice(0, 4));
  }

  const FRIENDS = [['🧑', '阿哲'], ['👩', '小美'], ['👴', '阿公'], ['👧', '妹妹'], ['🧔', '大雄'], ['👩‍🦰', '小琪'], ['👵', '阿嬤'], ['🧑‍🦱', '阿凱']];
  const GOPT = { relax: false, zh: false };
  const hasKanji = s => /[一-鿿]/.test(s || '');
  const QRT = t => t === 'order' || t === 'ticket' || t === 'request';
  const GUIDE = {
    qr: ['👀 看旅伴的點單：上面是<b>菜單上的日文品名 ×數量</b>', '👆 在菜單找到品項，用 <b>＋／−</b> 調數量，確認底部購物車後按「注文する」', '🗣️ 再選（或說）出正確的日文，最後聽懂店員的回答'],
    qa: ['👂 先聽店員問什麼（點 🔊 可以重聽）', '👀 看旅伴想怎麼做', '🗣️ 選出正確的日文回答，再聽店員怎麼回'],
    kenbaiki: ['💴 先投錢：按 ¥1000／¥500／¥100', '🎫 錢夠的按鈕會亮，照旅伴的點單按下去買餐券', '💰 買完按「おつり」找零，答出找回多少錢'],
    okonomi: ['👀 看旅伴要的「麵硬度・湯濃度・雞油量」', '👆 三排各選一個，按「決定」', '🗣️ 用日文一口氣說出來，再聽師傅確認'],
    pick: ['👀 看旅伴想做什麼', '👆 在看板上點對的項目，按「就是這個」', '🗣️ 選出正確的日文，再聽對方回答']
  };
  const gKind = m => QRT(m.type) ? 'qr' : GUIDE[m.type] ? m.type : 'pick';

  function renderMenu(el, params) {
    params = params || {};
    if (window.Accent === undefined || window.MENU_CULTURE === undefined) {   // 店員口音（js/accent.js）、流程與習俗（data/menus-culture.js）：第一次進來才載入
      el.innerHTML = '<p class="center muted" style="margin:48px 0">載入中…</p>';
      const waiting = el.firstElementChild;
      const ld = src => App.loadScript(src).catch(() => { });
      Promise.all([window.Accent === undefined ? ld('js/accent.js') : 0, window.MENU_CULTURE === undefined ? ld('data/menus-culture.js') : 0]).then(() => {
        if (window.Accent === undefined) window.Accent = null;
        if (window.MENU_CULTURE === undefined) window.MENU_CULTURE = {};
        if (waiting.isConnected) renderMenu(el, params);
      });
      return;
    }
    { const host = el; host.innerHTML = ''; el = document.createElement('div'); host.appendChild(el); }   // 換頁時舊計時器能偵測到自己已脫離畫面
    const id = params.id, mi = +params.m || 0, ms = menusOf(id), m = ms[mi], sc = findScene(id);
    if (!m || !sc) { el.innerHTML = `<div class="panel center"><h2>🧭 找不到這個情境</h2><button class="btn primary" id="mB">回上一頁</button></div>`; el.querySelector('#mB').onclick = () => App.back(); return; }
    const LV = params.lv || (() => { try { const p = String(App.profile().lv || '').toUpperCase(); return /^N[1-5]$/.test(p) ? p : ''; } catch (e) { return ''; } })();   // 沒帶 lv＝用學習者目前程度
    // 依程度調整：耐心秒數、中文看板、讀音提示、小意外次數
    const DIFF = { N5: { pat: 60, zh: true, aid: true, inc: 1 }, N4: { pat: 50, zh: false, aid: true, inc: 1 }, N3: { pat: 40, zh: false, aid: false, inc: 2 }, N2: { pat: 32, zh: false, aid: false, inc: 2 }, N1: { pat: 26, zh: false, aid: false, inc: 3 } }[LV] || { pat: 45, zh: GOPT.zh, aid: App.profile().assist !== 'none', inc: 1 };
    GOPT.zh = false;   // 全日文：看板中文、讀音收進 💡
    GOPT.relax = !(App.state.sim && App.state.sim.timer);   // 預設不倒數；「⏳ 限時挑戰」打開才計時
    const back = { label: '回上一頁' };   // 返回＝上一頁（頂列 ←）
    const key = id + ':m' + mi + (params.lv ? '@' + params.lv : ''), G_ = window.Game || { sfx() { }, floatText() { }, burst() { }, vibrate() { } };
    const N = m.type === 'qa' && m.seq ? Math.min(8, m.qs.length) : 5, PAT = DIFF.pat;
    // 最後加兩輪：到店流程（排順序）、當地習俗（這時候該怎麼做）
    const CULT = (window.MENU_CULTURE || {})[id] || null, XR = CULT ? 2 : 0, CR = CULT ? ['steps', 'custom'].slice(0, XR) : [];   // 旅伴人數；依序對答的情境＝每個流程一位
    // 真實小意外：每局必出一次（店員講太快要請他重說／品項賣完）
    const INCS = App.sample([...Array(N).keys()], Math.min(N, DIFF.inc)).map(r => ({ r, type: m.type === 'order' && Math.random() < 0.5 ? 'soldout' : 'fast', done: false }));
    const CONF = [{ jp: 'え？', kana: 'え？', zh: '咦？' }, { jp: 'すみません、もう一度お願いできますか。', kana: 'すみません、もういちどおねがいできますか', zh: '不好意思，可以再說一次嗎？' }, { jp: '…はい？', kana: 'はい？', zh: '……什麼？' }];
    const isInc = t => INCS.find(x => !x.done && x.r === S.r && x.type === t) || null;
    const S = { r: 0, hearts: 3, score: 0, combo: 0, best: 0, ok: 0, tot: 0, wrong: [], pat: PAT, timer: null, busy: false };
    const friends = App.sample(FRIENDS, Math.min(FRIENDS.length, N + XR));
    while (friends.length < N + XR) friends.push(FRIENDS[friends.length % FRIENDS.length]);
    const AC = window.Accent || null, voiced = l => AC && l ? AC.line(l) : l, clerkSay = (l, r) => { if (!l) return; if (AC) AC.say(l, null, r); else App.speak(l.kana || l.jp, r); };
    el.innerHTML = `<div class="g-hud">
        <button class="btn sm" id="gX">✕</button>
        <div class="g-ttl"><b>${esc(m.icon || '')} ${esc(m.name)}</b><small>${esc(sc.name)}・${esc(m.board)}</small></div>
        <button class="btn sm" id="gHelp" title="怎麼玩">❓</button>
        <div class="g-st"><span id="gH"></span><span id="gS">💯 0</span></div></div>
      <div class="g-queue" id="gQ"></div>
      <div class="g-pat"${GOPT.relax ? ' hidden' : ''}><span>⏳</span><div class="g-patb"><div id="gP"></div></div><span id="gC"></span></div>
      <div class="g-opt"><label class="t-aidsw"><input type="checkbox" id="gTimer"${GOPT.relax ? '' : ' checked'}> ⏳ 限時挑戰</label><button type="button" class="btn sm" id="gAid" aria-pressed="false">💡 看中文與讀音</button>${AC ? `<button type="button" class="btn sm" id="gWho">${esc(AC.label())}</button>` : ''}</div>
      <div class="panel m-noz t-noaid" id="mPane" style="margin-top:6px"></div>`;
    const $ = s => el.querySelector(s), pane = $('#mPane');
    $('#gX').onclick = () => App.modal('<h2>要離開嗎？</h2><p>這一關的進度不會保存。</p>', [{ label: '繼續玩', cls: 'primary' }, { label: '離開', onClick: () => App.back() }]);
    $('#gTimer').onchange = e => { GOPT.relax = !e.target.checked; if (!App.state.sim) App.state.sim = {}; App.state.sim.timer = e.target.checked; App.save(); el.querySelector('.g-pat').hidden = GOPT.relax; S.pat = PAT; hud(); };
    $('#gAid').onclick = () => { const on = pane.classList.toggle('m-noz'); pane.classList.toggle('t-noaid', on); $('#gAid').setAttribute('aria-pressed', String(!on)); $('#gAid').classList.toggle('on', !on); };
    const gw = $('#gWho'); if (gw) gw.onclick = () => { App.modal('<h2>🗣️ 店員設定</h2>' + AC.pickerHTML(), [{ label: '完成', cls: 'primary', onClick: () => { gw.textContent = AC.label(); } }]); const md = document.querySelector('.modal'); if (md) AC.bindPicker(md); };
    $('#gHelp').onclick = () => guide(true);
    function guide(force) {
      if (!App.state.guide) App.state.guide = {};
      if (!force && App.state.guide[key]) return;
      App.state.guide[key] = 1; App.save();
      App.modal(`<h2 style="margin:.2em 0">❓ 怎麼玩：${esc(m.name)}</h2><ol class="g-steps">${GUIDE[gKind(m)].map(s => `<li>${s}</li>`).join('')}</ol>${m.note ? `<p class="g-note">💡 ${esc(m.note)}</p>` : ''}`, [{ label: '開始！', cls: 'primary' }]);
    }
    function hud() {
      $('#gH').innerHTML = '❤️'.repeat(S.hearts) + '🖤'.repeat(3 - S.hearts);
      $('#gS').textContent = '💯 ' + S.score;
      $('#gC').innerHTML = S.combo >= 2 ? `<span class="g-combo">🔥${S.combo}</span>` : '';
      const p = Math.max(0, S.pat / PAT * 100), pb = $('#gP');
      pb.style.width = (GOPT.relax ? 100 : p) + '%'; pb.className = GOPT.relax ? 'relax' : p < 25 ? 'low' : p < 55 ? 'mid' : '';
      $('#gQ').innerHTML = friends.map((f, i) => `<div class="g-f${i === S.r ? ' cur' : i < S.r ? ' done' : ''}"><span>${f[0]}</span><small>${i < S.r ? '✓' : f[1]}</small></div>`).join('');
    }
    const stopT = () => { clearInterval(S.timer); S.timer = null; };
    const startT = () => {
      stopT();
      S.timer = setInterval(() => {
        if (!el.isConnected) return stopT();
        if (GOPT.relax || S.busy || document.querySelector('.modal-bg')) return;
        S.pat -= 0.2; hud();
        if (S.pat <= 0) { stopT(); timeout(); }
      }, 200);
    };
    const addRight = it => { if (!it || !window.Learn || S.wrong.some(w => w.id === it.id)) return; const e = Learn.get(it.id); if (!e || (e.due || 0) <= Date.now()) Learn.record(it.id, 2, { src: 'menu', item: it }); };
    const addWrong = it => { ((w) => Learn.record(w.id, 0, { src: 'menu', item: w }))(it); if (!S.wrong.some(w => w.id === it.id)) S.wrong.push(it); };
    const gain = (anchor, base) => {
      S.combo++; S.best = Math.max(S.best, S.combo); S.ok++; S.tot++;
      const pts = Math.round(base * (1 + Math.min(S.combo - 1, 5) * 0.2));
      S.score += pts; hud();
      if (anchor) { G_.floatText(anchor, `+${pts}${S.combo >= 3 ? ' 🔥' : ''}`); G_.burst(anchor, 10); }
      if (S.combo >= 3 && S.combo % 3 === 0) { App.toast(`🔥 ${S.combo} 連擊！`, 'ok'); G_.sfx('combo'); }
    };
    const soso = () => { S.tot++; S.combo = 0; hud(); };
    const miss = anchor => {
      S.combo = 0; S.tot++; S.hearts--; hud();
      const h = $('#gH'); h.classList.remove('g-hit'); void h.offsetWidth; h.classList.add('g-hit');
      if (anchor) G_.floatText(anchor, '💔', true);
      G_.sfx('hurt');
      if (S.hearts <= 0) { stopT(); setTimeout(() => finish(false), 600); return true; }
      return false;
    };
    const npc = (host, line, blur) => {
      line = voiced(line);
      const b = document.createElement('div'); b.className = 'bubble npc';
      b.innerHTML = `<div class="who">${esc(m.npc.emoji)} ${esc(m.npc.who)}</div><div class="j jp" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><span>${esc(line.jp)}</span><button class="speak">🔊</button></div>${line.kana && line.kana !== line.jp ? `<div class="t-aid jp">${esc(line.kana)}</div>` : ''}${line.zh && !blur ? `<div class="t-aid">🀄 ${esc(line.zh)}</div>` : ''}${line.note ? `<div class="t-aid">🗣️ ${esc(line.note)}</div>` : ''}${App.trackBtn && !blur ? `<div class="t-aid">${App.trackBtn(App.wordItem({ jp: line.jp, kana: line.kana, zh: line.zh || '' }, sc.name, 'phrase'), true)}</div>` : ''}`;
      b.querySelector('.speak').onclick = () => clerkSay(line);
      if (blur) b.querySelectorAll('.j span,.t-aid').forEach(x => x.style.filter = 'blur(7px)');
      host.appendChild(b); clerkSay(line); return b;
    };
    const meSay = (jp) => { const me = document.createElement('div'); me.className = 'bubble me'; me.innerHTML = `<div class="who">🧳 我</div><div class="j jp">${esc(jp)}</div>`; pane.querySelector('#mChat').appendChild(me); };
    const react = (txt, ok) => { const a = pane.querySelector('.g-ask'); if (!a) return; let r = a.querySelector('.g-react'); if (!r) { r = document.createElement('div'); r.className = 'g-react'; a.querySelector('.g-say').appendChild(r); } r.style.color = ok ? 'var(--acc-d)' : 'var(--pri)'; r.textContent = `💬 ${friends[S.r][1]}：「${txt}」`; };
    const YAY = ['讚啦！', '謝啦！', '好耶～', '你好強！'];
    const friendBox = inner => `<div class="g-ask${S.r === 0 ? ' g-first' : ''}"><div class="g-av">${friends[S.r][0]}</div><div class="g-say"><small>${esc(friends[S.r][1])}：</small>${inner}</div>${S.r === 0 ? '<span class="g-arrow">⬅ 先看這裡</span>' : ''}</div>`;
    const nextBtn = fb => { fb.innerHTML += `<button class="btn primary" id="mNx">${S.r + 1 >= N + XR ? '看結果 🏁' : '下一位旅伴 ➜'}</button>`; fb.querySelector('#mNx').onclick = next; };
    function timeout() {
      App.toast(`😩 ${friends[S.r][1]}：「好餓喔…我先走了」`);
      if (miss($('#gQ .g-f.cur'))) return;
      setTimeout(next, 900);
    }
    function next() { S.r++; round(); }

    function round() {
      if (S.r >= N + XR) return finish(true);
      if (S.r >= N) { S.busy = true; hud(); return CR[S.r - N] === 'steps' ? stepsRound() : customRound(); }
      S.pat = PAT; S.busy = false; hud();
      if (m.type === 'qa') qaRound();
      else if (m.type === 'kenbaiki') kenRound();
      else if (m.type === 'okonomi') okoRound();
      else if (QRT(m.type)) qrRound();
      else pickRound();
      startT();
    }

    /* ---- QR 平板點餐（order／ticket／request）：＋／− 數量、購物車、注文する ---- */
    function qrRound() {
      const nItems = m.type === 'order' ? Math.min(m.items.length, (S.r >= 2 ? 2 : 1) + (m.tabs && S.r >= 3 ? 1 : 0)) : 1;
      const maxN = m.type === 'request' ? 2 : 3;
      const task = App.sample(m.items, nItems).map(it => ({ it, n: Math.max(it.min || 1, 1 + (Math.random() * maxN | 0)) }));
      const single = m.type !== 'order';
      const qty = {};
      let tab = m.tabs ? m.tabs[0] : null, tries = 0;
      pane.innerHTML = friendBox(`「${esc(m.verb || '幫我點')}」<ul class="m-list">${task.map(t => `<li><b class="jp">${esc(t.it.jp)}</b> ×${t.n}<span class="z">（${esc(t.it.zh)}）</span></li>`).join('')}</ul>`)
        + `<div class="chat" id="mChat"></div><div class="m-menu" id="mMenu"></div><div class="m-cart" id="mCart"></div><div class="feedback" id="mFb"></div>`;
      if (S.r === 0 && m.greet) npc(pane.querySelector('#mChat'), m.greet);
      const menu = pane.querySelector('#mMenu'), cart = pane.querySelector('#mCart'), fb = pane.querySelector('#mFb');
      const sel = () => Object.keys(qty).filter(k => qty[k]).map(k => ({ it: m.items[k], n: qty[k] }));
      function drawMenu() {
        const list = m.items.map((it, i) => ({ it, i })).filter(x => !tab || x.it.cat === tab);
        menu.innerHTML = `<div class="m-head">${esc(m.board)}</div>
          ${m.tabs ? `<div class="m-tabs">${m.tabs.map(t => `<button data-t="${esc(t)}" class="${t === tab ? 'on' : ''}">${esc(t)}${m.items.some((it, i) => it.cat === t && qty[i]) ? ' •' : ''}</button>`).join('')}</div>` : ''}
          <div class="m-rows">${list.map(({ it, i }) => `<div class="m-row${qty[i] ? ' sel' : ''}">
            <div class="m-nm">${m.type === 'request' && it.emoji ? `<span class="m-e">${esc(it.emoji)}</span>` : ''}<b class="jp">${esc(it.jp)}</b>${hasKanji(it.jp) ? `<small class="jp t-aid">${esc(it.kana)}</small>` : ''}<small class="z">${esc(it.zh)}</small></div>
            ${it.price ? `<div class="m-pr">${it.tx ? `${yen(it.tx)}<small>（税込${yen(it.price)}）</small>` : yen(it.price)}${(it.min || 1) > 1 ? '<small>二本から</small>' : m.items.some(x => x.min > 1) ? '<small>一本OK</small>' : ''}</div>` : ''}
            <div class="m-q"><button data-d="-1" data-i="${i}" aria-label="減少">−</button><span>${qty[i] || 0}</span><button data-d="1" data-i="${i}" aria-label="增加">＋</button></div></div>`).join('')}</div>`;
        menu.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tab = b.dataset.t; drawMenu(); });
        menu.querySelectorAll('[data-d]').forEach(b => b.onclick = () => {
          const i = +b.dataset.i, d = +b.dataset.d;
          if (single && d > 0) Object.keys(qty).forEach(k => { if (+k !== i) qty[k] = 0; });
          qty[i] = Math.max(0, Math.min(5, (qty[i] || 0) + d));
          if (d > 0) App.speak(m.items[i].kana || m.items[i].jp);
          drawMenu(); drawCart();
        });
      }
      function drawCart() {
        const s = sel(), sub = s.reduce((a, x) => a + (x.it.price || 0) * x.n, 0);
        cart.innerHTML = s.length
          ? `<div class="m-cl">${s.map(x => `<span class="chip jp">${esc(x.it.jp)} ×${x.n}</span>`).join('')}</div><div class="m-cb">${sub ? `<span>小計 <b>${yen(sub)}</b></span>` : '<span></span>'}<button class="btn primary" id="mOk">${m.type === 'order' ? '注文する' : m.type === 'ticket' ? '購入する' : '決定'}</button></div>`
          : '<div class="muted center" style="font-size:.85em">🛒 用 ＋／− 選品項和數量</div>';
        const ok = cart.querySelector('#mOk'); if (ok) ok.onclick = () => submit(ok);
      }
      function submit(btn) {
        const s = sel();
        const under = s.find(x => x.n < (x.it.min || 1));
        if (under) {   // 店家規定：各種二本から
          npc(pane.querySelector('#mChat'), { jp: `すみません、${under.it.jp}は二本からになります。`, kana: `すみません、${under.it.kana}はにほんからになります`, zh: `不好意思，${under.it.zh}要兩串起點。` });
          react('啊，這家每種要點兩串起跳'); fb.innerHTML = ''; return;
        }
        const same = s.length === task.length && task.every(t => s.some(x => x.it === t.it));
        if (same && task.every(t => s.some(x => x.it === t.it && x.n === t.n))) {
          G_.sfx('ok');
          if (!tries) { gain(btn, 100); task.forEach(t => addRight(App.wordItem(t.it, sc.name, 'word'))); } else soso();
          react(App.sample(YAY, 1)[0], true);
          menu.remove(); cart.remove(); fb.innerHTML = '';
          return say(task);
        }
        if (same) { react('欸，數量不對啦～'); fb.innerHTML = ''; G_.sfx('ng'); return; }
        tries++;
        task.forEach(t => addWrong(App.wordItem(t.it, sc.name, 'word')));
        if (tries === 1 && miss(btn)) return;   // 每一步只在第一次錯時扣心
        react(tries >= 2 ? `欸我要的是 ${task.map(t => t.it.jp + (m.tabs ? `（在「${t.it.cat}」）` : '')).join('、')} 啦` : '欸，不是這個啦…');
        fb.innerHTML = '';
      }
      drawMenu(); drawCart();
    }

    /* ---- 看板單選（ask／pref） ---- */
    function pickRound() {
      const task = App.sample(m.items, 1).map(it => ({ it, n: 1 }));
      const verb = m.verb || { ask: '幫我問', pref: '幫我說要' }[m.type] || '幫我';
      let pick = null, tries = 0;
      pane.innerHTML = friendBox(`「${esc(verb)} <b>${esc(task[0].it.zh)}</b>！」`)
        + `<div class="chat" id="mChat"></div><div class="m-board"><h3>${esc(m.board)}</h3><div class="m-items">${m.items.map((it, i) => `<button class="m-it" data-i="${i}">
          <div class="e">${esc(it.emoji || '')}</div><div class="j jp">${esc(it.jp)}</div>${it.kana !== it.jp ? `<div class="k jp">${esc(it.kana)}</div>` : ''}<div class="z">${esc(it.zh)}</div></button>`).join('')}</div></div>
        <div class="feedback" id="mFb"></div><button class="btn primary block" id="mOk">✅ 就是這個！</button>`;
      npc(pane.querySelector('#mChat'), m.greet);
      pane.querySelectorAll('.m-it').forEach(b => b.onclick = () => {
        pick = +b.dataset.i; pane.querySelectorAll('.m-it').forEach(x => x.classList.toggle('sel', x === b));
        App.speak(m.items[pick].kana || m.items[pick].jp);
      });
      pane.querySelector('#mOk').onclick = () => {
        const btn = pane.querySelector('#mOk'), fb = pane.querySelector('#mFb');
        if (pick == null) return App.toast('先點看板上的項目喔！');
        if (m.items[pick] !== task[0].it) {
          tries++; addWrong(App.wordItem(task[0].it, sc.name, 'word'));
          if (tries === 1 && miss(btn)) return;
          react(tries >= 2 ? `欸我要的是「${task[0].it.jp}」啦` : '欸，不是這個啦…'); fb.innerHTML = '';
          return;
        }
        G_.sfx('ok'); if (!tries) { gain(btn, 100); addRight(App.wordItem(task[0].it, sc.name, 'word')); } else soso(); react(App.sample(YAY, 1)[0], true);
        pane.querySelectorAll('.m-board,#mOk').forEach(x => x.remove()); fb.innerHTML = '';
        say(task);
      };
    }

    /* ---- 共用：選出（或說出）正確的日文 ---- */
    function sayStep(cs, trackIt, after, repeatLine) {
      const fb = pane.querySelector('#mFb'); fb.innerHTML = '';
      const box = document.createElement('div');
      box.innerHTML = `<div class="sec-t" style="margin-top:6px">用日文跟${esc(m.npc.who)}說：</div>${repeatLine ? '<button class="btn sm primary g-rep">🙏 もう一度お願いします（請再說一次）</button>' : ''}<div class="t-micbox"></div><div class="choices t-opts"></div>`;
      pane.insertBefore(box, fb);
      const rep = box.querySelector('.g-rep');
      if (rep) rep.onclick = () => {
        rep.remove(); meSay('もう一度お願いします'); App.speak('もういちどおねがいします'); S.score += 30; hud();
        setTimeout(() => { if (!el.isConnected) return; const b = npc(pane.querySelector('#mChat'), repeatLine); b.querySelector('.speak').onclick = () => App.speak(repeatLine.kana || repeatLine.jp, 0.7); App.speak(repeatLine.kana || repeatLine.jp, 0.7); App.toast('👍 聽不清楚就這樣說，店員會放慢再講一次'); }, 900);
      };
      const opBox = box.querySelector('.t-opts');
      let missed = false, done = false;
      cs.forEach(c => {
        const b = document.createElement('button'); b.className = 'choice';
        b.innerHTML = `<span class="jp">${esc(c.jp)}</span>${c.kana && c.kana !== c.jp ? `<span class="t-aid jp" style="display:block">${esc(c.kana)}</span>` : ''}`;
        c._btn = b;
        b.onclick = () => {
          if (done || b.disabled) return;
          if (c.correct) {
            done = true; S.busy = true; b.classList.add('ok'); opBox.querySelectorAll('.choice').forEach(x => x.disabled = true);
            fb.innerHTML = '';
            react(missed ? '這樣就通了！' : App.sample(YAY, 1)[0], true);
            if (!missed) { gain(b, 150); addRight(trackIt()); } else soso();
            meSay(c.jp); App.speak(c.kana || c.jp);
            setTimeout(() => { if (el.isConnected) { S.busy = false; box.remove(); after(); } }, 1000);
          } else {
            b.classList.add('ng'); b.disabled = true;
            npc(pane.querySelector('#mChat'), App.sample(CONF, 1)[0]);   // 店員的真實反應：疑惑、請你再說一次
            fb.innerHTML = `<span class="t-fb-ng">🤔</span> ${esc(c.fb || '換個說法試試')}`;
            if (!missed) { missed = true; addWrong(trackIt()); if (miss(b)) return; }
          }
        };
        opBox.appendChild(b);
      });
      const TA = T(), micBox = box.querySelector('.t-micbox');
      if (!TA.hasSR) { micBox.remove(); return; }
      micBox.innerHTML = `<div class="t-mic"><button class="t-micbtn">🎤</button><div style="text-align:left;font-size:.85em">直接用日文說出來<br><span class="muted">或點選下方句子</span></div></div><div class="t-heard muted"></div>`;
      const mb = micBox.querySelector('.t-micbtn'), heard = micBox.querySelector('.t-heard');
      mb.onclick = () => {
        if (done || !TA.listenJP || mb.classList.contains('on')) return;
        mb.classList.add('on'); heard.textContent = '🎙️ 聆聽中…'; S.busy = true;
        TA.listenJP(alts => {
          mb.classList.remove('on'); S.busy = false;
          const { best, score } = TA.bestMatch(alts, cs.filter(c => !c._btn.disabled));
          heard.innerHTML = `聽到：「<span class="jp">${esc(alts[0] || '')}</span>」${best ? `（${Math.round(score * 100)}%）` : ''}`;
          if (best && score >= 0.5) { if (best.correct) S.score += 50; best._btn.click(); } else heard.innerHTML += '<br><b style="color:var(--shu)">沒對上，再說一次或直接點選</b>';
        }, code => { mb.classList.remove('on'); S.busy = false; if (!T().hasSR) { micBox.remove(); App.toast(TA.micErr(code)); } else heard.textContent = TA.micErr(code); });
      };
    }
    function say(task) {
      const r0 = build(m, task, { lv: LV });
      sayStep(sayChoices(m, task, LV), () => App.wordItem({ jp: r0.jp, kana: r0.kana, zh: sc.name + '：' + task.map(t => t.it.zh + (hasQty(m) ? '×' + t.n : '')).join('、'), hint: '情境：' + m.name }, sc.name, 'phrase'), () => { const so = isInc('soldout'); if (so) { so.done = true; soldOut(task); } else answer(task); });
    }
    // 小意外：品項賣完
    function soldOut(task) {
      const x = App.sample(task, 1)[0], rest = task.filter(t => t !== x);
      npc(pane.querySelector('#mChat'), { jp: `申し訳ございません、${spJ(x.it)}は本日売り切れです。`, kana: `もうしわけございません、${spK(x.it)}はほんじつうりきれです`, zh: `非常抱歉，${x.it.zh}今天賣完了。` });
      react(`蛤～${x.it.jp}賣完了？那算了`);
      const ok = rest.length ? { jp: 'そうですか。じゃあ、それ以外でお願いします', kana: 'そうですか。じゃあ、それいがいでおねがいします' } : { jp: 'そうですか。じゃあ、大丈夫です', kana: 'そうですか。じゃあ、だいじょうぶです' };
      const cs = [Object.assign(ok, { correct: true }),
        { jp: 'じゃあ、売り切れをください', kana: 'じゃあ、うりきれをください', fb: '「売り切れ」是「賣完了」，沒辦法點喔' },
        // V3.36.5 鑑別度：干擾句要和「賣完了」有關，不放不相干的寒暄
        { jp: 'じゃあ、それをもう一つください', kana: 'じゃあ、それをもうひとつください', fb: '賣完了就沒辦法再點這樣' },
        rest.length ? { jp: 'じゃあ、全部やめます', kana: 'じゃあ、ぜんぶやめます', fb: '只有一樣賣完，其他的還是可以點' } : { jp: 'じゃあ、それ以外でお願いします', kana: 'じゃあ、それいがいでおねがいします', fb: '你只點了這一樣，沒有「其他的」可以點' }];
      sayStep(App.shuffle(cs), () => App.wordItem({ jp: ok.jp, kana: ok.kana, zh: '店員說賣完了 → ' + (rest.length ? '那其他的就好' : '那就不用了'), hint: '小意外：賣完了' }, sc.name, 'phrase'), () => {
        if (rest.length) return answer(rest);
        npc(pane.querySelector('#mChat'), { jp: '申し訳ございません。またお願いします。', kana: 'もうしわけございません。またおねがいします', zh: '真的很抱歉，請再光臨。' });
        stopT(); const fb = pane.querySelector('#mFb'); fb.innerHTML = ''; nextBtn(fb);
      });
    }
    // 聽力：聽懂店員的回答
    function listenStep(line, opts, right, title, zhR) {
      const fb = pane.querySelector('#mFb');
      const fi = isInc('fast'), fast = !!fi; if (fi) fi.done = true;
      const bub = npc(pane.querySelector('#mChat'), line, true);
      if (fast) { clerkSay(line, 1.45); App.toast('💨 店員講好快！'); }
      const box = document.createElement('div');
      box.innerHTML = `<div class="sec-t" style="margin-top:6px">🎧 ${esc(title)}</div>
        <div class="center">${fast ? '<button class="btn sm primary" id="mRep">🙏 もう一度お願いします</button>' : '<button class="btn sm" id="mRe">🔊 再聽一次</button>'}</div><div class="choices">${opts.map((o, k) => `<button class="choice" data-k="${k}" style="font-size:1em">${esc(o)}</button>`).join('')}</div>`;
      pane.insertBefore(box, fb);
      const re = box.querySelector('#mRe'); if (re) re.onclick = () => clerkSay(line);
      const rp = box.querySelector('#mRep');
      if (rp) rp.onclick = () => {
        meSay('もう一度お願いします'); S.score += 30; hud();
        rp.outerHTML = '<button class="btn sm" id="mRe2">🔊 再聽一次</button>';
        box.querySelector('#mRe2').onclick = () => clerkSay(line, 0.7);
        setTimeout(() => { if (el.isConnected) { npc(pane.querySelector('#mChat'), { jp: 'はい、' + line.jp, kana: 'はい、' + (line.kana || line.jp) }, true); App.speak('はい、' + (line.kana || line.jp), 0.7); } }, 700);
      };
      box.querySelectorAll('.choice').forEach(b => b.onclick = () => {
        const ok = opts[+b.dataset.k] === right;
        box.querySelectorAll('.choice').forEach(x => { x.disabled = true; if (opts[+x.dataset.k] === right) x.classList.add('ok'); });
        bub.querySelectorAll('.j span,.t-aid').forEach(x => x.style.filter = '');
        stopT();
        let over = false;
        if (ok) { gain(b, 120); addRight(App.wordItem({ jp: line.jp, kana: line.kana, zh: zhR || right, hint: '聽力：' + m.name }, sc.name, 'phrase')); const tb = Math.round(Math.max(0, S.pat) * (GOPT.relax ? 0 : 4)); if (tb) { S.score += tb; hud(); App.toast(`⏱️ 速度獎勵 +${tb}`, 'xp'); } fb.innerHTML = ''; react('謝啦！', true); }
        else { b.classList.add('ng'); addWrong(App.wordItem({ jp: line.jp, kana: line.kana, zh: zhR || right, hint: '聽力：' + m.name }, sc.name, 'phrase')); over = miss(b); react('嗯…好像不是這樣？'); fb.innerHTML = `<span class="t-fb-ng">店員說的是：${esc(right)}</span>`; }
        if (over) return;
        fb.innerHTML += `<div class="jp muted">${esc(line.jp)}${line.kana && line.kana !== line.jp ? `（${esc(line.kana)}）` : ''}</div>`;
        nextBtn(fb);
      });
    }
    const yenOpts = (total, ds) => { const set = new Set([total]); App.shuffle(ds).forEach(d => { if (set.size < 4 && total + d >= 0) set.add(total + d); }); return App.shuffle([...set].map(yen)); };
    function answer(task) {
      if (m.type === 'order' || m.type === 'ticket') {
        const total = task.reduce((s, t) => s + (t.it.price || 0) * t.n, 0);
        return listenStep({ jp: `全部で${total.toLocaleString('ja-JP')}円です。`, kana: `ぜんぶで${yomi(total)}です` }, yenOpts(total, [100, -100, 1000, -10, 10, 200, -200, 500]), yen(total), '總共多少錢？');
      }
      const rep = App.sample(m.replies || OKR, 1)[0];
      // 選項是日文：聽完選出店員說的那一句
      const r0 = voiced(rep), pool = (m.replies || []).filter(r => r !== rep).map(r => voiced(r).jp).concat(['申し訳ありません、本日は終了しました。', 'こちらは使えません。', '少々お待ちください。']);
      listenStep(rep, App.shuffle([r0.jp].concat(App.sample([...new Set(pool)].filter(z => z !== r0.jp), 3))), r0.jp, esc(m.npc.who) + '說的是哪一句？', rep.zh);
    }

    /* ---- 對答（qa）：店員先問，或依情境主動開口 ---- */
    function qaRound() {
      const q = m.seq ? m.qs[S.r % m.qs.length] : App.sample(m.qs, 1)[0], w = App.sample(q.wants, 1)[0];
      const line = q.npc ? App.sample(q.npc, 1)[0] : null;
      const fi = line ? isInc('fast') : null, fast = !!fi; if (fi) fi.done = true;
      pane.innerHTML = friendBox(`「${esc(w.zh)}」`) + (q.situ ? `<div class="m-situ">📍 ${esc(q.situ)}</div>` : '') + `<div class="chat" id="mChat"></div><div class="feedback" id="mFb"></div>`;
      if (line) { npc(pane.querySelector('#mChat'), line, fast); if (fast) { App.speak(line.kana || line.jp, 1.45); App.toast('💨 店員講好快！聽不清楚可以請他再說一次'); } }
      const cs = [Object.assign({}, w.ok, { correct: true })];
      const add = c => { if (!cs.some(x => x.jp === c.jp)) cs.push(c); };
      q.wants.filter(x => x !== w && x.ok.jp !== w.ok.jp).forEach(x => add(Object.assign({}, x.ok, { fb: `這是「${x.zh}」的說法` })));
      App.shuffle(q.wrong || []).forEach(add);
      // V3.36.5 選項不足：先補同任務其他問題的回答（答非所問，要聽懂才分得出）；還不足 3 個才補用錯場合的寒暄
      App.shuffle(m.qs.filter(x => x !== q).flatMap(x => x.wants.map(y => y.ok)).filter(c => c && !(App.isGenericReply && App.isGenericReply(c.jp)))).forEach(c => { if (cs.length < 4) add(Object.assign({}, c, { correct: false, fb: '這句是回答別的問題用的' })); });
      if (cs.length < 3) App.shuffle([{ jp: 'いらっしゃいませ', kana: 'いらっしゃいませ', fb: '這是店員迎客時說的' }, { jp: 'いただきます', kana: 'いただきます', fb: '開動前才說這句' },
        { jp: 'ごちそうさまでした', kana: 'ごちそうさまでした', fb: '吃完要走時才說' }, { jp: 'おやすみなさい', kana: 'おやすみなさい', fb: '這是「晚安」' }]).forEach(c => { if (cs.length < 3) add(c); });
      sayStep(App.shuffle(cs.slice(0, 4)), () => App.wordItem({ jp: w.ok.jp, kana: w.ok.kana, zh: (line ? `店員問「${line.zh}」→ ` : '') + w.zh, hint: '情境：' + m.name }, sc.name, 'phrase'), () => {
        const fb = pane.querySelector('#mFb');
        npc(pane.querySelector('#mChat'), w.reply || OKR[0]);
        stopT(); fb.innerHTML = ''; nextBtn(fb);
      }, fast ? line : null);
    }

    /* ---- 券売機：投錢 → 按按鈕買餐券 → おつり ---- */
    function kenRound() {
      const mains = m.items.filter(x => x.cat === 'main'), tops = m.items.filter(x => x.cat === 'top');
      const task = [{ it: App.sample(mains, 1)[0], n: 1 }].concat(S.r >= 1 && Math.random() < 0.7 ? [{ it: App.sample(tops, 1)[0], n: 1 }] : []);
      let bal = 0, tix = [], tries = 0;
      pane.innerHTML = friendBox(`「幫我買」<ul class="m-list">${task.map(t => `<li><b class="jp">${esc(t.it.jp)}</b> ×1<span class="z">（${esc(t.it.zh)}）</span></li>`).join('')}</ul>`)
        + `<div class="k-mac" id="kMac"><div class="k-top">券売機</div><div class="k-disp">投入金額 <b id="kBal">¥0</b></div>
          <div class="k-btns">${m.items.map((it, i) => `<button class="k-b${it.cat === 'main' ? ' main' : ''}" data-i="${i}"><span class="jp">${esc(it.jp)}</span><small class="jp t-aid">${hasKanji(it.jp) ? esc(it.kana) : ''}</small><small class="z">${esc(it.zh)}</small><b>${yen(it.price)}</b></button>`).join('')}</div>
          <div class="k-money"><button data-y="1000">💴 ¥1000</button><button data-y="500">¥500 硬幣</button><button data-y="100">¥100 硬幣</button></div>
          <div class="k-tix" id="kTix"></div><button class="btn primary block" id="kRet">💰 おつり（找零・結束購買）</button></div>
        <div class="chat" id="mChat"></div><div class="feedback" id="mFb"></div>`;
      const mac = pane.querySelector('#kMac'), fb = pane.querySelector('#mFb');
      const paint = () => {
        mac.querySelector('#kBal').textContent = yen(bal);
        mac.querySelectorAll('.k-b').forEach(b => b.classList.toggle('lit', bal >= m.items[+b.dataset.i].price));
        mac.querySelector('#kTix').innerHTML = tix.length ? '🎫 ' + tix.map(i => `<span class="chip jp">${esc(m.items[i].jp)}</span>`).join('') : '<span class="muted" style="font-size:.85em">先投錢，按鈕會亮</span>';
      };
      mac.querySelectorAll('[data-y]').forEach(b => b.onclick = () => { bal += +b.dataset.y; G_.sfx('coin'); paint(); });
      mac.querySelectorAll('.k-b').forEach(b => b.onclick = () => {
        const it = m.items[+b.dataset.i];
        if (bal < it.price) { App.toast('💴 錢不夠，先投錢！'); return; }
        bal -= it.price; tix.push(+b.dataset.i); G_.sfx('tap'); paint();
      });
      mac.querySelector('#kRet').onclick = () => {
        const btn = mac.querySelector('#kRet');
        if (!tix.length) { if (bal) App.toast(`💰 退回 ${yen(bal)}`); bal = 0; paint(); return; }
        const got = tix.map(i => m.items[i]);
        const ok = got.length === task.length && task.every(t => got.includes(t.it));
        if (!ok) {
          tries++; task.forEach(t => addWrong(App.wordItem(t.it, sc.name, 'word')));
          bal = 0; tix = []; paint();
          if (tries === 1 && miss(btn)) return;
          react(tries >= 2 ? `欸我要的是 ${task.map(t => t.it.jp).join('＋')} 啦` : '欸，買錯了啦…');
          fb.innerHTML = '<span class="muted">🎫 按退回鈕，餐券和錢都退回來了</span>';
          return;
        }
        const change = bal;
        G_.sfx('ok'); if (!tries) { gain(btn, 100); task.forEach(t => addRight(App.wordItem(t.it, sc.name, 'word'))); } else soso(); react(App.sample(YAY, 1)[0], true);
        mac.remove(); fb.innerHTML = '';
        const box = document.createElement('div');
        box.innerHTML = `<div class="sec-t" style="margin-top:6px">💰 找回多少錢？</div><p class="center" style="margin:.2em">🎫 ${got.map(x => `<span class="chip jp">${esc(x.jp)}</span>`).join('')}</p><div class="choices">${yenOpts(change, [100, -100, 200, 500, -20, 50]).map(o => `<button class="choice" data-v="${o}">${o}</button>`).join('')}</div>`;
        pane.insertBefore(box, fb);
        box.querySelectorAll('.choice').forEach(b => b.onclick = () => {
          const right = yen(change), good = b.dataset.v === right;
          box.querySelectorAll('.choice').forEach(x => { x.disabled = true; if (x.dataset.v === right) x.classList.add('ok'); });
          if (good) gain(b, 80); else { b.classList.add('ng'); if (miss(b)) return; }
          stopT();
          npc(pane.querySelector('#mChat'), { jp: '食券お預かりします。少々お待ちください。', kana: 'しょっけんおあずかりします。しょうしょうおまちください', zh: '收您的餐券，請稍等。' });
          fb.innerHTML = good ? '<span class="t-fb-ok">⭕ 找零正確！把餐券交給店員</span>' : `<span class="t-fb-ng">❌ 應找回 ${right}</span>`;
          nextBtn(fb);
        });
      };
      paint();
    }

    /* ---- 家系拉麵客製：麺の硬さ・味の濃さ・油の量 ---- */
    // 家系的說法：全部普通→「全部ふつう」；三項都指定→「かため、こいめ、おおめ」；只改部分→「麺かため、油おおめ」
    const combo = (p, k) => {
      const f = x => x.jp === 'ふつう';
      if (p.every(f)) return k ? 'ぜんぶふつう' : '全部ふつう';
      if (!p.some(f)) return p.map(x => k ? x.kana : x.jp).join('、');
      return p.map((x, a) => f(x) ? '' : (k ? m.axes[a].kk + x.kana : m.axes[a].key + x.jp)).filter(Boolean).join('、');
    };
    const comboJP = p => combo(p, false);
    function okoRound() {
      // 以最常見的「かため・こいめ・おおめ」為主，其餘隨機組合
      const want = Math.random() < 0.6 ? m.axes.map(ax => ax.opts[0]) : m.axes.map(ax => App.sample(ax.opts, 1)[0]);
      const chosen = m.axes.map(() => null);
      let tries = 0;
      pane.innerHTML = friendBox(`「我要 <b class="jp">${want.map((x, a) => m.axes[a].key + x.jp).join('・')}</b>」<span class="z">（${want.map(x => x.zh).join('、')}）</span>`)
        + `<div class="chat" id="mChat"></div><div class="o-board" id="oB">${m.axes.map((ax, a) => `<div class="o-row"><div class="o-name jp">${esc(ax.name)}</div><div class="o-opts">${ax.opts.map((o, j) => `<button data-a="${a}" data-j="${j}" class="jp">${esc(o.jp)}<small class="z">${esc(o.zh)}</small></button>`).join('')}</div></div>`).join('')}
          <button class="btn primary block" id="oOk">✅ 決定</button></div><div class="feedback" id="mFb"></div>`;
      npc(pane.querySelector('#mChat'), m.greet);
      const board = pane.querySelector('#oB'), fb = pane.querySelector('#mFb');
      board.querySelectorAll('[data-a]').forEach(b => b.onclick = () => {
        const a = +b.dataset.a, j = +b.dataset.j; chosen[a] = m.axes[a].opts[j];
        board.querySelectorAll(`[data-a="${a}"]`).forEach(x => x.classList.toggle('on', x === b));
        App.speak(chosen[a].kana || chosen[a].jp);
      });
      board.querySelector('#oOk').onclick = () => {
        const btn = board.querySelector('#oOk');
        if (chosen.some(x => !x)) return App.toast('三排都要選一個喔！');
        const bad = m.axes.filter((ax, a) => chosen[a] !== want[a]);
        if (bad.length) {
          tries++; addWrong(App.wordItem({ jp: comboJP(want), kana: combo(want, true), zh: want.map(x => x.zh).join('、'), hint: '家系拉麵：' + m.axes.map(a => a.name).join('・') }, sc.name, 'phrase'));
          if (tries === 1 && miss(btn)) return;
          react(`欸，${bad.map(a => a.name).join('、')}不是這個啦`); fb.innerHTML = '';
          return;
        }
        G_.sfx('ok'); if (!tries) gain(btn, 100); else soso(); react(App.sample(YAY, 1)[0], true);
        board.remove(); fb.innerHTML = '';
        // 說出來：正確句＋各換掉一項的錯誤句
        const sent = p => ({ jp: comboJP(p) + 'でお願いします', kana: combo(p, true) + 'でおねがいします' });
        const cs = [Object.assign(sent(want), { correct: true })];
        App.shuffle(m.axes.map((ax, a) => a)).forEach(a => {
          const alt = want.slice(); alt[a] = App.sample(m.axes[a].opts.filter(o => o !== want[a]), 1)[0];
          const s = sent(alt); if (!cs.some(x => x.jp === s.jp)) cs.push(Object.assign(s, { fb: `${m.axes[a].name}不對：要「${want[a].jp}」` }));
        });
        sayStep(App.shuffle(cs.slice(0, 4)), () => App.wordItem({ jp: cs[0].jp, kana: cs[0].kana, zh: want.map(x => x.zh).join('、'), hint: '家系拉麵：說出喜好' }, sc.name, 'phrase'), () => {
          const conf = p => ({ jp: `はい、${m.axes.map((ax, a) => ax.key + p[a].jp).join('、')}ですね。`, kana: `はい、${m.axes.map((ax, a) => ax.kk + p[a].kana).join('、')}ですね` });
          const zhOf = p => p.map(x => x.zh).join('、'), jpOf = p => m.axes.map((ax, a) => ax.key + p[a].jp).join('、');
          const others = [];
          let guard = 0;
          while (others.length < 3 && guard++ < 50) { const p = m.axes.map(ax => App.sample(ax.opts, 1)[0]); const z = jpOf(p); if (z !== jpOf(want) && !others.includes(z)) others.push(z); }
          listenStep(conf(want), App.shuffle([jpOf(want)].concat(others)), jpOf(want), '師傅確認的是哪一種？', zhOf(want));
        });
      };
    }

    /* ---- 到店流程：把打亂的步驟照順序點一遍（日文；💡 看中文） ---- */
    function stepsRound() {
      const steps = CULT.steps, order = App.shuffle(steps.map((x, i) => i)), fb = () => pane.querySelector('#mFb');
      let k = 0, wrong = 0; const missed = new Set();
      pane.innerHTML = `${friendBox('<b>到店流程</b>：照順序點一遍，從進門到離開。')}<div class="m-steps" id="mSteps">${order.map(i => `<button type="button" class="choice m-step" data-s="${i}"><span class="jp" lang="ja">${esc(steps[i].jp)}</span><span class="t-aid">${esc(steps[i].kana)}・${esc(steps[i].zh)}</span></button>`).join('')}</div><ol class="m-done" id="mDone"></ol><div id="mFb"></div>`;
      pane.querySelectorAll('[data-s]').forEach(b => b.onclick = () => {
        const i = +b.dataset.s;
        if (i !== k) {
          // 排錯的這一步記進「不會」：同一句同一個 ID，重玩不會重複；提示寫出前一步，複習時知道順序（R10／R11 learning-map C4）
          if (!missed.has(k)) { missed.add(k); addWrong(App.wordItem({ jp: steps[k].jp, kana: steps[k].kana, zh: steps[k].zh, hint: '到店流程第 ' + (k + 1) + ' 步' + (k ? '（前一步：' + steps[k - 1].jp + '）' : '（第一步）') }, sc.name, 'phrase')); }
          wrong++; b.classList.add('ng'); setTimeout(() => b.classList.remove('ng'), 500); if (wrong === 1 && miss(b)) return; fb().innerHTML = `<span class="t-fb-ng">下一步不是這個（💡 可以看中文）</span>`; return; }
        b.disabled = true; b.classList.add('ok'); fb().innerHTML = '';
        // 這一步一次就點對：記進 Learn（和習俗輪 addRight 同規則：未到期或本局錯過不重複記）
        if (!missed.has(k)) addRight(App.wordItem({ jp: steps[k].jp, kana: steps[k].kana, zh: steps[k].zh, hint: '到店流程第 ' + (k + 1) + ' 步' + (k ? '（前一步：' + steps[k - 1].jp + '）' : '（第一步）') }, sc.name, 'phrase'));
        pane.querySelector('#mDone').insertAdjacentHTML('beforeend', `<li><span class="jp" lang="ja">${esc(steps[i].jp)}</span> <small class="muted">${esc(steps[i].zh)}</small></li>`);
        k++;
        if (k >= steps.length) { if (!wrong) gain(b, 150); else soso(); react(wrong ? '順序記住了吧！' : '流程很熟喔！', !wrong); nextBtn(fb()); }
      });
    }
    /* ---- 當地習俗：情境（中文目標）→ 選日文的做法或說法 → 中文說明 ---- */
    function customRound() {
      const c = App.sample(CULT.customs, 1)[0], opts = App.shuffle(c.opts);
      pane.innerHTML = `${friendBox(`<b>這時候該怎麼做？</b><br>${esc(c.q)}`)}<div class="choices">${opts.map((o, i) => `<button type="button" class="choice" data-c="${i}"><span class="jp" lang="ja">${esc(o.jp)}</span><span class="t-aid">${esc(o.kana)}・${esc(o.zh)}</span></button>`).join('')}</div><div id="mFb"></div>`;
      pane.querySelectorAll('[data-c]').forEach(b => b.onclick = () => {
        const o = opts[+b.dataset.c], fb = pane.querySelector('#mFb');
        pane.querySelectorAll('[data-c]').forEach(x => { x.disabled = true; if (opts[+x.dataset.c].ok) x.classList.add('ok'); });
        const right = opts.find(x => x.ok), rIt = App.wordItem({ jp: right.jp, kana: right.kana, zh: right.zh }, sc.name, 'phrase');
        if (o.ok) { gain(b, 120); addRight(rIt); react('原來如此！', true); }
        else { b.classList.add('ng'); addWrong(rIt); if (miss(b)) return; react('咦，好像不是這樣？'); }
        fb.innerHTML = `<p class="${o.ok ? 't-fb-ok' : 't-fb-ng'}">${esc(right.fb || o.fb || '')}</p><p class="jp muted">${esc(right.jp)}（${esc(right.kana)}）${App.trackBtn ? App.trackBtn(App.wordItem({ jp: right.jp, kana: right.kana, zh: right.zh }, sc.name, 'phrase'), true) : ''}</p>`;
        nextBtn(fb);
      });
    }
    function finish(alive) {
      stopT();
      const acc = S.tot ? S.ok / S.tot : 0;
      const stars = alive ? Math.max(1, Math.min(S.hearts, acc >= 0.9 ? 3 : acc >= 0.7 ? 2 : 1)) : 0;
      const prevSt = sitStars(key);
      setSit(key, stars);
      const XPS = [0, 10, 15, 20];   // XP 規則（全站統一）：刷新最佳星數才補差額＋首次三星 +10；重玩沒進步給 3 XP
      const xp = !stars ? 0 : stars > prevSt ? XPS[stars] - XPS[prevSt] + (stars === 3 ? 10 : 0) : 3;
      const r = xp ? App.addXP(xp, stars === 3 && prevSt < 3 ? '情境挑戰・首次三星' : '情境挑戰') : { gained: 0 };
      if (stars) { document.dispatchEvent(new CustomEvent('questcomplete', { detail: { id: 'menu:' + key, stars } })); if (!App.state.sceneDone) App.state.sceneDone = {}; App.state.sceneDone[id] = true; App.save(); }
      const nx = mi + 1 < ms.length ? { label: '下一個情境 ➜', route: 'menu', params: Object.assign({}, params, { id, m: mi + 1 }) } : back;
      pane.innerHTML = `<div class="t-sum"><div class="t-big">${stars ? '🎉' : '💀'}</div><h3>${stars ? '任務完成！' : '旅伴們生氣了…'}</h3><p>💯 ${S.score} 分・最高 🔥${S.best} 連擊</p>
        <button class="btn" id="mAg">🔄 再玩一次</button><button class="btn primary" id="mSt">${back.label}</button></div>`;
      pane.querySelector('#mAg').onclick = () => App.go('menu', params);
      pane.querySelector('#mSt').onclick = () => App.back();
      App.showResult({
        title: (stars ? `${m.name} 完成！` : '挑戰失敗，再試一次！') + `（💯 ${S.score}）`, stars, correct: S.ok, total: S.tot, gained: r.gained, wrong: S.wrong,
        retry: () => App.go('menu', params), back, next: stars ? nx : null
      });
    }
    hud(); guide(false); round();
  }
  const OKR = [{ jp: 'かしこまりました。', kana: 'かしこまりました', zh: '好的。' }];
  App.register('menu', { title: '情境任務', icon: '🧾', nav: false, navParent: 'path', render: renderMenu });
  window.PracticeAPI = { yomi, setSit, sitStars, menusOf };
})();
