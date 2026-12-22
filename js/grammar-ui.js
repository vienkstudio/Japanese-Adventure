// 文法系統主站接線（grammar-system 套件整併）：共用載入、文法卡、日檢答錯解釋、歌詞語法標註、整首翻譯、循序課（路由 glesson）
// 引擎 js/grammar-sys.js、js/lyric-translate.js 原樣使用；本檔只做畫面與主站資料接線。
// 儲存：不新增 localStorage／IndexedDB 欄位。循序課答錯走 Tracker.add（不會清單）、學完走 Learn.record（既有複習排程）；
//       整首翻譯寫回既有 song:<id> 的 lines[].zh，選用欄位 zs（'mt' 機翻／'user' 手填）。API 金鑰只放在本檔記憶體變數，不寫入任何儲存或備份。
(function () {
  'use strict';
  const esc = App.esc;
  const BASE = ['data/mind/grammar.js', 'data/mind/grammar-ex.js', 'data/grammar-match.js', 'data/grammar-lookup.js', 'data/grammar-extra.js', 'data/grammar-core.js', 'js/grammar-sys.js'];
  const CSS = ['css/grammar-sys.css'];
  let P = null, SYS = null;
  const needSrc = (js, css) => (window.Home && Home.needSrc ? Home.needSrc(js, css || []) : js.reduce((p, s) => p.then(() => App.loadScript(s)), Promise.resolve()));

  // 語料庫：與套件 tools/lib.mjs loadCorpus 相同來源與規則（主站短文、手冊、場景句＋套件補充句），只在記憶體使用
  async function corpus() {
    const out = [], seen = new Set();
    const add = (jp, zh) => { jp = String(jp || '').trim(); zh = String(zh || '').trim(); if (jp.length >= 4 && zh && /[ぁ-ん]/.test(jp) && !seen.has(jp)) { seen.add(jp); out.push([jp, zh]); } };
    const rd = f => fetch(f).then(r => (r.ok ? r.text() : '')).catch(() => '');
    const [daily, ...rest] = await Promise.all(['data/reading/daily.js', 'data/phrasebook-data.js', 'data/scenes-1.js', 'data/scenes-2.js'].map(rd));
    for (const m of daily.matchAll(/\['([^'\n]+)',\s*'([^'\n]+)'\]/g)) { const zhs = m[2]; m[1].replace(/ /g, '').split(/(?<=[。！？])/).forEach(s => add(s, zhs)); }
    rest.forEach(t => { for (const m of t.matchAll(/jp:\s*'([^'\n]+)'[^}\n]*?zh:\s*'([^'\n]+)'/g)) add(m[1], m[2]); });
    const ex = window.GRAMMAR_EXTRA; if (ex) ex.grammar.concat(ex.vocab).forEach(p => add(p[0], p[1]));
    return out;
  }
  function ready() {
    if (P) return P;
    P = needSrc(BASE, CSS).then(corpus).then(c => (SYS = GrammarSys.create({ mind: window.MIND, rules: GrammarMatch.RULES, lookup: GrammarLookup.LOOKUP, corpus: c })));
    P.catch(() => { P = null; });
    return P;
  }
  const now = () => SYS;

  /* ---------- 文法卡（彈窗） ---------- */
  function card(id, ref) {
    ready().then(sys => {
      const h = sys.cardHTML(id, { ref: !!ref }); if (!h) return;
      App.modal(h + (ref ? '<p class="muted gs-tip">「參考」＝字面相符但可能是別的用法，請對照上下文判斷。</p>' : ''), [{ label: '完整說明', onClick: () => App.go('kb-page', { id }) }, { label: '關閉', cls: 'primary' }]);
    });
  }

  /* ---------- 日檢答錯解釋 ---------- */
  // 文法形式題（q.gx＝{s 挖空句, zh, ref, lv}）：每個錯誤選項為何不對；詞彙題（q.mk[0]==='w'）：該詞的例句
  const KJ = /[一-龥々]/;
  function vocabEx(sys, word) {
    const w = String(word || '').trim(); if (w.length < 2) return null;   // 單字太短容易配到別的詞裡（間→時間），寧可不顯示
    const ex = sys.vocabExample(w); if (!ex) return null;
    const stem = w.length >= 3 && KJ.test(w) && /[ぁ-ん]$/.test(w) ? w.slice(0, -1) : null;
    const k = ex[0].indexOf(w) >= 0 ? w : stem, i = k ? ex[0].indexOf(k) : -1;
    if (i < 0) return null;
    if (KJ.test(k[0]) && KJ.test(ex[0][i - 1] || '')) return null;   // 前一字也是漢字＝是別的複合詞的一部分
    if (k === w && KJ.test(k[k.length - 1]) && KJ.test(ex[0][i + k.length] || '')) return null;
    return ex;
  }
  async function explainHTML(q) {
    if (!q) return '';
    const sys = await ready();
    if (q.gx && q.k === 'form') {
      const r = sys.explainForm({ q: q.gx.s, zh: q.gx.zh, ref: q.gx.ref, lv: q.gx.lv, opts: q.opts, ans: q.ans });
      if (!r.wrong.length) return '';
      return `<div class="gs-why"><b>其他選項為什麼不對</b>${r.wrong.map(w => `<div class="gs-wrong"><span class="jp">${esc(w.opt)}</span>：${esc(w.why)}</div>`).join('')}</div>`;
    }
    if (q.mk && q.mk[0] === 'w' && q.item && q.item.jp) {
      const ex = vocabEx(sys, q.item.jp); if (!ex || String(q.explain || '').includes(esc(ex[0]))) return '';   // 和題目原句相同就不重複
      return `<div class="gs-why"><b>例句</b><div class="gs-ex"><span class="jp">${esc(ex[0])}</span><small>${esc(ex[1])}</small></div></div>`;
    }
    return '';
  }

  /* ---------- 歌詞語法標註 ---------- */
  // 逐行：命中字（底線；參考級虛線＋「參考」）→ 文法型態；無命中回傳空字串（不顯示）
  function lineHTML(row) {
    if (!row || !row.hits.length) return '';
    return `<div class="gs-line">${row.hits.map(h => { const ref = h.conf === 'ref', g = h.gram[0]; return `<button type="button" class="gs-m${ref ? ' gs-r' : ''}" data-gid="${esc(h.ids[0])}"${ref ? ' data-gref="1"' : ''} lang="ja">${esc(h.text)}</button><small class="gs-pat"><span lang="ja">${esc(g.pat)}</span>${ref ? '<span class="gs-ref">參考</span>' : ''}</small>`; }).join('')}</div>`;
  }
  function summaryHTML(sum) {
    if (!sum || !sum.length) return '';
    return `<details class="gs-sum"><summary>📗 這首用到的文法（${sum.length}）</summary><div class="gs-sl">${sum.map(s => `<button type="button" class="gs-chip${s.conf === 'ref' ? ' gs-r' : ''}" data-gid="${esc(s.id)}"${s.conf === 'ref' ? ' data-gref="1"' : ''}><b lang="ja">${esc(s.gram.pat)}</b><small>${esc(s.gram.lv)}・${s.count} 句${s.conf === 'ref' ? '・參考' : ''}</small></button>`).join('')}</div></details>`;
  }

  /* ---------- 整首翻譯 ---------- */
  let KEY = '';   // Claude API 金鑰：只在這個變數（記憶體），重新整理就消失
  const TCACHE = new Map();
  // V3.38.1 使用者：用內建系統一次把整首歌翻完（預設免金鑰 Google 機翻，和 grammar-system 套件 translate-demo 相同；Claude 選用）
  const PROV = [['auto', 'Google 翻譯（免金鑰，預設；連不上自動改用 MyMemory）'], ['mymemory', 'MyMemory（免金鑰）'], ['anthropic', 'Claude（自備 API 金鑰）']];
  // 品質旗標（重新計算，不另存）：空白／原樣／殘留假名／簡體／長度異常／文法語意缺線索
  function flags(jp, zh) {
    if (!window.LyricTranslate || !zh) return [];
    const f = LyricTranslate.check(jp, zh);
    return SYS && window.GrammarExpect ? f.concat(LyricTranslate.grammarFlags(jp, zh, SYS, GrammarExpect.EXPECT)) : f;
  }
  const FLAG_ZH = { empty: '空白', same: '和原文相同', kana: '殘留假名', simplified: '簡體字', length: '長度異常' };
  const flagText = fs => fs.map(f => (f.startsWith('grammar:') ? '可能漏了文法「' + f.slice(8) + '」的意思' : FLAG_ZH[f] || f)).join('、');
  const loadTr = () => ready().then(() => needSrc(['js/lyric-translate.js', 'data/grammar-expect.js']));
  // 開翻譯對話框；確定後翻譯並回傳新 lines（只填空的 zh、標 zs:'mt'），取消回傳 null
  function translateDialog(s, onProgress) {
    return new Promise(res => {
      const empty = s.lines.filter(l => !String(l.zh || '').trim() && /[ぁ-んァ-ヶ一-龥]/.test(l.jp)).length;
      const bg = document.createElement('div'); bg.className = 'modal-bg';
      bg.innerHTML = `<div class="modal gs-tr"><h2>🌏 ${s.cat ? '整支' : '整首'}翻譯</h2>
        <p class="muted">把還沒有中文的 ${empty} 句送到翻譯服務（重複的句子只送一次）。已經有中文的句子不會被改。${s.cat ? '' : '翻好的句子標「機翻」，抓到可能有錯的標「參考」，都可以按 ✏️ 修改。'}</p>
        <p class="muted">⚠ ${s.cat ? '字幕' : '歌詞'}會送到你選的翻譯服務；不按「開始翻譯」就不會送出。</p>
        <div class="gs-provs" role="radiogroup" aria-label="翻譯服務">${PROV.map(([k, n], i) => `<label><input type="radio" name="gsprov" value="${k}"${i === 0 ? ' checked' : ''}> ${n}</label>`).join('')}</div>
        <label class="rd-lbl gs-key" hidden>Claude API 金鑰（只留在這次開啟的記憶體，不會存檔或備份）<input type="password" class="rd-in" autocomplete="off" value="${esc(KEY)}"></label>
        <p class="gs-st muted" role="status"></p>
        <div class="modal-btns"><button type="button" class="btn" data-x>取消</button><button type="button" class="btn primary" data-go>開始翻譯</button></div></div>`;
      document.body.appendChild(bg);
      const $ = q => bg.querySelector(q), st = $('.gs-st');
      let ac = null, busy = false;
      const close = v => { if (ac) ac.abort(); bg.remove(); res(v); };
      bg.querySelectorAll('[name=gsprov]').forEach(r => r.onchange = () => { $('.gs-key').hidden = r.value !== 'anthropic' || !r.checked; });
      $('[data-x]').onclick = () => close(null);
      $('[data-go]').onclick = async () => {
        if (busy) return;
        const pv = bg.querySelector('[name=gsprov]:checked').value;
        if (pv === 'anthropic') { KEY = $('.gs-key input').value.trim(); if (!KEY) { st.textContent = '請輸入 API 金鑰，或改用免金鑰的翻譯服務。'; return; } }
        busy = true; $('[data-go]').disabled = true; st.textContent = '準備中…';
        try {
          await loadTr();
          const T = LyricTranslate, provider = pv === 'anthropic' ? T.providers.anthropic({ apiKey: KEY }) : pv === 'auto' ? T.providers.auto() : T.providers.myMemory();
          ac = new AbortController();
          const r = await T.translateSong(s.lines, { provider, sys: SYS, expect: GrammarExpect.EXPECT, cache: TCACHE, title: s.title, batch: pv === 'anthropic' ? 40 : 12, signal: ac.signal, onProgress: p => { st.textContent = `翻譯中… ${p.done}／${p.total}`; if (onProgress) onProgress(p); } });
          ac = null;
          const lines = T.merge(s.lines, r), got = r.lines.filter(x => x.zs === 'mt' && x.zh).length;
          if (!got) { st.textContent = r.stats.failed ? '翻譯服務沒有回應（可能額度用完或網路中斷），請稍後再試或換一個服務。' : '沒有需要翻譯的句子。'; busy = false; $('[data-go]').disabled = false; return; }
          bg.remove(); res({ lines, stats: r.stats, provider: r.provider });
        } catch (e) {
          st.textContent = '翻譯失敗：' + (e && e.message ? e.message : '請稍後再試'); busy = false; $('[data-go]').disabled = false;
        }
      };
    });
  }

  // 歌曲開啟時自動補中文（不開對話框）：沒有中文的句子用 Google（失敗改 MyMemory）整首一次翻；回傳新 lines，沒翻到回傳 null
  let TRBUSY = null;
  function autoTr(s) {
    if (TRBUSY) return TRBUSY;
    TRBUSY = loadTr().then(() => LyricTranslate.translateSong(s.lines, { provider: LyricTranslate.providers.auto(), sys: SYS, expect: GrammarExpect.EXPECT, cache: TCACHE, title: s.title, batch: 12, retries: 1 }))
      .then(r => (r.lines.some(x => x.zs === 'mt' && x.zh) ? LyricTranslate.merge(s.lines, r) : null))
      .finally(() => { TRBUSY = null; });
    return TRBUSY;
  }
  /* ---------- 循序課（核心 60 條）：路由 glesson ---------- */
  const LVS = ['N5', 'N4', 'N3'];
  const UI = { lv: 'N5' };
  const lid = id => 'g:' + String(id).replace(/^gram:/, '');
  const coreIds = () => ((window.GRAMMAR_CORE && GRAMMAR_CORE.ids) || []);
  function listView(el, sys) {
    { const l = String(App.profile().lv || '').toUpperCase(); UI.lv = LVS.includes(l) ? l : /^N[12]$/.test(l) ? 'N3' : 'N5'; }   // V3.48.0 跟左上角級數；核心課只到 N3
    const ids = coreIds().filter(id => (sys.byId(id) || {}).lv === UI.lv);
    const done = id => window.Learn && Learn.status(lid(id)) !== 'new';
    el.innerHTML = `<section class="gs-lessons"><h1 class="lk-title">📗 文法循序課<small>核心 60 條・每課 1 個文法＋3 題，答錯自動收進複習</small></h1>
      <p class="muted"><b>${UI.lv}</b>${/^N[12]$/i.test(App.profile().lv || '') ? '（核心課只到 N3）' : ''}・已學 ${ids.filter(done).length}／${ids.length}　學完的文法會排進「複習」。</p>
      <div class="lk-list">${ids.map((id, i) => { const g = sys.byId(id); return `<button type="button" class="lk-w" data-gl="${esc(id)}"><span class="gs-no">${i + 1}</span><b lang="ja">${esc(g.pat)}</b><span class="zh">${esc(g.zh)}</span>${done(id) ? '<span class="rd-done">✔</span>' : '<span class="go" aria-hidden="true">›</span>'}</button>`; }).join('')}</div>
      <p class="muted gs-tip">說明與例句取自本站文法庫；練習題由文法規則自動出題（AI 自審，待人工複核）。</p></section>`;
    el.onclick = e => {
      const b = e.target.closest('[data-glv],[data-gl]'); if (!b) return;
      if (b.dataset.glv) { UI.lv = b.dataset.glv; listView(el, sys); return; }
      App.go('glesson', { id: b.dataset.gl });
    };
  }
  // 循序課出題把關：錯誤選項填進句子後，若比對到與正解相近的文法（相關／先修／易混比較／中文釋義有共同詞），可能也算對 → 換掉該選項；換不掉就不出這題
  function makeSafe(sys, M) {
    const CMP = new Set(); (M.GCMP || []).forEach(([a, b]) => { CMP.add(a + '|' + b); CMP.add(b + '|' + a); });
    const zk = z => String(z || '').replace(/[～〜（）()、，。\s]/g, '|').split('|').filter(Boolean);
    const zclash = (a, b) => { const B = zk(b); return zk(a).some(x => { for (let i = 0; i + 2 <= x.length; i++) if (B.some(y => y.includes(x.slice(i, i + 2)))) return true; return false; }); };
    // 中文釋義不同、但放進同一句常常都說得通的組（時間先後）
    const SAME = [['gram:〜てから', 'gram:〜た後で', 'gram:〜て以来']];
    const near = (a, b) => { if (a === b) return true; if (SAME.some(g => g.includes(a) && g.includes(b))) return true; const A = sys.byId(a), B = sys.byId(b); if (!A || !B) return false; return (A.rel || []).includes(b) || (B.rel || []).includes(a) || (A.pre || []).includes(b) || (B.pre || []).includes(a) || CMP.has(a + '|' + b) || zclash(A.zh, B.zh); };
    const risky = (id, q, o) => { const i0 = q.q.indexOf('（　　）'), f = q.q.replace('（　　）', o); return sys.annotate(f, { draft: true }).some(h => h.start < i0 + o.length && h.end > i0 && h.ids.some(g => g !== id && near(id, g))); };
    return function lesson(id, n) {
      n = n || 3; const L = sys.lesson(id, 8); if (!L) return null;
      const pool = []; L.questions.forEach(q => q.opts.forEach((o, k) => { if (k !== q.ans && !pool.includes(o)) pool.push(o); }));
      const out = [];
      for (const q0 of L.questions) {
        const q = Object.assign({}, q0, { opts: q0.opts.slice() }), ans = q.opts[q.ans];
        let ok = true;
        q.opts.forEach((o, k) => {
          if (!ok || k === q.ans || !risky(id, q, o)) return;
          const rep = pool.filter(p => !q.opts.includes(p) && p !== ans && !ans.includes(p) && !p.includes(ans) && !risky(id, q, p)).sort((a, b) => Math.abs(a.length - ans.length) - Math.abs(b.length - ans.length))[0];
          if (rep) q.opts[k] = rep; else ok = false;
        });
        if (ok) out.push(q);
        if (out.length >= n) break;
      }
      L.questions = out;
      return L;
    };
  }
  let SAFE = null;
  function lessonView(el, sys, id) {
    const L = (SAFE || (SAFE = makeSafe(sys, window.MIND)))(id, 3);
    if (!L) { el.innerHTML = '<p class="center muted">找不到這一課。</p>'; return; }
    const hooks = sys.trackerHooks(window.Tracker);
    let qi = -1, wrong = 0;
    const ids = coreIds(), nextId = ids[ids.indexOf(id) + 1];
    const head = `<h1 class="lk-title">📗 <span lang="ja">${esc(L.card.pat)}</span><small>${esc(L.card.lv)}・循序課</small></h1>`;
    const step = () => {
      qi++;
      const q = L.questions[qi];
      if (!q) return finish();
      el.innerHTML = `<section class="gs-lesson">${head}<p class="muted">練習 ${qi + 1}／${L.questions.length}：（　　）裡放什麼？</p>
        <div class="ch-sent jp gs-q">${esc(q.q)}</div>${q.zh ? `<p class="muted center">${esc(q.zh)}</p>` : ''}
        <div class="gs-opts">${q.opts.map((o, i) => `<button type="button" class="btn block jp" data-pick="${i}">${esc(o)}</button>`).join('')}</div><div class="gs-fb"></div></section>`;
      el.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => {
        const k = +b.dataset.pick, r = sys.grade(L, qi, k, hooks);
        if (!r.correct) wrong++;
        el.querySelectorAll('[data-pick]').forEach((x, i) => { x.disabled = true; if (i === q.ans) x.classList.add('ok'); else if (i === k) x.classList.add('ng'); });
        el.querySelector('.gs-fb').innerHTML = `<div class="ch-exp ${r.correct ? 'ok' : 'ng'}"><p class="ch-res">${r.correct ? '⭕ 答對了！' : '❌ 答錯了　正解：<b class="jp">' + esc(r.answer) + '</b>'}</p><div class="ch-why" style="white-space:pre-line">${esc(r.exp)}</div>${r.correct ? '' : '<p class="muted">📌 已收進複習</p>'}</div><button type="button" class="btn primary block" data-next>${qi + 1 >= L.questions.length ? '完成這課' : '下一題 ➜'}</button>`;
        el.querySelector('[data-next]').onclick = step;
      });
    };
    const finish = () => {
      // 學完：寫進既有複習排程（Learn.record）；答錯的已由 trackerHooks 收進不會清單
      try { if (window.Learn) Learn.record(L.learnId, wrong ? 1 : 2, { item: sys.trackerItem(id), src: 'lesson', type: 'grammar' }); } catch (e) { }
      el.innerHTML = `<section class="gs-lesson">${head}<div class="panel center"><p class="ch-res">${wrong ? `答錯 ${wrong} 題，已收進複習` : '🎉 全部答對！'}</p><p class="muted">這個文法已排進「複習」，到期時會再出現。</p>
        <div class="gs-opts">${nextId ? `<button type="button" class="btn primary block" data-go-id="${esc(nextId)}">下一課：<span lang="ja">${esc((sys.byId(nextId) || {}).pat || '')}</span> ➜</button>` : ''}<button type="button" class="btn block" data-go-r="review">📌 去複習</button><button type="button" class="btn block" data-go-r="glesson">回課程清單</button></div></div></section>`;
      el.querySelectorAll('[data-go-id]').forEach(b => b.onclick = () => App.go('glesson', { id: b.dataset.goId }));
      el.querySelectorAll('[data-go-r]').forEach(b => b.onclick = () => App.go(b.dataset.goR));
    };
    el.innerHTML = `<section class="gs-lesson">${head}${sys.cardHTML(id)}<p class="muted">${L.questions.length ? `先讀說明，再做 ${L.questions.length} 題練習。` : '這一課目前沒有自動練習題，讀完說明即可。'}</p><button type="button" class="btn primary block" data-start>${L.questions.length ? '開始練習 ➜' : '完成這課'}</button></section>`;
    el.onclick = null;
    el.querySelector('[data-start]').onclick = step;
  }
  App.register('glesson', {
    title: '文法循序課', icon: '📗', nav: false, navParent: 'path',
    render(el, p) {
      p = p || {};
      el.innerHTML = '<p class="center muted" style="margin:48px 0">載入中…</p>';
      ready().then(sys => { if (!el.isConnected) return; if (p.id) lessonView(el, sys, p.id); else listView(el, sys); })
        .catch(() => { el.innerHTML = App.failHTML ? App.failHTML() : '<p class="center">載入失敗</p>'; });
    }
  });

  window.GrammarUI = { ready, now, card, explainHTML, lineHTML, summaryHTML, translateDialog, autoTr, loadTr, flags, flagText };
})();
