// 歌曲跟唱（D 組）：路由 songs（歌曲清單／新增編輯）、song（跟唱頁）
// 依賴：App、Tracker、JPText（js/jp-text.js）、Reader（js/reader.js：tokensHTML、wordCard）
// 影片（js/videos.js）也用這裡的播放頁：存檔多一個 cat（anime|drama|life|mine），用字與入口看 WD()
// 播放清單 'songs:lists'＝[{id, title, by, at, items:[{yt, t 影片標題, a 頻道}]}]：只記影片編號和名稱，歌詞等打開那首才找
// 存放 App.idb：'songs:index'＝[{id,title,at,n,src}]、'song:<id>'＝{id,title,src:{type:'yt'|'url'|'file'|'tts', yt, url, name, mime, buf}, lines:[{jp,zh,t}], at}
// 不進 App.state、不上雲；錄音只在記憶體，離開頁面即丟。本站不內建任何有版權的歌詞，示範曲為自編。
(function () {
  'use strict';
  const esc = App.esc;
  const toast = (m, t) => App.toast(m, t);
  const MAXF = 60 * 1024 * 1024;
  const PKEY = 'jpq.song.pref';
  const RATES = [0.5, 0.75, 1];

  // 歌曲與影片共用同一個播放頁，只差用字和回哪裡
  const isV = s => !!(s && s.cat);
  const WD = s => isV(s)
    ? { src: '🎬 影片', line: '字幕', all: '整支', done: '看完了', vocab: '字幕裡的單字', back: { label: '影片清單', route: 'videos' }, route: 'video', key: 'video:', why: '影片學習', act: '跟著念' }
    : { src: '🎵 歌曲', line: '歌詞', all: '整首', done: '練完這首', vocab: '本曲單字', back: { label: '歌曲清單', route: 'songs' }, route: 'song', key: 'song:', why: '歌曲跟唱', act: '跟唱' };

  /* ---------------- 自編示範曲（原創，無版權問題） ---------------- */
  const DEMO = {
    id: 'demo', demo: true, title: '朝の歌', src: { type: 'tts' },
    lines: [
      ['朝が来た 来た 太陽が 笑う', '早晨來了來了，太陽在笑'],
      ['小鳥も歌う チュン チュン チュン', '小鳥也在唱，啾啾啾'],
      ['顔を洗って ご飯を食べて', '洗洗臉，吃早餐'],
      ['行ってきます 元気に歩こう', '我出門了，精神飽滿地走吧'],
      ['道の花が 風に揺れる', '路邊的花在風中搖曳'],
      ['友達見つけて おはようと言おう', '看到朋友，說聲早安吧'],
      ['今日もいい日 楽しい日', '今天也是好日子、快樂的日子']
    ].map(([jp, zh]) => ({ jp, zh, t: null }))
  };

  /* ---------------- 存取 ---------------- */
  async function songIndex() { const a = await App.idb.get('songs:index'); return Array.isArray(a) ? a : []; }
  async function getSong(id) {
    if (id === 'demo') return JSON.parse(JSON.stringify(DEMO));
    const s = await App.idb.get('song:' + id), v = window.Videos;
    if (!s || !Array.isArray(s.lines)) return v ? v.builtin(id) : null;   // 內建影片沒貼過字幕時不佔存檔
    return v && isV(s) ? v.hydrate(s) : s;
  }
  async function putSong(s) {
    if (s.demo) return;
    s.at = Date.now();
    await App.idb.set('song:' + s.id, s);
    const idx = (await songIndex()).filter(x => x.id !== s.id);
    idx.unshift({ id: s.id, title: s.title, at: s.at, n: s.lines.length, src: s.src.type, timed: s.lines.filter(l => l.t != null).length, warn: !!s.timeWarn, synced: !!s.synced, by: s.cover ? s.cover.by || '' : '', yt: s.src.yt || '', cat: s.cat || '' });
    await App.idb.set('songs:index', idx);
  }
  // 新抓到的歌詞併入舊歌：沒歌詞就整份套用；歌詞相同只補時間（保留手動校時與中文）；不同則保留舊的
  const norm = s => String(s || '').normalize('NFKC').replace(/[\s\p{P}\p{S}]/gu, '');
  function mergeLyrics(s, lines) {
    if (!s.lines.length) { s.lines = lines.map(l => ({ jp: l.jp, zh: l.zh || '', t: l.t })); return 'all'; }
    if (s.lines.length !== lines.length || s.lines.some((l, i) => norm(l.jp) !== norm(lines[i].jp))) return '';
    let n = 0; s.lines.forEach((l, i) => { if (l.t == null && lines[i].t != null) { l.t = lines[i].t; n++; } });
    return n ? 'time' : '';
  }
  // 「找歌詞」欄位預填：翻唱用原曲資訊；「歌名（X 翻唱・原唱 Y）」取 Y；原始影片標題交給 coverParse（評審 v18）
  function guessTitle(s) {
    const pair = x => { const m = String(x || '').match(/^(.+?)（(.+)）$/); return m ? { track: m[1].trim(), artist: m[2].trim() } : null; };
    if (s.cover && s.cover.orig && pair(s.cover.orig)) return pair(s.cover.orig);
    const full = String(s.title || ''), cv = full.match(/^(.+?)（[^（）]*翻唱・原唱\s*(.+)）$/);
    if (cv) return { track: cv[1].trim(), artist: cv[2].trim() === '?' ? '' : cv[2].trim() };
    if (/[【】\[\]|｜]|歌ってみた|cover/i.test(full) && LinkImport.coverParse) { const p = LinkImport.coverParse(full, ''); if (p && p.track) return { track: p.track, artist: p.artist || '' }; }
    const t = full.replace(/\s*・.*$/, '');
    return pair(t) || LinkImport.songTitle(t, '');
  }

  // 最後播放的歌（首頁「繼續上次那首歌」）：App.state.songLast ＝ {id, title, at}
  // V3.52.0 首頁「繼續看」：影片記在 videoLast，歌曲記在 songLast
  function setLast(s) { try { const yt = s.src && s.src.type === 'yt' ? s.src.yt : ''; App.state[isV(s) ? 'videoLast' : 'songLast'] = { id: s.id, title: String(s.title || '').slice(0, 60), at: Date.now(), ...(yt ? { yt } : {}) }; App.save(); } catch (e) { } }
  function last() { const L = App.state && App.state.songLast; return L && L.id ? { id: L.id, title: L.title || '' } : null; }
  async function delSong(id) {
    if (last() && last().id === id) { delete App.state.songLast; App.save(); }
    if (App.state.videoLast && App.state.videoLast.id === id) { delete App.state.videoLast; App.save(); }
    await App.idb.del('song:' + id);
    await App.idb.set('songs:index', (await songIndex()).filter(x => x.id !== id));
  }

  function pref() {
    let p = null;
    try { p = JSON.parse(localStorage.getItem(PKEY) || 'null'); } catch (e) { }
    if (p && typeof p === 'object') return p;
    const r = (window.Reader && Reader.pref) ? Reader.pref() : { y: true, r: false, z: true };
    return { y: !!r.y, r: !!r.r, z: !!r.z, follow: true };
  }
  function setPref(k, v) { const p = pref(); p[k] = v; try { localStorage.setItem(PKEY, JSON.stringify(p)); } catch (e) { } }

  const fmt = t => (t == null || isNaN(t)) ? '—' : `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}.${Math.floor((t * 10) % 10)}`;
  const SRC_NAME = { tts: '純歌詞', yt: '▶️ YouTube', url: '🔗 音訊網址', file: '🎧 音檔' };   // 評審 G4：不用機械語音唸整首歌（舊存檔的 src.type 'tts' 當作「沒有音源」）

  /* ---------------- 歌曲清單 ---------------- */
  App.register('songs', {
    title: '歌曲跟唱', icon: '🎶', nav: false, navParent: 'games',
    render(el, params) {
      params = params || {};
      if (params.mode === 'new' || params.edit) return editView(el, params.edit || null);
      listView(el, params.tab);
    }
  });

  // 熱門精選：一鍵匯入（YouTube 官方影片＋LRCLIB 逐句時間歌詞；使用者指定的例外，見 docs/資料來源.md）
  // [歌名, 歌手, YouTube id, 影片秒數, LRCLIB id, MV 前奏位移秒數]：固定和這支 MV 長度相符的時間軸版本；
  // LRCLIB 是照「專輯音檔」對時，MV 若多了片頭，第 6 欄＝整首歌詞要往後移的秒數（V3.38.4，使用者實測：怪獣の花唄 第一句 9.4 秒、オトノケ 6 秒）
  const HOT = [["アイドル","YOASOBI","ZRtdQ81jPUQ",226,7159727],["夜に駆ける","YOASOBI","by4SYYWlhEs",261,9203852],["Bling-Bang-Bang-Born","Creepy Nuts","mLW35YMzELE",172,8248862],["ライラック","Mrs. GREEN APPLE","QjrkrVmC-8M",303,24754735],["ケセラセラ","Mrs. GREEN APPLE","Jy-QS27q7lA",314,16310136],["怪獣の花唄","Vaundy","UM9XNpgrqVk",233,19912792,9.07],["Lemon","米津玄師","SX_ViT4Ra7k",274,8948466],["KICK BACK","米津玄師","M2cckDmNLMI",227,10451203],["新時代","Ado","1FliVTcX8bQ",237,29694107],["唱","Ado","pgXpM4l_MwI",189,20169960],["Pretender","Official髭男dism","TQ8WlA2GXbk",336,29363557],["Subtitle","Official髭男dism","hN5MBlGv2Ac",322,36160284],["水平線","back number","iqEr3P78fz8",312,34777897],["SPECIALZ","King Gnu","fhzKLBZJC3w",241,8426482],["はいよろこんで","こっちのけんと","jzi6RNVEOtA",163,33555395],["晩餐歌","tuki.","oZpYEEcvu5I",220,36140303],["ドライフラワー","優里","kzZ6KXDM1RI",288,20605926],["紅蓮華","LiSA","x1FV6IrjZCY",235,29931709],["群青","YOASOBI","Y4nEEZwckuU",262,8996513],["ベテルギウス","優里","cbqvxDTLMps",291,39334885],["青と夏","Mrs. GREEN APPLE","-MKfbxHy_NA",273,20430644],["オトノケ","Creepy Nuts","tRwHpyOq4P4",196,15897258,5.44],["さよーならまたいつか！","米津玄師","-wb2PAx6aEs",208,36434512]];
  // 對外：Songs.importHot(x)，x＝'yt:<id>'｜YouTube id｜歌名｜HOT 索引 → 匯入後回傳歌曲 id（不是熱門歌回傳 null）
  function hotRow(x) {
    if (typeof x === 'number') return HOT[x] || null;
    const k = String(x || '').replace(/^yt:/, '');
    return HOT.find(h => h[2] === k || h[0] === k) || null;
  }
  function importHotX(x) { const h = hotRow(x); return h ? importHot.apply(null, h) : Promise.resolve(null); }
  async function importHot(t, a, yt, dur, lrc, off) {
    off = +off || 0;
    const id = 'yt:' + yt, old = await getSong(id);
    // 已有歌詞：自己對過時的不動；舊版自動匯入、時間軸超過影片長度（挑錯版本）的才換成固定版本
    if (old && old.lines.length && (old.synced || !(lastT(old) > dur + 1 || (old.lrc && (old.lrc.id !== lrc || (old.lrc.off || 0) !== off))))) return id;
    const L = (lrc && await LinkImport.lyricsById(lrc).catch(() => null)) || await LinkImport.lyrics(t, a, dur).catch(() => null);
    const s = old || { id, title: `${t}（${a}）`, src: { type: 'yt', yt }, lines: [] };
    s.src.dur = dur;
    if (L && L.lines.length) {
      if (off && L.timed) L.lines.forEach(l => { if (l.t != null) l.t = Math.round((l.t + off) * 100) / 100; });
      if (old && old.lines.length && L.timed) retime(s, L.lines);
      else mergeLyrics(s, L.lines);
      if (L.timed) { s.auto = true; s.lrc = { id: L.id, dur: L.dur, off }; }
    }
    s.timeWarn = timeWarn(s);
    await putSong(s);
    return id;
  }
  // 時間軸工具
  function lastT(s) { let m = -1; (s.lines || []).forEach(l => { if (l.t != null && l.t > m) m = l.t; }); return m < 0 ? null : m; }
  // 最後一句晚於影片結尾 → 時間軸版本不符；翻唱用原曲時間軸也不保證準
  function timeWarn(s) {
    if (s.synced || !(s.lines || []).some(l => l.t != null)) return false;
    const d = s.src && s.src.dur, L = lastT(s);
    return !!((d && L != null && L > d + 1) || (s.cover && s.auto) || (d && s.lrc && s.lrc.dur && Math.abs(s.lrc.dur - d) > 10));
  }
  // 換一份時間軸：歌詞相同就逐句換時間；不同就整份換（保留已填的中文）
  function retime(s, lines) {
    if (s.lines.length === lines.length && s.lines.every((l, i) => norm(l.jp) === norm(lines[i].jp))) { s.lines.forEach((l, i) => { l.t = lines[i].t; }); return; }
    const zh = new Map(s.lines.filter(l => l.zh).map(l => [norm(l.jp), l.zh]));
    s.lines = lines.map(l => ({ jp: l.jp, zh: zh.get(norm(l.jp)) || l.zh || '', t: l.t }));
  }
  // V3.45.0 使用者：熱門歌要能刷新、顯示觀看次數——returnyoutubedislikeapi.com 公開 API（免金鑰、CORS *）只讀 viewCount；
  // 存本機 sg:views {at, v:{ytId:次數}}，一天自動更新一次，按「⟳ 刷新」立刻重抓；依觀看次數排序
  const VIEWS = () => { try { return JSON.parse(localStorage.getItem('sg:views')) || { at: 0, v: {} }; } catch (e) { return { at: 0, v: {} }; } };
  const fmtViews = n => !n ? '' : n >= 1e8 ? '▶ ' + (n / 1e8).toFixed(n >= 1e9 ? 0 : 1) + ' 億次' : n >= 1e4 ? '▶ ' + Math.round(n / 1e4).toLocaleString() + ' 萬次' : '▶ ' + n.toLocaleString() + ' 次';
  const hotOrder = () => { const v = VIEWS().v; return HOT.map((_, k) => k).sort((a, b) => (v[HOT[b][2]] || 0) - (v[HOT[a][2]] || 0)); };
  const viewsAt = () => { const a = VIEWS().at; if (!a) return '觀看次數：按「刷新」取得'; const d = new Date(a); return `觀看次數更新：${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  let VBUSY = false;
  async function refreshViews(el, manual) {
    if (VBUSY) return; if (navigator.onLine === false) { if (manual) App.toast('📴 離線中，無法刷新'); return; }
    VBUSY = true; const rb = el.querySelector('#sgRefresh'); if (rb) { rb.disabled = true; rb.textContent = '⟳ 更新中…'; }
    const cur = VIEWS(), v = Object.assign({}, cur.v); let ok = 0;
    const ids = HOT.map(h => h[2]);
    for (let i = 0; i < ids.length; i += 4) {
      await Promise.all(ids.slice(i, i + 4).map(id => fetch('https://returnyoutubedislikeapi.com/votes?videoId=' + encodeURIComponent(id)).then(r => r.ok ? r.json() : null).then(j => { if (j && j.viewCount) { v[id] = j.viewCount; ok++; } }).catch(() => { })));
    }
    if (ok) try { localStorage.setItem('sg:views', JSON.stringify({ at: Date.now(), v })); } catch (e) { }
    VBUSY = false;
    if (!el.isConnected || !el.querySelector('#sgRefresh')) return;   // 更新期間換到別頁（#main 是共用的）：不可把歌曲頁畫回來
    if (ok) listView(el, 'hot'); else { if (rb) { rb.disabled = false; rb.textContent = '⟳ 刷新'; } if (manual) App.toast('觀看次數暫時抓不到，稍後再試'); }
  }
  /* ---- YouTube 播放清單（V3.50.0） ---- */
  let LISTS = null;
  async function plists() { if (!LISTS) { const a = await App.idb.get('songs:lists').catch(() => null); LISTS = Array.isArray(a) ? a : []; } return LISTS; }
  const savePl = () => App.idb.set('songs:lists', LISTS);
  // 讀清單；讀過的保留已知的歌名。回傳 {L, add, cut}
  async function readPl(id, first) {
    const r = await LinkImport.playlist(id, first); await plists();
    const old = LISTS.find(x => x.id === id), had = new Map(((old && old.items) || []).map(x => [x.yt, x]));
    const h = hotRow(r.ids[0]), name = r.title || (old && old.title) || '合輯：' + (h ? h[0] : (await LinkImport.ytMeta(r.ids[0])).title || id);   // YouTube 自動合輯沒有名稱
    const L = { id, title: name.slice(0, 60), by: r.by, at: Date.now(), items: r.ids.map(yt => had.get(yt) || { yt }) };
    LISTS = [L].concat(LISTS.filter(x => x !== old)); await savePl();
    return { L, add: r.ids.filter(x => !had.has(x)).length, cut: [...had.keys()].filter(x => !r.ids.includes(x)).length };
  }
  const plName = x => { const h = hotRow(x.yt); return h ? { t: h[0], a: h[1] } : { t: x.t || '', a: x.a || '' }; };
  const plText = x => { const n = plName(x); return `<b lang="ja">${esc(n.t || '讀取歌名中…')}</b><small class="muted" lang="ja">${esc(n.a)}</small>`; };
  async function fillNames(wall, L) {
    const todo = L.items.map((x, i) => [x, i]).filter(j => !plName(j[0]).t); let n = 0;
    const one = async () => {
      for (let j; wall.isConnected && (j = todo.shift());) {
        const m = await LinkImport.ytMeta(j[0].yt), b = wall.querySelector(`[data-pl="${j[1]}"] .sg-ct`);
        if (m.title) { j[0].t = m.title.slice(0, 100); j[0].a = LinkImport.authorName(m.by).slice(0, 40); n++; }   // 直接放影片標題：從標題猜歌名約五首錯一首
        if (b) b.innerHTML = m.title ? plText(j[0]) : '<b>讀不到歌名</b><small class="muted">可能已刪除或不給外站播放</small>';
      }
    };
    await Promise.all([one(), one(), one(), one()]); if (n) await savePl();
  }
  function newSong(id, src, data) {
    const s = { id, title: data.title.trim().slice(0, 60) || '網路音訊', src, lines: data.lines, auto: !!data.timed, lrc: data.timed ? { id: data.id, dur: data.dur } : null, cover: data.cover ? { by: data.coverBy || '', orig: data.origTitle || '' } : null };
    s.timeWarn = timeWarn(s); return s;
  }
  // 清單裡的歌第一次打開：讀片名、找歌詞；分不出是哪個版本時記在 pick，由 openPl 問使用者
  async function importYt(yt, old) {
    const id = 'yt:' + yt;
    if (hotRow(yt)) { await importHotX(yt); return getSong(id); }
    const d = await LinkImport.youtube(yt), s = old && !d.lines.length ? old : newSong(id, { type: 'yt', yt }, d);
    if (!s.lines.length) { if (d.choices && d.choices.length) s.pick = d.choices; else s.look = ((old && old.look) || 0) + 1; }
    if (!/^YouTube・/.test(d.title)) await putSong(s);   // 連片名都讀不到（離線）就不存，下次再找
    return s;
  }
  const pickBtns = L => L.map((v, i) => `<button type="button" class="btn" data-version="${i}"><b>${esc(v.track)}</b><small>${esc(v.artist || '未知歌手')} · ${v.dur ? Math.floor(v.dur / 60) + ':' + String(v.dur % 60).padStart(2, '0') + ' · ' : ''}${v.timed ? '有時間軸' : '純歌詞'}</small></button>`).join('');
  // 點清單裡的歌：先找歌詞（最多找三次），分不出版本就問一次，再開歌曲頁
  async function openPl(b, x) {
    const id = 'yt:' + x.yt, open = () => App.go('song', { id }), sm = b.querySelector('small');
    let s = await getSong(id);
    if (!s || (!s.lines.length && !s.pick && s.src.type === 'yt' && (s.look || 0) < 3)) {
      if (sm) sm.textContent = '找歌詞中…';
      s = await importYt(x.yt, s).catch(e => { console.warn('importYt', e); return s; });
      if (!b.isConnected) return;
      b.querySelector('.sg-ct').innerHTML = plText(x);
      if (!s || !await getSong(id)) return toast('讀不到這首：沒有網路，或影片已經刪除');
    }
    if (s.lines.length || !s.pick) return open();
    const close = App.modal(`<h2>是哪一首？</h2><div class="sg-picks">${pickBtns(s.pick)}</div><p class="muted rd-tip" role="status"></p>`, [{ label: '都不是，只看影片', onClick: async () => { delete s.pick; s.look = 3; await putSong(s); open(); } }]);
    const box = [...document.querySelectorAll('.modal-bg')].pop();
    box.querySelectorAll('[data-version]').forEach(v => v.onclick = async () => {
      const st = box.querySelector('[role=status]'), all = [...box.querySelectorAll('.sg-picks button')]; all.forEach(k => { k.disabled = true; }); st.textContent = '讀取歌詞中…';
      const L = await LinkImport.lyricsById(s.pick[+v.dataset.version].id).catch(() => null); if (!box.isConnected) return;
      if (!L || !L.lines.length) { all.forEach(k => { k.disabled = false; }); st.textContent = '這個版本暫時讀不到，請選別的。'; return; }
      delete s.pick; s.lines = L.lines; s.auto = !!L.timed; s.lrc = L.timed ? { id: L.id, dur: L.dur } : null;
      s.title = (s.cover ? LinkImport.coverTitle(L, s.cover.by) : L.title).slice(0, 60); if (s.cover) s.cover.orig = L.title;
      s.timeWarn = timeWarn(s); await putSong(s); close(); open();
    });
  }
  let SG_TAB = 'hot';   // V3.45.0 使用者：上方切「熱門歌｜我的歌曲」兩頁
  function listView(el, tab) {
    if (!LISTS) {
      const w = document.createElement('p'); w.className = 'muted rd-load'; w.textContent = '讀取中…'; el.replaceChildren(w);
      plists().then(() => { if (w.isConnected) listView(el, tab); }); return;
    }
    if (tab) SG_TAB = tab;
    let PL = LISTS.find(x => 'pl:' + x.id === SG_TAB); if (!PL && SG_TAB !== 'mine') SG_TAB = 'hot';
    const T = SG_TAB;
    // V3.41.0（介面對照 P1⑦）內容先：第一屏是熱門歌封面牆＋我的歌；匯入收進右上「＋」
    el.innerHTML = `<div class="sg-home">
      ${window.NAV && NAV.media ? NAV.media('songs', `<select class="kb-s m-sel" data-sgt aria-label="類別"><option value="hot"${T === 'hot' ? ' selected' : ''}>熱門歌</option><option value="mine"${T === 'mine' ? ' selected' : ''}>我的歌曲</option>${LISTS.length ? `<optgroup label="播放清單">${LISTS.map(x => `<option value="pl:${esc(x.id)}"${x === PL ? ' selected' : ''}>${esc(x.title)}</option>`).join('')}</optgroup>` : ''}<option value="add">＋ 讀取播放清單</option></select>`, '<button type="button" class="m-add" id="sgAdd" aria-expanded="false" aria-controls="sgImport"><span aria-hidden="true">＋</span>加入歌曲</button>') : '<button type="button" class="sg-add" id="sgAdd" aria-expanded="false" aria-controls="sgImport">＋ 匯入歌曲</button>'}
      <form id="sgImport" hidden>
        <label class="rd-lbl">歌曲或播放清單網址<input class="rd-in" type="url" id="sgLink" inputmode="url" placeholder="YouTube、YouTube Music 或音訊檔網址" required></label>
        <div class="rd-row"><button type="submit" id="sgFetch" class="btn primary">加入這首歌</button><button type="button" id="sgList" class="btn" hidden>讀取整個播放清單</button><button type="button" class="btn" id="sgNew">上傳音檔或貼歌詞</button></div>
        <p class="rd-tip" id="sgImportStatus" role="status" aria-live="polite"></p>
        <div id="sgMatches" role="group" aria-labelledby="sgImportStatus"></div>
      </form>
      ${PL ? `<div class="sg-hotbar"><span class="muted">播放清單・${PL.items.length} 首</span><span class="sf-act"><button type="button" class="btn sm" id="plUp">⟳ 更新</button><button type="button" class="btn sm ghost" id="plDel">刪除</button></span></div>
      <div class="sg-wall sg-plw" role="list" aria-label="${esc(PL.title)}">${PL.items.map((x, i) => `<button type="button" role="listitem" class="sg-cov" data-pl="${i}"><span class="sg-img"><img loading="lazy" alt="" src="https://i.ytimg.com/vi/${esc(x.yt)}/mqdefault.jpg" onerror="this.remove()"><i aria-hidden="true">${i + 1}</i></span><span class="sg-ct">${plText(x)}</span></button>`).join('')}</div>` : ''}
      ${!PL && App.state.songLast && App.state.songLast.id ? `<button type="button" class="mhero" id="sgLast">${App.state.songLast.yt || /^yt:/.test(App.state.songLast.id) ? `<img alt="" src="https://i.ytimg.com/vi/${esc(App.state.songLast.yt || App.state.songLast.id.slice(3))}/mqdefault.jpg" onerror="this.remove()">` : App.pic('train')}<span><small>繼續聽</small><b lang="ja">${esc(App.state.songLast.title || '上次的歌')}</b></span></button>` : ''}
      <section id="sgMineS" ${T === 'mine' ? '' : 'hidden'}><div class="rd-list" id="sgMine"><p class="muted rd-tip">讀取中…</p></div></section>
      <div class="sg-hotbar" ${T === 'hot' ? '' : 'hidden'}><span class="muted" id="sgViewsAt">${viewsAt()}</span><button type="button" class="btn sm" id="sgRefresh">⟳ 刷新</button></div>
      <div class="sg-wall" ${T === 'hot' ? '' : 'hidden'} role="list" aria-label="熱門歌">${hotOrder().map(k => [HOT[k], k]).map(([[t, a, yt], k], n) => `<button type="button" role="listitem" class="sg-cov" data-hot="${k}"><span class="sg-img"><img loading="lazy" alt="" src="https://i.ytimg.com/vi/${esc(yt)}/mqdefault.jpg" onerror="this.remove()"><i aria-hidden="true">${n + 1}</i></span><b lang="ja">${esc(t)}</b><small class="muted" lang="ja">${esc(a)}</small><small class="sg-views" data-v="${esc(yt)}">${fmtViews(VIEWS().v[yt])}</small></button>`).join('')}</div>
    </div>`;
    { const ab = el.querySelector('#sgAdd'), fm = el.querySelector('#sgImport'); ab.onclick = () => { fm.hidden = !fm.hidden; ab.setAttribute('aria-expanded', String(!fm.hidden)); ab.textContent = fm.hidden ? '＋' : '✕'; ab.setAttribute('aria-label', fm.hidden ? '匯入歌曲' : '收起'); if (!fm.hidden) fm.querySelector('#sgLink').focus(); }; }
    { const st = el.querySelector('[data-sgt]'); if (st) st.onchange = () => { if (st.value !== 'add') return listView(el, st.value); st.value = T; const f = el.querySelector('#sgImport'); if (f.hidden) el.querySelector('#sgAdd').click(); f.querySelector('#sgLink').focus(); }; }
    { const rb = el.querySelector('#sgRefresh'); rb.onclick = () => refreshViews(el, true); if (T === 'hot' && Date.now() - (VIEWS().at || 0) > 864e5) refreshViews(el, false); }
    el.querySelector('#sgNew').onclick = () => App.go('songs', { mode: 'new' });
    { const lb = el.querySelector('#sgLast'); if (lb) lb.onclick = () => App.go('song', { id: App.state.songLast.id }); }
    if (PL) {
      el.querySelectorAll('[data-pl]').forEach(b => b.onclick = () => { if (b.disabled) return; b.disabled = true; openPl(b, PL.items[+b.dataset.pl]).catch(e => { console.warn('openPl', e); toast('打不開這首，請再試一次'); }).finally(() => { b.disabled = false; }); });
      if (navigator.onLine !== false) fillNames(el.querySelector('.sg-plw'), PL).catch(e => console.warn('fillNames', e));
      const up = el.querySelector('#plUp');
      up.onclick = async () => {
        up.disabled = true; up.textContent = '⟳ 更新中…';
        try { const r = await readPl(PL.id, PL.items[0] && PL.items[0].yt); if (!up.isConnected) return; listView(el, T); toast(r.add || r.cut ? `新增 ${r.add} 首、拿掉 ${r.cut} 首` : '清單沒有變'); }
        catch (e) { if (up.isConnected) { up.disabled = false; up.textContent = '⟳ 更新'; toast('讀不到清單，請確認網路或清單權限'); } }
      };
      el.querySelector('#plDel').onclick = () => App.modal(`<h2>刪除「${esc(PL.title)}」？</h2><p class="muted">只從這裡拿掉，不會動到 YouTube。打開過的歌還在「我的歌曲」。</p>`, [{ label: '取消' }, { label: '刪除', cls: 'primary', onClick: async () => { LISTS = LISTS.filter(x => x.id !== PL.id); await savePl(); listView(el, 'hot'); } }]);
    }
    el.querySelectorAll('[data-hot]').forEach(b => b.onclick = async () => {
      if (b.disabled) return;
      const [t, a, yt, dur, lrc, off] = HOT[+b.dataset.hot], sm = b.querySelector('small'), old = sm.textContent;
      b.disabled = true; sm.textContent = '匯入歌詞中…';
      try { const id = await importHot(t, a, yt, dur, lrc, off); if (b.isConnected) App.go('song', { id }); }
      catch (e) { if (b.isConnected) { sm.textContent = '匯入失敗，請稍後再試'; setTimeout(() => { if (sm.isConnected) sm.textContent = old; }, 4000); } }
      finally { b.disabled = false; }
    });
    const form = el.querySelector('#sgImport'), submit = form.querySelector('#sgFetch'), listB = form.querySelector('#sgList'), status = form.querySelector('#sgImportStatus');
    const input = form.querySelector('#sgLink'), matches = form.querySelector('#sgMatches');
    let revision = 0;
    input.oninput = () => {
      revision++; matches.replaceChildren(); submit.disabled = false; status.textContent = '';
      const one = LinkImport.youtubeID(input.value), list = LinkImport.playlistID(input.value);   // 網址裡同時有歌和清單：兩顆都給
      listB.hidden = !list; submit.hidden = !!list && !one; listB.classList.toggle('primary', submit.hidden);
    };
    form.onsubmit = e => { e.preventDefault(); if (submit.hidden) listB.click(); else submitLink(); };
    listB.onclick = async () => {
      const id = LinkImport.playlistID(input.value), token = ++revision, active = () => form.isConnected && revision === token;
      if (LinkImport.privateList(id)) { status.textContent = '「稍後觀看」「喜歡的內容」只有你自己看得到，讀不到。請在 YouTube 另外建一個播放清單再貼網址。'; return; }
      listB.disabled = true; status.textContent = '讀取播放清單…';
      try { const r = await readPl(id, LinkImport.youtubeID(input.value)); if (active()) { listView(el, 'pl:' + id); toast(`已讀取 ${r.L.items.length} 首${r.L.items.length >= 200 ? '（YouTube 一次最多給 200 首）' : ''}`, 'ok'); } }
      catch (e) { if (active()) status.textContent = '讀不到這個播放清單。請確認有網路，而且清單權限是「公開」或「不公開」，不是「私人」。'; }
      finally { listB.disabled = false; }
    };
    async function submitLink(choice) {
      if (submit.disabled) return;
      const token = ++revision, active = () => form.isConnected && revision === token;
      if (!choice) matches.replaceChildren();
      const yt = LinkImport.youtubeID(input.value), audio = LinkImport.audio(input.value);
      if (!yt && !audio) { status.textContent = '請貼上 YouTube、YouTube Music 或 HTTPS 音訊檔網址（例如 .mp3、.m4a）'; input.focus(); return; }
      const id = yt ? 'yt:' + yt : 'audio:' + audio.href;
      submit.disabled = true;
      status.textContent = yt ? '正在讀取歌曲資訊與搜尋歌詞…' : '正在匯入音訊…';
      try {
        const existing = await getSong(id);
        if (!existing || !existing.lines.length || existing.lines.every(l => l.t == null)) {
          let data = choice ? choice.data : yt ? await LinkImport.youtube(yt) : { title: audio.title, lines: [] };
          if (!yt && audio) { const f = LinkImport.songTitle(audio.title, ''); const L = await LinkImport.lyrics(f.track, f.artist).catch(() => null); if (L) data = Object.assign({}, data, L); }
          if (!active()) return;
          if (choice) {
            const lyrics = choice.row ? await LinkImport.lyricsById(choice.row.id) : {};
            if (!active()) return;
            if (!lyrics || (choice.row && !lyrics.lines?.length)) {
              status.textContent = '所選版本暫時讀不到，請選其他版本或只匯入影片。';
              return;
            }
            data = { ...data, ...lyrics, note: '' };
            if (choice.row && data.cover) {
              data.origTitle = lyrics.title;
              data.title = LinkImport.coverTitle(lyrics, data.coverBy);
            }
          } else if (data.choices?.length) {
            status.textContent = '找到幾個版本，請核對歌手和歌名。';
            matches.innerHTML = pickBtns(data.choices) +
              '<button type="button" class="btn ghost" data-version="-1">只匯入影片，稍後貼歌詞</button>';
            const btns = [...matches.querySelectorAll('[data-version]')];
            btns.forEach(b => b.onclick = () => {
              if (submit.disabled || !b.isConnected) return;
              submitLink({ data, row: data.choices[+b.dataset.version] });
            });
            btns[0].focus();
            return;
          }
          const src = yt ? { type: 'yt', yt } : { type: 'url', url: audio.href };
          const ns = newSong(id, src, data);
          if (!existing) await putSong(ns);
          else if (data.lines.length) { delete existing.pick; if (mergeLyrics(existing, data.lines) && !existing.synced) Object.assign(existing, { auto: ns.auto, lrc: ns.lrc, cover: ns.cover }); existing.timeWarn = timeWarn(existing); await putSong(existing); }
          if (data.cover && data.lines.some(l => l.t != null)) toast('🎤 翻唱版：時間軸來自原曲，可能對不上，建議到「⏱ 調時間」重新調時間');
          if (data.note) toast(esc(data.note));
        }
        if (active()) App.go('song', { id });
      } catch {
        if (active()) status.textContent = '歌曲匯入失敗，請稍後再試或改用音檔。';
      } finally { if (active()) submit.disabled = false; }
    }
    el.querySelectorAll('[data-song]').forEach(b => b.onclick = () => App.go('song', { id: b.dataset.song }));
    songIndex().then(idx => {
      const box = el.querySelector('#sgMine'); if (!box) return;
      idx = idx.filter(x => !x.cat);   // 影片在「學習 › 影片」
      if (!idx.length) { box.innerHTML = `<div class="empty-m">${App.mascot ? App.mascot('idle', 56) : ''}<p class="muted rd-tip">還沒有自己的歌：到「熱門歌」點封面，或按右上「＋」貼 YouTube 網址。</p></div>`; return; }
      const cl = App.state.cleared || {};
      // 同一首歌有好幾個版本（原唱＋翻唱）：副標寫出是哪個版本，避免三首一模一樣
      const base = t => norm(String(t || '').replace(/（.*$/, ''));
      const cnt = new Map(); idx.forEach(s => cnt.set(base(s.title), (cnt.get(base(s.title)) || 0) + 1));
      const tl = s => s.src === 'tts' ? '' : !s.timed ? '・還沒調時間' : s.warn ? '・<span class="sg-warnt">⚠️ 時間軸可能不準，建議調時間</span>' : '';   // V3.45.0 拿掉「已對時」「對時 n/m」
      const ver = s => s.by ? `🎤 ${esc(s.by)} 翻唱` : cnt.get(base(s.title)) > 1 ? `同名的另一版・${/^yt:/.test(s.id) ? '影片 ' + esc(s.id.slice(3, 9)) : esc(SRC_NAME[s.src] || '')}` : '';
      box.innerHTML = idx.map(s => `<div class="rd-item rd-mine"><button type="button" class="rd-open" data-song="${esc(s.id)}"><span class="rd-ic" aria-hidden="true">${s.by ? '🎤' : '🎵'}</span><span class="rd-it"><b lang="ja">${esc(s.title)}</b>${ver(s) ? `<small class="sg-ver">${ver(s)}</small>` : ''}<small class="muted">${s.n} 句・${esc(SRC_NAME[s.src] || '')}${tl(s)}</small></span>${cl['song:' + s.id] ? '<span class="rd-done">✔</span>' : ''}</button><button type="button" class="rd-del" data-del="${esc(s.id)}" aria-label="刪除">✕</button></div>`).join('');
      box.querySelectorAll('[data-song]').forEach(b => b.onclick = () => App.go('song', { id: b.dataset.song }));
      box.querySelectorAll('[data-del]').forEach(b => b.onclick = () => App.modal('<h2>刪除這首歌？</h2><p class="muted">歌詞、時間與音檔都會從這台裝置刪除，無法復原。</p>', [{ label: '取消' }, { label: '刪除', cls: 'primary', onClick: () => delSong(b.dataset.del).then(() => listView(el)) }]));
    });
  }

  /* ---------------- 新增／編輯 ---------------- */
  // 時間排序之前先配中文。多個時間戳的副歌重用原行翻譯。
  function pastedLyrics(text, trans) {
    const rows = text.replace(/\r/g, '').split('\n').map(s => s.trim()).filter(Boolean);
    const zh = trans.replace(/\r/g, '').trimEnd().split('\n').map(s => s.trim());
    const meta = k => rows.find(s => s.toLowerCase().startsWith('[' + k + ':'))?.replace(/^\[\w+:\s*|\]$/g, '').trim() || '';
    const title = meta('ti'), artist = meta('ar'), offset = Number(meta('offset')) / 1000 || 0;
    const tag = /\[(\d{1,3}):([0-5]?\d(?:[.:]\d{1,3})?)\]/g, lines = [];
    let pos = 0;
    for (const row of rows) {
      if (/^\[(?:ti|ar|al|by|re|ve|length|offset|au|la|id):.*\]$/i.test(row)) continue;
      const stamps = [...row.matchAll(tag)], jp = row.replace(tag, '').trim();
      if (!jp) continue;
      if (/\[\d+:\d/.test(jp)) throw new Error('時間標記請用 [分:秒.毫秒]，秒數須小於 60。');
      const translation = zh[pos++] || '';
      if (!stamps.length) lines.push({ jp, zh: translation, t: null });
      for (const m of stamps) {
        const seconds = Number(m[1]) * 60 + Number(m[2].replace(':', '.')) + offset;
        if (!Number.isFinite(seconds)) throw new Error('請檢查時間標記。');
        lines.push({ jp, zh: translation, t: Math.max(0, Math.round(seconds * 1000) / 1000) });
      }
      if (lines.length > 300) throw new Error('每首最多 300 句，請分段匯入。原文仍在編輯框內。');
    }
    const timed = lines.some(l => l.t != null);
    if (timed && lines.every(l => l.t != null)) lines.sort((a, b) => a.t - b.t);
    else if (timed && lines.some((l, i) => l.t != null && lines.slice(0, i).some(p => p.t != null && p.t > l.t)))
      throw new Error('部分歌詞沒有時間，請依播放順序排列或補齊時間。');
    return { lines, timed, count: pos, translations: trans.trim() ? zh.length : 0, title: title && artist ? title + '（' + artist + '）' : title };
  }
  async function editView(el, id) {
    el.innerHTML = '<p class="rd-load" role="status">準備編輯歌曲…</p>';
    const entry = el.firstElementChild;
    const old = id ? await getSong(id) : null;
    if (!entry.isConnected) return;
    if (id && (!old || old.demo)) { App.go('songs'); return; }
    const s = old || { id: 's' + Date.now().toString(36), title: '', src: { type: 'yt' }, lines: [] };
    let type = old ? s.src.type : 'tts', file = null;
    el.innerHTML = `<div class="sg-home">
      <div class="sg-head"><h2 class="rd-h2">${old ? '✏️ 編輯歌曲' : '＋ 新增歌曲'}</h2></div>
      <label class="rd-lbl">歌名<input id="sgT" class="rd-in" maxlength="60" value="${esc(s.title)}" placeholder="例：我最喜歡的歌"></label>
      <div class="rd-lbl">音源</div>
      <div class="rd-tg sg-srcs" role="group" aria-label="音源">${['tts', 'yt', 'url', 'file'].map(k => `<button type="button" data-src="${k}" class="${k === type ? 'on' : ''}" aria-pressed="${k === type}">${SRC_NAME[k]}</button>`).join('')}</div>
      <p class="sg-srcbox muted rd-tip" data-for="tts">可以先看歌詞、查詞及存字卡，之後再補音源。</p>
      <div class="sg-srcbox" data-for="yt"><label class="rd-lbl">YouTube 網址<input id="sgY" class="rd-in" type="url" inputmode="url" placeholder="https://www.youtube.com/watch?v=…" value="${s.src.yt ? 'https://youtu.be/' + esc(s.src.yt) : ''}"></label><p class="muted rd-tip">需要連網。有些影片不允許嵌入播放，會顯示錯誤，可改用音檔。</p></div>
      <div class="sg-srcbox" data-for="url"><label class="rd-lbl">HTTPS 音訊檔網址<input id="sgU" class="rd-in" type="url" inputmode="url" placeholder="https://…/song.mp3" value="${esc(s.src.url || '')}"></label></div>
      <div class="sg-srcbox" data-for="file"><label class="rd-lbl">選擇音檔（mp3、m4a…）<input id="sgF" class="rd-in" type="file" accept="audio/*,video/mp4"></label><p class="muted rd-tip" id="sgFn">${s.src.name ? '目前：' + esc(s.src.name) : '音檔只存在這台裝置（最大 60MB），可離線播放。'}</p></div>
      <label class="rd-lbl">日文歌詞（可貼 LRC 時間軸）<textarea id="sgL" class="rd-in rd-ta" rows="9" lang="ja" placeholder="一行一句，或 [00:12.50]春の風が吹く">${esc(s.lines.map(l => l.jp).join('\n'))}</textarea></label>
      <label class="rd-lbl">中文翻譯（可不填；一行對一句）<textarea id="sgZ" class="rd-in rd-ta" rows="6" placeholder="第 1 行對應第 1 句…">${esc(s.lines.map(l => l.zh || '').join('\n').replace(/\n+$/, ''))}</textarea></label>
      <div class="rd-row"><button type="button" class="btn" id="sgCancel">取消</button><button type="button" class="btn primary" id="sgSave">儲存並開始 ➜</button></div>
      <p class="muted rd-tip">有音源時可先留空歌詞。LRC 的 [ti:] 和 [ar:] 會自動帶入未填的歌名，中文請依原文順序填寫。</p>
    </div>`;
    const $ = q => el.querySelector(q);
    const showSrc = () => {
      el.querySelectorAll('[data-src]').forEach(b => { const on = b.dataset.src === type; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
      el.querySelectorAll('.sg-srcbox').forEach(b => { b.hidden = b.dataset.for !== type; });
    };
    showSrc();
    el.querySelectorAll('[data-src]').forEach(b => b.onclick = () => { type = b.dataset.src; showSrc(); });
    $('#sgCancel').onclick = () => App.back();
    $('#sgF').onchange = e => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      if (f.size > MAXF) { toast('檔案太大（上限 60MB）'); e.target.value = ''; return; }
      file = f; $('#sgFn').textContent = '已選：' + f.name;
    };
    $('#sgSave').onclick = async () => {
      let parsed;
      try { parsed = pastedLyrics($('#sgL').value, $('#sgZ').value); }
      catch (e) { toast(e.message); $('#sgL').focus(); return; }
      const jp = parsed.lines.map(l => l.jp), zh = parsed.lines.map(l => l.zh);
      if (type === 'tts' && !jp.length) { toast('請貼上日文歌詞，或選一個音源。'); $('#sgL').focus(); return; }
      if (jp.length && !/[぀-ヿ㐀-鿿]/.test(jp.join(''))) { toast('看起來不是日文歌詞喔'); return; }
      const src = { type };
      if (type === 'yt') {
        const v = LinkImport.youtubeID($('#sgY').value);
        if (!v) { toast('看不懂這個 YouTube 網址'); $('#sgY').focus(); return; }
        src.yt = v;
      } else if (type === 'url') {
        const a = LinkImport.audio($('#sgU').value);
        if (!a) { toast('請輸入 HTTPS 音訊檔網址'); $('#sgU').focus(); return; }
        src.url = a.href; src.name = a.title;
      } else if (type === 'file') {
        if (file) {
          try { src.buf = await file.arrayBuffer(); src.name = file.name; src.mime = file.type || 'audio/mpeg'; }
          catch (e) { toast('讀不到這個檔案'); return; }
        } else if (s.src.type === 'file' && s.src.buf) { src.buf = s.src.buf; src.name = s.src.name; src.mime = s.src.mime; }
        else { toast('請選擇音檔'); return; }
      }
      // 歌詞沒改的句子保留原本的對時
      const oldT = new Map(); s.lines.forEach((l, i) => { if (l.t != null) oldT.set(i + '|' + l.jp, l.t); });
      // 整首翻譯的機翻句（zs:'mt'）沒改就保留標記；改過或新填的中文＝手填（zs:'user'）
      const oldZ = new Set(); s.lines.forEach((l, i) => { if (l.zs === 'mt' && l.zh) oldZ.add(i + '|' + l.jp + '|' + l.zh); });
      const keepT = s.src.type === 'tts' || (src.type === s.src.type && src.yt === s.src.yt && src.url === s.src.url && !(src.type === 'file' && file));
      s.title = ($('#sgT').value.trim() || parsed.title || src.name || jp[0] || 'YouTube・' + src.yt).slice(0, 60);
      s.src = src;
      s.lines = jp.map((x, i) => { const l = { jp: x, zh: zh[i] || '', t: parsed.timed ? parsed.lines[i].t : keepT && oldT.has(i + '|' + x) ? oldT.get(i + '|' + x) : null }; if (l.zh) l.zs = oldZ.has(i + '|' + x + '|' + l.zh) ? 'mt' : 'user'; return l; });
      if (parsed.timed || !keepT) {
        delete s.auto; delete s.lrc; delete s.off; delete s.duration;
        s.synced = parsed.timed && s.lines.every(l => l.t != null);
        s.timeWarn = false;
      }
      if (parsed.translations && parsed.translations !== parsed.count) toast(`翻譯 ${parsed.translations} 行、歌詞 ${parsed.count} 行，已依行號對應`);
      const saveButton = $('#sgSave');
      saveButton.disabled = true;
      try { await putSong(s); }
      catch (e) { toast('無法儲存，請確認裝置空間後重試。'); return; }
      finally { saveButton.disabled = false; }
      if (saveButton.isConnected) App.go('song', { id: s.id });
    };
  }

  /* ---------------- 播放器 ---------------- */
  // 共同介面：kind、timed、time()、play()、pause()、playing()、seek(t)、rate(r)、dur()、destroy()
  function audioPlayer(box, s) {
    const remote = s.src.type === 'url', film = s.src.type === 'vfile';
    const url = remote ? LinkImport.audio(s.src.url)?.href : URL.createObjectURL(film ? Videos.file(s.id) : new Blob([s.src.buf], { type: s.src.mime || 'audio/mpeg' }));
    box.innerHTML = film ? '<div class="sg-yt"><video class="sg-film" controls playsinline preload="metadata"></video></div><p class="sg-note" hidden>這個影片檔瀏覽器播不了，請換成 mp4（H.264）或 webm。</p>'
      : `<audio class="sg-audio" controls preload="metadata"></audio><p class="sg-note" hidden>音訊無法播放，來源可能限制外部播放或已失效。</p>`;
    const a = box.querySelector('audio,video');
    const error = box.querySelector('.sg-note');
    a.addEventListener('error', () => { error.hidden = false; });
    if (url) a.src = url; else error.hidden = false;
    a.preservesPitch = true;
    return {
      kind: 'file', timed: true,
      time: () => a.currentTime, dur: () => a.duration || 0,
      play: () => a.play().catch(() => { }), pause: () => a.pause(), playing: () => !a.paused,
      seek: t => { a.currentTime = Math.max(0, t); }, rate: r => { a.playbackRate = r; },
      destroy: () => { a.pause(); a.removeAttribute('src'); try { a.load(); } catch (e) { } if (!remote) URL.revokeObjectURL(url); }
    };
  }

  // 這首的播放器（歌曲頁、影片頁、練習頁共用）；沒有能播的音源回 null
  function playerOf(box, s, onState) {
    if (s.src.type === 'yt' && s.src.yt) return ytPlayer(box, s, onState);
    if (s.src.type === 'url' || (s.src.type === 'vfile' && Videos.file(s.id)) || (s.src.type === 'file' && (s.src.buf instanceof ArrayBuffer || ArrayBuffer.isView(s.src.buf)) && s.src.buf.byteLength)) return audioPlayer(box, s);   // 舊備份還原的音檔是 {}：當成沒有音源，不出現壞掉的播放器
    return null;
  }

  // YouTube：用 iframe＋postMessage（不載入外部 API 程式），離線時優雅降級
  function ytPlayer(box, s, onState) {
    const origin = /^https?:/.test(location.protocol) ? location.origin : '';
    const src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(s.src.yt)}?enablejsapi=1&playsinline=1&rel=0&modestbranding=1${isV(s) ? '&cc_load_policy=1&cc_lang_pref=ja&hl=zh-TW' : ''}${origin ? '&origin=' + encodeURIComponent(origin) : ''}`;
    const off = navigator.onLine === false;
    box.innerHTML = `<div class="sg-yt">${off ? '' : `<iframe src="${src}" title="YouTube" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`}</div>
      <p class="sg-note" ${off ? '' : 'hidden'}>${off ? `📴 離線中，影片播不了；${isV(s) ? '單字' : '歌詞'}和查詞照常。` : ''}</p>`;
    const fr = box.querySelector('iframe'), note = box.querySelector('.sg-note');
    let t0 = 0, at = 0, st = -1, rt = 1, d = 0, linked = false, tries = 0, bad = off;   // bad：這部影片在這裡播不了（U16：▶ 要有反應）
    const post = o => { try { fr && fr.contentWindow && fr.contentWindow.postMessage(JSON.stringify(o), '*'); } catch (e) { } };
    const cmd = (func, args) => post({ event: 'command', func, args: args || [] });
    const listen = () => post({ event: 'listening', id: 'sg', channel: 'widget' });
    const onMsg = e => {
      if (!fr || e.source !== fr.contentWindow) return;
      let m; try { m = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch (x) { return; }
      if (!m || typeof m !== 'object') return;
      if (!linked && tries >= 16 && m.event !== 'onError') { bad = false; note.hidden = true; }
      linked = true;
      const info = m.info || {};
      // V3.43.3 使用者「時序跑掉」：狀態或速度改變前先把推算的時間定住，不然每次緩衝、暫停後會退回上一次回報的時間，越播越慢
      const rebase = () => { t0 = time(); at = performance.now(); };
      if (m.event === 'onStateChange' && typeof info === 'number') { if (info !== st) rebase(); st = info; }
      if (info && typeof info === 'object') {
        if (typeof info.currentTime === 'number') { t0 = info.currentTime; at = performance.now(); }
        else if (typeof info.playerState === 'number' && info.playerState !== st) rebase();
        if (typeof info.playerState === 'number') st = info.playerState;
        if (typeof info.playbackRate === 'number' && info.playbackRate !== rt) { if (typeof info.currentTime !== 'number') rebase(); rt = info.playbackRate; }
        if (typeof info.duration === 'number') d = info.duration;
      }
      if (m.event === 'onError') {
        // 評審 v18：官方 MV 多半禁止嵌入（錯誤 101／150）；改成「到 YouTube 播放＋這裡看歌詞」
        const code = typeof info === 'number' ? info : 0, ban = code === 101 || code === 150 || code === 153;
        bad = true; note.hidden = false;
        // V3.44.1（介面對照複測 P1-a）一行說明＋「換版本」，影片框縮成一列，第一屏留給歌詞
        const q = encodeURIComponent(String(s.title || '').replace(/（.*$/, '') + ' 歌詞');
        note.innerHTML = isV(s) ? `😵 ${ban ? '這支影片不給外站播放' : '這支影片暫時播不了'}　<a class="btn sm" href="https://www.youtube.com/watch?v=${encodeURIComponent(s.src.yt)}" target="_blank" rel="noopener">到 YouTube 看 ↗</a>`
          : `😵 ${ban ? '官方 MV 不給外站播放' : '這部影片暫時播不了'}　<a class="btn sm" href="https://www.youtube.com/results?search_query=${q}" target="_blank" rel="noopener" title="找歌詞影片或翻唱，複製網址後到「⋯ → ✏️ 編輯歌曲」貼上">換版本 ↗</a> <a class="btn sm ghost" href="https://www.youtube.com/watch?v=${encodeURIComponent(s.src.yt)}" target="_blank" rel="noopener">到 YouTube 聽 ↗</a>`;
        note.classList.add('sg-note1'); const mb = note.closest('.sg-media'); if (mb) mb.classList.add('fail');
      }
      api.capOnPlay();
      onState && onState();
    };
    window.addEventListener('message', onMsg);
    if (fr) fr.addEventListener('load', listen);
    const ping = setInterval(() => {
      if (linked || !fr) { clearInterval(ping); return; }
      listen();
      if (++tries === 16) { bad = true; note.hidden = false; setTimeout(() => onState && onState(), 0); note.textContent = '⚠️ 連不上 YouTube 播放器（可能離線或被封鎖）。可以直接點影片播放，但無法自動高亮與調時間。'; }
    }, 500);
    const time = () => st === 1 ? t0 + (performance.now() - at) / 1000 * rt : t0;
    // 影片裡的字幕：播放器開始播以後才認得字幕指令，所以第一次播放時再送一次
    let cap = null, capSent = false;
    const sendCap = () => {
      if (!cap) return;
      if (cap[0] === 'off') return cmd('unloadModule', ['captions']);
      cmd('loadModule', ['captions']);
      cmd('setOption', ['captions', 'track', cap[0] === 'ja' ? { languageCode: 'ja' } : cap[1] ? { languageCode: cap[1] } : { languageCode: 'ja', translationLanguage: { languageCode: 'zh-Hant' } }]);
    };
    const api = {
      kind: 'yt', timed: true,
      caption: (k, zh) => { cap = [k, zh]; sendCap(); }, capOnPlay: () => { if (!capSent && cap && st === 1) { capSent = true; setTimeout(sendCap, 400); } },
      time, dur: () => d, linked: () => linked, bad: () => bad,
      play: () => cmd('playVideo'), pause: () => cmd('pauseVideo'), playing: () => st === 1,
      seek: t => { t = Math.max(0, t); cmd('seekTo', [t, true]); t0 = t; at = performance.now(); },
      rate: r => { cmd('setPlaybackRate', [r]); },
      destroy: () => { clearInterval(ping); window.removeEventListener('message', onMsg); cmd('pauseVideo'); }
    };
    return api;
  }

  // 沒有音源：用語音一句一句念
  function ttsPlayer(s, hooks) {
    let idx = -1, on = false, r = 1, u = null;
    const ok = 'speechSynthesis' in window;
    const voice = () => { try { const tv = App.ttsVoice && App.ttsVoice(); if (tv && tv.voice) return tv.voice; return speechSynthesis.getVoices().find(v => /^ja/i.test(v.lang)) || null; } catch (e) { return null; } };
    function say(i) {
      if (!ok) { App.speak(s.lines[i] && s.lines[i].jp); return; }
      if (i < 0 || i >= s.lines.length) { on = false; hooks.change(); return; }
      idx = i; hooks.change();
      const x = new SpeechSynthesisUtterance(s.lines[i].jp);
      x.lang = 'ja-JP'; x.rate = 0.9 * r; const v = voice(); if (v) x.voice = v;
      x.onend = () => { if (u !== x || !on) return; const n = hooks.next(idx); setTimeout(() => { if (on && u === x) say(n); }, 350); };
      u = x;
      speechSynthesis.cancel(); speechSynthesis.speak(x);
    }
    return {
      kind: 'tts', timed: false,
      line: () => idx, time: () => 0, dur: () => 0,
      play: () => { App.toast('這首沒有音源：按 ✏️ 貼 YouTube（含翻唱）或音檔網址才能跟唱；每句的 🔊 可以聽讀音'); },   // 不整首機械朗讀（評審 G4）
      pause: () => { on = false; u = null; if (ok) speechSynthesis.cancel(); hooks.change(); },
      playing: () => on,
      playLine: i => { on = false; idx = i; hooks.change(); if (!ok) { App.speak(s.lines[i].jp, .85 * r); return; } const x = new SpeechSynthesisUtterance(s.lines[i].jp); x.lang = 'ja-JP'; x.rate = .9 * r; const v = voice(); if (v) x.voice = v; u = x; speechSynthesis.cancel(); speechSynthesis.speak(x); },
      seekLine: i => { idx = i; if (on) say(i); else hooks.change(); },
      seek: () => { }, rate: v => { r = v; },
      destroy: () => { on = false; u = null; if (ok) speechSynthesis.cancel(); }
    };
  }

  /* ---------------- 跟唱頁 ---------------- */
  App.register('song', {
    title: '歌曲', icon: '🎶', nav: false, navParent: 'games',
    render(el, params) { const id = (params || {}).id; if (!id || id === 'demo') { App.go('songs'); return; } songView(el, id); }
  });

  async function songView(el, id, params) {
    const film = /^vf?:/.test(id);
    el.innerHTML = `<p class="center muted rd-load">${film ? '🎬 準備影片中…' : '🎵 準備歌詞中…'}</p>`;
    const loading = el.firstElementChild;
    let s = await getSong(id);
    if (!loading.isConnected) return;
    // 路線／首頁點到還沒匯入的熱門精選歌曲：自動從 LRCLIB 匯入再開
    if (!s && hotRow(id)) {
      loading.textContent = '🎵 第一次開這首，匯入歌詞中…';
      try { await importHotX(id); } catch (e) { console.warn('importHot', e); }
      if (!loading.isConnected) return;
      s = await getSong(id);
    }
    if (!s) { el.innerHTML = '<div class="panel center"><p>' + (film ? '找不到這支影片' : '找不到這首歌') + '（可能已刪除）。</p><button class="btn primary" type="button">回清單</button></div>'; el.querySelector('button').onclick = () => App.go(film ? 'videos' : 'songs'); return; }
    const vd = isV(s), W = WD(s);
    setLast(s);
    if (s.lines.length) await JPText.ready(true);   // 歌詞等完整詞庫（N2／N1）載完再畫，第一次畫面就是正確斷詞（評審 v17 P1）
    if (!loading.isConnected) return;
    const hasLyrics = s.lines.length > 0;
    const P = pref();
    const V = { s, P, tokens: s.lines.map(l => JPText.tokenize(l.jp)), cur: -1, mode: 'sing', rate: 1, A: null, B: null, mark: 0, recs: [], rec: null, looked: false, listened: false, dirty: false };
    // 歌詞補充詞庫（口語縮寫、片假名寫法、上下文義項）＋整句中文（站內例句配對＋上下文拼句），再補延伸詞典
    const redraw = () => { if (!V.root || !V.root.isConnected) return; V.tokens = s.lines.map(l => JPText.tokenize(l.jp)); V.auto = []; drawLines(V); drawVocab(V); };
    if (hasLyrics) Promise.all([JPText.lyricLex ? JPText.lyricLex() : 0, App.loadScript('js/lyric-zh.js').catch(() => { })]).then(() => {
      redraw();
      if (JPText.needsEnrich(s.lines.map(l=>l.jp).join('\n'))) JPText.enrich(s.lines.map(l=>l.jp).join('\n')).then(redraw);
    });
    const hasRec = !!(window.MediaRecorder && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
    el.innerHTML = `<div class="sg-page${vd ? ' vd-page' : ''}">
      <div class="sg-stick"><div class="sg-head"><h2 class="rd-h2" lang="ja">${esc(s.title)}</h2></div><div class="sg-media"></div></div>   <!-- V3.43.3 使用者：歌詞往下捲時影片與標題留在上面 -->
      ${s.license ? `<p class="muted rd-tip sg-lic">歌詞：<a href="${esc(s.url || '')}" target="_blank" rel="noopener">${esc(s.license)}</a>${s.note ? '　' + esc(s.note) : ''}</p>` : ''}
      ${vd ? '<div class="vd-top"></div>' : ''}
      ${s.cover ? `<p class="sg-sub muted" lang="ja">🎤 翻唱：${esc(s.cover.by || '（未知）')}${s.cover.orig ? `・原曲 ${esc(s.cover.orig)}` : ''}</p>` : ''}
      <p class="rd-warn sg-twarn" role="status" hidden></p>
      <!-- V3.41.0（介面對照 P1⑦）播放頁預設只露 ▶、速度、練完這首、讀音、中文、⋯；其他收進「⋯ 更多」 -->
      <!-- V3.54.0 讀音、中文、羅馬字直接排出來（收在「顯示 ▾」裡太難找）；循環收成一顆「重複這句」放進 ⋯ -->
      <div class="sg-quick" ${hasLyrics ? '' : 'hidden'}>
        <div class="rd-tg sg-tg sg-tog" role="group" aria-label="${W.line}要顯示什麼">
        <button type="button" data-t="y" aria-pressed="${!!P.y}" class="${P.y ? 'on' : ''}">讀音</button>
        <button type="button" data-t="z" aria-pressed="${!!P.z}" class="${P.z ? 'on' : ''}">中文</button>
        <button type="button" data-t="r" aria-pressed="${!!P.r}" class="${P.r ? 'on' : ''}">羅馬字</button></div>
        <button type="button" class="sg-moreb" aria-expanded="false" aria-label="更多控制">⋯</button></div>
      <div class="sg-more" hidden>
      ${s.demo ? '' : `<button type="button" class="btn ghost sm sg-edit">${vd ? '📋 換字幕' : '✏️ 編輯歌曲'}</button>`}
      <div class="tabs sg-modes" role="tablist" ${hasLyrics ? '' : 'hidden'}>
        <button type="button" data-mode="sing" class="on" role="tab">🎤 ${W.act}</button>
        ${s.src.type === 'tts' ? '' : '<button type="button" data-mode="mark" role="tab">⏱ 調時間</button>'}
      </div>
      <div class="rd-tg sg-tg" role="group" aria-label="顯示" ${hasLyrics ? '' : 'hidden'}>
        <button type="button" data-t="gw" aria-pressed="${!!P.gw}" class="${P.gw ? 'on' : ''}" title="助詞、助動詞（の、に、ように、さえ…）下面的灰色小字">助詞</button>
        <button type="button" data-t="gs" aria-pressed="${!!P.gs}" class="${P.gs ? 'on' : ''}" title="這句用到的文法句型（點開看文法卡）">句型</button>
        <button type="button" data-t="follow" aria-pressed="${P.follow !== false}" class="${P.follow !== false ? 'on' : ''}">自動捲動</button>
      </div>
      <div class="sg-more2"></div>
      </div>
      ${(hasLyrics || vd) && !s.demo && window.GrammarUI && (vd || noZh(s)) ? `<div class="sg-trb" ${noZh(s) ? '' : 'hidden'}><button type="button" class="btn sm sg-trans">🌏 翻成中文</button></div>` : ''}
      <div class="sg-help muted rd-tip"></div><span data-hint="${esc(HELP.sing)}" hidden></span>
      ${vd ? '' : `<div class="sg-gsum" ${P.gs ? '' : 'hidden'}></div>`}
      <div class="sg-lyr rd-doc mine ${P.y ? 'y' : ''} ${P.r ? 'r' : ''} ${P.z ? 'z' : ''} ${P.gw ? 'g gw' : ''} ${P.gs ? 'gs' : ''}" lang="ja"></div>
      ${vd || s.demo || s.src.type === 'tts' || (hasLyrics && s.lines.every(l => l.t != null)) ? '' : `<div class="sg-auto rd-box"><button type="button" class="btn primary sg-find">🔍 自動找${hasLyrics ? '時間軸' : '歌詞與時間軸'}</button><button type="button" class="btn sg-paste">📋 自己貼歌詞</button><div class="rd-row"><label class="rd-lbl">歌名<input class="rd-in sg-q" lang="ja" value="${esc(guessTitle(s).track || '')}"></label><label class="rd-lbl">歌手<input class="rd-in sg-a" lang="ja" value="${esc(guessTitle(s).artist || '')}"></label></div><p class="muted rd-tip sg-fst" role="status"></p></div>`}
      <div class="sg-vocab${vd ? ` rd-doc mine ${P.y ? 'y' : ''} ${P.r ? 'r' : ''} ${P.z ? 'z' : ''}` : ''}"></div>
      <div class="sg-recs"></div>
      <div class="sg-ctl" role="toolbar" aria-label="播放控制">
        <div class="sg-ctl-row">
          <button type="button" class="sg-b sg-play" aria-label="播放">▶</button>
          <span class="sg-time" aria-live="off">${s.src.type === 'tts' ? '' : '0:00'}</span>
          <button type="button" class="sg-b sg-rate1" aria-label="播放速度（點一下切換）">1×</button>
          <div class="sg-rates" role="group" aria-label="速度" hidden>${RATES.map(r => `<button type="button" data-rate="${r}" class="${r === 1 ? 'on' : ''}">${r}×</button>`).join('')}</div>
          ${vd ? '<button type="button" class="sg-b sg-back5" aria-label="倒退 5 秒">↺5秒</button>' : ''}
          ${!vd && hasLyrics && !s.demo ? '<button type="button" class="btn sg-prac">練習</button>' : ''}
          ${vd && hasLyrics ? '' : `<button type="button" class="btn sg-finish" ${hasLyrics || vd ? '' : 'hidden'}>${W.done}</button>`}
        </div>
        <div class="sg-ctl-row sg-row2" ${hasLyrics ? '' : 'hidden'}>
          <button type="button" class="btn sm sg-b sg-rep" data-ab="rep" aria-pressed="false">🔁 重複這句</button>
          ${hasRec ? '<button type="button" class="btn sm sg-b sg-recb" aria-label="錄下自己念這句">🎤 錄音</button>' : ''}
          ${vd && hasLyrics ? `<button type="button" class="btn sm sg-finish">${W.done}</button>` : ''}
          <span class="sg-offs" role="group" aria-label="${W.all}${W.line}時間"><button type="button" class="sg-b" data-off="-0.5" aria-label="${W.line}太慢：${W.all}提早 0.5 秒" title="${W.line}太慢：${W.all}提早 0.5 秒">⏪</button><button type="button" class="sg-b" data-off="0.5" aria-label="${W.line}太快：${W.all}延後 0.5 秒" title="${W.line}太快：${W.all}延後 0.5 秒">⏩</button></span>
          <span class="sg-ab muted"></span>
        </div>
        <button type="button" class="btn primary block sg-markb" hidden>👆 第 1 句開始了</button>
      </div>
    </div>`;
    V.root = el.querySelector('.sg-page');
    if (!vd) { const hd = V.root.querySelector('.sg-head'), qk = V.root.querySelector('.sg-quick'); if (hd && qk) hd.after(qk); }   // V3.54.0 顯示開關自成一列，跟影片、歌名一起留在上面
    { const top = document.getElementById('top'), stk = V.root.querySelector('.sg-stick'), fit = () => { if (!V.root.isConnected) return; V.root.style.setProperty('--sg-top', (top && getComputedStyle(top).position !== 'static' ? top.offsetHeight : 0) + 'px'); V.root.style.setProperty('--sg-stick-h', ((stk ? stk.offsetHeight : 0) + (top ? top.offsetHeight : 0)) + 'px'); };
      fit(); if (window.ResizeObserver) { const ro = new ResizeObserver(fit); ro.observe(stk); if (top) ro.observe(top); V.ro = ro; } }   // V3.43.3 影片與標題黏在頂列下方
    const $ = q => V.root.querySelector(q);
    V.$ = $;
    // 播放器
    const media = $('.sg-media');
    const hooks = {
      change: () => { if (V.P2.kind === 'tts') setCur(V, V.P2.line()); syncPlay(V); },
      next: i => {
        if (V.A != null && V.B != null && i >= V.B) return V.A;
        return i + 1;
      }
    };
    V.P2 = playerOf(media, s, () => syncPlay(V));
    if (!V.P2) { V.P2 = ttsPlayer(s, hooks); media.innerHTML = '<p class="sg-note">🎵 這首還沒有音源：按 ✏️ 貼 YouTube（含翻唱）或音檔網址就能跟唱；每句旁的 🔊 可以聽讀音。</p>'; }
    if (V.P2.kind === 'file') { const a = media.querySelector('audio,video'); a.addEventListener('play', () => syncPlay(V)); a.addEventListener('pause', () => syncPlay(V)); }

    if (V.P2.kind === 'tts') {
      for (const btn of V.root.querySelectorAll('.sg-play,.sg-time,.sg-back5,[data-ab],.sg-offs')) btn.hidden = true;
      const edit = $('.sg-edit');
      if (edit) {
        edit.textContent = '補音源或編輯歌詞';
        $('.sg-ctl-row').prepend(edit);
      }
      media.innerHTML = '<p class="sg-note">純歌詞模式可點詞查意思，或逐句聽讀音。加入音源就能播放跟唱。</p>';
      if (s.src.type === 'vfile') {   // 影片檔不存在本站：重新整理後再選一次同一個檔案
        if (edit) { edit.textContent = '📋 換字幕'; $('.sg-more').prepend(edit); }
        media.innerHTML = `<p class="sg-note sg-note1">影片檔不會存進本站，請再選一次 <b>${esc(s.src.name || '影片檔')}</b> <label class="btn sm vd-file">選影片檔<input type="file" accept="video/*,.mkv"></label></p>`;
        media.querySelector('input').onchange = e => { const f = e.target.files && e.target.files[0]; if (!f) return; Videos.setFile(s.id, f); cleanup(V); songView(el, s.id, params); };
      }
    }
    // 綁定
    if ($('.sg-edit')) $('.sg-edit').onclick = () => { if (!vd) return App.go('songs', { edit: s.id }); const f = $('.vd-sub'); f.hidden = !f.hidden; if (!f.hidden) f.scrollIntoView({ block: 'center' }); };
    if ($('.sg-paste')) $('.sg-paste').onclick = () => App.go('songs', { edit: s.id });
    V.root.querySelectorAll('[data-t]').forEach(b => b.onclick = () => {
      const k = b.dataset.t, v = !b.classList.contains('on');
      b.classList.toggle('on', v); b.setAttribute('aria-pressed', v); setPref(k, v); V.P[k] = v;
      if (k !== 'follow') $('.sg-lyr').classList.toggle(k, v);
      if (vd && k !== 'follow') $('.sg-vocab').classList.toggle(k, v);
      if (k === 'gw') $('.sg-lyr').classList.toggle('g', v);   // U15：文法詞不受整句中文影響，開就看得到
      if (k === 'gs') { if (!vd) $('.sg-gsum').hidden = !v; if (v) gramOn(V); else if (vd) drawLines(V); }
      if (k === 'z' && v) autoZhAll(V);
    });
    if (P.gs) gramOn(V);
    if (P.z) autoZhAll(V);   // 中文開著：沒有中文的句子自動整首翻譯（V3.38.3；同一首只送一次，存回本機）
    if ($('.sg-trans')) $('.sg-trans').onclick = async () => {
      if (V.P2.playing()) V.P2.pause();
      const r = await GrammarUI.translateDialog(s);
      if (!r || !V.root.isConnected) return;
      s.lines = r.lines; V.flg = null;
      await putSong(s);
      toast(`✅ 已翻譯 ${r.lines.filter(l => l.zs === 'mt').length} 句（機翻，可按 ✏️ 修改）`, 'ok');
      if (vd) { drawLines(V); drawVocab(V); fitLines(V); return; }   // 影片不重載，接著看
      cleanup(V); songView(el, s.id);
    };
    // 整首歌詞時間位移（MV 片頭和音檔不同時）：每按一次整首 ±0.5 秒，存回這首
    V.root.querySelectorAll('[data-off]').forEach(b => b.onclick = () => {
      const d = +b.dataset.off; if (!s.lines.some(l => l.t != null)) { toast(`${W.line}還沒有時間`); return; }
      s.lines.forEach(l => { if (l.t != null) l.t = Math.max(0, Math.round((l.t + d) * 100) / 100); if (l.e != null) l.e = Math.round((l.e + d) * 100) / 100; });
      s.off = Math.round(((s.off || 0) + d) * 100) / 100; s.synced = true; s.timeWarn = false; showWarn(V); V.dirty = true; saveSoon(V);
      V.cur = -2; toast(`${W.line}${W.all}${s.off >= 0 ? '延後' : '提早'} ${Math.abs(s.off)} 秒`);
    });
    // V3.41.0：⋯ 更多（模式、其他顯示切換、A-B 循環、錄音、整首位移、編輯）；速度改單鈕輪流切換
    { const more = $('.sg-more'), mb = $('.sg-moreb'), r2 = $('.sg-row2'); if (r2 && more) more.querySelector('.sg-more2').appendChild(r2);

      if (mb) mb.onclick = () => { more.hidden = !more.hidden; mb.setAttribute('aria-expanded', String(!more.hidden)); mb.classList.toggle('on', !more.hidden); };
      const r1 = $('.sg-rate1'); if (r1) r1.onclick = () => { const bs = [...V.root.querySelectorAll('[data-rate]')], k = bs.findIndex(x => x.classList.contains('on')), nx = bs[(k + 1) % bs.length]; nx.click(); r1.textContent = nx.dataset.rate + '×'; }; }
    V.root.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => setMode(V, b.dataset.mode));
    $('.sg-play').onclick = () => {
      if (V.P2.bad && V.P2.bad()) {
        const nt = V.root.querySelector('.sg-media .sg-note'); if (nt) { nt.hidden = false; nt.classList.add('hit'); setTimeout(() => nt.classList.remove('hit'), 1600); try { nt.scrollIntoView({ block: 'center' }); } catch (e) { } }
        return toast('這部影片在這裡播不了，上面有替代做法');
      }
      if (V.P2.playing()) V.P2.pause(); else V.P2.play();
      setTimeout(() => syncPlay(V), 60);
    };
    V.root.querySelectorAll('[data-rate]').forEach(b => b.onclick = () => {
      V.rate = +b.dataset.rate; V.P2.rate(V.rate);
      V.root.querySelectorAll('[data-rate]').forEach(x => x.classList.toggle('on', x === b));
    });
    V.root.querySelectorAll('[data-ab]').forEach(b => b.onclick = () => setAB(V, b.dataset.ab));
    if ($('.sg-recb')) $('.sg-recb').onclick = () => toggleRec(V);
    $('.sg-markb').onclick = () => markNow(V);
    $('.sg-finish').onclick = () => finish(V);
    if ($('.sg-prac')) $('.sg-prac').onclick = async () => { if (V.dirty) { V.dirty = false; await putSong(s); } App.go('song-practice', { id: s.id }); };   // 聽力填空、跟著念、背單字、文法、學習成效都在那一頁
    if ($('.sg-back5')) $('.sg-back5').onclick = () => { V.P2.seek(V.P2.time() - 5); if (!V.P2.playing()) V.P2.play(); };
    $('.sg-lyr').addEventListener('click', e => onLyrClick(V, e));
    $(vd ? '.sg-vocab' : '.sg-gsum').addEventListener('click', e => onLyrClick(V, e));
    if (vd) ['wheel', 'touchmove'].forEach(t => $('.sg-vocab').addEventListener(t, () => { V.held = Date.now(); }, { passive: true }));   // 自己在捲清單時先不要跟著跳
    if ($('.sg-find')) $('.sg-find').onclick = async () => {
      const b = $('.sg-find'), st = $('.sg-fst');
      b.disabled = true; st.textContent = '搜尋歌詞中…';
      try {
        const dur = V.P2 && V.P2.dur ? Math.round(V.P2.dur() || 0) : 0;
        const L = await LinkImport.lyrics($('.sg-q').value, $('.sg-a').value, dur);
        if (!V.root.isConnected) return;
        if (!L || !L.lines.length) { st.textContent = '找不到相符的日文歌詞。可修改歌名／歌手再試，或按「📋 自己貼歌詞」。'; return; }
        let r = mergeLyrics(s, L.lines);
        if (!r) {
          const ok = await new Promise(res => App.modal(`<h2>用找到的歌詞取代？</h2><p class="muted">找到「${esc(L.title)}」${L.timed ? '（含時間軸）' : ''}，和目前歌詞不同。取代後原本的歌詞、中文與校時會被覆蓋。</p>`, [{ label: '保留原本', onClick: () => res(false) }, { label: '取代', cls: 'primary', onClick: () => res(true) }]));
          if (!ok) { st.textContent = '已保留原本歌詞。'; return; }
          s.lines = L.lines.map(l => ({ jp: l.jp, zh: l.zh || '', t: l.t })); r = 'all';
        }
        if (/^YouTube・/.test(s.title) || s.src.type !== 'yt') s.title = L.title.slice(0, 60);
        if (L.timed && r === 'all') { s.auto = true; s.lrc = { id: L.id, dur: L.dur }; s.synced = false; }
        if (dur) s.src.dur = dur;
        s.timeWarn = timeWarn(s);
        await putSong(s);
        App.toast(L.timed ? '✅ 已套用歌詞與逐句時間' : '✅ 已套用歌詞（這版沒有時間軸，可用「⏱ 調時間」手動標）', 'ok');
        cleanup(V); songView(el, s.id);
      } catch (e) { st.textContent = '搜尋失敗，請稍後再試。'; }
      finally { if (b.isConnected) b.disabled = false; }
    };
    syncPlay(V);
    drawVocab(V);
    showWarn(V);

    if (hasLyrics) setMode(V, 'sing');
    else if (!vd) $('.sg-help').textContent = '音源已匯入，還沒有歌詞：按下方「🔍 自動找歌詞」或「📋 自己貼歌詞」。';
    // 計時：高亮、循環、錄音自動停、離開頁面清理
    V.timer = setInterval(() => tick(V), 150);
    if (vd) { Videos.mount(V, { sync: syncPlay, lines: setLines }, params || {}); fitLines(V); }
  }
  const noZh = s => s.lines.some(l => !String(l.zh || '').trim() && /[ぁ-んァ-ヶ一-龥]/.test(l.jp));
  // 影片頁：貼上或打進字幕後原地更新，不重載影片
  async function setLines(V) {
    const s = V.s;
    await JPText.ready(true); if (V.dead || !V.root.isConnected) return;   // 沒貼字幕時還沒載詞庫
    V.cur = -2; V.A = V.B = null; V.auto = []; V.gram = null; V.mode = 'sing';
    V.tokens = s.lines.map(l => JPText.tokenize(l.jp));
    setMode(V, 'sing'); drawVocab(V); showWarn(V); fitLines(V); V.tck = false;
    if (V.P.gs) gramOn(V);
    if (V.P.z) autoZhAll(V);
    await Promise.all([JPText.lyricLex ? JPText.lyricLex() : 0, App.loadScript('js/lyric-zh.js').catch(() => { })]);
    const all = s.lines.map(l => l.jp).join('\n');
    if (JPText.needsEnrich(all)) await JPText.enrich(all).catch(() => { });
    if (V.dead || !V.root.isConnected) return;
    V.tokens = s.lines.map(l => JPText.tokenize(l.jp)); V.auto = []; drawLines(V); drawVocab(V);
  }
  // 影片頁沒有字幕時，逐句用的按鈕都收起來
  function fitLines(V) {
    const n = V.s.lines.length; if (!isV(V.s)) return;
    V.root.querySelectorAll('.sg-quick,.sg-modes,.sg-more .sg-tg,.sg-row2').forEach(x => { x.hidden = !n && !x.classList.contains('vd-q'); });
    V.root.querySelectorAll('.sg-tog').forEach(x => { x.hidden = !n; });   // 影片：貼了字幕才有讀音、中文、羅馬字可以切
    if (!n) V.$('.sg-more').hidden = true;
    const b = V.$('.sg-trb'), z = V.$('.vd-none'); if (b) b.hidden = !noZh(V.s); if (z) z.hidden = !!n;
  }

  function cleanup(V) {
    if (V.dead) return; V.dead = true;
    clearInterval(V.timer); if (V.ro) V.ro.disconnect();
    try { V.P2.destroy(); } catch (e) { }
    stopRec(V, true);
    V.recs.forEach(r => URL.revokeObjectURL(r.url)); V.recs = [];
    if (V.dirty) putSong(V.s);
  }

  function lineStart(V, i) { const l = V.s.lines[i]; return l && l.t != null ? l.t : null; }
  function lineEnd(V, i) {
    if (V.s.lines[i] && V.s.lines[i].e != null) return V.s.lines[i].e + 0.3;   // 字幕檔有寫結束時間
    for (let k = i + 1; k < V.s.lines.length; k++) if (V.s.lines[k].t != null) return V.s.lines[k].t;
    const d = V.P2.dur(); const st = lineStart(V, i);
    return d && d > (st || 0) ? d : (st != null ? st + 8 : null);
  }
  function curFromTime(V, t) {
    let c = -1;
    V.s.lines.forEach((l, i) => { if (l.t != null && l.t <= t + 0.05) c = i; });
    return c;
  }

  function tick(V) {
    if (!V.root.isConnected) { cleanup(V); return; }
    const P2 = V.P2;
    if (!P2.timed) return;
    if (!V.tck && P2.dur() > 0) checkTiming(V);
    const t = P2.time();
    const tm = V.$('.sg-time'); if (tm) tm.textContent = V.mode === 'mark' ? fmt(t) : fmt(t).replace(/\.\d$/, '');
    if (V.mode !== 'mark') setCur(V, curFromTime(V, t));
    if (V.W && (V.W.long || V.W.beats)) followWords(V);
    if (P2.playing() && V.lastT != null && t > V.lastT && t - V.lastT < 2) { V.heard = (V.heard || 0) + (t - V.lastT); if (V.heard >= 3) V.listened = true; }   // 真的有播出聲音（時間有前進）累積 3 秒才算聽過；音源壞掉不算
    V.lastT = t;
    if (V.onTick) V.onTick(t);
    // A-B 循環
    if (V.A != null && V.B != null && P2.playing()) {
      const a = lineStart(V, V.A), b = lineEnd(V, V.B);
      if (a != null && b != null && (t >= b - 0.05 || t < a - 0.5)) P2.seek(a);
    }
    if (V.rec && V.rec.end != null && t >= V.rec.end) stopRec(V);
    syncPlay(V);
  }

  // 拿到影片長度後檢查時間軸：自動匯入、還沒自己對時的歌，用影片長度重挑 LRC 版本；仍超過影片長度就提示去對時
  async function checkTiming(V) {
    V.tck = true;
    const s = V.s, d = Math.round(V.P2.dur());
    if (!s.lines.some(l => l.t != null) || s.demo) { showWarn(V); return; }
    const was = s.src.dur; s.src.dur = d;
    let bad = timeWarn(s);
    if (bad && !isV(s) && s.auto && !s.synced && !s.cover && navigator.onLine !== false) {
      const g = guessTitle(s);
      const L = await LinkImport.lyrics(g.track, g.artist, d).catch(() => null);
      if (V.dead) return;
      const lt = L && L.timed ? L.lines[L.lines.length - 1].t : null;
      if (L && L.timed && lt != null && lt <= d + 1 && (!s.lrc || L.id !== s.lrc.id) && LinkImport.sameSong(L.track, g.track)) {
        retime(s, L.lines); s.lrc = { id: L.id, dur: L.dur };
        V.tokens = s.lines.map(l => JPText.tokenize(l.jp));
        drawLines(V); drawVocab(V);
        toast('⏱ 已依影片長度換成相符的時間軸', 'ok');
        bad = timeWarn(s);
      }
    }
    if (bad !== !!s.timeWarn || was !== d) { s.timeWarn = bad; putSong(s); }
    showWarn(V);
  }
  function showWarn(V) {
    const w = V.$('.sg-twarn'), s = V.s; if (!w) return;
    const on = !!s.timeWarn && !s.synced;
    w.hidden = !on;
    if (on) w.textContent = isV(s) ? '⚠️ 字幕比影片還長，可能不是同一個版本。差一點點可以在「⋯」用 ⏪ ⏩ 調整。' : s.cover ? '🎤 這是翻唱版：時間軸來自原曲，可能對不上。建議按「⏱ 調時間」自己對一次。' : '⚠️ 時間軸可能不準（最後一句晚於影片結尾），建議按「⏱ 調時間」重新調時間。';
  }

  function syncPlay(V) {
    const b = V.$ && V.$('.sg-play'); if (!b) return;
    const on = V.P2.playing(), bad = !on && !!(V.P2.bad && V.P2.bad());
    b.textContent = on ? '⏸' : '▶'; b.classList.toggle('off', bad); b.setAttribute('aria-label', on ? '暫停' : bad ? '播放（這部影片在這裡播不了，按一下看替代做法）' : '播放');
  }

  function setCur(V, i) {
    if (i === V.cur) return;
    V.cur = i;
    const rows = V.root.querySelectorAll('.sg-line');
    rows.forEach((r, k) => { r.classList.toggle('on', k === i); r.classList.toggle('past', i >= 0 && k < i); });
    if (i >= 0 && rows[i] && V.P.follow !== false) {
      try { rows[i].scrollIntoView({ behavior: (window.Game && Game.reduced && Game.reduced() ? 'auto' : 'smooth'), block: 'center' }); } catch (e) { }
    }
    followWords(V);
  }

  const HELP = {
    sing: '點句首號碼跳到那一句，點詞看意思；循環、錄音、調時間、編輯在右上「⋯」。',
    mark: '先按 ▶ 播放，每一句「開始唱」的瞬間按下方大按鈕。按錯可以用每句旁的 −／＋ 微調 0.2 秒，或點句號從那句重來。'
  };
  function setMode(V, m, ok) {
    if (m === 'mark' && !V.P2.timed) m = 'sing';
    // 已經有完整時間軸（且沒被判定不準）：先確認，避免一按大按鈕就蓋掉
    if (m === 'mark' && !ok && V.mode !== 'mark' && V.s.lines.length && V.s.lines.every(l => l.t != null) && !V.s.timeWarn) {
      App.modal(`<h2>已經對好時了</h2><p class="muted">${V.s.synced ? '你已經自己對過時。' : '已有逐句時間。'}重新調時間會從第 1 句開始覆蓋原本的時間，要繼續嗎？</p>`, [{ label: '不用了' }, { label: '重新調時間', cls: 'primary', onClick: () => setMode(V, 'mark', true) }]);
      return;
    }
    V.mode = m;
    if (m === 'mark') toLines(V);
    V.root.querySelectorAll('[data-mode]').forEach(b => { b.classList.toggle('on', b.dataset.mode === m); b.setAttribute('aria-selected', b.dataset.mode === m); });
    V.$('.sg-help').textContent = m === 'sing' ? (V.P2.timed && !V.s.lines.some(l => l.t != null) ? '還沒調時間：「⋯ → ⏱ 調時間」標記每句開始，才會逐句高亮。' : '') : HELP[m];   // V3.44.1 跟唱說明收進 ⓘ，第一屏留給歌詞
    V.$('.sg-markb').hidden = m !== 'mark';
    V.$('.sg-lyr').classList.toggle('marking', m === 'mark');
    if (m === 'mark') { const k = V.s.lines.findIndex(l => l.t == null); V.mark = k < 0 ? 0 : k; }
    drawLines(V);
  }

  /* ---------- 歌詞 ---------- */
  function drawLines(V) {
    const box = V.$('.sg-lyr'); if (!box) return;
    const s = V.s;
    box.innerHTML = s.lines.map((l, i) => {
      const body = Reader.tokensHTML(V.tokens[i], i);
      const tm = V.mode === 'mark' ? `<span class="sg-adj"><button type="button" class="sg-mini" data-adj="${i}:-0.2" aria-label="提早 0.2 秒">−</button><span class="sg-t">${fmt(l.t)}</span><button type="button" class="sg-mini" data-adj="${i}:0.2" aria-label="延後 0.2 秒">＋</button></span>` : '';
      return `<div class="sg-line${i === V.cur ? ' on' : ''}${V.mode === 'mark' && i === V.mark ? ' next' : ''}${l.zh ? '' : ' nozh'}" data-i="${i}">
        <button type="button" class="sg-no" data-jump="${i}" aria-label="第 ${i + 1} 句">${i + 1}</button>
        <div class="sg-tx"><div class="sg-jp">${body}</div>${(!isV(V.s) || V.P.gs) && V.gram && window.GrammarUI ? GrammarUI.lineHTML(V.gram.lines[i]) : ''}${l.zh || autoZh(V, i) ? `<div class="rd-zh sg-zh" lang="zh-Hant">${esc(l.zh || autoZh(V, i))}</div>` : ''}${tm}</div>
      </div>`;
    }).join('');
    if (V.mode === 'mark') updMarkBtn(V);
  }

  function onLyrClick(V, e) {
    const gm = e.target.closest('[data-gid]');
    if (gm) { if (V.P2.playing()) V.P2.pause(); GrammarUI.card(gm.dataset.gid, !!gm.dataset.gref); return; }
    const j = e.target.closest('[data-jump]');
    if (j) { jumpTo(V, +j.dataset.jump); return; }
    const ad = e.target.closest('[data-adj]');
    if (ad) {
      const [i, d] = ad.dataset.adj.split(':'); const l = V.s.lines[+i];
      if (l.t == null) { toast('這句還沒標記'); return; }
      l.t = Math.max(0, Math.round((l.t + +d) * 10) / 10); V.s.synced = true; V.s.timeWarn = false; showWarn(V); V.dirty = true; saveSoon(V);
      ad.parentNode.querySelector('.sg-t').textContent = fmt(l.t);
      if (V.P2.timed) { V.P2.seek(l.t); if (!V.P2.playing()) V.P2.play(); }
      return;
    }
    const w = e.target.closest('.rd-w'); if (!w) return;
    const [li, k] = w.dataset.k.split(':').map(Number);
    const t = (V.tokens[li] || [])[k]; if (!t) return;
    V.root.querySelectorAll('.rd-w.sel').forEach(x => x.classList.remove('sel'));
    w.classList.add('sel');
    V.looked = true;
    const line = V.s.lines[li];
    // 查詞時先暫停音樂（歌詞也就不會在背後一直捲），關掉再接著播
    let wasOn = V.P2.playing();
    if (wasOn) V.P2.pause();
    Reader.wordCard(t, { title: V.s.title, sentence: line.jp, zh: line.zh, source: WD(V.s).src, onClose: () => { w.classList.remove('sel'); markTracked(V); if (wasOn && !V.dead) { wasOn = false; V.P2.play(); setTimeout(() => syncPlay(V), 60); } } });
  }
  // 語法標註（第四層）：整首一次算（副歌同一行只算一次），結果不寫入歌曲資料
  function gramOn(V) {
    if (!window.GrammarUI) return;
    GrammarUI.ready().then(sys => {
      if (!V.root || !V.root.isConnected) return;
      V.gram = sys.annotateSong(V.s.lines.map(l => l.jp));
      const box = V.$('.sg-gsum'); if (box) box.innerHTML = GrammarUI.summaryHTML(V.gram.summary) || '<p class="muted rd-tip">這首沒有比對到已收錄的文法句型。</p>';
      V.flg = null; drawLines(V);
    }).catch(() => toast('文法資料載入失敗，請確認網路或已下載內容'));
  }
  // 整首自動翻譯：Google（失敗改 MyMemory），已有中文（手填或翻過）的句子不送、不覆蓋；離線或失敗時保留站內拼句中文
  function autoZhAll(V) {
    const s = V.s;
    if (isV(s) && s.lines.length > 150) return;   // 長影片一次送太多句：改成按「整支翻譯」才翻
    if (V.trDone || s.demo || !window.GrammarUI || !GrammarUI.autoTr || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
    if (!s.lines.some(l => !String(l.zh || '').trim() && /[ぁ-んァ-ヶ一-龥]/.test(l.jp))) return;
    V.trDone = true;
    GrammarUI.autoTr(s).then(async lines => {
      if (!lines || V.dead) return;
      s.lines = lines; await putSong(s);
      if (V.root && V.root.isConnected) { drawLines(V); if (isV(s)) drawVocab(V); const b = V.$('.sg-trb'); if (b && !noZh(s)) { if (isV(s)) b.hidden = true; else b.remove(); } }
    }).catch(e => console.warn('autoTr', e));
  }
  // 整句中文（自動）：LyricZh 依例句配對＋上下文拼句；每句只算一次（重新斷詞時清空 V.auto）
  function autoRes(V, i) {
    if (!window.LyricZh || !V.tokens[i]) return null;
    V.auto = V.auto || [];
    if (!V.auto[i]) { try { V.auto[i] = LyricZh.line(V.s.lines[i].jp, V.tokens[i]); } catch (e) { V.auto[i] = { zh: '', src: '' }; } }
    return V.auto[i];
  }
  const autoZh = (V, i) => (autoRes(V, i) || {}).zh || '';
  // 本曲單字（與閱讀共用 Reader.vocabList）
  function drawVocab(V) {
    if (isV(V.s)) return drawFilmWords(V);
    const box = V.$('.sg-vocab'); if (!box || !V.s.lines.length || !Reader.vocabList) return;
    const voc = Reader.vocabList(V.tokens, V.s.lines.map(l => l.jp), V.s.title, WD(V.s).src, 50);
    V.vItems = voc.items;
    box.innerHTML = `<details class="rd-box sg-vdet"><summary>📚 ${WD(V.s).vocab} ${voc.list.length} 個</summary>${Reader.vocabHTML(voc, WD(V.s).vocab)}</details>`;
    box.querySelectorAll('[data-sp]').forEach(b => b.onclick = () => App.speak(b.dataset.sp, .85));
    const sb = box.querySelector('[data-study]'); if (sb) sb.onclick = () => Reader.study(V.vItems, { route: WD(V.s).route, params: { id: V.s.id }, label: isV(V.s) ? '回影片' : '回歌曲' });
    const all = box.querySelector('[data-all="v"]');
    if (all) all.onclick = () => {
      let n = 0; V.vItems.forEach(it => { if (!Tracker.has(it.id) && Tracker.add(it, true)) n++; });
      Reader.syncTrackBtns(V.root); markTracked(V);
      toast(n ? `📌 已加入 ${n} 筆到複習` : '都已經在複習裡了', n ? 'ok' : '');
    };
  }
  /* ---------- 影片的單字文法：一句一組，跟著播放捲 ---------- */
  const TABOF = V => V.root.classList.contains('vt-word') ? 'word' : 'sub';
  // 切過來就停在正在唱的那一句
  function tabShown(V) {
    if (TABOF(V) === 'word') { if (!V.W) drawVocab(V); followWords(V); return; }
    const r = V.P2 && V.cur >= 0 && V.P.follow !== false && V.root.querySelectorAll('.sg-line')[V.cur]; if (r) try { r.scrollIntoView({ block: 'center' }); } catch (e) { }
  }
  const toLines = V => { if (TABOF(V) === 'word') { const b = V.root.querySelector('[data-vp="sub"]'); if (b) b.click(); } };   // 錄音、調時間要看歌詞
  // 影片頁：貼了整份字幕才用這份清單；內建影片只打了幾句時，還是看整支影片的單字
  const byLine = V => V.s.lines.length >= (V.s.mix ? 10 : 1);
  const LVS = ['N5', 'N4', 'N3', 'N2', 'N1'];
  function drawFilmWords(V) {
    const box = V.$('.sg-vocab'); if (!box || !Reader.vocabList) return;
    const s = V.s, on = byLine(V), src = WD(s).src;
    V.W = on ? null : V.WB || null;   // 內建影片的清單由 js/videos.js 畫，放在 V.WB
    V.root.classList.toggle('sf-on', on);
    { const b = V.$('[data-vp="word"]'); if (b) b.textContent = on || s.mix ? '單字文法' : '單字'; }
    if (!on) { box.innerHTML = ''; return; }
    if (TABOF(V) !== 'word') return;   // 打開分頁才算
    const texts = s.lines.map(l => l.jp), sys = window.GrammarUI && GrammarUI.now();
    if (window.GrammarUI && !V.gram && !V.gbusy) {   // 文法資料較大：單字先出來，文法隨後補上
      V.gbusy = true;
      GrammarUI.ready().then(g => { V.gbusy = false; if (V.dead || !V.root.isConnected) return; V.gram = g.annotateSong(V.s.lines.map(l => l.jp)); if (TABOF(V) === 'word') drawVocab(V); }).catch(() => { V.gbusy = false; });
    }
    const words = Reader.vocabList(V.tokens, texts, s.title, src, 999, true).items;   // 整首去重、自己的級數排前面：背單字用這份
    const byId = new Map(words.map(it => [it.id, it])), gram = new Map(), phr = new Map();
    const lines = texts.map((jp, i) => {
      const L = Reader.vocabList([V.tokens[i]], [jp], s.title, src, 99, true), R = [];
      L.list.map((v, k) => ({ it: byId.get(L.items[k].id) || L.items[k], p: jp.indexOf(v.s) })).sort((x, y) => x.p - y.p).forEach(x => R.push({ k: 'w', it: x.it }));
      JPText.findPhrases(jp, V.tokens[i], 3).forEach(p => { const it = App.wordItem({ jp: p.jp, kana: p.kana, romaji: p.romaji, zh: p.zh, hint: `出自《${s.title}》：${jp}`, ex: jp, exw: p.key || p.jp, from: s.title }, '🧩 片語', 'phrase'); if (!phr.has(it.id)) phr.set(it.id, it); R.push({ k: 'p', it: phr.get(it.id) }); });
      const seen = new Set();
      if (sys && V.gram && V.gram.lines[i]) V.gram.lines[i].hits.forEach(h => { const id = h.ids[0]; if (seen.has(id)) return; seen.add(id); if (!gram.has(id)) gram.set(id, Object.assign(sys.trackerItem(id), { lv: h.gram[0].lv })); R.push({ k: 'g', it: gram.get(id), id, ref: h.conf === 'ref' }); });
      return R;
    });
    const me = Math.max(0, LVS.indexOf(String((App.profile() || {}).lv || '').toUpperCase())), mine = LVS.slice(me, me + 2);   // 和辭典一樣：自己的程度＋往上一級
    const all = words.concat([...phr.values()], [...gram.values()]), pick = { all: () => true, mine: r => mine.includes(r.it.lv), gram: r => r.k === 'g' };
    const F = [['all', '全部', all], ['mine', mine.join('・'), all.filter(it => mine.includes(it.lv))], ['gram', '文法', [...gram.values()]]].filter(x => x[0] === 'all' || x[2].length);
    let k = 'all'; try { k = localStorage.getItem('jpq.song.f') || 'all'; } catch (e) { } if (!F.some(x => x[0] === k)) k = 'all';
    const now = F.find(x => x[0] === k)[2], study = words.filter(it => now.includes(it));
    const row = wordRow;
    box.innerHTML = `<div class="rd-sech vd-sech"><select class="kb-s m-sel" data-sf aria-label="顯示哪些單字和文法">${F.map(x => `<option value="${x[0]}"${x[0] === k ? ' selected' : ''}>${x[1]} ${x[2].length} 個</option>`).join('')}</select><span class="sf-act">${study.length ? `<button type="button" class="btn sm" data-study>背 ${Math.min(6, study.length)} 個字</button>` : ''}<button type="button" class="btn sm" data-all>全部加入</button></span></div>`
      + lines.map((R, i) => { R = R.filter(pick[k]); if (!R.length && k !== 'all') return ''; const l = s.lines[i], zh = l.zh || autoZh(V, i);
        return `<section class="sf-g" data-l="${i}"><div class="sf-h"><button type="button" class="vd-at" data-jump="${i}" aria-label="從第 ${i + 1} 句播放">${l.t == null ? i + 1 : fmt(l.t).replace(/\.\d$/, '')}</button><div class="sf-l" lang="ja">${Reader.tokensHTML(V.tokens[i], i)}</div></div>${zh ? `<div class="rd-zh sg-zh" lang="zh-Hant">${esc(zh)}</div>` : ''}${R.map(row).join('')}</section>`; }).join('');
    const els = [...box.querySelectorAll('.sf-g')]; V.W = { els, at: els.map(x => +x.dataset.l), on: -2, long: els.length > 200 }; box.classList.toggle('long', V.W.long);
    box.querySelector('[data-sf]').onchange = e => { try { localStorage.setItem('jpq.song.f', e.target.value); } catch (x) { } drawVocab(V); followWords(V); };
    box.querySelectorAll('[data-sp]').forEach(b => b.onclick = () => App.speak(b.dataset.sp, .85));
    { const b = box.querySelector('[data-study]'); if (b) b.onclick = () => Reader.study(study, { route: WD(s).route, params: { id: s.id }, label: '回影片' }); }
    box.querySelector('[data-all]').onclick = () => addAll(V, now);
    followWords(V);
  }
  // 單字文法的一列：左邊直線＝級數、讀音在漢字上、中文、🔊、＋（內建影片也用這一列）
  const wordRow = r => `<div class="sf-w">${Learn.bar(r.it.lv, r.it.id)}<span class="vd-wt"><span class="vd-wl">${r.k === 'g' ? `<button type="button" class="sf-gb" data-gid="${esc(r.id)}"${r.ref ? ' data-gref="1"' : ''} lang="ja">${esc(r.it.jp)}</button>` : `<b lang="ja">${JPText.ruby(r.it.jp, r.it.kana)}</b>`}${r.k === 'w' ? '' : `<span class="vd-k">${r.k === 'g' ? '文法' + (r.ref ? '・參考' : '') : '片語'}</span>`}</span><span>${esc(r.it.zh)}</span></span>${r.k === 'g' ? '' : `<button type="button" class="rd-say" data-sp="${esc(r.it.jp)}" aria-label="聽 ${esc(r.it.jp)}">${App.ico('speaker')}</button>`}${App.trackBtn(r.it, true)}</div>`;
  function addAll(V, list) {
    const add = list.filter(it => !Tracker.has(it.id)); if (!add.length) return toast('都已經在複習裡了');
    const go = () => { let n = 0; add.forEach(it => { if (Tracker.add(it, true)) n++; }); markTracked(V); toast(`📌 已加入 ${n} 個到複習`, 'ok'); };
    if (add.length > 30) App.modal(`<h2>把 ${add.length} 個都加入複習？</h2><p class="muted">一次加很多，之後每天要複習的也會變多。</p>`, [{ label: '取消' }, { label: '加入', cls: 'primary', onClick: go }]); else go();
  }
  // 這一句沒有列出的單字時，停在前一組
  function nearIndex(at, i) { let g = -1; at.forEach((x, k) => { if (x <= i) g = k; }); return g; }
  function followWords(V) {
    const W = V.W; if (!W || TABOF(V) !== 'word') return;
    const cur = W.beats ? nearIndex(W.beats, V.P2.time() + 0.3) : V.cur;   // 內建影片沒有台詞，用「第幾組」代替「第幾句」
    const g = cur < 0 ? -1 : nearIndex(W.at, cur);
    if (W.cur !== cur) { W.cur = cur; W.els.forEach((x, k) => x.classList.toggle('on', k === g && W.at[g] === cur)); }
    if (g < 0 || V.P.follow === false || Date.now() - (V.held || 0) < 8000 || (W.beats && W.on < 0 && !V.P2.playing())) return;   // 還沒播就不要捲
    const el = W.els[g];
    if (W.on !== g) { W.on = g; W.t = Date.now(); }
    // 很長的清單還沒畫到的組別高度是估的，捲過去位置會跑掉：換句後 1.5 秒內每次計時都再對準
    else if (!W.long || Date.now() - W.t > 1500 || Math.abs(el.getBoundingClientRect().top - parseFloat(getComputedStyle(el).scrollMarginTop)) < 40) return;
    try { el.scrollIntoView({ behavior: W.long || (window.Game && Game.reduced && Game.reduced()) ? 'auto' : 'smooth', block: 'start' }); } catch (e) { }
  }
  function markTracked(V) {
    if (!V.root.isConnected) return;
    V.root.querySelectorAll('.rd-w[data-k]').forEach(w => { const [li, k] = w.dataset.k.split(':').map(Number); const t = (V.tokens[li] || [])[k]; if (t) w.classList.toggle('tk', Tracker.has(t.catalogId || 'word:' + t.base)); });
    Reader.syncTrackBtns(V.root);
  }

  function jumpTo(V, i) {
    const P2 = V.P2;
    if (V.mode === 'mark') { V.mark = i; const t = lineStart(V, i - 1); if (P2.timed && t != null) P2.seek(t); drawLines(V); return; }
    if (P2.kind === 'tts') { P2.seekLine(i); if (!P2.playing()) P2.playLine(i); return; }
    const t = lineStart(V, i);
    if (t == null) { toast('這句還沒調時間，先到「⏱ 調時間」標記'); return; }
    P2.seek(t); P2.play(); setCur(V, i);
  }

  /* ---------- 對時 ---------- */
  let saveT = null;
  function saveSoon(V) { clearTimeout(saveT); saveT = setTimeout(() => { if (V.dirty) { V.dirty = false; putSong(V.s); } }, 800); }
  function updMarkBtn(V) {
    const b = V.$('.sg-markb');
    b.textContent = V.mark < V.s.lines.length ? `👆 第 ${V.mark + 1} 句開始了` : '✔ 全部標好了（點句號可重標）';
    b.disabled = V.mark >= V.s.lines.length;
  }
  function markNow(V) {
    const P2 = V.P2;
    if (P2.linked && !P2.linked()) { toast('YouTube 播放器還沒連上，暫時無法調時間'); return; }
    if (!P2.playing()) { P2.play(); toast('先播放，聽到這句開始再按'); return; }
    if (V.mark >= V.s.lines.length) return;
    const t = Math.max(0, Math.round((P2.time() - 0.1) * 10) / 10);
    V.s.lines[V.mark].t = t; V.s.synced = true; V.s.timeWarn = false; showWarn(V);
    // 後面的時間如果比這句早，代表要重標 → 清掉
    for (let k = V.mark + 1; k < V.s.lines.length; k++) if (V.s.lines[k].t != null && V.s.lines[k].t <= t) V.s.lines[k].t = null;
    V.dirty = true; saveSoon(V);
    V.mark++;
    if (V.mark >= V.s.lines.length) toast(`✅ 調時間完成！切到「🎤 ${WD(V.s).act}」看逐句高亮`, 'ok');
    drawLines(V); setCur(V, V.mark - 1);
  }

  /* ---------- A-B 循環 ---------- */
  function setAB(V, k) {
    const c = V.cur >= 0 ? V.cur : 0;
    if (k === 'x') { V.A = V.B = null; }
    else if (k === 'one') { V.A = V.B = c; }
    else if (k === 'rep') { if (V.A != null) V.A = V.B = null; else V.A = V.B = c; }   // V3.48.0 一顆鈕：重複這句／再按取消
    else if (k === 'A') { V.A = c; if (V.B == null || V.B < c) V.B = c; }
    else if (k === 'B') { V.B = c; if (V.A == null || V.A > c) V.A = c; }
    if (V.A != null && V.P2.timed && lineStart(V, V.A) == null) { toast('這句還沒調時間，先到「⏱ 調時間」標記'); V.A = V.B = null; }
    const lab = V.$('.sg-ab');
    lab.textContent = V.A == null ? '' : (V.A === V.B ? `循環第 ${V.A + 1} 句` : `循環 ${V.A + 1}–${V.B + 1} 句`);
    V.root.querySelectorAll('.sg-line').forEach((r, i) => r.classList.toggle('loop', V.A != null && i >= V.A && i <= V.B));
    V.root.querySelectorAll('[data-ab]').forEach(b => { b.classList.toggle('on', V.A != null && b.dataset.ab !== 'x' && (b.dataset.ab === 'one' ? V.A === V.B : true)); if (b.dataset.ab === 'rep') b.setAttribute('aria-pressed', String(V.A != null)); });
    if (V.A != null && V.P2.timed) { V.P2.seek(lineStart(V, V.A)); V.P2.play(); }
    else if (V.A != null && V.P2.kind === 'tts') { V.P2.seekLine(V.A); V.P2.play(); }
  }

  /* ---------- 錄音跟唱 ---------- */
  async function toggleRec(V) {
    if (V.rec) { stopRec(V); return; }
    const i = V.cur >= 0 ? V.cur : 0;
    toLines(V);
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (e) { toast('無法使用麥克風（請允許麥克風權限）'); return; }
    if (V.dead) { stream.getTracks().forEach(t => t.stop()); return; }
    let mr;
    try { mr = new MediaRecorder(stream); } catch (e) { stream.getTracks().forEach(t => t.stop()); toast('這個瀏覽器不支援錄音'); return; }
    const chunks = [];
    mr.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    const R = { mr, stream, line: i, end: null, chunks };
    mr.onstop = () => {
      stream.getTracks().forEach(t => t.stop());
      if (R.discard || !chunks.length) return;
      const url = URL.createObjectURL(new Blob(chunks, { type: mr.mimeType || 'audio/webm' }));
      V.recs.unshift({ line: i, url });
      while (V.recs.length > 10) URL.revokeObjectURL(V.recs.pop().url);
      drawRecs(V);
      toast('🎤 錄好了，可以比較原句和你的聲音', 'ok');
    };
    V.rec = R;
    mr.start();
    const b = V.$('.sg-recb'); if (b) { b.classList.add('rec'); b.textContent = '⏹'; b.setAttribute('aria-label', '停止錄音'); }
    if (V.P2.timed && lineStart(V, i) != null) { V.P2.seek(lineStart(V, i)); V.P2.play(); R.end = lineEnd(V, i) + 0.6; }
    else { toast(`🎤 錄音中：第 ${i + 1} 句，念完按 ⏹`); setTimeout(() => { if (V.rec === R) stopRec(V); }, 20000); }
  }
  function stopRec(V, discard) {
    const R = V.rec; if (!R) return;
    V.rec = null; R.discard = !!discard;
    try { if (R.mr.state !== 'inactive') R.mr.stop(); else R.stream.getTracks().forEach(t => t.stop()); } catch (e) { R.stream.getTracks().forEach(t => t.stop()); }
    if (!discard && V.P2.timed && R.end != null) V.P2.pause();
    const b = V.$ && V.$('.sg-recb'); if (b && !discard) { b.classList.remove('rec'); b.textContent = '🎤'; b.setAttribute('aria-label', '錄下自己念這句'); }
  }
  function drawRecs(V) {
    const box = V.$('.sg-recs'); if (!box) return;
    if (!V.recs.length) { box.innerHTML = ''; return; }
    box.innerHTML = `<section class="rd-sec"><div class="rd-sech"><h3>🎤 我的錄音 <small class="muted">${V.recs.length}</small></h3></div>
      ${V.recs.map((r, k) => `<div class="sg-rec"><div class="sg-rech"><b>第 ${r.line + 1} 句</b><span class="muted" lang="ja">${esc(V.s.lines[r.line].jp.slice(0, 24))}</span></div>
        <div class="rd-row"><button type="button" class="btn sm" data-orig="${r.line}">▶ 原句</button><audio controls src="${r.url}" class="sg-myaudio"></audio><button type="button" class="btn sm ghost" data-rdel="${k}" aria-label="刪除錄音">✕</button></div></div>`).join('')}
      <p class="muted rd-tip">錄音只在這個頁面，離開就會消失。</p></section>`;
    box.querySelectorAll('[data-orig]').forEach(b => b.onclick = () => {
      const i = +b.dataset.orig;
      if (V.P2.kind === 'tts') { V.P2.playLine(i); return; }
      const t = lineStart(V, i);
      if (t == null) { App.speak(V.s.lines[i].jp, .85); return; }
      V.P2.seek(t); V.P2.play(); V.recEndPlay = lineEnd(V, i);
      const stopAt = V.recEndPlay; const w = setInterval(() => { if (V.dead || !V.P2.playing()) { clearInterval(w); return; } if (V.P2.time() >= stopAt) { V.P2.pause(); clearInterval(w); } }, 100);
    });
    box.querySelectorAll('[data-rdel]').forEach(b => b.onclick = () => { const r = V.recs.splice(+b.dataset.rdel, 1)[0]; if (r) URL.revokeObjectURL(r.url); drawRecs(V); });
  }

  /* ---------- 練完 ---------- */
  function finish(V) {
    if (isV(V.s)) return finishV(V);
    if (!V.listened && !V.recs.length && !(V.P2.kind === 'tts' && V.looked)) {
      toast(V.P2.kind === 'tts' ? '點歌詞查一個詞，或錄音跟唱一句。' : '先播放至少 3 秒，或錄音跟唱一句。'); return;
    }
    // 星數：聽過＋錄音跟唱＋點詞查意思（填空已在 V3.6.0 拿掉）
    const stars = Math.max(1, (V.listened ? 1 : 0) + (V.recs.length ? 1 : 0) + (V.looked ? 1 : 0));   // 三星要三樣都做到（原曲真的有播）
    const r = App.reward('song:' + V.s.id, stars, '歌曲跟唱');
    const tips = [], day = App.state.today, d = day?.tracks?.[App.profile().lv + ':fun'] || day;
    // 今日課的「用出來」來這裡唱：結果彈窗給「回今日課」
    const fromToday = !!(d && day.date === App.today() && d.applyAt && d.apGoal === 'fun' && (!d.apId || d.apId === 'song:' + V.s.id));
    if (!V.listened) tips.push(V.P2.kind === 'tts' ? '加入音源後播放至少 3 秒' : '原曲播放至少 3 秒（無法播放時可換音源）');
    if (!V.recs.length) tips.push('用 🎤 錄一句跟唱');
    if (!V.looked) tips.push('點一個詞看意思');
    App.showResult({
      title: '練完了！', stars, gained: r && r.gained,
      note: tips.length ? `<span class="muted">想拿更多星：${tips.join('、')}。</span>` : '<span class="muted">聽、唱、查詞都完成了，很棒！</span>',
      back: { label: '歌曲清單', route: 'songs' }, ok: '繼續練',
      next: fromToday ? { label: '回今日練習 ▶', route: 'today', params: { goal: 'fun' } } : null
    });
  }

  // 看完影片：有播、查過或背過單字、開口或打過一句，各一顆星
  function finishV(V) {
    if (!V.listened && !V.recs.length && !V.typed) { toast('先播放至少 3 秒'); return; }
    const say = V.recs.length || V.typed, stars = Math.max(1, (V.listened ? 1 : 0) + (V.looked ? 1 : 0) + (say ? 1 : 0)), W = WD(V.s);
    const r = App.reward(W.key + V.s.id, stars, W.why), tips = [];
    if (!V.looked) tips.push('點一個單字聽原聲或查意思');
    if (!say) tips.push(V.s.lines.length ? '用「⋯ → 🎤 錄音」跟著念一句' : '在「字幕」打下一句聽到的話');
    if (V.P2.playing()) V.P2.pause();
    App.showResult({ title: '看完了！', stars, gained: r && r.gained, note: `<span class="muted">${tips.length ? `想拿更多星：${tips.join('、')}。` : '聽、查、說都做到了，很棒！'}</span>`, back: W.back, ok: '繼續看' });
  }

  window.Songs = { player: playerOf, nearIndex, tabShown, wordRow, addAll, follow: followWords, view: songView, put: putSong, del: delSong, DEMO, HOT, importHot: importHotX, hotRow, get: getSong, ytId: LinkImport.youtubeID, list: songIndex, last };
})();
