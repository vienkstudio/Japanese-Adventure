/* =========================================================
   入門講義與 50 音訓練表（v15）：把 日文講義.html、50音訓練表.html 原樣收進 App，不再另開頁面。
   路由 kana-guide（講義）、kana-drill（訓練表）{then?:'today'|unit id}
   做法：fetch 原檔 → 放進 Shadow DOM（樣式不會和 App 互相影響）→ 以 document 代理執行原檔腳本（getElementById／querySelectorAll 只找這頁）。
   原檔內的互連連結（日文講義.html ⇄ 50音訓練表.html）改成 App 路由；頁尾加「下一步」：講義 → 訓練表 → 分行單元（或今日課）。
   初學者引導 window.KanaPrep：
     done() -> 講義與訓練表都看過（App.state.kanaPrep = {guide, drill, skip}）
     need() -> 初學者且講義、訓練表沒看完（V3.38.0 C4）；gate() -> 分行單元的先行提示；mini() -> 五十音分頁兩張小卡；bind(el, then) 綁定按鈕
   本檔由 index.html 直接載入（很小）；原檔腳本要的 KANA、speak 等在 render 時補載 kana-data.js。
   ========================================================= */
(function () {
  'use strict';
  const esc = App.esc;
  const SRC = { 'kana-guide': '日文講義.html', 'kana-drill': '50音訓練表.html' };
  const st = () => { const S = App.state; if (!S.kanaPrep || typeof S.kanaPrep !== 'object') S.kanaPrep = {}; return S.kanaPrep; };
  const KanaPrep = {
    state: st,
    done: () => { const s = st(); return !!(s.skip || (s.guide && s.drill)); },
    // V3.38.0 C4 使用者決定：初學者（還沒學過任何假名、也沒看完講義與訓練表）先看講義、訓練表才進分行練習；可按「我已經會了」跳過
    need: () => { if (KanaPrep.done()) return false; const L = window.Learn; return !(L && L.kanaLearned && L.kanaLearned().length); },
    gate() { return `<div class="kp-gate panel"><p><b>📌 第一次學五十音：先看講義與訓練表</b></p><p class="muted">講義用圖解和諧音帶你認字，訓練表練筆順與發音，看完再進分行練習。</p><div class="kp-mini"><button type="button" class="btn primary" data-kp="guide">🎓 先看入門講義</button><button type="button" class="btn" data-kp="drill">🎯 50 音訓練表</button></div><button type="button" class="btn ghost sm" data-kp="skip">我已經會了，直接練習</button></div>`; },
    mark(k) { st()[k] = Date.now(); App.save(); },
    // 五十音分頁常駐兩張小卡（選讀：講義、訓練表）
    mini() { return `<div class="kp-mini"><button type="button" data-kp="guide">🎓 入門講義</button><button type="button" data-kp="drill">🎯 訓練表</button></div>`; },
    bind(el, then, onSkip) {
      el.querySelectorAll('[data-kp]').forEach(b => b.onclick = () => {
        const k = b.dataset.kp;
        if (k === 'skip') { KanaPrep.mark('skip'); return onSkip ? onSkip() : App.render(); }
        App.go(k === 'guide' ? 'kana-guide' : 'kana-drill', then ? { then } : {});
      });
    }
  };
  window.KanaPrep = KanaPrep;
  // 舊模組裡的 <a href="日文講義.html">、<a href="50音訓練表.html"> 一律改在 App 內開
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a[href]'); if (!a) return;
    const h = decodeURIComponent(a.getAttribute('href') || '');
    const to = h === '日文講義.html' ? 'kana-guide' : h === '50音訓練表.html' ? 'kana-drill' : '';
    if (to) { e.preventDefault(); App.go(to); }
  });

  // 原檔快取（同一份只抓一次）
  const CACHE = {};
  const fetchDoc = f => CACHE[f] || (CACHE[f] = fetch(encodeURI(f)).then(r => { if (!r.ok) throw new Error(r.status); return r.text(); }).catch(e => { delete CACHE[f]; throw e; }));
  // 原檔樣式：:root／html／body 換成 shadow 內的容器
  const scopeCSS = css => css.replace(/:root\b/g, ':host').replace(/(^|[}\s,])html\s*\{/g, '$1:host{').replace(/(^|[}\s,])body(?=[\s{,:.])/g, '$1.kg-body');
  /* V3.43.0 U24：講義、訓練表跟著深色主題。原檔是淺色紙本配色，深色時把亮底換成卡片色、深字換成文字色；只套用在螢幕，列印仍是原本配色 */
  const isDark = () => getComputedStyle(document.documentElement).colorScheme.includes('dark');
  const lum = h => { h = h.replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&'); const n = parseInt(h, 16); return ((n >> 16 & 255) * .299 + (n >> 8 & 255) * .587 + (n & 255) * .114) / 255; };
  const toDark = css => css.replace(/(^|[;{\s"])(background(?:-color)?|color|border(?:-[a-z]+)?|fill|stroke)(\s*:\s*)([^;}"]*)/g, (m, a, p, c, v) => a + p + c + v
    .replace(/var\(--red\)/g, x => p.startsWith('background') ? '#b8392f' : x).replace(/var\(--blue\)/g, x => p.startsWith('background') ? '#2f6fb5' : x)
    .replace(/\bred\b(?!\))/g, x => p === 'color' ? '#ff8a7d' : x)
    .replace(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b/gi, h => { const l = lum(h);
      if (p.startsWith('background')) return l > .8 ? (l > .985 ? 'var(--card)' : 'var(--chip)') : h;
      if (p === 'color') return l > .9 ? h : l < .25 ? 'var(--text)' : l < .7 && !/d6453d|2f6fb5|2e8b57|f08a5d/i.test(h) ? 'var(--muted)' : /d6453d/i.test(h) ? '#ff8a7d' : /2f6fb5/i.test(h) ? '#8ab8f0' : h;
      if (p.startsWith('border')) return l > .75 ? 'var(--line2)' : h;
      return h; }));
  const DKV = ':host{--red:#ff8a7d;--ink:var(--text);--soft:var(--chip);--blue:#8ab8f0;--green:#5fcf95;--line:var(--line2)}.kg-body{background:var(--bg)!important;color:var(--text)}';
  function darkDoc(root, css, host) {
    const noPrint = css.replace(/@media print\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '').replace(/:host\{--red[^}]*\}/, '');
    const sty = document.createElement('style'); root.insertBefore(sty, root.querySelector('.kg-body'));
    const paint = () => {
      if (!host.isConnected) { document.removeEventListener('themechange', paint); return; }
      const dk = isDark(); sty.textContent = dk ? `@media screen{${toDark(noPrint)}${DKV}}` : '';
      root.querySelectorAll('[style],svg [fill]').forEach(x => {
        if (x.dataset.st0 == null) { x.dataset.st0 = x.getAttribute('style') || ''; x.dataset.fl0 = x.getAttribute('fill') || ''; }
        if (x.dataset.st0 && /#|var\(--(red|blue)/.test(x.dataset.st0) && !/display/.test(x.getAttribute('style') || '')) x.setAttribute('style', dk ? toDark(x.dataset.st0) : x.dataset.st0);
        if (/^#/.test(x.dataset.fl0) && x.tagName !== 'text' && lum(x.dataset.fl0) > .9) x.setAttribute('fill', dk ? '#2b2f34' : x.dataset.fl0);
      });
    };
    paint(); document.addEventListener('themechange', paint);
  }
  const KEYS = new Set();   // 原檔掛在 document 的 keydown：離開頁面後失效
  // V3.52.0 講義、訓練表的外觀跟全站一樣：白底黑字、細線、黑色藥丸按鈕；內容和操作不變（列印仍用原檔樣式）
  const LOOK = `@media screen{
    :host{--red:var(--text);--blue:var(--muted);--ink:var(--text);--soft:var(--chip);--line:var(--line2)}
    .kg-body{background:none!important;color:var(--text);font-family:inherit;border-radius:0!important}
    .kg-body .wrap{padding:0!important}
    .kg-body header.cover{background:var(--chip);color:var(--text);border-radius:20px;padding:26px 20px;text-align:left}
    .kg-body header.cover h1{font-size:1.6em!important}.kg-body .sun{background:#e2543a;width:84px;height:84px;right:-18px;top:-22px}
    .kg-body header.cover p{max-width:80%;font-size:1em;color:var(--muted)}
    .kg-body h1{text-align:left;color:var(--text);font-size:1.5em}.kg-body .sub{text-align:left;color:var(--muted)}
    .kg-body section,.kg-body .panel,.kg-body nav.toc{background:none!important;border:0;border-radius:0;box-shadow:none;padding:8px 0!important}
    .kg-body h2{border:0;padding:0;color:var(--text);font-size:1.3em}.kg-body h3{color:var(--text)}
    .kg-body a{color:var(--text)}
    .kg-body .tip,.kg-body .key{background:var(--chip);border:0;border-radius:16px;padding:14px 16px;color:var(--text)}
    .kg-body .tabs,.kg-body .opt{justify-content:flex-start;flex-wrap:nowrap;overflow-x:auto;gap:18px;scrollbar-width:none;margin-bottom:6px}
    .kg-body .tabs button,.kg-body .opt button,.kg-body .tabs button.on,.kg-body .opt button.on{flex:none;min-height:44px;padding:0;border:0;border-radius:0;background:none;color:var(--faint);font-weight:500;white-space:nowrap}
    .kg-body .tabs button.on,.kg-body .opt button.on{color:var(--text);font-weight:700;background:linear-gradient(var(--text),var(--text)) 0 100%/100% 2.5px no-repeat}
    .kg-body .opt label{flex:none;min-height:44px;display:inline-flex;align-items:center;gap:6px;white-space:nowrap;color:var(--muted)}
    .kg-body .ctrl button,.kg-body .btn{min-height:48px;padding:0 20px;border:0;border-radius:999px;background:var(--chip);color:var(--text);font-weight:700}
    .kg-body td,.kg-body th{border-color:var(--line)!important}.kg-body th,.kg-body table.grid th{background:none!important;color:var(--faint);font-weight:500}
    .kg-body .cell .r,.kg-body .cell .h,.kg-body .cell .k small,.kg-body .card .r,.kg-body .card .kk{color:var(--faint);font-weight:400}
    .kg-body .cell .k,.kg-body .card .k{font-weight:500}.kg-body .cell:hover{background:var(--chip)}.kg-body .cell.done{background:var(--chip)}
    .kg-body .card{border:0;border-radius:14px;background:var(--chip);box-shadow:none}.kg-body .card .h{background:none;color:var(--muted);padding:0}.kg-body .card.empty{background:none}
    .kg-body .script-box{border:0;background:var(--chip);border-radius:16px}
    .kg-body .flash .f,.kg-body .flash .b{border:0;background:var(--bg);box-shadow:0 6px 28px rgb(0 0 0/.12);color:var(--text)}
    .kg-body .flash .b .r,.kg-body .flash .b .h{color:var(--text)}
    .kg-body .choices button{border:1px solid var(--line2);border-radius:16px;background:var(--bg);color:var(--text)}
  }`;

  function render(el, params, name) {
    params = params || {};
    const f = SRC[name];
    el.innerHTML = `<section class="kg"><div class="kg-host"></div><div class="kg-next"></div></section>`;   // .kg-next 固定在底部導覽上方
    const host = el.querySelector('.kg-host'), next = el.querySelector('.kg-next');
    host.innerHTML = '<p class="center muted" style="margin:48px 0">載入中…</p>';
    Promise.all([fetchDoc(f), typeof KANA === 'undefined' ? App.loadScript('kana-data.js') : 0]).then(([html]) => {
      if (!host.isConnected) return;
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const css = [...doc.querySelectorAll('style')].map(s => s.textContent).join('\n');
      const code = [...doc.querySelectorAll('script:not([src])')].map(s => s.textContent).join('\n;\n');
      doc.querySelectorAll('script, style').forEach(s => s.remove());
      host.innerHTML = '';
      const root = host.attachShadow ? host.attachShadow({ mode: 'open' }) : host;
      const fs = document.documentElement.dataset.fs; if (fs) host.classList.add('fs-' + fs);   // 大字：表格縮字、不切掉右欄
      root.innerHTML = `<style>${scopeCSS(css)}
        :host{display:block}.kg-body{min-height:0!important;border-radius:16px;overflow-x:auto}
        .kg-body table{table-layout:fixed;width:100%}.kg-body td,.kg-body th{overflow-wrap:anywhere}
        :host(.fs-l) table{font-size:.9em}:host(.fs-xl) table{font-size:.78em}:host(.fs-xl) .grid td{padding:4px 2px!important}
        .kg-body a.btn[href$=".html"],.kg-body p.noprint:has(a.btn){display:none!important}
        .kg-body .wrap{padding:16px 12px!important}
        @media(max-width:420px){.kg-body h1{font-size:1.6em!important}.kg-body section{padding:16px 14px!important}}</style>
        <div class="kg-body">${doc.body.innerHTML}</div>`;
      darkDoc(root, scopeCSS(css), host);
      { const s = document.createElement('style'); s.textContent = LOOK; root.appendChild(s);
        // 標題、目錄、按鈕的 emoji 拿掉；字形聯想用的圖保留（那是內容）
        root.querySelectorAll('header.cover,nav.toc,h1,h2,h3,.sub,.tabs,.opt,.ctrl,.btn').forEach(x => { const w = document.createTreeWalker(x, NodeFilter.SHOW_TEXT); while (w.nextNode()) { const t = w.currentNode, v = t.nodeValue.replace(/(?:\p{Extended_Pictographic}|\p{Regional_Indicator})[\u200D\uFE0F\p{Extended_Pictographic}\p{Emoji_Modifier}]*\s?/gu, ''); if (v !== t.nodeValue) t.nodeValue = v; } }); }   // V3.52.0 和全站同一種外觀
      // 原檔互連連結 → App 路由
      root.querySelectorAll('a[href]').forEach(a => {
        const h = decodeURIComponent(a.getAttribute('href') || '');
        const to = h === '日文講義.html' ? 'kana-guide' : h === '50音訓練表.html' ? 'kana-drill' : '';
        if (to) a.onclick = e => { e.preventDefault(); App.go(to, params.then ? { then: params.then } : {}); };
        else if (h.startsWith('#')) a.onclick = e => { e.preventDefault(); const t = root.getElementById ? root.getElementById(h.slice(1)) : root.querySelector(h); if (t) t.scrollIntoView({ behavior: (window.Game && Game.reduced && Game.reduced() ? 'auto' : 'smooth'), block: 'start' }); };
      });
      // 以代理 document 執行原檔腳本（speak 等用全域 kana-data.js）
      const D = {
        getElementById: id => root.getElementById ? root.getElementById(id) : root.querySelector('#' + id),
        querySelector: s => root.querySelector(s), querySelectorAll: s => root.querySelectorAll(s),
        createElement: (...a) => document.createElement(...a), createTextNode: t => document.createTextNode(t),
        addEventListener: (t, fn, o) => { const w = e => { if (!host.isConnected) { document.removeEventListener(t, w, o); KEYS.delete(w); return; } if (e.target && e.target.closest && e.target.closest('input,textarea,select') && e.target.getRootNode() === document) return; fn(e); }; KEYS.add(w); document.addEventListener(t, w, o); },
        get body() { return root; }, get documentElement() { return document.documentElement; }
      };
      try { new Function('document', code)(D); } catch (e) { console.error(e); }
      if (name === 'kana-guide') pager(root, el, next, params);   // V3.39.1 每屏一節＋進度條＋章節列＋記住位置
      // 訓練表測驗：答對／答錯接全站音效與學習紀錄（kana:あ）
      if (name === 'kana-drill') root.addEventListener('click', e => {
        const b = e.target.closest && e.target.closest('#qc button'); if (!b) return;
        const ok = b.classList.contains('ok'), ng = b.classList.contains('ng'); if (!ok && !ng) return;
        const fb = (root.getElementById ? root.getElementById('qfb') : root.querySelector('#qfb')) || {};
        const m = String(fb.textContent || '').match(/(?:正確！|答案是\s*)([ぁ-ゖ]+)/);
        if (window.Game && Game.sfx) Game.sfx(ok ? 'ok' : 'ng');
        if (m && window.Learn && Learn.record) Learn.record('kana:' + m[1], ok ? 2 : 0, { type: 'kana', m: { jp: m[1], kana: m[1], source: '🎯 50 音訓練表' } });
      });
    }).catch(() => { if (host.isConnected) host.innerHTML = App.failHTML(); });
    // 頁尾：下一步
    const then = params.then || '';
    // 下一步：今日課；或路線上下一個還沒學完的分行（あ行、か行都學過就不再寫「第一課」）
    const nx = (() => { try { return window.Path && Path.nextUnit ? Path.nextUnit('kana') : null; } catch (e) { return null; } })();
    const startTxt = then === 'today' ? '開始今日練習' : then ? '回到這一行' : nx ? '開始 ' + String(nx.title).split('：')[0] : '開始あ行';
    const goStart = () => then && then !== 'today' ? App.go('path-unit', { id: then }) : then === 'today' ? App.go('today') : App.go('path-unit', { id: nx ? nx.id : 'kana-k1' });
    if (name === 'kana-guide') {
      next.hidden = true;   // 內容由 pager 控制：第 1～9 節＝「下一節」，最後一節才是「下一步：50 音訓練表」（V3.43.0 U21）
    } else {
      next.innerHTML = `<button type="button" class="btn primary block" data-n="go">${esc(startTxt)} →</button>`;   // 底部條只放一顆滿寬按鈕（評審 v16 P1）
      next.querySelector('[data-n=go]').onclick = () => { KanaPrep.mark('drill'); goStart(); };
    }
  }
  /* V3.39.1（UI/UX 審查 #7 #8）：講義手機卡片化——每屏一節（原檔 10 個 section），頂端進度條、章節列表可跳、讀過打勾、記住位置；
     最後一屏才出現「下一步：50 音訓練表」，章節列最後兩項接訓練表與分行練習，五十音入門成為一條路線 */
  function pager(root, el, next, params) {
    const goDrill = () => App.go('kana-drill', params.then ? { then: params.then } : {});
    const secs = [...root.querySelectorAll('.kg-body section')]; if (secs.length < 2) { next.hidden = false; next.innerHTML = '<button type="button" class="btn primary block">下一步：50 音訓練表 →</button>'; next.firstChild.onclick = () => { KanaPrep.mark('guide'); goDrill(); }; return; }
    const s = st(); s.read = Array.isArray(s.read) ? s.read : [];
    const intro = [...root.querySelector('.kg-body .wrap, .kg-body').children].filter(x => x.tagName !== 'SECTION' && !x.querySelector('section'));
    const title = i => (secs[i].querySelector('h2') || {}).textContent || '第 ' + (i + 1) + ' 節';
    const bar = document.createElement('div'); bar.className = 'kg-pg';
    el.querySelector('.kg').insertBefore(bar, el.querySelector('.kg-host'));
    let i = Math.min(Math.max(0, +s.pos || 0), secs.length - 1);
    const show = () => {
      secs.forEach((x, k) => { x.hidden = k !== i; x.style.display = k === i ? '' : 'none'; });
      intro.forEach(x => { x.style.display = i === 0 ? '' : 'none'; });
      if (!s.read.includes(i)) s.read.push(i);
      s.pos = i; if (i === secs.length - 1) s.guide = s.guide || Date.now(); App.save();
      bar.innerHTML = `<div class="kg-prog" role="progressbar" aria-valuemin="1" aria-valuemax="${secs.length}" aria-valuenow="${i + 1}"><i style="width:${Math.round((i + 1) / secs.length * 100)}%"></i></div>
        <details class="kg-toc"><summary>📑 ${i + 1}／${secs.length}　${App.esc(title(i))}</summary><ol>${secs.map((x, k) => `<li><button type="button" data-k="${k}" class="${k === i ? 'on' : ''}">${s.read.includes(k) ? '✓ ' : ''}${App.esc(title(k))}</button></li>`).join('')}<li><button type="button" data-to="drill">🎯 50 音訓練表 ›</button></li><li><button type="button" data-to="units">🔤 分行練習 ›</button></li></ol></details>`;
      next.innerHTML = `<button type="button" class="btn" data-d="-1"${i ? '' : ' disabled'}>‹ 上一節</button>${i < secs.length - 1 ? '<button type="button" class="btn primary block" data-d="1">下一節 ›</button>' : '<button type="button" class="btn primary block" data-drill>下一步：50 音訓練表 →</button>'}`;
      next.hidden = false;
      { const db = next.querySelector('[data-drill]'); if (db) db.onclick = goDrill; }
      bar.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { i = +b.dataset.k; show(); top(); });
      bar.querySelectorAll('[data-to]').forEach(b => b.onclick = () => { b.dataset.to === 'drill' ? goDrill() : App.go('path', { tab: 'kana' }); });
      next.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { i = Math.min(secs.length - 1, Math.max(0, i + +b.dataset.d)); show(); top(); });
    };
    const top = () => { try { el.scrollIntoView({ block: 'start' }); window.scrollTo(0, 0); } catch (e) { } };
    show();
  }
  App.register('kana-guide', { title: '五十音入門', icon: '🎓', nav: false, navParent: 'path', render: (el, p) => render(el, p, 'kana-guide') });
  App.register('kana-drill', { title: '50 音訓練表', icon: '🎯', nav: false, navParent: 'path', render: (el, p) => render(el, p, 'kana-drill') });
})();
