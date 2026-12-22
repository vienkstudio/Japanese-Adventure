// 影片學習（動畫、日劇、生活影片、自己的影片）：路由 videos（片單、加影片）、video（觀看頁）
// 依賴：App、Learn、JPText、LinkImport、Reader、Songs（播放器、逐句畫面、循環、錄音都在 js/songs.js，和歌曲共用）
// 片單 data/videos.js 只有片名、時間點和單字；影片與字幕都在 YouTube 官方播放器裡，本站不抓、不收字幕。
// 使用者自己貼的字幕存 App.idb 'song:v:<YouTube id>'／'song:vf:<編號>'（同歌曲格式，多一個 cat），影片檔本身不存。
(function () {
  'use strict';
  const esc = App.esc;
  const toast = (m, t) => App.toast(m, t);
  const LV = ['N5', 'N4', 'N3', 'N2', 'N1'];
  const CATS = [['anime', '動畫'], ['drama', '日劇'], ['life', '生活'], ['mine', '我的']];
  const MAXL = 1500;
  const mm = s => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  /* ---------------- 內建片單 ---------------- */
  // [YouTube id, 分類, 難度, 秒數, 片名, 中文說明, 頻道, 中文字幕語言碼, [[單字, 讀音, 秒], …]]
  const all = () => window.VIDEOS || [];
  const rowOf = id => all().find(r => 'v:' + r[0] === id) || null;
  const metaOf = r => ({ lv: r[2], zh: r[5], by: r[6], cc: r[7], words: r[8] });
  function builtin(id) {
    const r = rowOf(id); if (!r) return null;
    return Object.assign({ id, cat: r[1], title: r[4], src: { type: 'yt', yt: r[0], dur: r[3] }, lines: [] }, metaOf(r));
  }
  // V3.48.0 影片級數由片中單字算：五色條＝各級單字的比例；級數＝涵蓋八成單字要到哪一級
  function mixOf(ws) {
    const L = ws.map(([jp, kana]) => lexOf(jp, kana || jp)).filter(Boolean).map(h => h[0]); if (!L.length) return null;
    const n = LV.map(l => L.filter(x => x === l).length); let acc = 0, at = LV.length - 1;
    for (let i = 0; i < LV.length; i++) { acc += n[i]; if (acc >= L.length * 0.8) { at = i; break; } }
    return { lv: LV[at], n, total: L.length };
  }
  function mixHTML(m, fallback) {
    if (!m) return fallback ? `<span class="lv-b ${fallback.toLowerCase()}">${fallback}</span>` : '';
    return `<span class="lvmix" role="img" aria-label="約 ${m.lv}・${LV.map((l, i) => m.n[i] ? l + ' ' + m.n[i] + ' 個' : '').filter(Boolean).join('、')}"><b class="lv-b ${m.lv.toLowerCase()}">${m.lv}</b><span class="lvmix-bar" aria-hidden="true">${LV.map((l, i) => m.n[i] ? `<i class="${l.toLowerCase()}" style="flex:${m.n[i]}"></i>` : '').join('')}</span></span>`;
  }
  // 存過字幕的內建影片：片單資料以現在的版本為準
  function hydrate(s) { const r = rowOf(s.id); return r ? Object.assign(s, metaOf(r)) : s; }

  // 片單單字 → 站內詞庫那一列（中文、級數、詞性、學習 id 都用詞庫的）
  let LEX = null, LEXN = 0;
  function lexOf(jp, kana) {
    const M = (window.MIND && MIND.lex) || {}, n = LV.reduce((k, l) => k + (M[l] || []).length, 0);
    if (!LEX || n !== LEXN) { LEX = new Map(); LEXN = n; LV.forEach(l => (M[l] || []).forEach(r => { const k = r[0] + '|' + (r[1] || r[0]); if (!LEX.has(k)) LEX.set(k, [l, r]); })); }
    return LEX.get(jp + '|' + kana) || null;
  }
  const lexReady = () => LV.reduce((p, l) => p.then(() => App.loadScript(`data/mind/lex-${l.toLowerCase()}.js`)), Promise.resolve());   // 影片先出現，單字再補上
  function words(s) {
    return (s.words || []).map(([jp, kana, at]) => {
      kana = kana || jp; const h = lexOf(jp, kana); if (!h) return null;
      const it = App.wordItem({ jp, kana, romaji: JPText.romaji(kana), zh: h[1][2], hint: `出自《${s.title}》${mm(at)}`, from: s.title }, '🎬 影片', 'word');
      it.id = Learn.rowId(h[1]); it.lv = h[0]; it.pos = h[1][3];
      return { it, at };
    }).filter(Boolean);
  }

  /* ---------------- 字幕解析 ---------------- */
  // 吃 .srt、.vtt、.ass、.lrc、YouTube「顯示轉錄稿」複製的文字、一行一句的純文字 → [{t, e, rows:[…]}]
  const KANA = /[ぁ-ゖァ-ヺ]/, HAN = /[㐀-鿿]/;
  const sec = (h, m, s) => Math.round(((+h || 0) * 3600 + (+m) * 60 + parseFloat(String(s).replace(',', '.'))) * 100) / 100;
  const CLOCK = '(?:(\\d{1,2}):)?(\\d{1,3}):(\\d{2}(?:[.,]\\d{1,3})?)';
  const R_ARROW = new RegExp('^\\s*' + CLOCK + '\\s*-->\\s*' + CLOCK), R_STAMP = new RegExp('^' + CLOCK + '(?:\\s+|$)(.*)$');
  // 轉錄稿在時間下面多一行「4 秒」「1 分鐘 10 秒」「1 minute, 10 seconds」
  const R_DUR = /^(?:\d+\s*(?:小時|時間|分鐘|分|秒鐘|秒|hours?|minutes?|seconds?)[\s,、]*)+$/i;
  const clean = x => String(x || '').replace(/\{[^}]*\}/g, '').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\\h/g, ' ')
    .replace(/^[♪♫♬\s]+|[♪♫♬\s]+$/g, '').replace(/^[（(【［\[][^）)】］\]]{1,14}[）)】］\]]\s*(?=\S)/, '').replace(/[\s　]+/g, ' ').trim();   // 句首的（說話者）拿掉
  const noise = x => !x || /^[（(【［\[][^）)】］\]]*[）)】］\]]$/.test(x) || !/[\p{L}\p{N}]/u.test(x);   // （ドアの音）、[音楽]
  function cues(text) {
    const src = String(text || '').replace(/^﻿/, '').replace(/\r\n?/g, '\n'), L = src.split('\n'), out = [];
    const push = (t, e, rows) => { rows = rows.map(clean).filter(x => !noise(x)); if (rows.length) out.push({ t, e, rows }); };
    if (/^Dialogue:/m.test(src)) {
      L.forEach(l => {
        const m = l.match(/^Dialogue:\s*[^,]*,\s*(\d+):(\d{1,2}):(\d{2}(?:\.\d+)?)\s*,\s*(\d+):(\d{1,2}):(\d{2}(?:\.\d+)?)\s*,(?:[^,]*,){6}(.*)$/);
        if (m && !/\\p[1-9]/.test(m[7])) push(sec(m[1], m[2], m[3]), sec(m[4], m[5], m[6]), m[7].split(/\\[Nn]/));
      });
    } else if (L.some(l => R_ARROW.test(l))) {
      let cur = null;
      L.forEach((l, i) => {
        const m = l.match(R_ARROW);
        if (m) { if (cur) push(cur.t, cur.e, cur.rows); cur = { t: sec(m[1], m[2], m[3]), e: sec(m[4], m[5], m[6]), rows: [] }; return; }
        if (!cur) return;
        if (!l.trim()) { push(cur.t, cur.e, cur.rows); cur = null; return; }
        if (/^\d+$/.test(l.trim()) && R_ARROW.test(L[i + 1] || '')) return;   // 沒有空行隔開的編號
        cur.rows.push(l);
      });
      if (cur) push(cur.t, cur.e, cur.rows);
    } else if (L.some(l => /^\s*\[\d{1,3}:\d{2}/.test(l))) {
      L.forEach(l => {
        const tags = [...l.matchAll(/\[(\d{1,3}):(\d{2}(?:[.:]\d{1,3})?)\]/g)], tx = l.replace(/\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/g, '');
        tags.forEach(m => push(sec(0, m[1], m[2].replace(':', '.')), null, [tx]));
      });
    } else if (L.filter(l => R_STAMP.test(l.trim())).length >= 2) {
      let cur = null;
      L.forEach(l => {
        l = l.trim(); const m = l.match(R_STAMP);
        if (m) { if (cur) push(cur.t, null, cur.rows); cur = { t: sec(m[1], m[2], m[3]), rows: m[4] && !R_DUR.test(m[4]) ? [m[4]] : [] }; return; }
        if (cur && l && !R_DUR.test(l)) cur.rows.push(l);
      });
      if (cur) push(cur.t, null, cur.rows);
    } else L.forEach(l => push(null, null, [l]));
    return out;
  }
  // 雙語字幕：同一格裡有假名的是日文、沒有假名的是中文。先看整份是不是雙語，免得把「東京都」這種純漢字的日文當中文
  function split(list) {
    const two = list.filter(c => c.rows.length > 1), bi = two.filter(c => c.rows.some(x => KANA.test(x)) && c.rows.some(x => !KANA.test(x) && HAN.test(x)));
    const isBi = bi.length >= 1 && bi.length >= two.length * 0.6 && bi.length >= list.length * 0.4;
    const zhFirst = bi.filter(c => !KANA.test(c.rows[0])).length > bi.length / 2;
    return list.map(c => {
      if (!isBi || c.rows.length < 2) return { jp: c.rows.join(' '), zh: '', t: c.t, e: c.e };
      let ja = c.rows.filter(x => KANA.test(x)), zh = c.rows.filter(x => !KANA.test(x));
      if (!ja.length) { const k = Math.ceil(c.rows.length / 2); ja = zhFirst ? c.rows.slice(k) : c.rows.slice(0, k); zh = zhFirst ? c.rows.slice(0, k) : c.rows.slice(k); }
      return { jp: ja.join(' '), zh: zh.join(' '), t: c.t, e: c.e };
    });
  }
  // 回傳 {lines:[{jp, zh, t, e}], timed, cut}；讀不到日文時丟出中文說明
  function parseSub(text, zhText) {
    let list = split(cues(text));
    // 兩種語言分成兩格、時間相同（.ass 常見）：併成一句
    if (list.length && list.every(l => l.t != null)) {
      list.sort((a, b) => a.t - b.t);
      const m = [];
      list.forEach(l => {
        const p = m[m.length - 1], near = p && Math.abs(p.t - l.t) < 0.2;
        if (near && !p.zh && !l.zh && KANA.test(p.jp) !== KANA.test(l.jp) && HAN.test(p.jp + l.jp)) { if (KANA.test(l.jp)) { p.zh = p.jp; p.jp = l.jp; } else p.zh = l.jp; }
        else if (near && p.jp === l.jp) p.e = Math.max(p.e || 0, l.e || 0) || null;   // 特效字幕重複好幾層
        else m.push(l);
      });
      list = m;
    }
    if (!list.some(l => KANA.test(l.jp))) throw new Error(list.length ? '這份字幕裡沒有日文，請改貼日文字幕。' : '讀不到字幕，請確認有貼上內容。');
    const cut = Math.max(0, list.length - MAXL); if (cut) list = list.slice(0, MAXL);
    const timed = list.every(l => l.t != null);
    if (String(zhText || '').trim()) {
      const Z = cues(zhText).map(c => ({ t: c.t, e: c.e, zh: c.rows.join(' ') }));
      if (timed && Z.length && Z.every(z => z.t != null)) list.forEach((l, i) => {
        const end = l.e || (list[i + 1] ? list[i + 1].t : l.t + 5);
        const hit = Z.filter((z, k) => { const ze = z.e || (Z[k + 1] ? Z[k + 1].t : z.t + 5), o = Math.min(end, ze) - Math.max(l.t, z.t); return o > 0.3 && o >= Math.min(end - l.t, ze - z.t) * 0.5; });
        if (hit.length) l.zh = hit.map(z => z.zh).join(' ');
      });
      else Z.forEach((z, i) => { if (list[i]) list[i].zh = z.zh; });
    }
    return { lines: list.map(l => { const o = { jp: l.jp, zh: l.zh || '', t: l.t }; if (l.e != null && l.e > l.t) o.e = l.e; if (o.zh) o.zs = 'user'; return o; }), timed, cut };
  }
  // 字幕檔常見編碼：UTF-8、UTF-16、日文 Shift_JIS、中文 Big5／GB18030
  function decode(buf) {
    const u = new Uint8Array(buf);
    if (u[0] === 0xFF && u[1] === 0xFE) return new TextDecoder('utf-16le').decode(buf);
    if (u[0] === 0xFE && u[1] === 0xFF) return new TextDecoder('utf-16be').decode(buf);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { }
    for (const c of ['shift_jis', 'big5', 'gb18030']) { try { const t = new TextDecoder(c, { fatal: true }).decode(buf); if (c !== 'shift_jis' || KANA.test(t)) return t; } catch (e) { } }
    return new TextDecoder('utf-8').decode(buf);
  }

  /* ---------------- 片單 ---------------- */
  const FILES = new Map();   // 影片檔只留在記憶體：重新整理後要再選一次
  let TAB = 'anime';
  App.register('videos', {
    title: '動畫・日劇・影片', icon: '🎬', nav: false, navParent: 'path',
    render(el, params) { listView(el, (params || {}).tab); }
  });
  const thumb = yt => `<img loading="lazy" alt="" src="https://i.ytimg.com/vi/${esc(yt)}/mqdefault.jpg" onerror="this.remove()">`;
  const done = id => !!(App.state.cleared || {})['video:' + id];
  function listView(el, tab) {
    if (CATS.some(c => c[0] === tab)) TAB = tab;
    const T = TAB, lv = String((App.profile() || {}).lv || '').toUpperCase(), me = lv === 'ZERO' ? 0 : LV.indexOf(lv), far = r => { const d = LV.indexOf(r[2]) - me; return me < 0 ? d : Math.abs(d) * 2 + (d > 0 ? 1 : 0); }, rows = all().filter(r => r[1] === T).sort((a, b) => far(a) - far(b));   // 自己的程度排前面，再由近到遠
    el.innerHTML = `<div class="sg-home vd-home">
      ${window.NAV && NAV.media ? NAV.media('videos', `<select class="kb-s m-sel" data-vt aria-label="類別">${CATS.map(([k, n]) => `<option value="${k}"${k === T ? ' selected' : ''}>${n}</option>`).join('')}</select>`, '<button type="button" class="m-add" id="vdAdd" aria-expanded="false" aria-controls="vdForm" aria-label="加影片">＋</button>') : '<button type="button" class="sg-add" id="vdAdd" aria-expanded="false" aria-controls="vdForm">＋ 加影片</button>'}
      <form id="vdForm" class="rd-box" hidden>
        <label class="rd-lbl">YouTube 網址<input class="rd-in" type="url" id="vdLink" inputmode="url" placeholder="https://www.youtube.com/watch?v=…"></label>
        <div class="rd-row"><button type="submit" class="btn primary" id="vdGo">加入這支影片</button><label class="btn vd-file">選電腦或手機裡的影片檔<input type="file" id="vdFile" accept="video/*,.mkv"></label></div>
        <p class="rd-tip muted" id="vdMsg" role="status" aria-live="polite"></p>
      </form>
      ${T === 'mine' ? '<div class="rd-list" id="vdMine"><p class="muted rd-tip">讀取中…</p></div>' : `<div class="sg-wall vd-wall">${rows.map(r => `<button type="button" class="sg-cov" data-vd="v:${esc(r[0])}"><span class="sg-img">${thumb(r[0])}<i>${mm(r[3])}</i>${done('v:' + r[0]) ? '<em aria-label="看過了">✔</em>' : ''}</span><b lang="ja">${esc(r[4])}</b><span class="vd-zh">${esc(r[5])}</span><small class="muted"><span data-mix="${esc(r[0])}">${mixHTML(null, r[2])}</span> <span lang="ja">${esc(r[6])}</span></small></button>`).join('')}</div>`}
    </div>`;
    const $ = q => el.querySelector(q), msg = m => { const p = $('#vdMsg'); if (p) p.textContent = m; };
    $('#vdAdd').onclick = () => { const f = $('#vdForm'), b = $('#vdAdd'); f.hidden = !f.hidden; b.setAttribute('aria-expanded', String(!f.hidden)); b.textContent = f.hidden ? '＋' : '✕'; b.setAttribute('aria-label', f.hidden ? '加影片' : '收起'); if (!f.hidden) $('#vdLink').focus(); };
    const vt = el.querySelector('[data-vt]'); if (vt) vt.onchange = () => { App.replaceEntry('videos', { tab: vt.value }); listView(el, vt.value); };
    if (T !== 'mine') lexReady().then(() => el.querySelectorAll('[data-mix]').forEach(s => { const r = rowOf('v:' + s.dataset.mix); if (r) s.innerHTML = mixHTML(mixOf(r[8] || []), r[2]); })).catch(() => { });
    el.querySelectorAll('[data-vd]').forEach(b => b.onclick = () => App.go('video', { id: b.dataset.vd }));
    $('#vdForm').onsubmit = async e => {
      e.preventDefault();
      const yt = LinkImport.youtubeID($('#vdLink').value), id = 'v:' + yt, go = $('#vdGo');
      if (!yt) { msg('看不懂這個網址，請貼 YouTube 影片的網址。'); $('#vdLink').focus(); return; }
      if (rowOf(id) || await App.idb.get('song:' + id)) return App.go('video', { id });
      go.disabled = true; msg('讀取影片名稱…');
      const m = await LinkImport.ytMeta(yt);
      await Songs.put({ id, cat: 'mine', title: (m.title || 'YouTube・' + yt).slice(0, 80), by: m.by || '', src: { type: 'yt', yt }, lines: [] });
      if (el.contains(go)) App.go('video', { id, tab: 'sub' });
    };
    $('#vdFile').onchange = async e => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      const id = 'vf:' + Date.now().toString(36); FILES.set(id, f);
      await Songs.put({ id, cat: 'mine', title: f.name.replace(/\.[^.]+$/, '').slice(0, 80), src: { type: 'vfile', name: f.name }, lines: [] });
      App.go('video', { id, tab: 'sub' });
    };
    if (T === 'mine') mineList(el);
  }
  async function mineList(el) {
    const idx = (await Songs.list()).filter(x => x.cat), box = el.querySelector('#vdMine'); if (!box) return;
    if (!idx.length) { box.innerHTML = '<div class="empty-m"><p class="muted rd-tip">還沒有自己的影片。按上面的 ＋ 貼 YouTube 網址，或選電腦、手機裡的影片檔。</p></div>'; return; }
    box.innerHTML = idx.map(s => `<div class="rd-item rd-mine"><button type="button" class="rd-open" data-vd="${esc(s.id)}"><span class="rd-ic" aria-hidden="true">🎬</span><span class="rd-it"><b lang="ja">${esc(s.title)}</b><small class="muted">${s.src === 'vfile' ? '影片檔' : 'YouTube'}・${s.n ? `字幕 ${s.n} 句` : '還沒有字幕'}</small></span>${done(s.id) ? '<span class="rd-done">✔</span>' : ''}</button><button type="button" class="rd-del" data-del="${esc(s.id)}" aria-label="刪除">✕</button></div>`).join('');
    box.querySelectorAll('[data-vd]').forEach(b => b.onclick = () => App.go('video', { id: b.dataset.vd }));
    box.querySelectorAll('[data-del]').forEach(b => b.onclick = () => App.modal(`<h2>刪除「${esc((idx.find(x => x.id === b.dataset.del) || {}).title || '')}」？</h2><p class="muted">貼過的字幕和中文會從這台裝置刪除，無法復原。影片本身不受影響。</p>`, [{ label: '取消' }, { label: '刪除', cls: 'primary', onClick: () => Songs.del(b.dataset.del).then(() => listView(el, 'mine')) }]));
  }

  /* ---------------- 觀看頁：在 Songs.view 的播放頁上加「單字｜字幕」分頁 ---------------- */
  App.register('video', {
    title: '影片', icon: '🎬', nav: false, navParent: 'path',
    render(el, params) { const p = params || {}; if (!p.id) { App.go('videos'); return; } Songs.view(el, p.id, p); }
  });
  const CC = 'jpq.video.cc';
  const ccGet = () => { try { return localStorage.getItem(CC) || 'ja'; } catch (e) { return 'ja'; } };
  const VTABS = [['word', '單字'], ['sub', '字幕']];

  function mount(V, H, params) {
    const s = V.s, root = V.root, box = root.querySelector('.vd-top'), has = (s.words || []).length, yt = s.src.type === 'yt';
    box.innerHTML = `<div class="vd-lv" data-vlv></div><div class="vd-now" data-vnow aria-live="polite" hidden></div><div class="vd-bar"><div class="tabs vd-tabs" role="tablist" aria-label="影片內容">${VTABS.map(([k, n]) => `<button type="button" role="tab" data-vp="${k}">${n}</button>`).join('')}</div>
      ${yt ? `<select class="vd-cc" aria-label="影片畫面上的字幕">${[['ja', '字幕：日文'], ['zh', '字幕：中文'], ['off', '字幕：不顯示']].map(([k, n]) => `<option value="${k}"${k === ccGet() ? ' selected' : ''}>${n}</option>`).join('')}</select>` : ''}</div>
      <section class="vd-words">${has ? '<p class="muted rd-tip">讀取單字中…</p>' : '<p class="muted rd-tip vd-none">在「字幕」貼上字幕後，這裡會列出單字。</p>'}</section>
      <section class="vd-sub rd-box" ${s.lines.length ? 'hidden' : ''}>${subForm(s, yt)}</section>`;
    const $ = q => box.querySelector(q), $$ = q => [...box.querySelectorAll(q)];
    // 影片裡的字幕（YouTube 播放器自己的字幕）
    const ccEl = $('.vd-cc');
    // V3.48.0 照參考圖：單字｜字幕 和「顯示 ▾」「⋯」同一列；畫面字幕收進「顯示 ▾」；整支翻譯收進 ⋯
    { const bar = $('.vd-bar'), qk = root.querySelector('.sg-quick'), more = root.querySelector('.sg-more'), trb = root.querySelector('.sg-trb');
      if (bar && qk) { qk.hidden = false; qk.classList.add('vd-q'); bar.appendChild(qk); if (!s.lines.length) qk.querySelectorAll('[data-t]').forEach(b => { b.hidden = true; }); }
      const dp = root.querySelector('.sg-dispp');
      if (ccEl && dp) { const l = document.createElement('label'); l.className = 'vd-ccl'; l.textContent = '影片上的字幕 '; l.appendChild(ccEl); dp.appendChild(l); }
      if (trb && more) more.appendChild(trb); }
    if (has) lexReady().then(() => { const e = root.querySelector('[data-vlv]'), m = mixOf(s.words || []); if (e && m) e.innerHTML = mixHTML(m); }).catch(() => { });   // V3.48.0 畫面字幕也收進「顯示 ▾」
    if (yt && ccEl) { V.P2.caption(ccGet(), s.cc); ccEl.onchange = e => { try { localStorage.setItem(CC, e.target.value); } catch (x) { } V.P2.caption(e.target.value, s.cc); }; }
    // 分頁
    const show = k => { root.classList.toggle('vt-word', k === 'word'); root.classList.toggle('vt-sub', k === 'sub'); $$('[data-vp]').forEach(b => { const on = b.dataset.vp === k; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); }); };
    $$('[data-vp]').forEach(b => b.onclick = () => show(b.dataset.vp));
    show(params.tab || (has || s.lines.length ? 'word' : 'sub'));
    // 單字：▶ 從聽得到的那一秒播
    const drawWords = () => {
      const W = words(s), sec = $('.vd-words'); if (!root.isConnected || !W.length) { sec.innerHTML = ''; return; }
      sec.innerHTML = `<div class="rd-sech"><h3>影片裡的單字 <small class="muted">${W.length}</small></h3><button type="button" class="btn sm" data-vstudy>背 ${Math.min(6, W.length)} 個字，背完就考</button></div>
        ${W.map(w => `<div class="vd-w"><button type="button" class="vd-at" data-at="${w.at}" aria-label="從 ${mm(w.at)} 播放，聽 ${esc(w.it.jp)}">▶ ${mm(w.at)}</button><span class="vd-wt"><b lang="ja">${JPText.ruby(w.it.jp, w.it.kana)}</b><span>${esc(w.it.zh)}</span></span>${App.trackBtn(w.it, true)}</div>`).join('')}`;
      $$('[data-at]').forEach(b => b.onclick = () => { V.looked = true; V.P2.seek(+b.dataset.at); V.P2.play(); setTimeout(() => H.sync(V), 60); });
      $('[data-vstudy]').onclick = () => Reader.study(W.map(w => w.it), { route: 'video', params: { id: s.id }, label: '回影片' });
      // V3.48.1 即時單字字幕：播到哪，影片下方就顯示這幾秒聽得到的單字（讀音標在漢字上），清單跟著捲
      const now = root.querySelector('[data-vnow]'), rows = $$('.vd-w'); let last = '';
      V.onTick = t => {
        const on = V.P2.playing(), hit = [];
        rows.forEach((r, k) => { const a = on && t >= W[k].at && t < W[k].at + 8; r.classList.toggle('on', a); if (a) hit.push(k); });
        const key = hit.join(','); if (key === last) return; last = key;
        if (now) { now.hidden = !hit.length; now.innerHTML = hit.map(k => `<span class="vd-nw"><b lang="ja">${JPText.ruby(W[k].it.jp, W[k].it.kana)}</b><small>${esc(W[k].it.zh)}</small></span>`).join(''); }
        const r = rows[hit[hit.length - 1]];
        if (r && root.classList.contains('vt-word')) { const b = r.getBoundingClientRect(); if (b.top < 120 || b.bottom > innerHeight - 80) r.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
      };
    };
    if (has) lexReady().then(drawWords).catch(() => { const p = $('.vd-words'); if (p) p.innerHTML = '<p class="muted rd-tip">單字讀取失敗，請重新整理。</p>'; });
    bindSub(V, H, $);
  }

  function subForm(s, yt) {
    return `<h3>貼上字幕，就能一句一句學</h3>
      <p class="muted rd-tip">每句會有讀音和中文，可以點詞查意思、單句重播、錄音跟讀。字幕只存在這台裝置。</p>
      ${yt ? `<ol class="vd-how"><li>用電腦<a href="https://www.youtube.com/watch?v=${encodeURIComponent(s.src.yt)}" target="_blank" rel="noopener">在 YouTube 打開這支影片 ↗</a></li><li>點開影片說明，拉到最下面按「顯示轉錄稿」</li><li>把轉錄稿全部選起來複製，貼到下面</li></ol>` : ''}
      <label class="rd-lbl">日文字幕<textarea class="rd-in rd-ta" id="vdJ" rows="6" lang="ja" placeholder="0:12\n今日はいい天気ですね"></textarea></label>
      <details class="vd-zhd"><summary>另外貼中文字幕（可不填，沒有的句子會自動翻譯）</summary><textarea class="rd-in rd-ta" id="vdZ" rows="4" aria-label="中文字幕"></textarea><label class="btn sm vd-file">選中文字幕檔<input type="file" id="vdZF" accept=".srt,.vtt,.ass,.ssa,.lrc,.txt"></label></details>
      <div class="rd-row"><button type="button" class="btn primary" id="vdUse">使用這份字幕</button><label class="btn vd-file">選字幕檔（srt、vtt、ass）<input type="file" id="vdJF" accept=".srt,.vtt,.ass,.ssa,.lrc,.txt"></label></div>
      <p class="rd-warn" id="vdErr" role="alert" hidden></p>
      <label class="rd-lbl vd-dict">沒有字幕？聽到什麼就打下來<span class="rd-row"><input class="rd-in" id="vdT" lang="ja" autocomplete="off" placeholder="例：いただきます"><button type="button" class="btn" id="vdTA">加這一句</button></span></label>`;
  }
  function bindSub(V, H, $) {
    const s = V.s, err = m => { const p = $('#vdErr'); p.hidden = !m; p.textContent = m || ''; };
    const read = (q, to) => { $(q).onchange = async e => { const f = e.target.files && e.target.files[0]; if (!f) return; try { $(to).value = decode(await f.arrayBuffer()); err(''); if (to === '#vdJ') toast(`已讀入 ${esc(f.name)}，按「使用這份字幕」`); } catch (x) { err('讀不到這個檔案。'); } e.target.value = ''; }; };
    read('#vdJF', '#vdJ'); read('#vdZF', '#vdZ');
    const apply = async (lines, open) => { s.lines = lines; V.trDone = false; await Songs.put(s); $('.vd-sub').hidden = !open; await H.lines(V); };
    $('#vdUse').onclick = async () => {
      let r; try { r = parseSub($('#vdJ').value, $('#vdZ').value); } catch (e) { err(e.message); $('#vdJ').focus(); return; }
      err('');
      const use = async () => {
        delete s.off; delete s.synced; s.timeWarn = false;
        const b = $('#vdUse'); b.disabled = true; b.textContent = '整理中…';
        try { await apply(r.lines); } catch (e) { err('存不進這台裝置，請確認還有空間。'); return; } finally { b.disabled = false; b.textContent = '使用這份字幕'; }
        $('#vdJ').value = $('#vdZ').value = '';
        toast(r.cut ? `字幕太長，先放前 ${MAXL} 句，後面 ${r.cut} 句沒有放入` : `已放入 ${r.lines.length} 句字幕${r.timed ? '' : '（沒有時間，可用「⋯ → 調時間」標記）'}`, 'ok');
      };
      if (s.lines.length) App.modal('<h2>換成新的字幕？</h2><p class="muted">現在的字幕、中文和時間會被換掉，無法復原。</p>', [{ label: '取消' }, { label: '換掉', cls: 'primary', onClick: use }]); else use();
    };
    // 聽寫：開始打字就暫停，時間記在打字前 2 秒（那句話開始的地方）
    let at = null, was = false;
    const T = $('#vdT');
    const mark = () => { if (at != null) return; at = V.P2.timed ? Math.max(0, Math.round((V.P2.time() - 2) * 10) / 10) : null; was = V.P2.playing(); if (was) V.P2.pause(); };
    T.oninput = mark;
    const add = async () => {
      const jp = T.value.trim(); if (!jp) { T.focus(); return; }
      if (!KANA.test(jp) && !HAN.test(jp)) { err('請輸入日文。'); return; }
      mark(); err('');
      const l = { jp, zh: '', t: at }, i = at == null ? -1 : s.lines.findIndex(x => x.t != null && x.t > at), L = s.lines.slice();
      if (i < 0) L.push(l); else L.splice(i, 0, l);
      T.value = ''; V.typed = true;
      await apply(L, true); at = null; if (was) V.P2.play(); was = false; T.focus();
    };
    $('#vdTA').onclick = add;
    T.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); add(); } };
  }

  window.Videos = { CATS, all, mixOf, mixHTML, builtin, hydrate, words, parseSub, decode, mount, file: id => FILES.get(id) || null, setFile: (id, f) => FILES.set(id, f) };
})();
