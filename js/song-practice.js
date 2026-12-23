/* 練這首（路由 song-practice，params {id}）：歌曲頁「練習」按鈕打開的頁面
   聽力填空 用官方播放器放原唱的那一句，挖掉一個字，四選一；沒聽出來的字放回複習
   跟著念   瀏覽器語音辨識把聲音轉成文字，和歌詞比讀音，算出百分比並標出沒對上的字（不是逐音分析，畫面要講明）
   背單字   Reader.study（還不會的先出，背完馬上考）
   文法     這首用到的句型（意思、接續、歌詞裡的句子）和動詞・形容詞變化
   學習成效 每一項的最近成績，加上常聽錯的字、念不清楚的句子
   成績存在這首歌自己的資料 s.pr；不算進每日進度，沒有倒數、不扣分。歌詞只存在使用者裝置，本檔不含任何歌詞。
   純計算（SongPractice.cloze／compare／lineEnd…）不碰畫面，由 tools/test-song-page.mjs 測試 */
(function () {
  'use strict';
  const esc = App.esc, toast = App.toast;
  const N_CLOZE = 10, SRC = '🎵 歌曲';
  const shuf = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const SR = () => window.SpeechRecognition || window.webkitSpeechRecognition || null;

  /* ---------------- 純計算 ---------------- */
  // 比對用的讀音：片假名→平假名、去掉長音和符號；同音的 づ／ず、ぢ／じ、を／お 視為一樣
  const SAME = { 'づ': 'ず', 'ぢ': 'じ', 'を': 'お', 'ゔ': 'ぶ' };
  const kanaKey = s => String(s || '').replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60)).replace(/[^ぁ-ゖ]/g, '').replace(/[づぢをゔ]/g, c => SAME[c]);
  const tokKana = t => (t && !t.sym ? kanaKey(t.kana || t.s) : '');
  const rowKana = row => (row || []).map(tokKana).join('');
  const lineKey = s => String(s || '').normalize('NFKC').replace(/[\s\p{P}\p{S}]/gu, '');

  // 逐字對齊（最長共同順序）：回傳 want 每個字有沒有對上
  function align(want, got) {
    const n = want.length, m = got.length, T = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) T[i][j] = want[i] === got[j] ? T[i + 1][j + 1] + 1 : Math.max(T[i + 1][j], T[i][j + 1]);
    const hit = new Array(n).fill(false);
    for (let i = 0, j = 0; i < n && j < m;) { if (want[i] === got[j]) { hit[i] = true; i++; j++; } else if (T[i + 1][j] >= T[i][j + 1]) i++; else j++; }
    return hit;
  }
  // 念的和歌詞比：want＝這句的詞（tokenize 結果）、heard＝辨識到的幾種寫法（已斷詞）
  // 分數＝對上的音 ×2 ÷（歌詞的音＋念出來的音）；多念、少念都會扣。ok：每個詞有沒有念清楚（null＝不列入，例如英文）
  function compare(want, heards) {
    const ks = want.map(tokKana), W = ks.join('');
    let best = null;
    (heards || []).forEach((row, k) => {
      const H = rowKana(row); if (!W || !H) return;
      const hit = align(W, H), n = hit.filter(Boolean).length, pct = Math.round(200 * n / (W.length + H.length));
      if (!best || pct > best.pct) best = { pct, hit, k };
    });
    if (!best) return { pct: 0, ok: ks.map(k => (k ? false : null)), k: -1 };
    let at = 0;
    const ok = ks.map(k => { if (!k) return null; let n = 0; for (let i = 0; i < k.length; i++) if (best.hit[at + i]) n++; at += k.length; return n / k.length >= .6; });
    return { pct: best.pct, ok, k: best.k };
  }
  const word = pct => (pct >= 85 ? '很清楚' : pct >= 65 ? '大部分聽得懂' : '再慢慢念一次');

  // 這句唱到哪裡：有寫結束時間就用它，不然到下一句開始；間奏很長時照字數估，不要放一大段沒歌詞的音樂
  function lineEnd(lines, i, dur, kanaN) {
    const l = lines[i]; if (!l || l.t == null) return null;
    if (l.e != null) return l.e;
    let e = dur > l.t ? dur : l.t + 8;
    for (let k = i + 1; k < lines.length; k++) if (lines[k].t != null && lines[k].t > l.t) { e = lines[k].t; break; }
    return Math.min(e, l.t + Math.max(5, 2 + (kanaN || 12) * .45));
  }

  // 出題：每句挖一個「整個詞」。words(i) → 這句可以考的詞 [{it, s（歌詞裡的寫法）, kana, pos}]；rank(it) 越小越先考
  function cloze(lines, words, rank, n) {
    const rows = lines.map((l, i) => ({ l, i })).filter(({ l }) => l.t != null && l.jp), all = new Map(), seen = new Set(), qs = [], used = new Set();
    rows.forEach(r => { r.w = words(r.i).filter(w => w.s && w.kana && r.l.jp.split(w.s).length === 2); r.w.forEach(w => { if (!all.has(w.s)) all.set(w.s, w); }); });
    const cand = [];
    shuf(rows).forEach(r => { const k = lineKey(r.l.jp); if (seen.has(k)) return; seen.add(k); shuf(r.w).forEach(w => cand.push({ i: r.i, w, r: rank(w.it) })); });   // 副歌重複的句子只出一次
    cand.sort((a, b) => a.r - b.r);
    const lineUsed = new Set();
    for (const c of cand) {
      if (qs.length >= n) break;
      const w = c.w, jp = lines[c.i].jp, k = kanaKey(w.kana);
      if (used.has(w.it.id) || lineUsed.has(c.i)) continue;
      const ks = new Set([k]), opts = [w];
      // 錯的選項從同一首歌挑：詞性相同、長度接近的先；讀音一樣的、這句看得到的、互相包含的都不要
      shuf([...all.values()]).map(x => [(x.pos === w.pos ? 0 : 3) + Math.abs(kanaKey(x.kana).length - k.length), x]).sort((a, b) => a[0] - b[0]).forEach(([, x]) => {
        const xk = kanaKey(x.kana);
        if (opts.length >= 4 || !xk || ks.has(xk) || x.it.id === w.it.id || jp.includes(x.s) || xk.includes(k) || k.includes(xk)) return;
        ks.add(xk); opts.push(x);
      });
      if (opts.length < 3) continue;
      used.add(w.it.id); lineUsed.add(c.i);
      const p = jp.indexOf(w.s);
      qs.push({ i: c.i, it: w.it, s: w.s, kana: w.kana, before: jp.slice(0, p), after: jp.slice(p + w.s.length), opts: shuf(opts.map(o => ({ s: o.s, kana: o.kana }))) });
    }
    return shuf(qs);
  }

  /* ---------------- 成績（存在歌曲資料） ---------------- */
  const PR = s => { const p = s.pr && typeof s.pr === 'object' ? s.pr : (s.pr = {}); p.c = Array.isArray(p.c) ? p.c : []; p.miss = p.miss || {}; p.say = p.say || {}; return p; };
  // 給畫面用的摘要
  function stats(s, words, grams, level) {
    const p = PR(s), pct = a => Math.round(100 * a[1] / a[2]), says = Object.values(p.say).map(x => x[0]);
    const okN = L => L.filter(x => level(x.id) === 'ok').length;
    return {
      hear: p.c.length ? pct(p.c[p.c.length - 1]) : null, hears: p.c.slice(-4).map(pct),
      say: says.length ? Math.round(says.reduce((a, b) => a + b, 0) / says.length) : null, sayN: says.length,
      word: [okN(words), words.length], gram: [okN(grams), grams.length],
      miss: Object.entries(p.miss).filter(([, v]) => v[0] > 0).sort((a, b) => b[1][0] - a[1][0]).slice(0, 5).map(([id, v]) => ({ id, n: v[0], jp: v[1], kana: v[2], zh: v[3] })),
      weak: Object.entries(p.say).filter(([, v]) => v[0] < 65).sort((a, b) => a[1][0] - b[1][0]).slice(0, 3).map(([key, v]) => ({ key, pct: v[0] }))
    };
  }

  window.SongPractice = { kanaKey, align, compare, cloze, lineEnd, stats, lineKey };

  /* ---------------- 頁面 ---------------- */
  App.register('song-practice', {
    title: '練這首', icon: '🎶', nav: false, navParent: 'games',
    render(el, params) { const id = (params || {}).id; if (!id) { App.go('songs'); return; } open(el, id); }
  });

  // 自己的程度排前面（和「本曲單字」同一個排法），字面相同但不確定的放最後
  function byLevel(sum) {
    const u = JPText.userLv ? JPText.userLv() : 0, N = { N5: 1, N4: 2, N3: 3, N2: 4, N1: 5 }, rk = g => (g.conf === 'ref' ? 100 : 0) + (JPText.lvRank ? JPText.lvRank(g.gram.lv, u) : N[g.gram.lv] || 9);
    return sum.slice().sort((a, b) => rk(a) - rk(b));
  }
  async function open(el, id) {
    el.innerHTML = '<p class="center muted rd-load">準備練習中…</p>';
    const ld = el.firstElementChild, s = await Songs.get(id);
    if (!ld.isConnected) return;
    if (!s || !s.lines.length) { el.innerHTML = '<div class="panel center"><p>這首歌還沒有歌詞，加上歌詞才能練習。</p><button class="btn primary" type="button">回歌曲</button></div>'; el.querySelector('button').onclick = () => (s ? App.backTo('song', { id }) : App.backTo('songs')); return; }
    const texts = s.lines.map(l => l.jp), all = texts.join('\n');
    await JPText.ready(true);
    if (JPText.lyricLex) await JPText.lyricLex();
    if (!ld.isConnected) return;
    const X = { id, s, texts, tokens: [], words: [], P: null, stop: null, armed: false, rec: null, release: null, dead: false, view: 'hub' };
    const cut = () => { X.sl = null; X.tokens = texts.map(t => JPText.tokenize(t)); X.words = Reader.vocabList(X.tokens, texts, s.title, SRC, 50).items; };   // 和歌曲頁「本曲單字」同一份
    cut();
    X.grams = [];
    el.innerHTML = '<div class="sp"><div class="sp-body"></div><div class="sg-media sp-media" hidden></div></div>';
    X.root = el.firstElementChild; X.body = X.root.firstElementChild; X.media = X.root.lastElementChild;
    X.timer = setInterval(() => tick(X), 80);
    hub(X);
    if (JPText.needsEnrich(all)) JPText.enrich(all).then(() => { if (!X.dead && X.view === 'hub') { cut(); hub(X); } }).catch(() => { });   // 延伸詞典較慢，先給畫面再補
    if (window.GrammarUI) GrammarUI.ready().then(sys => {
      if (X.dead) return;
      X.sys = sys; X.gram = byLevel(sys.annotateSong(texts).summary);
      X.grams = X.gram.filter(g => g.conf !== 'ref').map(g => { const c = sys.card(g.id) || {}, ex = (c.examples || [])[0]; return { id: Learn.idOf(g.id) || g.id, type: 'grammar', jp: g.gram.pat, zh: g.gram.zh, lv: g.gram.lv, source: SRC + ' 文法', ex: ex ? [{ jp: ex[0], zh: ex[1] || '' }] : [] }; });
      if (X.view === 'hub') hub(X);
    }).catch(() => { X.gramErr = true; if (X.view === 'hub') hub(X); });
  }
  function close(X) {
    if (X.dead) return; X.dead = true;
    clearInterval(X.timer); stopMic(X); if (X.release) X.release();
    try { X.P && X.P.destroy(); } catch (e) { }
  }

  /* ---------- 播放器：和歌曲頁同一個（官方 YouTube 內嵌或自己的音檔），進到要播的練習才載入 ---------- */
  const canPlay = X => ['yt', 'url', 'file'].includes(X.s.src.type) && X.s.lines.some(l => l.t != null);
  function player(X) { if (!X.P && canPlay(X)) X.P = Songs.player(X.media, X.s, () => { }); X.media.hidden = !X.P; return X.P; }
  function tick(X) {
    if (!X.root.isConnected) return close(X);
    const P = X.P; if (!P) return;
    if (X.want && P.linked()) { const w = X.want; X.want = null; playLine(X, w.i, w.rate); return; }   // 第一次打開時等播放器載入好再播
    if (!X.stop) return;
    const t = P.time();
    if (!X.armed) { if (P.playing() && t >= X.stop.a - 1 && t < X.stop.b) { X.armed = true; mark(X, X.stop); } return; }   // 剛跳過去時播放器可能還回報舊的時間
    if (t >= X.stop.b) { P.pause(); X.stop = null; mark(X, false); }
  }
  const mark = (X, on) => X.body.querySelectorAll('[data-play]').forEach(b => b.classList.toggle('on', !!on && +b.dataset.play === on.i));
  function playLine(X, i, rate) {
    const P = player(X); if (!P || X.s.lines[i].t == null) return;
    if (P.bad && P.bad()) { toast('這部影片在這裡播不了，可以在歌曲頁換一個版本'); return; }
    stopMic(X); App.stopSpeak && App.stopSpeak(); mark(X, false);
    if (P.linked && !P.linked()) { X.want = { i, rate }; return; }
    const a = X.s.lines[i].t, b = lineEnd(X.s.lines, i, P.dur(), rowKana(X.tokens[i]).length);
    X.stop = { i, a, b: b + .25 }; X.armed = false;
    P.rate(rate || 1); P.seek(Math.max(0, a - .2)); P.play();
  }
  function hush(X) { X.stop = X.want = null; if (X.P) X.P.pause(); App.stopSpeak && App.stopSpeak(); stopMic(X); mark(X, false); }

  // 進到其中一項：手機返回鍵和左上 ← 先回這一頁的選單
  function enter(X, view) {
    X.view = view; if (X.release) X.release();
    X.release = App.guardBack ? App.guardBack(() => hub(X), () => close(X)) : null;
    try { window.scrollTo(0, 0); } catch (e) { }
  }

  /* ---------- 選單＋學習成效 ---------- */
  // 只換成績那一格：歌詞、時間、中文以資料庫裡最新的為準，不要用這一頁打開時的舊資料蓋掉
  const save = X => Songs.get(X.id).then(f => { if (!f) return; f.pr = X.s.pr; return Songs.put(f); }).catch(() => toast('沒有存到，請確認裝置空間'));
  function hub(X) {
    if (X.dead) return;
    hush(X); X.view = 'hub'; X.media.hidden = true; if (X.release) { X.release(); X.release = null; }
    const S = stats(X.s, X.words, X.grams, id => Learn.level(Learn.idOf(id) || id)), timed = canPlay(X);
    const IC = { cloze: 'speaker', say: 'mic', word: 'cards', gram: 'grammar' };
    const row = (m, name, tip, val, pct, off) => `<button type="button" class="sp-row" data-m="${m}"${off ? ' disabled' : ''}>${App.ico(IC[m])}<span><b>${name}</b><small>${tip}</small>${pct == null ? '' : `<i class="sp-bar" aria-hidden="true"><i style="width:${pct}%"></i></i>`}</span><span class="sp-v">${val}</span></button>`;
    const share = a => (a[1] ? Math.round(100 * a[0] / a[1]) : null);
    const any = S.hear != null || S.sayN;
    X.body.innerHTML = `<h2 class="rd-h2" lang="ja">${esc(X.s.title)}</h2>
      <div class="sp-list">
        ${row('cloze', '聽力填空', timed ? '聽原唱的一句，選出少掉的字' : X.s.src.type === 'tts' ? '這首還沒有音源，先在歌曲頁加上' : '歌詞還沒有時間，先在歌曲頁「⋯ → 調時間」', S.hear == null ? '' : S.hear + '%', S.hear, !timed)}
        ${row('say', '跟著念', SR() ? '念一句，看哪些字念得清楚' : '這個瀏覽器不能辨識語音，請改用 Chrome、Edge 或 Safari', S.say == null ? '' : S.say + '%', S.say, !SR())}
        ${row('word', '背單字', X.words.length ? '還不會的先出，背完馬上考' : '這首沒有找到適合你程度的單字', X.words.length ? `記住 ${S.word[0]}／${S.word[1]}` : '', share(S.word), !X.words.length)}
        ${row('gram', '文法', X.gram ? (X.gram.length ? '句型的意思、接法，和歌詞裡的句子' : '看動詞和形容詞的變化') : X.gramErr ? '文法資料載入失敗，請確認網路' : '載入中…', X.grams.length ? `記住 ${S.gram[0]}／${S.gram[1]}` : '', share(S.gram), !X.gram)}
      </div>
      <section class="sp-sum"><h3>學習成效</h3>
        ${any ? '' : '<p class="muted">練過之後，這裡會列出常聽錯的字和念不清楚的句子。</p>'}
        ${S.hears.length > 1 ? `<p>聽力填空最近 ${S.hears.length} 次：<b>${S.hears.map(x => x + '%').join(' → ')}</b></p>` : ''}
        ${S.sayN ? `<p>念過 <b>${S.sayN}</b> 句，平均 <b>${S.say}%</b></p>` : ''}
        ${S.miss.length ? `<h4>常聽錯的字<small class="muted">已放進複習</small></h4><ul class="rows">${S.miss.map(w => `<li class="wr"><span class="wr-t"><b lang="ja">${JPText.ruby(w.jp, w.kana)}</b><span>${esc(w.zh)}</span></span><button type="button" class="rd-say" data-say="${esc(w.kana || w.jp)}" aria-label="聽讀音">${App.ico('speaker')}</button></li>`).join('')}</ul>` : ''}
        ${S.weak.length ? `<h4>念不清楚的句子</h4><ul class="sp-ul">${S.weak.map(w => { const i = X.texts.findIndex(t => lineKey(t) === w.key); return i < 0 ? '' : `<li><button type="button" class="sp-ln" data-line="${i}" lang="ja">${esc(X.texts[i])}</button><small>${w.pct}%</small></li>`; }).join('')}</ul>` : ''}
      </section>`;
    X.body.querySelectorAll('[data-m]').forEach(b => b.onclick = () => ({ cloze: () => startCloze(X), say: () => say(X), gram: () => gram(X), word: () => Reader.study(X.words, BACK(X)) })[b.dataset.m]());
    X.body.querySelectorAll('[data-say]').forEach(b => b.onclick = () => App.speak(b.dataset.say, .85));
    X.body.querySelectorAll('[data-line]').forEach(b => b.onclick = () => (SR() ? say(X, +b.dataset.line) : 0));
  }
  const BACK = X => ({ route: 'song-practice', params: { id: X.id }, label: '回這首的練習' });

  /* ---------- 聽力填空 ---------- */
  function startCloze(X) {
    const mine = new Set(X.words.map(w => w.id)), rk = { no: 0, new: 1, mid: 2, ok: 3 };
    const words = i => Reader.vocabList([X.tokens[i]], [X.texts[i]], X.s.title, SRC, 99, true).items.map(it => { const t = X.tokens[i].find(t => t.s === it.exw); return { it, s: it.exw, kana: t ? t.kana || t.s : it.kana, pos: it.pos }; });
    const qs = cloze(X.s.lines, words, it => rk[Learn.level(Learn.idOf(it.id) || it.id)] + (mine.has(it.id) ? 0 : 4), N_CLOZE);
    if (qs.length < 3) { toast('這首可以出題的句子太少'); return; }
    enter(X, 'cloze'); X.q = { qs, k: 0, ok: 0, wrong: [] };
    ask(X);
  }
  function ask(X) {
    const Q = X.q, q = Q.qs[Q.k], n = Q.qs.length, zh = X.s.lines[q.i].zh;
    X.body.innerHTML = `<div class="ac-top"><div class="ac-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${n}" aria-valuenow="${Q.k}"><div style="width:${Math.round(100 * Q.k / n)}%"></div></div><span class="ac-n">${Q.k + 1}／${n}</span></div>
      <p class="sp-line" lang="ja">${JPText.rubyText(q.before, true)}<span class="sp-gap">？</span>${JPText.rubyText(q.after, true)}</p>
      <div class="sp-act"><button type="button" class="btn" data-slow>慢一點</button><button type="button" class="btn primary" data-play="${q.i}">播這句</button></div>
      <div class="ac-opts grid sp-opts">${q.opts.map((o, i) => `<button type="button" class="btn" data-o="${i}" lang="ja">${JPText.ruby(o.s, o.kana)}</button>`).join('')}</div>
      <div class="ac-fb" aria-live="polite"></div>`;
    X.body.querySelector('[data-play]').onclick = () => playLine(X, q.i);
    X.body.querySelector('[data-slow]').onclick = () => playLine(X, q.i, .75);
    X.body.querySelectorAll('[data-o]').forEach(b => b.onclick = () => {
      const good = q.opts[+b.dataset.o].s === q.s;
      X.body.querySelectorAll('[data-o]').forEach(x => { x.disabled = true; if (q.opts[+x.dataset.o].s === q.s) x.classList.add('ok'); });
      if (!good) b.classList.add('ng');
      const p = PR(X.s), id = Learn.idOf(q.it.id) || q.it.id, m = p.miss[id];
      if (good) { Q.ok++; if (m && --m[0] <= 0) delete p.miss[id]; }
      else {
        Q.wrong.push(q.it); p.miss[id] = [(m ? m[0] : 0) + 1, q.it.jp, q.it.kana || '', q.it.zh || ''];
        const t = new Date(); t.setHours(24, 0, 0, 0);
        Learn.record(id, 0, { src: SRC, item: q.it, type: 'vocab', retryAt: t.getTime() });   // 沒聽出來 → 回到複習；聽對不代表知道意思，所以不記成「會了」
      }
      const g = X.body.querySelector('.sp-gap'); g.innerHTML = JPText.ruby(q.s, q.kana); g.classList.add(good ? 'ok' : 'ng');
      const fb = X.body.querySelector('.ac-fb'); fb.className = 'ac-fb ' + (good ? 'ok' : 'ng');
      fb.innerHTML = `<p>${good ? '答對了' : '答案是「' + esc(q.s) + '」'}</p>${good ? '' : '<small class="ac-later">已放進複習</small>'}<div class="ac-exp"><span lang="ja">${JPText.ruby(q.it.jp, q.it.kana)}</span><small>${esc(q.it.zh || '')}</small>${zh ? `<small>這句：${esc(zh)}</small>` : ''}</div>
        <button type="button" class="btn primary block" data-next>${Q.k + 1 < n ? '下一題' : '看結果'}</button>`;
      const nx = fb.querySelector('[data-next]'); nx.onclick = () => { if (++Q.k < n) ask(X); else endCloze(X); }; try { nx.focus({ preventScroll: true }); } catch (e) { }
    });
    playLine(X, q.i);
  }
  function endCloze(X) {
    const Q = X.q, n = Q.qs.length, p = PR(X.s), was = p.c.length ? p.c[p.c.length - 1] : null;
    p.c = p.c.concat([[Date.now(), Q.ok, n]]).slice(-10);
    save(X); hub(X);
    const r = Q.ok / n;
    App.showResult({ title: '聽力填空', stars: r >= .9 ? 3 : r >= .7 ? 2 : r > 0 ? 1 : 0, correct: Q.ok, total: n, wrong: Q.wrong, prev: was ? Math.round(100 * was[1] / was[2]) : null, ok: '好' });
  }

  /* ---------- 跟著念 ---------- */
  function sayLines(X) {
    if (X.sl) return X.sl;
    const seen = new Set();
    return (X.sl = X.texts.map((t, i) => i).filter(i => {
      const k = lineKey(X.texts[i]), n = rowKana(X.tokens[i]).length, latin = (X.texts[i].match(/[A-Za-z]/g) || []).length;
      if (n < 3 || n > 45 || latin > n || seen.has(k)) return false; seen.add(k); return true;   // 英文為主的句子不考
    }));
  }
  function stopMic(X) { const r = X.rec; X.rec = null; if (r) { r.onresult = r.onerror = r.onend = null; try { r.abort(); } catch (e) { } } }
  function say(X, at) {
    const L = sayLines(X); if (!L.length) { toast('這首沒有適合念的日文句子'); return; }
    let k = at == null ? L.findIndex(i => !PR(X.s).say[lineKey(X.texts[i])]) : L.findIndex(i => lineKey(X.texts[i]) === lineKey(X.texts[at]));   // 從還沒念過的開始
    if (k < 0) k = 0;
    enter(X, 'say');
    const show = () => {
      hush(X);
      const i = L[k], l = X.s.lines[i], row = X.tokens[i], key = lineKey(l.jp), old = PR(X.s).say[key], orig = canPlay(X) && l.t != null;
      if (orig) player(X);
      const line = res => row.map((t, j) => { const h = t.kana ? JPText.ruby(t.s, t.kana) : esc(t.s), o = res ? res.ok[j] : null; return o == null ? h : `<button type="button" class="sp-w ${o ? 'ok' : 'ng'}" data-w="${esc(t.kana || t.s)}">${h}</button>`; }).join('');
      X.body.innerHTML = `<div class="ac-top"><div class="ac-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${L.length}" aria-valuenow="${k + 1}"><div style="width:${Math.round(100 * (k + 1) / L.length)}%"></div></div><span class="ac-n">${k + 1}／${L.length}</span></div>
        <p class="sp-line" lang="ja">${line(null)}</p>${l.zh ? `<p class="sp-zh muted">${esc(l.zh)}</p>` : ''}
        <div class="sp-act">${orig ? `<button type="button" class="btn" data-play="${i}">聽原唱</button>` : ''}<button type="button" class="btn" data-tts>聽讀音</button></div>
        <div class="sp-res" aria-live="polite">${old ? `<p class="muted">上次 ${old[0]}%</p>` : ''}</div>
        <button type="button" class="sp-mic" aria-describedby="spMic">${App.ico('mic')}</button><p class="muted sp-mict" id="spMic">按一下，用念的，不用唱</p><span data-hint="跟著念：聲音會交給瀏覽器的語音服務轉成文字，再和歌詞比對。本站不存錄音。" hidden></span>
        <div class="sp-act"><button type="button" class="btn" data-step="-1"${k ? '' : ' disabled'}>上一句</button><button type="button" class="btn" data-step="1"${k + 1 < L.length ? '' : ' disabled'}>下一句</button></div>`;
      const q = x => X.body.querySelector(x), mic = q('.sp-mic'), res = q('.sp-res'), mt = q('.sp-mict');
      mic.setAttribute('aria-label', '換我念');
      if (orig) q('[data-play]').onclick = () => playLine(X, i);
      q('[data-tts]').onclick = () => { hush(X); App.speak(l.jp, .85); };
      X.body.querySelectorAll('[data-step]').forEach(b => b.onclick = () => { k += +b.dataset.step; show(); });
      const idle = () => { if (mic.isConnected) { mic.classList.remove('on'); mt.textContent = '再念一次'; } };
      mic.onclick = () => {
        if (X.rec) { try { X.rec.stop(); } catch (e) { } return; }   // 再按一次＝念完了
        hush(X);
        const r = new (SR())(); let got = false; X.rec = r;
        r.lang = 'ja-JP'; r.interimResults = false; r.maxAlternatives = 3;
        mic.classList.add('on'); mt.textContent = '正在聽…念完再按一下';
        r.onresult = e => {
          got = true;
          const T = [...e.results[0]].map(x => x.transcript), c = compare(row, T.map(t => JPText.tokenize(t)));
          PR(X.s).say[key] = [c.pct, Date.now()]; save(X);
          q('.sp-line').innerHTML = line(c);
          const ng = c.ok.filter(o => o === false).length;
          res.innerHTML = `<p class="sp-score sc"><b>${c.pct}<small>%</small></b><span>${word(c.pct)}</span></p><p class="muted">手機聽到：<span lang="ja">${esc(T[Math.max(0, c.k)] || '')}</span></p>${ng ? '<p class="muted">紅色沒對上，點一下聽讀音</p>' : ''}`;
          X.body.querySelectorAll('.sp-w').forEach(b => b.onclick = () => App.speak(b.dataset.w, .8));
        };
        r.onerror = e => { got = true; res.innerHTML = `<p>${/not-allowed|service/.test(e.error) ? '沒有麥克風權限，請在瀏覽器設定裡允許。' : e.error === 'network' ? '語音辨識要連網路，請確認連線。' : '沒聽清楚，再念一次。'}</p>`; };
        r.onend = () => { if (X.rec === r) X.rec = null; if (!got && res.isConnected) res.innerHTML = '<p>沒聽到聲音，再念一次。</p>'; idle(); };
        try { r.start(); } catch (e) { X.rec = null; idle(); }
      };
    };
    show();
  }

  /* ---------- 文法 ---------- */
  function gram(X) {
    enter(X, 'gram');
    const orig = canPlay(X), F = JPText.FORM_ZH || {}, seen = new Set(), forms = [];
    if (orig) player(X);
    X.tokens.forEach((row, i) => row.forEach(t => {
      if (!/^(v|i|na)$/.test(t.pos || '') || !t.form || !F[t.form] || !t.base || t.base === t.s || seen.has(t.s) || /^（/.test(JPText.gloss(t) || '')) return;   // 只當文法用的（いた、出した…）上面的句型已經有
      seen.add(t.s); forms.push({ t, i });
    }));
    const lineHTML = (i, mark) => { const l = X.s.lines[i], h = mark && l.jp.includes(mark) ? l.jp.split(mark).map(x => JPText.rubyText(x, true)).join(`<mark>${JPText.rubyText(mark, true)}</mark>`) : JPText.rubyText(l.jp, true); return `<div class="sp-gl">${orig && l.t != null ? `<button type="button" class="rd-say" data-play="${i}" aria-label="播這句">▶</button>` : ''}<div><p lang="ja">${h}</p>${l.zh ? `<small class="muted">${esc(l.zh)}</small>` : ''}</div></div>`; };
    const hits = X.sys.annotateSong(X.texts).lines;
    const may = X.gram.filter(g => g.conf === 'ref');
    const sec = L => L.map(g => { const c = X.sys.card(g.id) || {}, lv = Learn.level(Learn.idOf(g.id) || g.id), i = g.lines[0], h = (hits[i].hits || []).find(x => x.ids.includes(g.id)), ref = g.conf === 'ref';
        return `<section class="sp-g"><h3>${Learn.bar(g.gram.lv, g.gram.id, { k: lv })}<span lang="ja">${esc(g.gram.pat)}</span></h3><p>${esc(g.gram.zh)}</p>${c.conn ? `<p class="muted">接法：${esc(c.conn)}</p>` : ''}${lineHTML(i, h && h.text)}
          <button type="button" class="btn sm" data-card="${esc(g.id)}"${ref ? ' data-ref="1"' : ''}>例句和易混淆</button></section>`; }).join('');
    X.body.innerHTML = `<h2 class="rd-h2">這首用到的文法</h2>
      ${X.grams.length ? `<button type="button" class="btn primary block" data-mem>背 ${Math.min(6, X.grams.length)} 個句型</button>` : ''}
      ${sec(X.gram.filter(g => g.conf !== 'ref'))}
      ${may.length ? `<details class="rd-box"><summary>可能也用到 ${may.length} 個（字面相同，要看前後文）</summary>${sec(may)}</details>` : ''}
      ${forms.length ? `<h2 class="rd-h2">動詞・形容詞的變化</h2><ul class="sp-ul sp-f">${forms.map(({ t }) => `<li><span lang="ja">${JPText.ruby(t.s, t.kana)}</span><small>${esc(F[t.form])}${t.neg && !/否定/.test(F[t.form]) ? '・否定' : ''}</small><span class="sp-b" lang="ja">← ${JPText.ruby(t.base, t.bkana)}</span><small>${esc(JPText.gloss(t) || t.zh || '')}</small></li>`).join('')}</ul>` : ''}`;
    const mem = X.body.querySelector('[data-mem]'); if (mem) mem.onclick = () => App.go('act', { title: '背文法', steps: Learn.memSteps('song-gram', X.grams, { sig: X.id, quiz: X.grams.length >= 4, params: { pool: X.grams } }), back: BACK(X) });
    X.body.querySelectorAll('[data-play]').forEach(b => b.onclick = () => (X.stop && b.classList.contains('on') ? hush(X) : playLine(X, +b.dataset.play)));
    X.body.querySelectorAll('[data-card]').forEach(b => b.onclick = () => { hush(X); GrammarUI.card(b.dataset.card, !!b.dataset.ref); });
  }
})();
