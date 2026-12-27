/* =========================================================
   日語冒險 — 間隔複習 review.js
   路由：review（nav:false，navParent me；從「我的」今日到期進入）
   複習一律走統一活動框架（act 路由：flashcard 自評 2 鍵（記得／忘了）／choice 四選一，由 runner 呼叫 Learn.record）；
   顯示實際到期總量，每輪取 Learn.due(15)。清單、篩選、匯出入、列印收在「⋯ 更多」。
   依賴：App、Learn、Tracker（core.js）
   ========================================================= */
(function () {
  'use strict';
  const W = typeof window !== 'undefined' ? window : globalThis;
  const g = name => { try { return W[name] !== undefined ? W[name] : eval(name); } catch (e) { return undefined; } };

  /* ---------------- 樣式（只用 tokens.css 變數） ---------------- */
  const CSS = `
.rv{max-width:720px;margin:0 auto}
.rv-h{margin:0 0 var(--sp-2)}
.rv-stats{display:flex;gap:var(--sp-2);margin:0 0 var(--sp-3)}
.rv-stat{flex:1;text-align:center;background:var(--chip);border-radius:var(--r-m);padding:var(--sp-2) 4px;font-size:var(--fs-sm)}
.rv-stat b{display:block;font-size:var(--fs-xl);color:var(--pri-d);line-height:1.2}
.rv-go{display:flex;flex-direction:column;align-items:center;min-height:56px;font-size:var(--fs-lg)}
.rv-go small{font-weight:500;font-size:var(--fs-sm);color:var(--on-pri-2)}
.rv-alt{margin-top:var(--sp-2);min-height:48px}
.rv-next{background:var(--acc-t);border-radius:var(--r-m);padding:var(--sp-2) var(--sp-3);margin:0 0 var(--sp-3);font-size:var(--fs-sm)}
.rv-info{font-size:var(--fs-sm);color:var(--muted);margin:var(--sp-2) 0 0}
.rv-more{margin:var(--sp-3) 0 0}
.rv-more>summary{cursor:pointer;min-height:44px;display:flex;align-items:center;gap:6px;font-weight:700;color:var(--muted);list-style:none}
.rv-more>summary::-webkit-details-marker{display:none}
.rv-tools{display:flex;gap:var(--sp-2);flex-wrap:wrap;align-items:center;margin:var(--sp-2) 0}
.rv-tools input[type=search],.rv-tools select{padding:7px 12px;border:2px solid var(--line);border-radius:var(--r-pill);font:inherit;font-size:var(--fs-md);background:var(--card);color:var(--text);min-height:44px}
.rv-tools input[type=search]{flex:1;min-width:160px}
.rv-tools label{min-height:44px;display:inline-flex;align-items:center;gap:4px;font-size:var(--fs-sm)}
.rv-chip{cursor:pointer;font-family:inherit;min-height:44px;color:var(--text)}
.rv-chip.rv-on{background:var(--pri);color:var(--on-pri);border-color:var(--pri)}
.rv-list{display:flex;flex-direction:column;gap:var(--sp-2)}
.rv-item{display:flex;align-items:center;gap:var(--sp-2);background:var(--card);border:2px solid var(--line);border-radius:var(--r-m);padding:var(--sp-2) var(--sp-3)}
.rv-item.rv-done{opacity:.6;background:var(--acc-t)}
.rv-main{flex:1;min-width:0}
.rv-jp{font-size:var(--fs-lg);font-weight:700}
.rv-sub{color:var(--muted);font-size:var(--fs-sm);margin-left:6px}
.rv-zh{font-size:var(--fs-sm)}
.rv-meta{font-size:var(--fs-xs);color:var(--muted)}
.rv-due{display:inline-block;font-size:var(--fs-xs);border-radius:var(--r-pill);padding:0 8px;background:var(--chip);color:var(--muted)}
.rv-due.now{background:var(--pri-t);color:var(--pri-d);font-weight:700}
.rv-ops{display:flex;gap:4px;flex:none}
.rv-ops button{min-width:44px;min-height:44px}
.rv-empty{text-align:center;padding:30px 16px}
.rv-big{font-size:4em}
.rv-printhead{display:none}
@media print{
  body.rv-printing #main>*:not(.rv){display:none!important}
  body.rv-printing .rv>.panel:first-child,body.rv-printing .rv-ops,body.rv-printing .noprint{display:none!important}
  body.rv-printing .rv-printhead{display:block}
  .rv-item{break-inside:avoid;border:1px solid var(--line2)}
}`;
  if (typeof document !== 'undefined') {
    const old = document.getElementById('css-review'); if (old) old.remove();
    const st = document.createElement('style');
    st.id = 'css-review';
    st.textContent = CSS;
    (document.head || document.body || document.documentElement).appendChild(st);
  }

  const esc = s => App.esc(s);

  /* ---------------- 羅馬字寬鬆比對 ---------------- */
  const MACRON = { 'ā': 'aa', 'ī': 'ii', 'ū': 'uu', 'ē': 'ee', 'ō': 'oo', 'â': 'aa', 'î': 'ii', 'û': 'uu', 'ê': 'ee', 'ô': 'oo' };
  function normRomaji(s) {
    s = String(s == null ? '' : s).toLowerCase();
    s = s.replace(/[āīūēōâîûêô]/g, c => MACRON[c]);
    s = s.replace(/ou|oo|oh(?![aiueo])/g, 'o').replace(/ei|ee/g, 'e').replace(/uu/g, 'u').replace(/aa/g, 'a').replace(/ii/g, 'i');   // 長音寫法（ou／oo／ō）都算對
    s = s.normalize ? s.normalize('NFKD').replace(/[̀-ͯ]/g, '') : s;
    s = s.replace(/[^a-z]/g, '');               // 空白、標點、長音符號 - ー ' 全去掉
    // 訓令式 → 平文式
    s = s.replace(/sy/g, 'sh').replace(/ty/g, 'ch').replace(/[zj]y/g, 'j')
      .replace(/si/g, 'shi').replace(/ti/g, 'chi').replace(/tu/g, 'tsu').replace(/zi/g, 'ji')
      .replace(/(^|[^sc])hu/g, '$1fu').replace(/du/g, 'zu').replace(/di/g, 'ji');
    s = s.replace(/m(?=[bp])/g, 'n');             // shimbun = shinbun
    s = s.replace(/ou/g, 'o').replace(/oh(?![aiueoy])/g, 'o');  // 長音：ou / oh → o
    s = s.replace(/([aiueo])\1+/g, '$1');          // aa/ii/uu/ee/oo → 單一
    return s;
  }
  function romajiMatch(input, expected) {
    const a = normRomaji(input);
    if (!a) return false;
    // 整句（含逗號）先比；助詞 wa／e／o 也接受照字面打 ha／he／wo
    const ex = String(expected || ''), alt = e => [e, e.replace(/\bwa\b/g, 'ha').replace(/\be\b/g, 'he').replace(/\bo\b/g, 'wo')];
    return [ex].concat(ex.split(/[\/／|｜,，、;；]|\bor\b/)).flatMap(alt).some(e => { const b = normRomaji(e); return b && a === b; });
  }

  // 假名 → 羅馬字（item 沒有 romaji 時的備援）
  let K2R = null;
  // 「o (wo)」「hu／fu」這類註記只取第一個讀法，避免拼成「moufuo (wo)nimai」
  const cleanRom = r => String(r || '').trim().split(/[\s(（/／]/)[0];
  function kanaToRomaji(str) {
    if (!K2R) {
      K2R = {};
      [g('KANA'), g('DAKU'), g('YOON')].forEach(t => (t || []).forEach(r => { if (r && r[0]) { const v = cleanRom(r[2]); K2R[r[0]] = v; if (r[1]) K2R[r[1]] = v; } }));
    }
    let out = '', dbl = false;
    for (let i = 0; i < str.length; i++) {
      const two = str.substr(i, 2), one = str[i];
      let r;
      if (K2R[two]) { r = K2R[two]; i++; }
      else if (one === 'っ' || one === 'ッ') { dbl = true; continue; }
      else if (one === 'ー') { r = out.slice(-1); }
      else if (K2R[one]) r = K2R[one];
      else if (/[\s、。！？!?]/.test(one)) r = ' ';
      else return '';                               // 含漢字等無法轉換
      if (dbl && r) { r = (r.startsWith('ch') ? 't' : r[0]) + r; dbl = false; }
      out += r;
    }
    return out.trim();
  }
  // 句子／單字的羅馬字一律走 Phrase.romaji（分詞、助詞 wa／e／o、數字分段），與冒險、手冊同一套；五十音卡用卡上的讀音
  const PR = (k, jp) => { try { return W.Phrase && W.Phrase.romaji ? W.Phrase.romaji(k, jp) : ''; } catch (e) { return ''; } };
  const romajiOf = it => {
    if (isKana(it)) return (it.romaji ? cleanRom(it.romaji) : '') || kanaToRomaji(String(it.kana || it.jp || '').split('・')[0]);
    const kanaJp = /^[぀-ヿ・ー\s、。！？〜]+$/.test(it.jp || '') ? String(it.jp).split('・')[0] : '';
    return (it.kana ? PR(it.kana, it.jp) : '') || (kanaJp ? PR(kanaJp, kanaJp) : '') || it.romaji || (it.kana ? kanaToRomaji(it.kana) : '');
  };

  /* ---------------- UI 狀態（換頁保留） ---------------- */
  // V3.47.0 待複習、不會清單、不會牌組合成一頁；程度全站同一套（Learn.level）
  const ui = { k: '', lv: '', when: '', src: '', q: '', open: false, shown: 10 };
  const views = () => Learn.views((e, id) => Learn.level(id) !== 'new');
  const DAY = 864e5;
  const DUE_N = 15;   // 與首頁今日課相同：最多 15 個
  function dueText(t) {
    const d = (t.due || 0) - Date.now();
    if (d <= 0) return '<span class="rv-due now">今天複習</span>';
    const n = Math.ceil(d / DAY);
    return `<span class="rv-due">${n <= 1 ? '明天' : n + ' 天後'}複習</span>`;
  }
  function nextDue() {
    const L = App.state.learn || {}, now = Date.now();
    let best = null;
    for (const id in L) { const e = L[id]; if (e.s !== 'new' && (e.reps || e.star || e.lapses) && (e.due || 0) > now && (!best || e.due < L[best].due)) best = id; }
    return best ? Learn.view(best) : null;
  }
  const isKana = it => String(it.id || '').startsWith('kana:');
  const speakItem = it => App.speak(it.kana || String(it.jp || '').split('・')[0]);

  const day0 = n => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime() - n * DAY; };
  const wrongAt = t => (Learn.get(t.id) || {}).w || 0;
  function filtered(k) {
    const q = ui.q.trim().toLowerCase(), qr = q ? normRomaji(q) : '';
    return views().filter(t => (!k || Learn.level(t.id) === k) && (!ui.lv || t.lv === ui.lv) && (!ui.src || t.source === ui.src)
      && (!ui.when || (ui.when === 'y' ? wrongAt(t) >= day0(1) && wrongAt(t) < day0(0) : wrongAt(t) >= day0(6)))
      && (!q || [t.jp, t.kana, t.romaji, t.zh, t.hint].some(v => String(v || '').toLowerCase().includes(q)) || (qr && normRomaji(t.romaji || '').includes(qr))))
      .sort((a, b) => wrongAt(b) - wrongAt(a) || (b.added || 0) - (a.added || 0));
  }

  /* ---------------- 要複習的 id ---------------- */
  // 到期：Learn.due(15)（首頁今日課同一函式）；沒有到期 → 提前複習：最快到期的 10 個（未掌握）
  function runIds() {
    const due = Learn.due(DUE_N);
    if (due.length) return { ids: due, early: false };
    const L = App.state.learn || {};
    const ids = Object.keys(L).filter(id => { const e = L[id]; return e.s !== 'new' && e.s !== 'mastered' && (e.reps || e.star || e.lapses); })
      .sort((a, b) => (L[a].due || 0) - (L[b].due || 0)).slice(0, 10);
    return { ids, early: true };
  }
  // 先出選擇題；出不了題的（干擾選項不夠）改用字卡補上
  const go = (ids, title) => App.go('act', { title, steps: [{ type: 'choice', ids, params: { mode: 'mix' }, title }, { type: 'flashcard', ids, params: { teach: false, leftSince: Date.now() }, title: '這幾個用字卡' }], back: { route: 'review', params: {}, label: '回複習' } });

  /* ---------------- 主頁面 ---------------- */
  function render(el) {
    const all = views();
    if (!all.length) {
      el.innerHTML = `<div class="panel rv-empty"><div class="rv-big">${App.mascot ? App.mascot('cheer', 72) : '📌'}</div>
        <h2>還沒有要複習的字</h2><p>先學幾個字。練過的字會自動放在這裡。</p>
        <button type="button" class="btn primary" id="rvLearn">開始今天的練習</button></div>`;
      el.querySelector('#rvLearn').onclick = () => App.go(App.profile().placed ? 'today' : 'home');
      return;
    }
    const due = Learn.dueCount(), r = runIds(), n = r.ids.length, nd = r.early ? nextDue() : null;
    const c = { no: 0, mid: 0, ok: 0 }; all.forEach(t => { const k = Learn.level(t.id); if (k in c) c[k]++; });
    if (ui.k && !c[ui.k]) ui.k = '';
    const d = nd ? new Date(nd.due) : null;
    el.innerHTML = `<div class="rv">
      <h2 class="sh noprint">${due ? '今天有 ' + due + ' 個要複習' : '今天的複習已完成'}</h2>
      <p class="easy-hint noprint">點下方的數字，挑出想再練的字。</p>
      <div class="rv-k" role="group" aria-label="熟悉程度">${Learn.LEVELS.slice(0, 3).map(([k, name]) => `<button type="button" data-k="${k}" class="${ui.k === k ? 'on' : ''}" aria-pressed="${ui.k === k}"><b>${c[k]}</b>${name}</button>`).join('')}</div>
      <div class="rv-pick"></div>
      <div class="rv-printhead"><h2>日語複習清單</h2><div class="muted" id="rvPrintInfo"></div></div>
      <div class="rv-list" id="rvList"></div>
      <details class="rv-more noprint"${ui.open ? ' open' : ''}><summary>搜尋、匯出、列印</summary>
        <div class="rv-tools"><input type="search" id="rvQ" placeholder="日文／假名／羅馬字／中文" aria-label="搜尋清單"></div>
        <div class="rv-tools">
          <button type="button" class="btn sm ghost" data-act="export">匯出</button>
          <button type="button" class="btn sm ghost" data-act="import">匯入</button>
          <button type="button" class="btn sm ghost" data-act="print">列印</button>
        </div>
      </details>
      <p class="rv-info noprint">${r.early ? (d ? `今天的做完了，下一次 ${d.getMonth() + 1}/${d.getDate()}` : '今天的做完了') : due > n ? `今天 ${due} 個，一次 ${n} 個` : ''}</p>
      <div class="cta noprint"><button type="button" class="btn" id="rvThis"></button>${n ? `<button type="button" class="btn primary" id="rvGo">${r.early ? '提前複習' : '開始複習'} ${n} 個</button>` : ''}</div>
    </div>`;
    const q = x => el.querySelector(x);
    if (q('#rvGo')) q('#rvGo').onclick = () => go(r.ids, '複習');
    const pick = q('.rv-pick'), lvs = ['N5', 'N4', 'N3', 'N2', 'N1'].filter(l => all.some(t => t.lv === l)), srcs = [...new Set(all.map(t => t.source))].filter(Boolean).slice(0, 30);
    if (ui.src && !srcs.includes(ui.src)) ui.src = '';
    const sel = (k, name, list) => `<select data-pick="${k}" aria-label="${name}">${[['', name]].concat(list).map(([v, t]) => `<option value="${esc(v)}"${ui[k] === v ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
    const wh = () => { pick.innerHTML = `<div class="flt" role="group" aria-label="什麼時候答錯">${[['', '全部'], ['y', '昨天答錯'], ['w', '7 天內答錯']].map(([v, t]) => `<button type="button" data-when="${v}"${ui.when === v ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"'}>${t}</button>`).join('')}</div>${lvs.length > 1 ? sel('lv', '級數', lvs.map(l => [l, l])) : ''}${srcs.length > 1 ? sel('src', '來源', srcs.map(x => [x, x])) : ''}`; };
    wh();
    pick.onchange = e => { ui[e.target.dataset.pick] = e.target.value; ui.shown = 10; refresh(el); };
    pick.onclick = e => { const b = e.target.closest('[data-when]'); if (!b) return; ui.when = b.dataset.when; ui.shown = 10; wh(); refresh(el); };
    el.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { ui.k = ui.k === b.dataset.k ? '' : b.dataset.k; ui.shown = 10; el.querySelectorAll('[data-k]').forEach(x => { const on = x.dataset.k === ui.k; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); }); refresh(el); });
    q('#rvThis').onclick = () => go(App.shuffle(filtered(ui.k)).slice(0, DUE_N).map(t => t.id), ui.k ? '練「' + Object.fromEntries(Learn.LEVELS)[ui.k] + '」' : '複習');
    const det = q('.rv-more'); det.ontoggle = () => { ui.open = det.open; };
    const inp = q('#rvQ'); inp.value = ui.q; inp.oninput = () => { ui.q = inp.value; ui.shown = 10; refresh(el); };
    el.querySelectorAll('[data-act]').forEach(b => b.onclick = () => {
      const a = b.dataset.act;
      if (a === 'export') return doExport();
      if (a === 'import') return doImport(el);
      const s = ui.shown; ui.shown = 1e9; refresh(el); doPrint(() => { ui.shown = s; if (det.isConnected) refresh(el); });
    });
    refresh(el);
  }

  function refresh(el) {
    const list = filtered(ui.k), show = list.slice(0, ui.shown), box = el.querySelector('#rvList'), b = el.querySelector('#rvThis');
    if (!box) return;
    b.hidden = !list.length || !(ui.k || ui.when || ui.lv || ui.src || ui.q); b.textContent = `練這 ${Math.min(DUE_N, list.length)} 個`;
    box.innerHTML = list.length ? show.map(itemHTML).join('') + (list.length > show.length ? `<button type="button" class="btn block ghost noprint" data-moreitems="1">再顯示 ${Math.min(20, list.length - show.length)} 個（共 ${list.length}）</button>` : '') : '<p class="rv-info">這個篩選沒有項目</p>';
    box.onclick = e => {
      const x = e.target.closest('button'); if (!x) return;
      if (x.dataset.moreitems) { ui.shown += 20; return refresh(el); }
      if (x.dataset.say) { const t = Learn.view(x.dataset.say); if (t) speakItem(t); }
    };
    const pi = el.querySelector('#rvPrintInfo'); if (pi) pi.textContent = `共 ${list.length} 項・${new Date().toLocaleDateString()}`;
  }

  function itemHTML(t) {
    return `<div class="rv-item wr">${Learn.bar(t.lv, t.id)}<div class="rv-main">
        <div class="rv-jp jp" lang="ja">${App.ruby(t.jp, t.kana)}</div>
        <div class="rv-zh">${esc(t.zh)}${t.source ? '・' + esc(String(t.source).replace(/^\S+ (?=\S)/, '')) : ''}</div>
        <div class="rv-meta">${t.wrong ? `錯 ${t.wrong} 次・` : ''}${dueText(t)}</div>
      </div><button type="button" class="kb-ib noprint" data-say="${esc(t.id)}" aria-label="發音">${App.ico('speaker')}</button></div>`;
  }

  /* ---------------- 匯出 / 匯入 / 列印 ---------------- */
  function doExport() {
    const txt = Tracker.exportJSON();
    const d = new Date(), p = n => String(n).padStart(2, '0');
    const name = `不會清單-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}.json`;
    try {
      const url = URL.createObjectURL(new Blob([txt], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url; a.download = name; a.style.display = 'none';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      App.toast(`📤 已匯出 ${Tracker.list(true).length} 項`, 'ok');
    } catch (e) { }
    try { navigator.clipboard && navigator.clipboard.writeText(txt).then(() => App.toast('📋 清單也已複製，可貼到記事本保存'), () => { }); } catch (e) { }
  }
  function doImport(el) {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = '.json,application/json';
    inp.onchange = () => {
      const f = inp.files && inp.files[0]; if (!f) return;
      const rd = new FileReader();
      rd.onload = () => {
        try { const n = Tracker.importJSON(String(rd.result)); App.toast(`📥 匯入 ${n} 個新項目`, 'ok'); render(el); }
        catch (e) { App.toast('匯入失敗：檔案格式不正確'); }
      };
      rd.readAsText(f, 'utf-8');
    };
    inp.click();
  }
  function doPrint(after) {
    document.body.classList.add('rv-printing');
    let done = false;
    const off = () => { if (done) return; done = true; document.body.classList.remove('rv-printing'); W.removeEventListener && W.removeEventListener('afterprint', off); if (after) after(); };
    W.addEventListener && W.addEventListener('afterprint', off);
    W.print && W.print();
    setTimeout(off, 1500);
  }

  App.register('review', { title: '複習', icon: '📌', nav: false, navParent: 'path', render });

  // 供測試／其他模組使用
  W.ReviewAPI = { normRomaji, romajiMatch, kanaToRomaji, romajiOf, dueIds: () => Learn.due(DUE_N) };
})();
