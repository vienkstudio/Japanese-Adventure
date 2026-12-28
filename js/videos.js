// 影片學習（動畫、日劇、生活影片、自己的影片）：路由 videos（片單、加影片）、video（觀看頁）
// 依賴：App、Learn、JPText、LinkImport、Reader、Songs（播放器、逐句畫面、循環、錄音都在 js/songs.js，和歌曲共用）
// 片單 data/videos.js 只有片名和各級單字數；聽得到的單字、片語、文法和秒數在 data/video-words.js（觀看頁才讀）。影片與字幕都在 YouTube 官方播放器裡，本站不抓、不收字幕。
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
  // [YouTube id, 分類, 級數, 秒數, 片名, 中文說明, 頻道, 中文字幕語言碼, [N5…N1 各幾個單字]]
  const all = () => window.VIDEOS || [];
  const rowOf = id => all().find(r => 'v:' + r[0] === id) || null;
  const metaOf = r => ({ lv: r[2], zh: r[5], by: r[6], cc: r[7], mix: r[8], words: (window.VIDEO_WORDS || {})[r[0]] || [], gram: (window.VIDEO_GRAM || {})[r[0]] || [] });
  function builtin(id) {
    const r = rowOf(id); if (!r) return null;
    return Object.assign({ id, cat: r[1], title: r[4], src: { type: 'yt', yt: r[0], dur: r[3] }, lines: [] }, metaOf(r));
  }
  // V3.49.0 影片級數由整支影片的單字算：五色條＝各級單字的比例；級數＝懂三分之二單字要到哪一級
  function mixOf(n) {
    const total = (n || []).reduce((a, b) => a + b, 0); if (!total) return null;
    let acc = 0, at = LV.length - 1;
    for (let i = 0; i < LV.length; i++) { acc += n[i]; if (acc >= total * 2 / 3) { at = i; break; } }
    return { lv: LV[at], n, total };
  }
  const hard = r => { const n = r[8] || [], t = n.reduce((a, b) => a + b, 0) || 1; return n.reduce((a, b, i) => a + b * i, 0) / t; };   // 同一級裡由易到難
  function mixHTML(m, fallback) {
    if (!m) return fallback ? `<span class="lvmix">${Learn.bar(fallback, '', { pct: 100, label: fallback })}<small>${fallback}</small></span>` : '';
    return `<span class="lvmix" role="img" aria-label="約 ${m.lv}・${LV.map((l, i) => m.n[i] ? l + ' ' + m.n[i] + ' 個' : '').filter(Boolean).join('、')}">${Learn.bar(m.lv, '', { pct: 100, label: m.lv })}<small>大約 ${m.lv}</small><span class="lvmix-bar" aria-hidden="true">${LV.map((l, i) => m.n[i] ? `<i class="${l.toLowerCase()}" style="flex:${m.n[i]}"></i>` : '').join('')}</span></span>`;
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
  const wordsReady = s => Promise.all([lexReady(), App.loadScript('data/video-words.js')]).then(() => { const r = rowOf(s.id); if (r) { const m = metaOf(r); s.words = m.words; s.gram = m.gram; } });
  // 一列 [單字, 讀音, [秒…], 中文]：有中文＝JLPT 詞庫沒有的詞；中文開頭 ~ ＝片語
  function words(s) {
    return (s.words || []).map(([jp, kana, ts, zh]) => {
      kana = kana || jp; const h = zh ? null : lexOf(jp, kana), ph = !!zh && zh[0] === '~'; if (!h && !zh) return null;
      const it = App.wordItem({ jp: jp.replace(/\s*[;；].*$/, ''), kana: kana.replace(/\s*[（(;；～~].*$/, ''), romaji: JPText.romaji(kana), zh: h ? h[1][2] : zh.replace(/^~/, ''), hint: `出自《${s.title}》${mm(ts[0])}`, from: s.title }, ph ? '🧩 片語' : '🎬 影片', ph ? 'phrase' : 'word');
      if (h) { it.id = Learn.rowId(h[1]); it.lv = h[0]; it.pos = h[1][3]; }
      return { it, at: ts[0], ts, ph, k: ph ? 'p' : 'w' };
    }).filter(Boolean);
  }
  // 文法：編號 → 文法庫那一條（sys＝GrammarUI 的文法系統）；ref＝字面相符，可能是別的用法
  function grams(s, sys) {
    return (s.gram || []).map(([g, ts, ref]) => { const id = 'gram:' + g, it = sys.trackerItem(id); return it && { it: Object.assign(it, { lv: sys.byId(id).lv, from: s.title }), id, ref: !!ref, at: ts[0], ts, k: 'g' }; }).filter(Boolean);
  }
  // V3.54.0 依聽到的時間分組：一組最多 5 秒、大約 6 個字，像字幕一樣一段接一段；每一次出現都算
  function beats(list) {
    const all = [], B = []; let b = null;
    list.forEach((x, i) => x.ts.forEach(t => all.push({ t, x, i })));
    all.sort((p, q) => p.t - q.t || (p.x.k === 'g') - (q.x.k === 'g') || p.i - q.i).forEach(o => {
      if (!b || o.t - b.t >= 5 || (b.n >= 6 && o.x.k !== 'g' && o.t > b.last)) B.push(b = { t: o.t, n: 0, xs: [] });
      b.last = o.t;
      if (!b.xs.includes(o.x)) { b.xs.push(o.x); if (o.x.k !== 'g') b.n++; }
    });
    return B;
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
    const T = TAB, lv = String((App.profile() || {}).lv || '').toUpperCase(), me = lv === 'ZERO' ? 0 : LV.indexOf(lv), far = r => { const d = LV.indexOf(r[2]) - me; return me < 0 ? d : Math.abs(d) * 2 + (d > 0 ? 1 : 0); }, rows = all().filter(r => r[1] === T).sort((a, b) => far(a) - far(b) || hard(a) - hard(b));   // 自己的程度排前面，再由近到遠；同一級由易到難
    el.innerHTML = `<div class="sg-home vd-home">
      ${window.NAV && NAV.media ? NAV.media('videos', `<select class="kb-s m-sel" data-vt aria-label="類別">${CATS.map(([k, n]) => `<option value="${k}"${k === T ? ' selected' : ''}>${n}</option>`).join('')}</select>`, '<button type="button" class="m-add" id="vdAdd" aria-expanded="false" aria-controls="vdForm"><span aria-hidden="true">＋</span>加入影片</button>') : '<button type="button" class="sg-add" id="vdAdd" aria-expanded="false" aria-controls="vdForm">＋ 加影片</button>'}
      <form id="vdForm" class="rd-box" hidden>
        <label class="rd-lbl">YouTube 網址<input class="rd-in" type="url" id="vdLink" inputmode="url" placeholder="https://www.youtube.com/watch?v=…"></label>
        <div class="rd-row"><button type="submit" class="btn primary" id="vdGo">加入這支影片</button><label class="btn vd-file">選電腦或手機裡的影片檔<input type="file" id="vdFile" accept="video/*,.mkv"></label></div>
        <p class="rd-tip muted" id="vdMsg" role="status" aria-live="polite"></p>
      </form>
      ${App.state.videoLast && App.state.videoLast.id ? `<button type="button" class="mhero" data-vd="${esc(App.state.videoLast.id)}">${App.state.videoLast.yt ? thumb(App.state.videoLast.yt) : App.pic('sea')}<span><small>繼續看</small><b lang="ja">${esc(App.state.videoLast.title || '上次的影片')}</b></span></button>` : ''}
      ${T === 'mine' ? '<div class="rd-list" id="vdMine"><p class="muted rd-tip">讀取中…</p></div>' : `<div class="sg-wall vd-wall">${rows.map(r => `<button type="button" class="sg-cov" data-vd="v:${esc(r[0])}">${(m => Learn.bar(m, '', { pct: done('v:' + r[0]) ? 100 : 0, label: m + (done('v:' + r[0]) ? '・看過了' : '') }))((mixOf(r[8]) || {}).lv || r[2])}<span class="sg-img">${thumb(r[0])}</span><b lang="ja">${esc(r[4])}</b><small class="muted">${esc(r[5])}</small><small class="sg-views">${mm(r[3])}</small></button>`).join('')}</div>`}
    </div>`;
    const $ = q => el.querySelector(q), msg = m => { const p = $('#vdMsg'); if (p) p.textContent = m; };
    $('#vdAdd').onclick = () => { const f = $('#vdForm'), b = $('#vdAdd'); f.hidden = !f.hidden; b.setAttribute('aria-expanded', String(!f.hidden)); b.textContent = f.hidden ? '＋' : '✕'; b.setAttribute('aria-label', f.hidden ? '加影片' : '收起'); if (!f.hidden) $('#vdLink').focus(); };
    const vt = el.querySelector('[data-vt]'); if (vt) vt.onchange = () => { App.replaceEntry('videos', { tab: vt.value }); listView(el, vt.value); };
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
  const store = (k, v) => { try { return v == null ? localStorage.getItem(k) : localStorage.setItem(k, v); } catch (e) { return null; } };
  const VTABS = [['word', '單字'], ['sub', '字幕']];

  function mount(V, H, params) {
    const s = V.s, root = V.root, box = root.querySelector('.vd-top'), has = !!rowOf(s.id), yt = s.src.type === 'yt';
    box.innerHTML = `<div class="vd-lv" hidden>${has ? mixHTML(mixOf(s.mix), s.lv) : ''}</div><div class="vd-now" data-vnow aria-live="polite" hidden></div><div class="vd-bar"><div class="tabl vd-tabs" role="tablist" aria-label="影片內容">${VTABS.map(([k, n]) => `<button type="button" role="tab" data-vp="${k}">${k === 'word' && has ? '單字文法' : n}</button>`).join('')}</div>
      ${yt ? `<select class="vd-cc" aria-label="影片畫面上的字幕">${[['ja', '日文字幕'], ['zh', '中文字幕'], ['off', '不放字幕']].map(([k, n]) => `<option value="${k}"${k === ccGet() ? ' selected' : ''}>${n}</option>`).join('')}</select>` : ''}</div>
      <section class="vd-words">${has ? '<p class="muted rd-tip">讀取單字中…</p>' : '<p class="muted rd-tip vd-none">在「字幕」貼上字幕後，這裡會列出單字。</p>'}</section>
      <section class="vd-sub rd-box" ${s.lines.length ? 'hidden' : ''}>${subForm(s, yt)}</section>`;
    const $ = q => box.querySelector(q), $$ = q => [...box.querySelectorAll(q)];
    const now = $('[data-vnow]');
    { const stick = root.querySelector('.sg-stick'); if (stick && now) stick.appendChild(now); }   // 即時單字跟影片一起留在上面，像字幕一樣
    // 影片裡的字幕（YouTube 播放器自己的字幕）
    const ccEl = $('.vd-cc');
    // V3.54.0 單字文法｜字幕、影片上的字幕、⋯ 同一列，讀音／中文／羅馬字和歌曲頁一樣留在片名下面；整支翻譯收進 ⋯
    { const bar = $('.vd-bar'), qk = root.querySelector('.sg-quick'), more = root.querySelector('.sg-more'), trb = root.querySelector('.sg-trb');
      if (bar && qk) { qk.hidden = false; qk.classList.add('vd-q'); bar.appendChild(qk); const tg = qk.querySelector('.sg-tog'), stick = root.querySelector('.sg-stick'); if (tg && stick) { tg.hidden = !s.lines.length; stick.appendChild(tg); } }
      if (trb && more) more.appendChild(trb);
      if (bar && more) bar.after(more);   // ⋯ 的內容要接在分頁列下面，不能排到整串單字後面
      const lv = $('.vd-lv'), hd = root.querySelector('.sg-head'), r = rowOf(s.id); if (has && lv && more) { more.prepend(lv); lv.hidden = false; }   // V3.52.0 各級字數收進 ⋯，片名旁只寫級數和長度
      if (hd && r) hd.insertAdjacentHTML('beforeend', `<small class="sg-hs">${esc([mixOf(r[8]) ? mixOf(r[8]).lv : r[2], mm(r[3])].filter(Boolean).join('・'))}</small>`); }
    if (yt && ccEl) { V.P2.caption(ccGet(), s.cc); ccEl.onchange = e => { try { localStorage.setItem(CC, e.target.value); } catch (x) { } V.P2.caption(e.target.value, s.cc); }; }
    // 分頁
    const show = k => { root.classList.toggle('vt-word', k === 'word'); root.classList.toggle('vt-sub', k === 'sub'); $$('[data-vp]').forEach(b => { const on = b.dataset.vp === k; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); }); V.held = 0; Songs.tabShown(V); };
    $$('[data-vp]').forEach(b => b.onclick = () => show(b.dataset.vp));
    show(params.tab || (has || s.lines.length ? 'word' : 'sub'));
    // V3.54.0 單字文法：整支影片聽得到的單字、片語、文法，依時間一組一組排，播到哪組就捲到哪組；點時間從那裡播
    const drawWords = sys => {
      const sec = $('.vd-words'), W = root.isConnected ? words(s) : []; if (!W.length) { sec.innerHTML = ''; return; }
      const all = W.concat(sys ? grams(s, sys) : []), B = beats(all);
      const lv = String((App.profile() || {}).lv || '').toUpperCase(), me = Math.max(0, LV.indexOf(lv)), mine = LV.slice(me, me + 2);   // 和辭典一樣：自己的程度＋往上一級
      const st = x => Learn.level(Learn.idOf(x.it.id) || x.it.id);
      const F = [['all', '全部', () => true], ['mine', mine.join('・'), x => mine.includes(x.it.lv)], ['gram', '文法', x => x.k === 'g'], ['ph', '片語', x => x.k === 'p'], ['no', '還不會', x => /no|new/.test(st(x))], ['mid', '還不熟', x => st(x) === 'mid'], ['ok', '記住了', x => st(x) === 'ok']].map(f => [f[0], f[1], all.filter(f[2])]).filter(f => f[2].length);
      // 和自己程度的距離：片語和自己的程度先，再往上，最後才是已經會的簡單字
      const near = x => { if (x.k === 'p') return 0; const d = x.it.lv ? LV.indexOf(x.it.lv) - me : 1.5; return d < 0 ? 5 - d : d; };
      let k = store('jpq.video.f') || 'all'; if (!F.some(f => f[0] === k)) k = 'all';
      sec.innerHTML = `<div class="rd-sech vd-sech"><select class="kb-s m-sel" data-vf aria-label="顯示哪些單字和文法">${F.map(f => `<option value="${f[0]}"${f[0] === k ? ' selected' : ''}>${f[1]} ${f[2].length} 個</option>`).join('')}</select><span class="sf-act"><button type="button" class="btn sm" data-vstudy></button><button type="button" class="btn sm" data-vadd>存成字卡</button></span></div><div class="vd-list"></div>`;
      const list = $('.vd-list'); let L = [];
      const draw = () => {
        L = F.find(f => f[0] === k)[2]; const on = new Set(L), at = [];
        list.innerHTML = B.map((b, i) => { const xs = b.xs.filter(x => on.has(x)); if (!xs.length) return ''; at.push(i); return `<section class="sf-g vb"><button type="button" class="vd-at" data-at="${b.t}" aria-label="從 ${mm(b.t)} 播放">${mm(b.t)}</button><div>${xs.map(Songs.wordRow).join('')}</div></section>`; }).join('');
        Reader.bindTerms(list,L.filter(x=>x.k==='w').map(x=>x.it));
        const els = [...list.children], long = els.length > 60; list.classList.toggle('long', long);
        V.WB = { els, at, beats: B.map(b => b.t), on: -2, long }; if (!root.classList.contains('sf-on')) V.W = V.WB;   // 貼了整份字幕就用字幕那份清單
        const n = L.filter(x => x.k !== 'g').length, sb = $('[data-vstudy]'); sb.hidden = !n; sb.textContent = `背 ${Math.min(6, n)} 個字`;
        $('[data-vadd]').hidden = !L.some(x => x.k === 'w');
      };
      draw();
      $('[data-vf]').onchange = e => { k = e.target.value; store('jpq.video.f', k); draw(); Songs.follow(V); };
      list.onclick = e => {
        const g = e.target.closest('[data-gid]'), sp = e.target.closest('[data-sp]'), b = e.target.closest('[data-at]');
        if (g) { if (V.P2.playing()) V.P2.pause(); GrammarUI.card(g.dataset.gid, !!g.dataset.gref); }
        else if (sp) { if (V.P2.playing()) V.P2.pause(); App.speak(sp.dataset.sp, .85); }
        else if (b) { V.looked = true; V.held = 0; V.P2.seek(+b.dataset.at); V.P2.play(); setTimeout(() => H.sync(V), 60); }
      };
      $('[data-vstudy]').onclick = () => Reader.study(L.filter(x => x.k !== 'g').sort((a, b) => near(a) - near(b)).map(x => x.it), { route: 'video', params: { id: s.id }, label: '回影片' });
      $('[data-vadd]').onclick = () => Songs.addAll(V, L.filter(x => x.k === 'w').map(x => x.it));
      // 自己在捲清單時先不要跟著影片跳
      ['wheel', 'touchmove'].forEach(t => list.addEventListener(t, () => { V.held = Date.now(); }, { passive: true }));
      // 影片下方：現在這一組的單字和文法，像字幕一樣一組換一組；放不下時先留自己程度的
      const BT = B.map(b => b.t); let last = -1;
      now.hidden = false; if (!now.children.length) now.innerHTML = '<small class="vd-nt">播放後，這裡會跟著顯示正在講的單字和文法</small>';
      V.onTick = t => {
        if (last < 0 && !V.P2.playing()) return;   // 還沒開始播就留著說明
        const i = Songs.nearIndex(BT, t + 0.3); if (i < 0 || i === last) return; last = i;
        now.innerHTML = B[i].xs.map(x => `<span class="vd-nw${x.k === 'g' ? ' vd-ng' : ''}" data-n="${near(x)}"><b lang="ja">${x.k === 'g' ? esc(x.it.jp.split(/[・／]/)[0]) : JPText.ruby(x.it.jp, x.it.kana)}</b><small>${esc(x.it.zh.split(/[；;，,｜（(]/)[0])}</small></span>`).join('');
        const c = [...now.children], w = () => c.reduce((a, x) => a + (x.parentNode ? x.offsetWidth + 16 : 0), 0);
        c.slice().sort((a, b) => b.dataset.n - a.dataset.n).forEach(x => { if (now.children.length > 1 && w() > now.clientWidth - 4) x.remove(); });
      };
    };
    if (has) wordsReady(s).then(() => { drawWords(window.GrammarUI && GrammarUI.now()); if (window.GrammarUI && !GrammarUI.now()) GrammarUI.ready().then(sys => { if (!V.dead && root.isConnected) { drawWords(sys); Songs.follow(V); } }).catch(() => { }); }).catch(() => { const p = $('.vd-words'); if (p) p.innerHTML = '<p class="muted rd-tip">單字讀取失敗，請重新整理。</p>'; });
    bindSub(V, H, $);
  }

  function subForm(s, yt) {
    return `<h3>貼上字幕，就能一句一句學</h3>
      <p class="muted rd-tip">每句會有讀音和中文，可以點詞查意思、單句重播、跟著念。字幕只存在這台裝置。</p>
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

  window.Videos = { CATS, all, mixOf, mixHTML, builtin, hydrate, words, grams, beats, parseSub, decode, mount, file: id => FILES.get(id) || null, setFile: (id, f) => FILES.set(id, f) };
})();
