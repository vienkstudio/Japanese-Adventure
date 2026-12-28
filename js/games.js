/* =========================================================
   🎮 遊戲區（V3.35.0；docs/20261209APP意見/00-意見整理.md 第三節）
   路由：games（遊戲區首頁）、game（params {g:'order'|'cash'|'dict', d:'easy'|'std'|'hard', s:場景}）
   共通規則：一局 10 題（約 2–4 分鐘）、3 顆心（答錯／超時扣 1，歸零結束）、連擊倍率 ×1→×3、
     失敗一定給原因（正確答案＋你選的那句是在回答什麼＋同一意思的其他說法）、答錯或「不確定」自動進不會清單、
     難度 輕鬆／標準／挑戰、分數＝答對×倍率＋剩餘秒數、各玩法各難度個人最佳（App.state.games.best）。
   語料：點餐＝data/drills.js CLERK（店員問句多種說法）；收銀＝數字讀音；聽寫＝data/phrasebook-data.js MUST。
   工具區不計分；遊戲區不鎖任何實用功能。
   ========================================================= */
(function () {
  'use strict';
  const esc = App.esc, arr = a => Array.isArray(a) ? a : [];
  const N_Q = 10;
  const DIFF = { easy: ['🐢', '慢', 20, 0.85], std: ['⏱', '標準', 12, 1], hard: ['⚡', '快', 8, 1.15] };   // V3.48.0 叫「時間」不叫難度；★ 只代表熟度   // [圖示, 名稱, 每題秒數, 語速]
  const GS = () => { const S = App.state; if (!S.games || typeof S.games !== 'object') S.games = {}; if (!S.games.best) S.games.best = {}; return S.games; };
  const resultKey = (g, d, free) => g + ':' + d + (free ? ':practice' : '');
  const best = (g, d) => GS().best[resultKey(g, d, GS().free !== false)] || 0;
  const mult = streak => streak >= 6 ? 3 : streak >= 3 ? 2 : 1;
  const hira = s => String(s || '').replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));

  /* ---------- 數字讀音（收銀） ---------- */
  const DG = ['', 'いち', 'に', 'さん', 'よん', 'ご', 'ろく', 'なな', 'はち', 'きゅう'];
  function numKana(n) {
    if (n === 0) return 'ぜろ';
    let s = '';
    if (n >= 10000) { s += numKana(Math.floor(n / 10000)) + 'まん'; n %= 10000; }
    const th = Math.floor(n / 1000), h = Math.floor(n % 1000 / 100), t = Math.floor(n % 100 / 10), o = n % 10;
    if (th) s += th === 1 ? 'せん' : th === 3 ? 'さんぜん' : th === 8 ? 'はっせん' : DG[th] + 'せん';
    if (h) s += h === 1 ? 'ひゃく' : h === 3 ? 'さんびゃく' : h === 6 ? 'ろっぴゃく' : h === 8 ? 'はっぴゃく' : DG[h] + 'ひゃく';
    if (t) s += (t === 1 ? '' : DG[t]) + 'じゅう';
    if (o) s += DG[o];
    return s;
  }
  // 容易聽錯的音變，答錯時說明
  const SOUND_NOTE = [[/さんびゃく/, '300 讀「さんびゃく」（ひゃく 變 びゃく）'], [/ろっぴゃく/, '600 讀「ろっぴゃく」'], [/はっぴゃく/, '800 讀「はっぴゃく」'],
    [/さんぜん/, '3000 讀「さんぜん」（せん 變 ぜん）'], [/はっせん/, '8000 讀「はっせん」'], [/よん/, '4 在價格裡讀「よん」，不讀「し」'], [/なな/, '7 在價格裡讀「なな」'], [/きゅう/, '9 讀「きゅう」'], [/まん/, '「まん」＝萬（10000）']];
  const COINS = [10000, 5000, 1000, 500, 100, 50, 10, 5, 1];

  /* ---------- 題目產生 ---------- */
  function orderQs(scene) {
    const D = window.DRILLS; if (!D) return [];
    const all = arr(D.CLERK), pool = all.filter(x => !scene || x.s === scene);
    return App.shuffle(pool).slice(0, N_Q).map(it => {
      const same = all.filter(x => x !== it && !x.g && x.a[0] !== it.a[0]);
      const near = App.shuffle(same.filter(x => x.s === it.s)), far = App.shuffle(same.filter(x => x.s !== it.s));
      const used = new Set([it.a[0]]), wrong = [];
      for (const x of near.concat(far)) { if (used.has(x.a[0])) continue; used.add(x.a[0]); wrong.push(x); if (wrong.length >= 3) break; }
      const v = it.v[Math.random() * it.v.length | 0];
      return { kind: 'choice', say: v[0], sayKana: v[1], zh: it.zh, ans: it.a, opts: App.shuffle([{ a: it.a, ok: true }].concat(wrong.map(x => ({ a: x.a, of: x.zh })))), alts: it.v.filter(x => x !== v), g: Math.random() < 0.5 ? 'm' : 'f',
        learn: { id: 'phrase:' + it.a[0], jp: it.a[0], zh: it.a[1], hint: '店員問：' + it.zh, source: '遊戲・點餐大冒險' } };
    });
  }
  function cashQs(d) {
    const out = [];
    for (let i = 0; i < N_Q; i++) {
      let n;
      if (d === 'easy') n = (1 + Math.random() * 99 | 0) * 10;
      else if (d === 'std') n = 100 + (Math.random() * 9900 | 0);
      else n = 200 + (Math.random() * 19800 | 0);
      if (d === 'hard') {
        const tot = Math.floor(n * 1.1);
        out.push({ kind: 'cash', price: tot, base: n, say: `税抜き${numKana(n)}えん、消費税は十パーセントです。`, sayKana: `ぜいぬき ${numKana(n)}えん（未稅 ¥${n.toLocaleString('en-US')}）＋10% 稅`, zh: '未稅價＋10% 消費稅，付含稅總額（小數捨去）', learn: { id: 'num:' + n, jp: '¥' + n.toLocaleString('en-US'), kana: numKana(n) + 'えん', zh: n + ' 日圓', source: '遊戲・收銀快打' } });
      } else out.push({ kind: 'cash', price: n, say: `${numKana(n)}えんです。`, sayKana: numKana(n) + 'えん です', zh: '聽價格，付剛好的金額', learn: { id: 'num:' + n, jp: '¥' + n.toLocaleString('en-US'), kana: numKana(n) + 'えん', zh: n + ' 日圓', source: '遊戲・收銀快打' } });
    }
    return out;
  }
  function dictQs() {
    const P = window.PHRASEBOOK_DATA; if (!P) return [];
    return App.shuffle(arr(P.MUST).filter(r => r[2] && r[2].length <= 16)).slice(0, N_Q).map(r => ({ kind: 'type', say: r[1], sayKana: r[2], roma: r[3], zh: r[4], when: r[5], g: 'f',
      learn: { id: 'phrase:' + r[1], jp: r[1], kana: r[2], romaji: r[3], zh: r[4], source: '遊戲・聽寫快手' } }));
  }
  // 聽寫比對：假名（片假名當平假名）或羅馬字都可；長音、空白、標點不計
  const normK = s => hira(String(s || '').normalize('NFKC')).replace(/[\s、。，,.!?！？「」ー〜~・]/g, '');
  const normR = s => String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '').replace(/ou/g, 'o').replace(/(a|i|u|e|o)\1+/g, '$1').replace(/nn/g, 'n');
  const typedOK = (q, t) => !!t.trim() && (normK(t) === normK(q.sayKana) || (/[a-z]/i.test(t) && normR(t) === normR(q.roma)));

  /* ---------- 遊戲區首頁 ---------- */
  const SCENES = () => (window.DRILLS && DRILLS.SCENE_NAMES) || {};
  const GAMES = [
    { id: 'order', icon: '🍜', ic: 'shop', name: '點餐大冒險', desc: '聽問句選回答' },
    { id: 'cash', icon: '💴', ic: 'work', name: '收銀快打', desc: '聽價錢付款，快版加稅 10%' },
    { id: 'dict', icon: '✍️', ic: 'speaker', name: '聽寫快手', desc: '假名或羅馬字' }
  ];
  const MORE = [
    ['🗾', '冒險地圖', '逛日本街道、進店實戰、蓋旅程印章', 'play', {}]
  ];
  let pickD = 'std', pickS = '';
  function renderHub(el) {
    const sc = SCENES();
    const lv = App.profile().lv, chosen = App.state.gameDifficulty?.[lv];
    const suggested = ['zero', 'n5'].includes(lv) ? 'easy' : ['n2', 'n1'].includes(lv) ? 'hard' : 'std';
    pickD = Object.hasOwn(DIFF, chosen) ? chosen : suggested;
    const gsPrefs = GS(), free = gsPrefs.free !== false, quiet = !!gsPrefs.quiet;
    const pace = free ? '不限時' : '每題 ' + DIFF[pickD][2] + ' 秒，聽寫加倍';
    const cues = quiet ? '不出聲，看字作答' : pickD === 'easy' ? '有字幕和提示' : pickD === 'std' ? '可以打開字幕' : '說得比較快';
    const cards=window.Learn?.savedCards?.()||[];
    const lessons=App.state.lessons||{};
    const current=lessons.live||lessons.last;
    el.innerHTML = `<section class="gm">
      ${window.NAV?.hops?.('games')||''}
      <button type="button" class="gm-play-card" id="gm-chain">${App.pic('fuji')}<b>日語接龍</b>${App.ico('go')}</button>
      <button type="button" class="gm-play-card" id="gm-crossword"><svg class="pic" aria-hidden="true" viewBox="0 0 80 64" xmlns="http://www.w3.org/2000/svg"><rect width="80" height="64" rx="10" fill="#d7eee5"/><g fill="#fff" stroke="#247065" stroke-width="1.8"><path d="M13 23h54v18H13z"/><path d="M31 5h18v54H31z"/><path fill="#146859" d="M31 23h18v18H31z"/></g><circle cx="40" cy="32" r="3.6" fill="#fff"/></svg><b>日語填字</b>${App.ico('go')}</button>
      <button type="button" class="gm-play-card" id="gm-counter">${App.pic('shop')}<b>和店員對話</b>${App.ico('go')}</button>
      ${cards.length?`<button type="button" class="study-pick" id="gm-cards" data-play-cards="games">${App.ico('cards')}用我的 ${Math.min(cards.length,10)} 張字卡玩</button>`:''}
      ${current?.playable?`<button type="button" class="study-pick" id="gm-match">${App.ico('games')}本課配對 · ${esc(current.title)}</button>`:''}
      <h2 class="sh">聽力遊戲</h2>
      <div class="flt gm-diff" role="group" aria-label="時間">${Object.entries(DIFF).map(([k, v]) => `<button type="button" data-d="${k}" class="${pickD === k ? 'on' : ''}" aria-pressed="${pickD === k}">${v[1]}</button>`).join('')}</div>
      <details class="gm-prefs"${el.querySelector('.gm-prefs')?.open ? ' open' : ''}>
        <summary><span class="gm-dnote" role="status">${esc(pace)} · ${esc(cues)}</span>玩法設定</summary>
      <div class="gm-options">
        <label><input id="gm-free" type="checkbox"${free ? ' checked' : ''}>不限時間</label>
        <label><input id="gm-quiet" type="checkbox"${quiet ? ' checked' : ''}>不出聲，看字作答</label>
      </div>
        <p class="muted">一局 3 顆心，連續答對分數加倍。答錯的會放進複習。</p>
      </details>
      <div class="rows">${GAMES.map(g => `<button type="button" class="row" data-play="${g.id}" aria-label="開始${esc(g.name)}">${App.ico(g.ic)}<span><b>${esc(g.name)}</b><small>${esc(g.desc)}</small></span>${best(g.id, pickD) ? `<em>最佳 ${best(g.id, pickD)} 分</em>` : ''}${App.ico('go', 'wr-go')}</button>
        ${g.id === 'order' ? `<label class="gm-sc"><select aria-label="選擇店家" id="gm-scene"><option value="">隨機店家</option>${Object.entries(sc).map(([k, n]) => `<option value="${k}"${pickS === k ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>` : ''}`).join('')}
        <button type="button" class="row" id="gm-song">${App.ico('song')}<span><b>歌曲</b></span>${App.ico('go', 'wr-go')}</button>
      </div>
      <details class="easy-more gm-memory"><summary>地圖和旅程印章</summary><div class="rows">
        <button type="button" class="row" data-more="0">${App.ico('play')}<span><b>冒險地圖</b></span>${App.ico('go', 'wr-go')}</button>
        <button type="button" class="row" id="gm-stamp">${App.ico('exam')}<span><b>旅程印章帳</b></span>${App.ico('go', 'wr-go')}</button></div></details>
    </section>`;
    el.querySelector('#gm-counter').onclick = () => App.go('counter');
      el.querySelector('#gm-crossword').onclick = () => App.go('crossword');
    el.querySelector('#gm-chain').onclick = () => App.go('chain');
    const match=el.querySelector('#gm-match');
    if(match) match.onclick=()=>App.go('lesson',{id:current.id,tab:current.tab,lv:current.lv,match:true,anchor:current.anchor||0});
    for (const key of ['free', 'quiet']) {
      el.querySelector('#gm-' + key).onchange = e => {
        GS()[key] = e.target.checked;
        App.save(); renderHub(el);
        el.querySelector('#gm-' + key).focus({ preventScroll: true });
      };
    }
    const gs = el.querySelector('#gm-song'); if (gs) gs.onclick = () => App.go('songs');
    el.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { App.state.gameDifficulty = { ...App.state.gameDifficulty, [lv]: b.dataset.d };
      App.save(); renderHub(el);
      el.querySelector('.gm-diff .on')?.focus({ preventScroll: true }); });
    const s = el.querySelector('#gm-scene'); if (s) s.onchange = () => { pickS = s.value; };
    el.querySelectorAll('[data-play]').forEach(b => b.onclick = () => App.go('game', Object.assign({ g: b.dataset.play, d: pickD, free, quiet }, b.dataset.play === 'order' && pickS ? { s: pickS } : {})));
    el.querySelectorAll('[data-more]').forEach(b => b.onclick = () => { const m = MORE[+b.dataset.more]; App.go(m[3], Object.assign({}, m[4])); });
    const st = el.querySelector('#gm-stamp'); if (st) st.onclick = () => { const t = window.NAV && NAV.byId('goshuin'); if (t) NAV.go(t); else App.go('play'); };
  }

  /* ---------- 一局 ---------- */
  let G = null;
  function stopTimer() { if (G && G.tm) { clearInterval(G.tm); G.tm = 0; } }
  function renderGame(el, params) {
    stopTimer();
    const g = params.g || 'order', d = DIFF[params.d] ? params.d : 'std';
    const def = GAMES.find(x => x.id === g); if (!def) { App.go('games'); return; }
    const qs = g === 'order' ? orderQs(params.s || '') : g === 'cash' ? cashQs(d) : dictQs();
    if (!qs.length) { el.innerHTML = '<p class="center muted" style="margin:48px 0">題目載入失敗，請回上一頁再試。</p>'; return; }
    G = { el, g, d, def, qs, i: 0, hearts: 3, streak: 0, maxStreak: 0, score: 0, right: 0, added: 0, sub: d === 'easy', tm: 0, left: 0, answered: false, scene: params.s || '', free: params.free === undefined ? GS().free !== false : !!params.free, quiet: !!params.quiet };
    showQ();
  }
  function hud() {
    return `<div class="gm-hud"><span class="gm-hp" aria-label="剩 ${G.hearts} 顆心">${'❤️'.repeat(G.hearts)}${'🤍'.repeat(3 - G.hearts)}</span>
      <span>第 ${G.i + 1}／${G.qs.length} 題</span><span class="gm-x${mult(G.streak) > 1 ? ' on' : ''}">×${mult(G.streak)}</span><b>${G.score} 分</b></div>
      ${G.free ? '<small class="gm-practice">不限時練習</small>' : '<div class="gm-time" aria-hidden="true"><i id="gm-bar"></i></div>'}`;
  }
  function say(q) { const r = DIFF[G.d][3]; App.speak(q.say, r, { g: q.g || 'f' }); }
  function showQ() {
    const q = G.qs[G.i], el = G.el; G.answered = false;
    const noVoice = App.voiceOK?.() === false;
    const text = G.quiet || noVoice;
    const subOn = G.sub || text, canSub = G.d !== 'hard' && !text;
    const prompt = q.kind === 'cash' ? q.sayKana : q.say;
    const hint = q.kind === 'type' ? '請輸入假名或羅馬字' : '';
    const caption = `<div class="gm-text" id="gm-text"${text ? '' : ' hidden'}><small>${G.quiet ? '靜音看題' : noVoice ? '裝置沒有日文語音，改看文字' : '文字題目'}${hint ? ' · ' + hint : ''}</small><p class="gm-sub jp" lang="ja">${esc(prompt)}</p></div>`;
    let body = '';
    if (q.kind === 'choice') {
      body = `<p class="gm-who">${q.g === 'm' ? '🧑‍🍳' : '👩‍💼'} 店員說：</p>
        ${subOn && !text ? `<p class="gm-sub jp" lang="ja">${App.ruby(q.say, q.sayKana)}</p>` : ''}
        ${G.d === 'easy' ? `<p class="muted">提示：店員在問「${esc(q.zh)}」</p>` : ''}
        <div class="gm-opts">${q.opts.map((o, k) => `<button type="button" class="gm-o" data-o="${k}"><b class="jp" lang="ja">${App.ruby(o.a[0], o.a[2])}</b><small>${esc(o.a[1])}</small></button>`).join('')}</div>`;
    } else if (q.kind === 'cash') {
      body = `<p class="gm-who">🧑‍💼 店員：</p>${subOn && !text ? `<p class="gm-sub jp">${esc(q.sayKana)}</p>` : ''}<p class="muted">${esc(q.zh)}</p>
        <p class="gm-tray">付出：<b id="gm-paid">¥0</b></p>
        <div class="gm-coins">${COINS.map(c => `<button type="button" class="gm-c${c >= 1000 ? ' bill' : ''}" data-c="${c}">${c.toLocaleString('en-US')}</button>`).join('')}</div>
        <div class="gm-row"><button type="button" class="btn ghost" id="gm-clear">清除</button><button type="button" class="btn" id="gm-pay">💴 付款</button></div>`;
    } else {
      body = `<p class="gm-who">${text ? '看日文，輸入讀音' : '🎧 聽這句，打出來（假名或羅馬字）'}</p>${subOn ? `<p class="muted">意思：${esc(q.zh)}${G.d === 'easy' ? `・開頭是「${esc(q.sayKana.slice(0, 2))}…」` : ''}</p>` : ''}
        <input type="text" class="gm-in" id="gm-in" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="例：toire wa doko desu ka" aria-label="聽寫答案">
        <div class="gm-row"><button type="button" class="btn" id="gm-ok">✓ 送出</button></div>`;
    }
    el.innerHTML = `<section class="gm gm-play">${hud()}
      <div class="gm-q">${caption}${body}
        <div class="gm-row gm-tools">${G.quiet || noVoice ? '' : '<button type="button" class="btn ghost" id="gm-say">🔊 再聽一次</button>'}${!text && (!subOn || q.kind === 'type') ? '<button type="button" class="btn ghost" id="gm-subon" aria-controls="gm-text">' + (canSub ? '看文字' : '聽不到？看題目') + '</button>' : ''}<button type="button" class="btn ghost" id="gm-unsure">🤔 不確定</button></div>
      </div><div id="gm-fb" aria-live="polite"></div></section>`;
    const on = (s, f) => { const x = el.querySelector(s); if (x) x.onclick = f; };
    on('#gm-say', () => say(q));
    on('#gm-subon', e => {
      // 顯示文字不重建題目，保留已輸入的字與金額。
      el.querySelector('#gm-text').hidden = false;
      e.currentTarget.hidden = true;
      el.querySelector('#gm-in')?.focus({ preventScroll: true });
    });
    on('#gm-unsure', () => answer(null, true));
    if (q.kind === 'choice') el.querySelectorAll('[data-o]').forEach(b => b.onclick = () => answer(q.opts[+b.dataset.o]));
    if (q.kind === 'cash') {
      let paid = 0; const show = () => { el.querySelector('#gm-paid').textContent = '¥' + paid.toLocaleString('en-US'); };
      el.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { paid += +b.dataset.c; show(); });
      on('#gm-clear', () => { paid = 0; show(); });
      on('#gm-pay', () => answer({ paid }));
    }
    if (q.kind === 'type') {
      const inp = el.querySelector('#gm-in'); on('#gm-ok', () => answer({ typed: inp.value }));
      inp.onkeydown = e => {
        if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
        e.preventDefault();  // 回饋取得焦點後，這次 Enter 不可再觸發「下一題」。
        answer({ typed: inp.value });
      };
      setTimeout(() => { try { inp.focus(); } catch (e) { } }, 50);
    }
    if (!text) say(q);
    if (G.free) return;
    if (!G.left) G.left = DIFF[G.d][2] * (q.kind === 'type' ? 2 : 1);
    const tot = DIFF[G.d][2] * (q.kind === 'type' ? 2 : 1), bar = () => { const b = document.getElementById('gm-bar'); if (b) b.style.width = Math.max(0, G.left / tot * 100) + '%'; };
    bar();
    G.tm = setInterval(() => {
      if (!document.getElementById('gm-bar')) return stopTimer();
      if (document.hidden) return;
      G.left -= 0.25; bar();
      if (G.left <= 0) answer(null, false, true);
    }, 250);
  }
  function answer(pick, unsure, timeout) {
    if (!G || G.answered) return; G.answered = true; stopTimer();
    const q = G.qs[G.i];
    let ok = false;
    if (pick && q.kind === 'choice') ok = !!pick.ok;
    if (pick && q.kind === 'cash') ok = pick.paid === q.price;
    if (pick && q.kind === 'type') ok = typedOK(q, pick.typed || '');
    const sec = Math.max(0, Math.ceil(G.left));
    if (ok) { G.streak++; G.maxStreak = Math.max(G.maxStreak, G.streak); G.right++; G.score += 10 * mult(G.streak) + sec; if (window.Learn && q.learn) Learn.right(q.learn.id, { src: 'game' }); }
    else {
      G.streak = 0; if (!unsure) G.hearts--;
      if (window.Learn && q.learn && Learn.record(q.learn.id, 0, { src: 'game', item: q.learn })) G.added++;
    }
    G.el.querySelectorAll('.gm-o,.gm-c,#gm-pay,#gm-ok,#gm-unsure,#gm-clear,#gm-in,#gm-subon').forEach(b => b.disabled = true);
    if (q.kind === 'choice') G.el.querySelectorAll('[data-o]').forEach(b => { const o = q.opts[+b.dataset.o]; if (o.ok) b.classList.add('ok'); else if (o === pick) b.classList.add('ng'); });
    // 回饋：一定給原因
    let why = '';
    if (q.kind === 'choice') {
      why = `<p>店員問的是：<b>${esc(q.zh)}</b></p><p class="jp" lang="ja">${App.ruby(q.say, q.sayKana)}</p>`;
      if (!ok && pick && pick.of) why += `<p>你選的「<span class="jp">${esc(pick.a[0])}</span>」是用來回答「${esc(pick.of)}」，這裡對不上。</p>`;
      why += `<p>✅ 正確：<b class="jp" lang="ja">${App.ruby(q.ans[0], q.ans[2])}</b>（${esc(q.ans[1])}）</p>`;
      if (q.alts.length) why += `<details><summary>店員也可能這樣說（${q.alts.length} 種）</summary><ul>${q.alts.map(v => `<li class="jp" lang="ja">${App.ruby(v[0], v[1])}</li>`).join('')}</ul></details>`;
    } else if (q.kind === 'cash') {
      const notes = SOUND_NOTE.filter(([re]) => re.test(numKana(q.base || q.price))).map(x => x[1]);
      why = `<p class="jp">${esc(q.say)}</p><p>${q.base ? `未稅 ¥${q.base.toLocaleString('en-US')} × 1.1 = ` : '＝'}<b>¥${q.price.toLocaleString('en-US')}</b>${!ok && pick ? `；你付了 ¥${pick.paid.toLocaleString('en-US')}` : ''}</p>${!ok && notes.length ? `<p class="muted">容易聽錯：${esc(notes.slice(0, 2).join('；'))}</p>` : ''}`;
    } else {
      why = `<p class="jp" lang="ja"><b>${App.ruby(q.say, q.sayKana)}</b><small>${esc(q.roma)}</small></p><p>${esc(q.zh)}${q.when ? `<small class="muted">　${esc(q.when)}</small>` : ''}</p>${!ok && pick && pick.typed ? `<p class="muted">你打的：${esc(pick.typed)}</p>` : ''}`;
    }
    const head = ok ? `✓ 答對！${mult(G.streak) > 1 ? `連擊 ×${mult(G.streak)}` : ''}` : unsure ? '🤔 先看答案（不扣心，已加入複習）' : timeout ? '⏰ 時間到，扣 1 顆心' : '✗ 不對，扣 1 顆心';
    const last = G.hearts <= 0 || G.i >= G.qs.length - 1;
    G.el.querySelector('#gm-fb').innerHTML = `<div class="gm-fb ${ok ? 'ok' : 'ng'}"><p class="gm-fbh">${head}</p>${why}<button type="button" class="btn" id="gm-next">${last ? '看結果' : '下一題 ›'}</button></div>`;
    if (App.sfx) try { App.sfx(ok ? 'ok' : 'ng'); } catch (e) { }
    const nx = G.el.querySelector('#gm-next'); nx.onclick = () => { if (last) return finish(); G.i++; G.left = 0; showQ(); };
    try { nx.focus({ preventScroll: true }); G.el.querySelector('.gm-fb').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) { }
  }
  function finish() {
    stopTimer();
    const k = resultKey(G.g, G.d, G.free), gs = GS(), prev = gs.best[k] || 0, nb = G.score > prev;
    if (nb) gs.best[k] = G.score;
    gs.plays = (gs.plays || 0) + 1;
    const ratio = G.right / G.qs.length, stars = !G.right ? 0 : G.hearts <= 0 ? (ratio >= 0.5 ? 1 : 0) : ratio >= 0.9 ? 3 : ratio >= 0.7 ? 2 : 1;
    const r = App.reward('game:' + G.g + ':' + G.d, stars, G.def.name);
    App.save();
    G.el.innerHTML = `<section class="gm gm-end">
      <h1>${G.hearts <= 0 ? '💔 心用完了' : '🎉 完成一局'}</h1>
      <p class="gm-stars">${['再試一次', '過關', '很好', '完美'][stars] || ''}</p>
      <p class="gm-big">${G.score} 分${nb ? '<em>新紀錄！</em>' : `<small>最佳 ${prev}</small>`}</p>
      <ul class="gm-stat"><li>答對 <b>${G.right}／${G.qs.length}</b></li><li>最多連續答對 <b>${G.maxStreak}</b></li><li>放進複習 <b>${G.added}</b> 個</li>${r && r.gained ? `<li>+${r.gained} XP</li>` : ''}</ul>
      ${G.added ? '<p class="muted">答錯或不確定的題目已加入「練習 › 複習」。</p>' : ''}
      <div class="gm-row"><button type="button" class="btn" id="gm-again">🔁 再玩一局</button><button type="button" class="btn ghost" id="gm-hub">🎮 回遊戲區</button>${G.added ? '<button type="button" class="btn ghost" id="gm-rev">📌 去複習</button>' : ''}</div>
    </section>`;
    const p = { g: G.g, d: G.d, free: G.free, quiet: G.quiet }; if (G.scene) p.s = G.scene;
    G.el.querySelector('#gm-again').onclick = () => renderGame(G.el, p);
    G.el.querySelector('#gm-hub').onclick = () => App.go('games');
    const rv = G.el.querySelector('#gm-rev'); if (rv) rv.onclick = () => App.go('review');
  }
  document.addEventListener('routechange', e => { if (!e.detail || e.detail.name !== 'game') stopTimer(); });

  window.Games = { numKana, typedOK, orderQs, cashQs, dictQs, GAMES };
  App.register('games', { title: '遊戲', icon: '🎮', nav: true, navOrder: 3, render: renderHub });
  App.register('game', { title: '遊戲', icon: '🎮', navParent: 'games', render: (el, p) => renderGame(el, p || {}) });
})();
