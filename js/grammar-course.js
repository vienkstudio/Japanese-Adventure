/* 文法講義（V3.56.0）：路由 glesson。內容 data/grammar-course.js；各條的接法、例句取自文法庫（MIND.gram／GEX），比較取自 GCMP。
   glesson {lv?} 級數清單；{c:'n5-1'} 一章；{id:'gram:…'} 開那一條所在的章，並捲到那一條（辭典、關聯圖的舊連結）
   章末小考：先考這章的常錯（兩句選自然的），再考各條的意思（選項取自同級別章）；意思題記進 Learn，答錯進複習 */
(function () {
  'use strict';
  const esc = App.esc, LVS = ['N5', 'N4', 'N3', 'N2', 'N1'], N_Q = 8;
  let COURSE = null;
  const lid = id => 'g:' + String(id).replace(/^gram:/, '');

  // 講義原稿 → [{id, lv, no, title, sum, ids, body:[[種類, …]]}]；一條文法只屬於一章：先看點名的，剩下的歸整個分類
  function parse(src, gram) {
    const out = [], by = new Map(gram.map(g => [g.pat + '|' + g.lv, g.id])), taken = new Set(), bad = [], cnt = {};
    let c = null, tb = null;
    src.join('\n').split('\n').forEach(l => {
      l = l.trim(); if (!l) { tb = null; return; }
      const k = l.startsWith('@@') ? '@@' : l[0], v = l.slice(k.length).trim(), cols = v.split('｜').map(s => s.trim());
      if (k !== '|') tb = null;
      if (k === '=') { const lv = v.slice(0, 2), [title, sum] = v.slice(3).split('｜'); cnt[lv] = (cnt[lv] || 0) + 1; c = { id: lv.toLowerCase() + '-' + cnt[lv], lv, no: cnt[lv], title, sum: sum || '', ids: [], cats: [], body: [] }; out.push(c); }
      else if (k === '@') v.split('、').forEach(p => { const id = by.get(p + '|' + c.lv); if (!id || taken.has(id)) bad.push(c.id + ' ' + p); else { taken.add(id); c.ids.push(id); } });
      else if (k === '@@') c.cats = v.split('、');
      else if (k === '!') { tb = { head: cols, rows: [] }; c.body.push(['table', tb]); }
      else if (k === '|' && tb) tb.rows.push(cols);
      else if ('.#*>x'.includes(k)) c.body.push([k, ...cols]);
      else bad.push((c ? c.id : '') + ' 看不懂：' + l);
    });
    out.forEach(x => x.cats.forEach(cat => { const g = gram.filter(y => y.lv === x.lv && y.cat === cat && !taken.has(y.id)); if (!g.length) bad.push(x.id + ' 分類是空的：' + cat); g.forEach(y => { taken.add(y.id); x.ids.push(y.id); }); }));
    return { list: out, bad, miss: gram.filter(g => !taken.has(g.id)).map(g => g.lv + ' ' + g.pat) };
  }
  const sources = ['data/mind/grammar.js','data/mind/grammar-ex.js','data/grammar-course.js'];
  async function load(){
    if(COURSE)return COURSE;
    App.preloadScripts?.(sources);
    for(const file of sources)await App.loadScript(file);
    const P=parse(window.GRAMMAR_COURSE_SRC,window.MIND.gram);
    COURSE={list:P.list,by:new Map(window.MIND.gram.map(g=>[g.id,g]))};
    return COURSE;
  }
  const known = c => c.ids.filter(id => window.Learn && Learn.status(lid(id)) !== 'new').length;
  const chOf = id => COURSE.list.find(c => c.ids.includes(id));
  const lvNow = () => { const l = String(App.profile().lv || '').toUpperCase(); return LVS.includes(l) ? l : 'N5'; };

  /* ---------------- 清單 ---------------- */
  const S = () => { const s = App.state; if (!s.gcourse || typeof s.gcourse !== 'object') s.gcourse = {}; return s.gcourse; };   // {last:{N5:'n5-3'}, read:{'n5-1':時間}}
  const doneCh = c => window.Learn?.lessonDone ? Learn.lessonDone(c.id) : !!(S().read || {})[c.id];   // 和課程頁同一個完成判斷
  function nextOf(lv) { const L = COURSE.list.filter(c => c.lv === lv); return L.find(c => c.id === (S().last || {})[lv] && !doneCh(c)) || L.find(c => !doneCh(c)) || L[0]; }
  function listHTML(lv, tabs) {
    const L = COURSE.list.filter(c => c.lv === lv), nx = nextOf(lv), dn = L.filter(doneCh).length;
    return `<div class="gl-list">${tabs ? `<nav class="tabl" aria-label="級數">${LVS.map(x => `<button type="button" data-glv="${x}"${x === lv ? ' class="on" aria-current="true"' : ''}>${x}</button>`).join('')}</nav>` : ''}
      <p class="ls-sub">${lv} ${App.LV_HINT?.[lv] || ''}講義 · 完成 ${dn}／${L.length} 課</p>
      <div class="rows">${L.map(c => `<button type="button" class="wr" data-gc="${c.id}">${Learn.bar(lv, '', { pct: c.ids.length ? known(c) / c.ids.length * 100 : 0 })}<span class="wr-t"><b>${c.no}. ${esc(c.title)}</b></span><small>${doneCh(c) ? '已完成' : c.ids.length + ' 條'}</small></button>`).join('')}</div>
      <div class="cta"><button type="button" class="btn primary" data-gc="${nx.id}">${dn && dn < L.length ? '繼續' : dn ? '再看一次' : '開始'}：${esc(nx.title)}</button></div>
      <p class="ls-sub">講義由本站自編（AI 協助），還沒經過人工審核。</p></div>`;
  }
  function list(el, lv, tabs, onLv) {
    el.innerHTML = listHTML(lv, tabs);
    if(el.closest?.('.pa-body') && window.Lessons){
      // 課程頁只有一份課程表。講義從這一列翻，每一課裡也有「讀這章講義」
      const box=el.querySelector('.gl-list');
      box.querySelectorAll(':scope > :not(nav)').forEach(n=>n.remove());
      box.insertAdjacentHTML('beforeend',`<div class="rows"><button type="button" class="row" data-gl-all>${App.ico('book')}<span><b>${lv} 文法講義</b><small>${App.LV_HINT?.[lv] || ''}，分章看觀念、表格和例句</small></span>${App.ico('go','wr-go')}</button></div><p class="ls-sub">講義由本站自編（AI 協助），還沒經過人工審核。</p>`);
      Lessons.lead(el,'grammar',COURSE.list.filter(c=>c.lv===lv),lv);
    }
    el.onclick = e => { const b = e.target.closest('[data-glv],[data-gc],[data-gl-all]'); if (!b) return; e.stopPropagation(); if (b.dataset.glAll != null) return App.go('glesson', { lv }); if (b.dataset.glv) { onLv && onLv(b.dataset.glv); return list(el, b.dataset.glv, tabs, onLv); } App.go('glesson', { c: b.dataset.gc }); };
  }

  /* ---------------- 一章 ---------------- */
  const J = /[ぁ-ゖァ-ヺ]/;
  const sayB = t => `<button type="button" class="gl-say" data-say="${esc(t)}" aria-label="播放：${esc(t)}">${App.ico('speaker')}</button>`;
  const ex = (jp, zh) => `<div class="gl-ex"><p><b lang="ja">${window.WordCards?WordCards.line({jp,zh},'文法講義'):esc(jp)}</b><small>${esc(zh || '')}</small></p>${sayB(jp)}</div>`;
  const wrap = t => (J.test(t) ? `<span lang="ja">${esc(t)}</span>` : esc(t));
  const block = b => {
    if (b[0] === 'table') { const T = b[1], n = Math.max(T.head.length, ...T.rows.map(r => r.length)); return `<div class="gl-tw"><table class="ls-tb gl-tb c${n}"><thead><tr>${T.head.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${T.rows.map(r => `<tr>${r.map((c, i) => i ? `<td>${wrap(c)}</td>` : `<th scope="row">${wrap(c)}</th>`).join('')}${'<td></td>'.repeat(Math.max(0, n - r.length))}</tr>`).join('')}</tbody></table></div>`; }
    if (b[0] === '#') return `<h3>${esc(b[1])}</h3>`;
    if (b[0] === '*') return `<p class="ls-key">${esc(b[1])}</p>`;
    if (b[0] === '>') return ex(b[1], b[2]);
    if (b[0] === 'x') return `<div class="gl-fix"><p class="ng"><i>不自然</i><span lang="ja">${esc(b[1])}</span></p><p class="ok"><i>這樣說</i><span lang="ja">${esc(b[2])}</span></p><small>${esc(b[3] || '')}</small></div>`;
    return `<p>${esc(b[1])}</p>`;
  };
  function item(g, C) {
    const M = window.MIND, more = ((M.GEX || {})[g.id] || []).slice(0, 2), inCh = new Set(C.ids);
    const cmp = (M.GCMP || []).filter(x => x[0] === g.id || x[1] === g.id).slice(0, 2).map(([a, b, t]) => { const o = COURSE.by.get(a === g.id ? b : a); return o ? `<p class="gl-cmp">和 <b lang="ja">${esc(o.pat)}</b>${inCh.has(o.id) ? '' : `（${o.lv}）`}：${esc(t)}</p>` : ''; }).join('');
    const st = window.Learn ? Learn.status(lid(g.id)) : 'new';
    return `<details class="gl-it" id="gl-${esc(g.id.slice(5))}"><summary>${Learn.bar(g.lv, lid(g.id))}<span><b lang="ja">${esc(g.pat)}</b><small>${esc(g.zh)}</small></span></summary>
      <div class="gl-in"><p class="gl-conn"><i>接法</i><span lang="ja">${esc(g.conn)}</span></p>${[g.ex].concat(more).filter(Boolean).map(e => ex(e[0], e[1])).join('')}
      ${g.note ? `<p class="gl-note">${esc(g.note)}</p>` : ''}${cmp}<button type="button" class="btn sm" data-kb="${esc(g.id)}">在辭典看完整說明</button></div></details>`;
  }
  function chapter(el, C, focus) {
    const L = COURSE.list.filter(x => x.lv === C.lv), at = L.indexOf(C), nx = L[at + 1] || COURSE.list.find(x => x.lv === LVS[LVS.indexOf(C.lv) + 1]);
    const s = S(); s.last = Object.assign({}, s.last, { [C.lv]: C.id }); App.save();
    const wrong = C.body.filter(b => b[0] === 'x'), body = C.body.filter(b => b[0] !== 'x');
    el.innerHTML = `<article class="ls gl"><div class="kg-prog" role="progressbar" aria-label="${C.lv} 講義進度" aria-valuemin="1" aria-valuemax="${L.length}" aria-valuenow="${at + 1}"><i style="width:${Math.round((at + 1) / L.length * 100)}%"></i></div>
      <details class="kg-toc"><summary>${C.lv} 第 ${C.no} 章，共 ${L.length} 章</summary><ol>${L.map(x => `<li><button type="button" data-gc="${x.id}"${x === C ? ' class="on" aria-current="true"' : ''}>${esc(x.title)}${doneCh(x) ? '<small>已完成</small>' : ''}</button></li>`).join('')}</ol></details>
      <h1>${esc(C.title)}</h1><p class="gl-sum">${esc(C.sum)}</p>
      ${body.map(block).join('')}
      ${wrong.length ? `<h2>容易說錯的地方</h2>${wrong.map(block).join('')}` : ''}
      <h2>這章的句型<small>${C.ids.length} 條，點開看接法和例句</small></h2><div class="gl-its">${C.ids.map(id => item(COURSE.by.get(id), C)).join('')}</div></article>
      <div class="kg-next"><button type="button" class="btn" data-gc="${at ? L[at - 1].id : ''}"${at ? '' : ' disabled'}>上一章</button><button type="button" class="btn primary block" data-quiz>小考 ${count(C)} 題</button></div>`;
    window.WordCards?.bind(el);
    el.onclick = e => {
      const b = e.target.closest('[data-say],[data-gc],[data-kb],[data-quiz]'); if (!b || !el.contains(b)) return;
      if (b.dataset.say) { App.speak(b.dataset.say); return; }
      if (b.dataset.kb) return App.go('kb-page', { id: b.dataset.kb });
      if (b.dataset.quiz != null) return quiz(el, C, nx);
      if (b.dataset.gc) App.go('glesson', { c: b.dataset.gc });
    };
    if (focus) { const d = document.getElementById('gl-' + focus.slice(5)); if (d) { d.open = true; setTimeout(() => d.isConnected && d.scrollIntoView({ block: 'center' }), 60); } }
  }

  /* ---------------- 章末小考 ---------------- */
  const short = z => String(z || '').replace(/（[^）]*）/g, '').trim() || String(z || '');
  function meanQ(g, C) {   // 考意思：例句＋句型，四選一；選項取自同級別章，中文有共同詞的不放
    const own = short(g.zh), key = z => short(z).replace(/[～〜、，；;…\s]/g, ''), A = key(g.zh), near = new Set((g.rel || []).concat((window.MIND.GCMP || []).filter(x => x[0] === g.id || x[1] === g.id).flatMap(x => [x[0], x[1]])));
    const hit = z => { const B = key(z); for (let i = 0; i + 2 <= A.length; i++) if (B.includes(A.slice(i, i + 2))) return true; return A === B || !B; };
    const pool = App.shuffle(window.MIND.gram.filter(x => x.lv === g.lv && !C.ids.includes(x.id) && x.cat !== g.cat && !near.has(x.id) && !hit(x.zh))), opts = [own], seen = new Set([A]);
    for (const x of pool) { const z = short(x.zh); if (opts.length < 4 && !seen.has(key(z))) { seen.add(key(z)); opts.push(z); } }
    App.shuffle(opts); const e = App.shuffle([g.ex].concat((window.MIND.GEX || {})[g.id] || []).filter(Boolean))[0];
    return { id: g.id, k: 'mean', q: e[0], pat: g.pat, opts, ans: opts.indexOf(own), full: e[1] };
  }
  // 常錯題：「錯的（情境）｜對的｜為什麼」→ 兩句選一句，情境寫在題目上
  function fixQ(b) {
    let hint = ''; const cut = t => t.replace(/（([^）]*[一-龥][^）]*)）(。?)$/, (m, h, e) => { hint = hint || h; return e; }).trim();
    const bad = cut(b[1]), good = cut(b[2]), opts = App.shuffle([bad, good]);
    return { k: 'fix', q: '', hint, opts, ans: opts.indexOf(good), why: b[3] };
  }
  function build(C) {
    const w = id => { const s = window.Learn ? Learn.level(lid(id)) : 'new'; return { no: 0, new: 1, mid: 2, ok: 3 }[s] || 0; };
    const fx = App.shuffle(C.body.filter(b => b[0] === 'x')).slice(0, 3).map(fixQ);
    return fx.concat(App.shuffle(C.ids.slice()).sort((a, b) => w(a) - w(b)).slice(0, N_Q - fx.length).map(id => meanQ(COURSE.by.get(id), C)));
  }
  const count = C => { const x = Math.min(3, C.body.filter(b => b[0] === 'x').length); return x + Math.min(N_Q - x, C.ids.length); };
  const trackItem = g => ({ id: lid(g.id), jp: g.pat, kana: '', romaji: '', zh: g.zh || '', hint: g.conn ? '接續：' + g.conn : '', source: '文法', lv: g.lv });
  function quiz(el, C, nx) {
    const Q = build(C), miss = [], bad = []; let i = 0, right = 0;
    const show = () => {
      const q = Q[i]; if (!q) return done();
      el.innerHTML = `<section class="ls gl gl-q"><div class="kg-prog"><i style="width:${Math.round(i / Q.length * 100)}%"></i></div><p class="ls-sub">${esc(C.title)}　${i + 1}／${Q.length}</p>
        <h1 class="gl-ask">${q.k === 'fix' ? '哪一句比較自然？' : `「<span lang="ja">${esc(q.pat)}</span>」是什麼意思？`}</h1>${q.q ? `<p class="gl-stem" lang="ja">${esc(q.q)}</p>` : ''}${q.hint ? `<p class="ls-sub">情境：${esc(q.hint)}</p>` : ''}
        <div class="gl-opts">${q.opts.map((o, k) => `<button type="button" data-a="${k}"${q.k === 'fix' ? ' lang="ja"' : ''}>${esc(o)}</button>`).join('')}</div><div class="gl-fb" aria-live="polite"></div></section>`;
      window.scrollTo(0, 0);
      el.onclick = e => {
        const s = e.target.closest('[data-say]'); if (s) return App.speak(s.dataset.say);
        const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
        const k = +b.dataset.a, ok = k === q.ans, g = q.id && COURSE.by.get(q.id); if (ok) right++; else if (g) miss.push(g); else bad.push(q);
        el.querySelectorAll('[data-a]').forEach((x, n) => { x.disabled = true; if (n === q.ans) x.classList.add('ok'); else if (n === k) x.classList.add('ng'); });
        if (window.Game && Game.sfx) Game.sfx(ok ? 'ok' : 'ng');
        if (g && window.Learn) Learn.record(lid(q.id), ok ? 2 : 0, { src: '文法講義', item: trackItem(g), type: 'grammar' });
        const f = g ? q.q : q.opts[q.ans];
        el.querySelector('.gl-fb').innerHTML = `<p><b>${ok ? '答對了' : '答案是「' + esc(q.opts[q.ans]) + '」'}</b></p>${g ? `${ex(f, q.full)}<p class="gl-conn"><i>接法</i><span lang="ja">${esc(g.conn)}</span></p>${g.note ? `<p class="gl-note">${esc(g.note)}</p>` : ''}` : ex(f, q.why)}<button type="button" class="btn primary block" data-n>${i === Q.length - 1 ? '看結果' : '下一題'}</button>`;
        const n = el.querySelector('[data-n]'); n.onclick = ev => { ev.stopPropagation(); i++; show(); }; n.scrollIntoView({ block: 'nearest' }); if (ok) App.speak(f);
      };
    };
    const done = () => {
      const s = S(), ok = right, all = ok === Q.length; s.read = Object.assign({}, s.read, { [C.id]: Date.now() }); App.save(); if (ok) App.addXP(ok, '文法講義');
      el.innerHTML = `<section class="ls gl"><h1>${all ? '全部答對' : `答對 ${ok}／${Q.length}`}</h1><p>${all ? `「${esc(C.title)}」學完了，之後會在複習裡再出現。` : miss.length ? '答錯的句型已放進複習：' : '句型都對了，再看一次常錯的說法：'}</p>
        ${miss.length ? `<div class="gl-its">${miss.map(g => item(g, C)).join('')}</div>` : ''}${bad.map(q => block(['x', q.opts[1 - q.ans], q.opts[q.ans], q.why])).join('')}</section>
        <div class="kg-next"><button type="button" class="btn" data-again>再考一次</button>${nx ? `<button type="button" class="btn primary block" data-gc="${nx.id}">下一章</button>` : `<button type="button" class="btn primary block" data-home>回講義清單</button>`}</div>`;
      window.scrollTo(0, 0);
      el.onclick = e => { const b = e.target.closest('[data-say],[data-kb],[data-again],[data-gc],[data-home]'); if (!b) return; const d = b.dataset; if (d.say) App.speak(d.say); else if (d.kb) App.go('kb-page', { id: d.kb }); else if (d.gc) App.go('glesson', { c: d.gc }); else if (d.home != null) App.go('glesson', { lv: C.lv }); else quiz(el, C, nx); };
    };
    show();
  }

  function render(el, p) {
    p = p || {};
    el.innerHTML = '<p class="center muted" style="margin:48px 0">載入中…</p>';
    load().then(() => {
      if (!el.isConnected) return;
      const C = p.c ? COURSE.list.find(x => x.id === p.c) : p.id ? chOf((window.MIND.GALIAS || {})[p.id] || p.id) : null;
      if (C) { chapter(el, C, p.id ? (window.MIND.GALIAS || {})[p.id] || p.id : ''); return; }
      el.innerHTML = '<section class="ls gl"><h1>文法講義</h1><div></div></section>';
      list(el.querySelector('div'), LVS.includes(p.lv) ? p.lv : lvNow(), true, lv => App.replaceEntry('glesson', { lv }));
    }).catch(e => { console.error(e); if (el.isConnected) el.innerHTML = App.failHTML(); });
  }
  window.GrammarCourse = { load, list, parse, lvNow, _test: { build, meanQ, fixQ } };
  App.register('glesson', { title: '文法講義', icon: '📗', nav: false, navParent: 'path', render });
})();
