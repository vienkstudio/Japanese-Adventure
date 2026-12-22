/* 📥 離線準備（路由 offline，首頁按鈕進入）
   兩個包（清單 offline-manifest.json，tools/build-offline-manifest.mjs 產生）：
   app＝🧳 旅遊必備包（全部功能：場景、手冊、練習、課程、閱讀、常用詞查詢；不含完整詞典）
   dict＝📘 完整詞典（延伸詞典分片 data/dictionary/*）
   下載：逐檔放進本版快取（'jpq-v'+App.VERSION），顯示進度、容量、失敗檔案，可重試。
   核對：每個檔案都用標頭 x-jpq-cache-only 重新讀取（sw.js 只看快取、不連網＝等同斷網重新載入），全部讀得到才顯示綠色「已可離線使用」。
   結果存 localStorage 'jpq-offline'：{app:{v, n, at}, dict:{…}}；版本更新後由 sw.js 搬移，首頁會自動再核對一次。 */
(function () {
  'use strict';
  const esc = App.esc, KEY = 'jpq-offline', MAN = 'offline-manifest.json';
  const PACKS = {
    app: { ic: '🧳', name: '旅遊必備包', desc: '全部功能：旅遊場景與店員對話、旅遊手冊與緊急句、今日練習、五十音、日檢、商務、閱讀、常用詞查詢（不含完整詞典）' },
    dict: { ic: '📘', name: '完整詞典', desc: '延伸詞典約 26 萬詞：沒下載時，只有查過的字能離線再查；含漢字筆順' }
  };
  const st = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } };
  const setSt = (k, v) => { const o = st(); if (v) o[k] = v; else delete o[k]; try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { } };
  // 快取名稱以「目前控制頁面的 SW」為準（頁面和 SW 版本可能短暫不同）；問不到才用頁面版本
  let CN = null;
  function cname() {
    if (CN) return CN;
    const fb = 'jpq-v' + App.VERSION, ctl = navigator.serviceWorker && navigator.serviceWorker.controller;
    if (!ctl) return Promise.resolve(fb);
    return (CN = new Promise(res => { const ch = new MessageChannel(), t = setTimeout(() => res(fb), 1500); ch.port1.onmessage = e => { clearTimeout(t); res(String(e.data || fb)); }; ctl.postMessage('jpq-cache', [ch.port2]); }));
  }
  const abs = f => new URL(f === './' ? './' : encodeURI(f), location.href).href;
  const mb = b => (b / 1048576).toFixed(b < 10485760 ? 1 : 0) + 'MB';
  const ok = () => 'caches' in window && !!navigator.serviceWorker;
  // 狀態：ready＝本版核對通過；stale＝舊版通過過（更新後要再核對）；none
  function status(k) { const s = st()[k]; return !s ? 'none' : s.v === App.VERSION ? 'ready' : 'stale'; }
  let MANP = null;
  function manifest() {
    return MANP || (MANP = fetch(MAN, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error('manifest'); const cp = r.clone(); return cname().then(n => caches.open(n)).then(c => c.put(abs(MAN), cp)).catch(() => { }).then(() => r.json()); })
      .catch(() => caches.match(abs(MAN), { ignoreSearch: true }).then(r => r ? r.json() : Promise.reject(new Error('沒有網路，也還沒存過離線清單'))))
      .catch(e => { MANP = null; throw e; }));
  }
  // 逐檔核對（只看快取）：回傳缺少的檔案
  async function verify(k, onProg) {
    if (!navigator.serviceWorker.controller) throw new Error('nosw');
    const m = await manifest(), files = m.packs[k], miss = [];
    let i = 0, done = 0;
    const worker = async () => {
      while (i < files.length) {
        const f = files[i++][0];
        try { const r = await fetch(abs(f), { headers: { 'x-jpq-cache-only': '1' }, cache: 'no-store' }); if (!r.ok) miss.push(f); else if (r.body) r.body.cancel && r.body.cancel(); } catch (e) { miss.push(f); }
        done++; if (onProg && done % 10 === 0) onProg(done, files.length);
      }
    };
    await Promise.all([worker(), worker(), worker(), worker(), worker(), worker()]);
    if (!miss.length) setSt(k, { v: App.VERSION, n: files.length, at: Date.now() });
    else if (status(k) === 'ready') setSt(k, null);
    return miss;
  }
  // 下載缺的檔案（已在快取的略過）
  async function download(k, only, onProg) {
    const m = await manifest(), all = m.packs[k], list = only ? all.filter(x => only.includes(x[0])) : all;
    const c = await caches.open(await cname()), fail = [];
    const total = list.reduce((a, x) => a + x[1], 0);
    let i = 0, bytes = 0;
    const worker = async () => {
      while (i < list.length) {
        const [f, size] = list[i++], url = abs(f);
        try {
          if (!(await c.match(url, { ignoreSearch: true }))) { const r = await fetch(url, { cache: 'no-cache' }); if (!r.ok) throw new Error(r.status); await c.put(url, r); }
        } catch (e) { fail.push(f); }
        bytes += size; onProg && onProg(bytes, total);
      }
    };
    await Promise.all([worker(), worker(), worker(), worker(), worker(), worker()]);
    return fail;
  }
  // 首頁用：本版還沒核對過但舊版核對過 → 背景再核對一次（版本更新後）
  function autoCheck() {
    if (!ok() || !navigator.serviceWorker.controller) return Promise.resolve();
    return Promise.all(Object.keys(PACKS).filter(k => status(k) === 'stale').map(k => verify(k).catch(() => { }))).then(() => { });
  }

  const RUN = {};   // k → {phase:'dl'|'verify', p, t, fail:[]}
  function render(el) {
    if (!ok()) { el.innerHTML = `<section class="of"><h1>📥 離線準備</h1><p class="of-bad">這個瀏覽器不支援離線保存。請改用 Chrome、Safari 或 Edge 開啟，出國前也可先截圖緊急句。</p></section>`; return; }
    el.innerHTML = '<p class="center muted" style="margin:48px 0">讀取離線清單…</p>';
    const waiting = el.firstElementChild;
    manifest().then(m => { if (waiting.isConnected) draw(el, m); }).catch(e => { if (!waiting.isConnected) return; el.innerHTML = `<section class="of"><h1>📥 離線準備</h1><p class="of-bad">讀不到離線清單：${esc(e.message)}。請連上網路後再開一次。</p></section>`; });
  }
  function packHTML(k, m) {
    const P = PACKS[k], files = m.packs[k], size = files.reduce((a, x) => a + x[1], 0), s = status(k), R = RUN[k];
    const badge = s === 'ready' ? '<b class="of-ok">✅ 已可離線使用</b>' : s === 'stale' ? '<b class="of-warn">🔄 版本已更新，需要再核對</b>' : '<b class="of-no">尚未準備</b>';
    let body = '';
    if (R && R.phase) body = `<div class="of-prog"><div class="bar"><div style="width:${Math.round((R.p || 0) * 100)}%"></div></div><small>${esc(R.t || '')}</small></div>`;
    else if (R && R.fail && R.fail.length) body = `<div class="of-fail"><p>⚠️ ${R.fail.length} 個檔案沒成功${R.miss ? '（核對時讀不到）' : ''}：</p><ul>${R.fail.slice(0, 8).map(f => `<li>${esc(f)}</li>`).join('')}${R.fail.length > 8 ? `<li>…另 ${R.fail.length - 8} 個</li>` : ''}</ul><button type="button" class="btn primary" data-retry="${k}">🔁 重試失敗的檔案</button></div>`;
    const btn = R && R.phase ? '' : s === 'ready' ? `<button type="button" class="btn sm" data-verify="${k}">🔍 再核對一次</button>` : `<button type="button" class="btn primary" data-dl="${k}">📥 ${s === 'stale' ? '更新並核對' : '下載並核對'}（${mb(size)}）</button>`;
    const when = s === 'ready' ? `<small class="muted">核對 ${st()[k].n} 個檔案・${new Date(st()[k].at).toLocaleString()}</small>` : '';
    return `<div class="of-pack" data-pack="${k}"><div class="of-ph"><span class="ic" aria-hidden="true">${P.ic}</span><span><b>${esc(P.name)}</b><small>${files.length} 個檔案・${mb(size)}</small></span>${badge}</div>
      <p class="of-desc">${esc(P.desc)}</p>${body}<div class="of-act">${btn}${when}</div></div>`;
  }
  function voiceLine() {
    const v = App.jaVoices ? App.jaVoices() : [], loc = v.filter(x => x.localService);
    if (App.voiceOK && App.voiceOK() === false) return '這台裝置目前沒有日文語音：發音按鈕會改顯示文字。';
    if (!v.length) return '還不知道這台裝置有沒有日文語音。';
    return loc.length ? `有 ${loc.length} 個本機日文語音（通常可以離線發聲）。` : '日文語音是線上語音，斷網時可能沒有聲音。';
  }
  function draw(el, m) {
    const ctl = !!navigator.serviceWorker.controller;
    el.innerHTML = `<section class="of">
      <h1>📥 離線準備</h1>
      <p class="lead">出國前在有網路的地方下載。下載完會把每個檔案用「只讀快取、不連網」的方式重新讀一次，全部讀得到才顯示 ✅。</p>
      ${ctl ? '' : '<p class="of-bad">離線功能還沒啟動：請關掉這個 APP 再開一次，然後回到這裡。</p>'}
      ${Object.keys(PACKS).map(k => packHTML(k, m)).join('')}
      <h2>⚠️ 這些不能保證離線</h2>
      <ul class="of-lim">
        <li>🌐 <b>線上內容</b>：新聞文章、歌詞搜尋、外部影片、🌐 整句翻譯都要網路。已經存在裝置裡的自貼文章與歌曲可以離線看。</li>
        <li>🔊 <b>日語發音</b>：用手機／瀏覽器內建的語音引擎，能不能離線發聲要在這台裝置實測。${esc(voiceLine())}
          <br><button type="button" class="btn sm" id="of-say">🔊 測試發音</button> <small class="muted">開飛航模式後按一次，聽得到才算可以離線發音。</small></li>
        <li>💾 <b>學習進度</b>：存在這台裝置，離線照常記錄；換手機前請先備份。</li>
        <li>🔄 <b>版本更新</b>：新版會先把已下載的檔案搬好才換掉舊版；更新後回來這裡會自動再核對。</li>
      </ul>
    </section>`;
    el.querySelectorAll('[data-dl]').forEach(b => b.onclick = () => run(el, b.dataset.dl));
    el.querySelectorAll('[data-retry]').forEach(b => b.onclick = () => run(el, b.dataset.retry, RUN[b.dataset.retry].fail));
    el.querySelectorAll('[data-verify]').forEach(b => b.onclick = () => run(el, b.dataset.verify, null, true));
    el.querySelector('#of-say').onclick = () => App.speak('すみません、駅はどこですか。');
  }
  async function run(el, k, only, verifyOnly) {
    if (RUN[k] && RUN[k].phase) return;
    const R = RUN[k] = { phase: 'dl', p: 0, t: '準備中…' }, m = await manifest().catch(() => null);
    // 下載可跨頁持續；共用的 #main 在離開後仍然存在，不能覆蓋新頁面。
    const redraw = () => { if (el.isConnected && el.classList.contains('route-offline') && m) draw(el, m); };
    if (!m) { R.phase = null; R.fail = []; App.toast('讀不到離線清單，請連上網路'); return redraw(); }
    try {
      if (!verifyOnly) {
        if (!navigator.onLine) { R.phase = null; App.toast('現在沒有網路，連上網路後再下載'); return redraw(); }
        let last = 0;
        const fail = await download(k, only, (b, t) => { R.p = t ? b / t : 1; R.t = `下載中 ${mb(b)}／${mb(t)}`; if (Date.now() - last > 250) { last = Date.now(); redraw(); } });
        if (fail.length) { R.phase = null; R.fail = fail; R.miss = false; App.toast(`⚠️ ${fail.length} 個檔案下載失敗，可以按重試`); return redraw(); }
      }
      R.phase = 'verify'; R.p = 0; R.t = '核對中（只讀快取、不連網）…'; redraw();
      const miss = await verify(k, (d, t) => { R.p = d / t; R.t = `核對中 ${d}／${t}`; redraw(); });
      R.phase = null; R.fail = miss; R.miss = true;
      App.toast(miss.length ? `⚠️ 有 ${miss.length} 個檔案核對不到，請按重試` : `✅ ${PACKS[k].name}已可離線使用`, miss.length ? '' : 'ok');
    } catch (e) {
      R.phase = null; R.fail = R.fail || [];
      App.toast(e.message === 'nosw' ? '離線功能還沒啟動：請關掉 APP 再開一次' : '中斷了，請再試一次');
    }
    redraw();
  }
  App.register('offline', { title: '離線準備', icon: '📥', nav: false, navParent: 'lookup', render });
  window.Offline = { status, verify, download, autoCheck, PACKS };
})();
