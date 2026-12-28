// 閱讀模組（D 組）：路由 read（閱讀首頁）、read-article（閱讀器）
// 依賴：App、Tracker、JPText（js/jp-text.js）、READING（data/reading/daily.js）
// 使用者貼的文章存 App.idb：'docs:index'＝[{id,title,at,len,url}]（最近 50 篇）、'doc:<id>'＝{id,title,text,url,src,at}；不進 App.state、不上雲
// App.state.read ＝ { done:{文章id:星數}, pref:{y,r,z}, lastDay:'YYYY-MM-DD'（最後讀完每日短文的日期，首頁今日 3 件事用） }
(function () {
  'use strict';
  const esc = App.esc;
  if (!document.querySelector('link[href$="css/reader.css"]')) {
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'css/reader.css'; document.head.appendChild(l);
  }
  // 開放授權來源的標示（CC BY／BY-SA 要求標出處與授權）：維基系列網址 → 「維基百科・CC BY-SA 4.0」
  const licOf = url => { try { const w = LinkImport.wikiOf(new URL(url)); return w ? `<span class="muted rd-lic">${esc(LinkImport.WIKI_NAME[w.project] + '・' + LinkImport.WIKI_LIC[w.project])}</span>` : ''; } catch (e) { return ''; } };
  const MAXLEN = 50000;
  const ST = () => { const S = App.state; if (!S.read || typeof S.read !== 'object') S.read = {}; if (!S.read.done) S.read.done = {}; return S.read; };
  const prof = () => { try { if (typeof App.profile === 'function') return App.profile() || {}; } catch (e) { } return {}; };
  const lvNow = () => (window.READING ? READING.lvNow() : 'zero');
  // 顯示設定：讀音 y、羅馬字 r、中文 z；沒手動設過就依程度／提示多寡
  function pref() {
    const st = ST();
    if (st.pref) return st.pref;
    const p = prof(), lv = p.lv || 'zero', as = p.assist || 'full';
    return { y: as !== 'none' && !/^n[12]$/.test(lv), r: lv === 'zero' && as === 'full', z: as === 'full' || lv === 'zero' };
  }
  function setPref(k, v) { const st = ST(); st.pref = Object.assign({}, pref(), { [k]: v }); App.save(); }
  const k3 = lv => String(lv).toLowerCase() === 'zero' ? '入門' : String(lv).toUpperCase();
  const lvBadge = lv => {
    if (!lv) return '';
    const k = String(lv).toLowerCase();
    return `<span class="lv-b ${k === 'zero' ? '' : k}">${esc(k === 'zero' ? '入門' : String(lv).toUpperCase())}</span>`;
  };
  const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36) + s.length.toString(36); };
  const toast = (m, t) => App.toast(m, t);

  /* ---------------- 我的文章（IndexedDB） ---------------- */
  async function docIndex() { const a = await App.idb.get('docs:index'); return Array.isArray(a) ? a : []; }
  // 原文讀音：匯入時把 <ruby> 存成「｜漢字《かんじ》」，顯示前拆成 純文字＋讀音區段
  const FURI = /｜([^｜《》\n]+)《([^《》\n]+)》/g;
  const plain = s => String(s || '').replace(FURI, '$1');
  function parseFuri(s) {
    s = String(s || ''); let jp = '', last = 0; const furi = [];
    s.replace(FURI, (m, b, r, off) => { jp += s.slice(last, off); furi.push([jp.length, jp.length + b.length, JPText.toHira(r)]); jp += b; last = off + m.length; return m; });
    return { jp: jp + s.slice(last), furi };
  }
  // 斷詞結果套用原文讀音：讀音區段完整落在詞內才採用（優先於字典推測）
  function applyFuri(tokens, furi) {
    if (!furi || !furi.length) return tokens;
    tokens.forEach(t => {
      if (t.sym || !JPText.hasKanji(t.s)) return;
      const a = t.i, b = t.i + t.s.length, rs = furi.filter(f => f[0] < b && f[1] > a);
      if (!rs.length || rs.some(f => f[0] < a || f[1] > b)) return;
      let out = '', p = a;
      rs.forEach(f => { out += t.s.slice(p - a, f[0] - a) + f[2]; p = f[1]; });
      out += t.s.slice(p - a);
      if (JPText.hasKanji(out)) return;
      out = JPText.toHira(out);
      if (out === t.kana) { t.src = true; return; }
      if (t.known && t.bkana && t.kana && t.bkana === t.kana) t.bkana = out;
      if (!t.known) t.bkana = out;
      t.kana = out; t.src = true; t.romaji = JPText.romaji(out);
    });
    return tokens;
  }
  function tokenizeFuri(p, split) { return applyFuri(split(p.jp), p.furi); }

  async function saveDoc(d) {
    const id = hash(d.text);
    const doc = { id, title: (d.title || '').trim().slice(0, 240) || plain(d.text).trim().split('\n')[0].slice(0, 24), text: d.text, url: d.url || '', src: d.src || 'paste', at: Date.now() };
    await App.idb.set('doc:' + id, doc);
    let idx = (await docIndex()).filter(x => x.id !== id);
    idx.unshift({ id, title: plain(doc.title).slice(0, 80), at: doc.at, len: plain(doc.text).length, url: doc.url });
    const drop = idx.slice(50); idx = idx.slice(0, 50);
    drop.forEach(x => App.idb.del('doc:' + x.id));
    await App.idb.set('docs:index', idx);
    return id;
  }
  async function delDoc(id) {
    await App.idb.del('doc:' + id);
    if (App.state.readLast?.doc === id) { delete App.state.readLast; App.save(); }
    await App.idb.set('docs:index', (await docIndex()).filter(x => x.id !== id));
  }

  /* ---------------- 分享／書籤小工具帶進來的文章 ---------------- */
  function readShare() {
    let q;
    try { q = new URLSearchParams(location.search); } catch (e) { return null; }
    if (!q.has('share') && !q.has('text') && !q.has('url')) return null;
    let text = q.get('text') || '', url = q.get('url') || '', title = q.get('title') || '';
    const m = text.match(/https?:\/\/\S+$/);
    if (!url && m) { url = m[0]; text = text.slice(0, m.index).trim(); }
    try { history.replaceState(history.state, '', location.pathname + location.hash); } catch (e) { }
    return { title, text: text.slice(0, MAXLEN), url: LinkImport.publicURL(url)?.href || '' };
  }

  /* ---------------- 閱讀首頁 ---------------- */
  App.register('read', {
    title: '文章・新聞', icon: '📄', nav: false, navParent: 'path',
    render(el, params) {
      params = params || {};
      const sh = readShare();
      if (sh) {
        App.go('read', sh.url && !sh.text ? { mode: 'url', url: sh.url } : { mode: 'paste', share: sh });
        return;
      }
      if (params.mode === 'paste') return pasteView(el, params.share || {});
      if (params.mode === 'url') return urlView(el, params);
      homeView(el, params);
    }
  });

  function homeView(el, params) {
    const lv = lvNow(), st = ST();
    const t = READING.pick(lv, App.today());
    const tab = params.lv || lv;
    const list = READING.daily.filter(a => a.lv === tab);
    const doneMark = id => st.done[id] ? `<span class="rd-done" title="已讀">✔</span>` : '';
    const nc = LinkImport.NEWS_CATS.some(c => c.id === (params.news || newsCat)) ? params.news || newsCat : 'wp';
    const sec = params.sec === 'news' || params.sec === 'art' ? params.sec : readSec || 'art'; readSec = sec;
    const solo=params.mode==='daily';
    el.innerHTML = `<div class="rd-home">
      ${solo?'':window.NAV && NAV.media ? NAV.media('read', `<select class="kb-s m-sel" data-rdsec aria-label="類別">${[['art', '短文'], ['news', '新聞']].map(([k, n]) => `<option value="${k}"${k === sec ? ' selected' : ''}>${n}</option>`).join('')}</select>`, '<button type="button" class="m-add" data-act="paste"><span aria-hidden="true">＋</span>加入文章</button>') : Reader.sectTabs(sec)}
      <section class="rd-news"${sec === 'news' ? '' : ' hidden'}>
        <div class="dn-toolbar">
          <h2 id="rdNewsH">每日新聞</h2>
          <button type="button" class="btn sm" id="rdNewsRe" aria-label="重新整理新聞">更新</button>
        </div>
        <div class="tabs rd-tabs rd-ncat" role="tablist"${solo?' hidden':''}>${LinkImport.NEWS_CATS.filter(c => !c.hide).map(c => `<button type="button" data-ncat="${c.id}" class="${c.id === nc ? 'on' : ''}" role="tab" aria-selected="${c.id === nc}">${c.id==='wp'?'新聞導讀':'舊報導'}</button>`).join('')}</div>
        <p class="muted rd-tip rd-nnote" hidden></p>
        <div id="rdDigest"></div>
        <details class="rd-box rd-det" data-news-list><summary>更多新聞</summary>
          <div class="rd-list" id="rdNews"></div>
        </details>
        <details class="rd-box rd-det rd-support"><summary>新聞來源與授權</summary>
          <ul class="rd-sup">
            <li>✅ <b>維基百科「最近の出来事」</b>：每天更新的新聞摘要，點一則讀相關條目（CC BY-SA 4.0）。</li>
            <li>✅ <b>維基新聞</b>：日文版 2026 年起停止更新，過去的報導都能讀（CC BY 2.5）。</li>
            <li>✅ <b>維基文庫</b>：著作權已過期的文學作品（公有領域），貼該頁網址即可匯入。</li>
            <li>✅ <b>維基百科、維基教科書、維基語錄、維基導遊的任一頁網址</b>：自動擷取正文。</li>
            <li>✍️ <b>其他網站</b>：不自動抓取（新聞、部落格多半受著作權保護）。請自己貼上文字，只存在你的裝置。</li>
          </ul>
          <p class="muted rd-tip">匯入後一律自動標讀音、羅馬字、中文，文末列出本文單字、片語、文法，可以點詞加入字卡。</p>
        </details>
      </section>
      <div class="rd-artsec"${sec === 'art' ? '' : ' hidden'}>
      <button type="button" class="mhero" data-go="${t.id}">${App.pic('sea')}<span><small>${st.done[t.id] ? '今日短文・讀過了' : '今日短文'}</small><b lang="ja">${esc(t.title)}</b></span></button>
      <div class="rd-list">${list.map(a => `<button type="button" class="rd-item" data-go="${a.id}">${Learn.bar(a.lv, '', { pct: st.done[a.id] ? 100 : 0, label: esc(READING.LV_DESC[a.lv] || '') })}<span class="rd-it"><b lang="ja">${esc(a.title)}</b><small class="muted">${esc(a.zh)}</small></span>${doneMark(a.id)}</button>`).join('')}</div>
      ${(window.BIZ_READING || []).length ? `<h3 class="rd-h3">💼 商務</h3><div class="rd-list">${window.BIZ_READING.map(a => `<button type="button" class="rd-item" data-biz="${esc(a.id)}">${Learn.bar(a.lv, '', { pct: App.stars('biz:r:' + a.id) ? 100 : 0 })}<span class="rd-it"><b lang="ja">${esc(a.title)}</b><small class="muted">${esc(a.zh)}</small></span></button>`).join('')}</div>` : ''}
      <h3 class="rd-h3">🗂️ 我的文章</h3>
      <div class="rd-list" id="rdMine"><p class="muted rd-tip">讀取中…</p></div>
      <p class="muted rd-tip">貼上的文章只存在這台裝置，不會上傳。</p>
      </div>
    </div>`;
    bindSect(el, true);
    const rs = el.querySelector('[data-rdsec]'); if (rs) rs.onchange = () => { readSec = rs.value; App.replaceEntry('read', { sec: rs.value }); homeView(el, { sec: rs.value }); };
    el.querySelectorAll('[data-go]').forEach(b => b.onclick = () => App.go('read-article', { daily: b.dataset.go }));
    el.querySelectorAll('[data-biz]').forEach(b => b.onclick = () => App.go('biz-read', { id: b.dataset.biz }));
    function openFeed(id,refresh=false){
      newsCat=id;
      el.querySelectorAll('[data-ncat]').forEach(x=>{
        const on=x.dataset.ncat===id;
        x.classList.toggle('on',on);x.setAttribute('aria-selected',String(on));
      });
      if(!refresh)delete el.querySelector('#rdNews').dataset.more;
      drawNews(el,id,params,refresh);
    }
    el.querySelectorAll('[data-ncat]').forEach(b=>b.onclick=()=>{
      params={sec:'news',news:b.dataset.ncat};
      App.replaceEntry('read',params);
      openFeed(params.news);
    });
    el.querySelector('#rdNewsRe').onclick=e=>openFeed(newsCat||nc,!e.currentTarget.dataset.ready);
    if(sec==='news')openFeed(nc);
    el.querySelectorAll('[data-act]').forEach(b => b.onclick = () => {
      const a = b.dataset.act;
      if (a === 'songs') App.go('songs');
      else App.go('read', { mode: a });
    });
    docIndex().then(idx => {
      const box = el.querySelector('#rdMine'); if (!box) return;
      if (!idx.length) { box.innerHTML = `<p class="muted rd-tip">還沒有。按上面的 ＋ 把新聞、網誌、歌詞貼進來就能逐詞查。</p>`; return; }
      box.innerHTML = idx.map(d => `<div class="rd-item rd-mine"><button type="button" class="rd-open" data-doc="${esc(d.id)}"><span class="rd-ic" aria-hidden="true">📄</span><span class="rd-it"><b>${esc(d.title)}</b><small class="muted">${d.len} 字・${esc(new Date(d.at).toLocaleDateString())}</small></span>${st.done['doc:' + d.id] ? '<span class="rd-done">✔</span>' : ''}</button><button type="button" class="rd-del" data-del="${esc(d.id)}" aria-label="刪除">✕</button></div>`).join('');
      box.querySelectorAll('[data-doc]').forEach(b => b.onclick = () => App.go('read-article', { doc: b.dataset.doc }));
      box.querySelectorAll('[data-del]').forEach(b => b.onclick = () => App.modal('<h2>刪除這篇文章？</h2><p class="muted">只會刪掉這台裝置上的全文，不會影響複習紀錄。</p>', [{ label: '取消' }, { label: '刪除', cls: 'primary', onClick: () => delDoc(b.dataset.del).then(() => homeView(el, { lv: tab })) }]));
    });
  }

  let newsCat = '', readSec = '';
  // 閱讀頁與歌曲頁共用的頂部分頁
  function sectTabs(cur) {
    return `<div class="tabs rd-sects" role="tablist">${[['art', '📚 文章'], ['news', '📰 新聞']].map(([k, n]) => `<button type="button" role="tab" data-sect="${k}" class="${k === cur ? 'on' : ''}" aria-selected="${k === cur}">${n}</button>`).join('')}</div>`;
  }
  function bindSect(el, inRead) {
    el.querySelectorAll('[data-sect]').forEach(b => b.onclick = () => {
      const k = b.dataset.sect;
      if (k === 'song') { App.go('songs'); return; }
      readSec = k;
      if (inRead) return homeView(el, { sec: k });
      App.go('read', { sec: k });
    });
  }
  async function drawNews(el,id,params,refresh){
    const q=s=>el.querySelector(s);
    const box=q('#rdNews'),digest=q('#rdDigest'),list=q('[data-news-list]');
    const token=Symbol(),live=()=>box.isConnected&&box._newsToken===token;
    box._newsToken=token;
    const daily=id==='wp';
    const cat=LinkImport.NEWS_CATS.find(c=>c.id===id);
    q('#rdNewsH').textContent=daily?'每日新聞':'維基新聞';
    const note=q('.rd-nnote');
    note.hidden=daily;note.textContent=daily?'':cat.note;
    const button=q('#rdNewsRe');button.disabled=true;
    delete button.dataset.ready;button.textContent='更新';button.setAttribute('aria-label','重新整理新聞');
    list.hidden=true;list.open=!daily;
    list.querySelector('summary').textContent=daily?'更多新聞':'過去的報導';
    digest.innerHTML='<p class="rd-tip" role="status">正在整理新聞…</p>';
    let items,feed,incoming;
    try{
      if(daily){
        const cached=DailyNews.peek();
        if(!refresh&&cached&&navigator.onLine!==false&&!DailyNews.isFresh(cached)){
          // 有舊聞可讀時不等網路。新內容就緒也不替讀者換頁。
          feed={...cached,stale:true};
          incoming=DailyNews.load();
        }else feed=await DailyNews.load(refresh);
        items=feed.items;
      }
      else items=await LinkImport.newsList(id,7,refresh);
    }catch{
      if(live())digest.innerHTML='<p role="alert">暫時讀不到新聞，請按「更新」。</p>';
      return;
    }finally{if(live())button.disabled=false;}
    if(!live())return;
    const have=new Map((await docIndex()).filter(d=>d.url).map(d=>[d.url,d.id]));
    if(!live())return;
    const key=n=>n.key||n.link;
    async function read(n,b){
      if(have.has(key(n))){App.go('read-article',{doc:have.get(key(n))});return;}
      if(b.disabled)return;
      b.disabled=true;
      const hint=b.querySelector('small')||b,original=hint.textContent;
      hint.textContent='準備文章中…';
      try{
        const d=n.key?await LinkImport.newsDoc(n):await LinkImport.article(n.link);
        if(!live()||!b.isConnected)return;
        const doc=await saveDoc({...d,title:d.title||n.rt||n.title,src:'news'});
        if(live()&&b.isConnected)App.go('read-article',{doc});
      }catch{
        if(b.isConnected){hint.textContent=original;b.disabled=false;toast('暫時無法開啟這篇報導');}
      }
    }
    if(daily){
      await NewsLesson.mount(digest,feed,{
        active:live,open:read,retry:()=>button.click(),
        isCurrent:n=>params.story===hash(key(n)),
        move:n=>{params.story=hash(key(n));App.replaceEntry('read',{...params,news:'wp',sec:'news'});}
      });
      if(incoming)incoming.then(next=>{
        if(!live()||next.stale)return;
        if(next.items.length===items.length&&next.items.every((n,i)=>n.title===items[i].title&&n.day===items[i].day)){
          feed.stale=false;
          digest.querySelector('.dn-stale')?.remove();
          return;
        }
        button.dataset.ready='1';button.textContent='看新報導';
        button.setAttribute('aria-label','看新報導');
      });
    }else digest.textContent=items.length?'':'目前沒有舊報導。';
    if(!live()||!items.length)return;
    list.hidden=false;
    function more(){
      const lim=box.dataset.more?items.length:8;
      box.innerHTML=items.slice(0,lim).map((n,k)=>`<button type="button" class="rd-item rd-nitem" data-n="${k}"><span class="rd-it"><b lang="ja">${esc(n.title)}</b><small class="muted">${esc(n.src)}${n.day?' · '+esc(n.day):n.t?' · '+esc(new Date(n.t).toLocaleDateString()):''}</small></span>${have.has(key(n))?'<span class="rd-done" title="已匯入">✔</span>':App.ico('go')}</button>`).join('')+
        (items.length>lim?`<button type="button" class="btn block ghost rd-nmore">顯示更多（還有 ${items.length-lim} 則）</button>`:'');
      const next=box.querySelector('.rd-nmore');
      if(next)next.onclick=()=>{box.dataset.more='1';more();};
      box.querySelectorAll('[data-n]').forEach(b=>b.onclick=()=>read(items[+b.dataset.n],b));
    }
    more();
  }

  function pasteView(el, sh) {
    el.innerHTML = `<div class="rd-home">
      <h2 class="rd-h2">📋 貼上文章</h2>
      <p class="muted rd-tip">新聞、網誌、歌詞、菜單都可以。貼上後每個詞都能點，看讀音和中文。</p>
      <label class="rd-lbl">標題（可不填）<input id="rdT" class="rd-in" maxlength="80" value="${esc(sh.title || '')}"></label>
      <label class="rd-lbl">日文全文<textarea id="rdX" class="rd-in rd-ta" rows="10" placeholder="在這裡貼上日文…">${esc(sh.text || '')}</textarea></label>
      ${sh.url ? `<p class="muted rd-tip">來源：<a href="${esc(sh.url)}" target="_blank" rel="noopener">${esc(sh.url.slice(0, 60))}</a></p>` : ''}
      ${sh.url && !sh.text ? '<p class="rd-warn">只收到網址，沒有收到文字。請打開原網頁，選取本文複製後貼上。</p>' : ''}
      <div class="rd-row"><button type="button" class="btn" id="rdClip">📥 從剪貼簿貼上</button><button type="button" class="btn primary" id="rdGo">開始閱讀 ➜</button></div>
      <p class="muted rd-tip">全文只存在這台裝置（最多 ${MAXLEN.toLocaleString()} 字），不會上傳。</p>
      <button type="button" class="btn ghost sm" id="rdUrl">🔗 改用網址匯入（維基百科、維基文庫…）</button>
    </div>`;
    el.querySelector('#rdUrl').onclick = () => App.go('read', { mode: 'url' });
    const ta = el.querySelector('#rdX');
    const clip = el.querySelector('#rdClip');
    if (!(navigator.clipboard && navigator.clipboard.readText)) clip.remove();
    else clip.onclick = () => navigator.clipboard.readText().then(t => { if (t) ta.value = t.slice(0, MAXLEN); else toast('剪貼簿是空的'); }).catch(() => toast('無法讀取剪貼簿，請長按文字框貼上'));
    el.querySelector('#rdGo').onclick = async () => {
      const text = ta.value.replace(/\r/g, '').trim().slice(0, MAXLEN);
      if (!text) { toast('請先貼上文章'); ta.focus(); return; }
      if (!/[぀-ヿ㐀-鿿]/.test(text)) { toast('看起來不是日文喔'); return; }
      const id = await saveDoc({ title: el.querySelector('#rdT').value, text, url: sh.url, src: sh.url ? 'share' : 'paste' });
      App.go('read-article', { doc: id });
    };
  }

  function bookmarklet() {
    const base = location.origin + location.pathname;
    return "javascript:(function(){var s=String(getSelection()).trim();if(!s){var r=document.querySelector('article,main,[role=main]')||document.body;s=[].map.call(r.querySelectorAll('h1,h2,h3,p,li'),function(e){return e.innerText.trim()}).filter(Boolean).join('\\n')}s=s.slice(0,6000);window.open('" + base + "?share=1&title='+encodeURIComponent(document.title)+'&url='+encodeURIComponent(location.href)+'&text='+encodeURIComponent(s))})()";
  }
  function urlView(el, params) {
    const bm = bookmarklet(), httpOK = /^https?:/.test(location.protocol);
    el.innerHTML = `<div class="rd-home">
      <h2 class="rd-h2">🔗 匯入日文文章</h2>
      <form id="rdImport">
        <label class="rd-lbl">開放授權網頁網址（維基百科、維基文庫…）<input id="rdU" class="rd-in" type="url" inputmode="url" placeholder="https://ja.wikipedia.org/wiki/…" value="${esc(params.url || '')}" required></label>
        <div class="rd-row"><button type="submit" class="btn primary" id="rdFetch">匯入並開始讀</button><button type="button" class="btn" id="rdPaste">手動貼上全文</button></div>
        <p id="rdImportStatus" class="rd-tip" role="status" aria-live="polite"></p>
      </form>
      <p class="muted rd-tip">只自動匯入開放授權的網站：維基百科、維基文庫、維基新聞、維基教科書、維基語錄、維基導遊。其他網站的文章請按「手動貼上全文」（只存在你的裝置，不上傳）。</p>
      <details class="rd-box rd-det"><summary>開啟原文或使用書籤小工具</summary>
        <p><button type="button" class="btn" id="rdOpen">開啟原網頁</button></p>
        <p>可把按鈕拖到書籤列，在原網頁按一下就送出選取的文字。${httpOK ? '' : '（需透過網站開啟日語冒險。）'}</p>
        <div class="rd-row"><a class="btn rd-bm" href="${esc(bm)}" onclick="return false" draggable="true">📰 讀日文</a><button type="button" class="btn" id="rdCopyBm">複製程式碼</button></div>
        <details id="rdBmCode"><summary>書籤程式碼</summary><textarea class="rd-in rd-code" rows="4" readonly>${esc(bm)}</textarea></details>
      </details>
    </div>`;
    const u = el.querySelector('#rdU'), form = el.querySelector('#rdImport');
    const submit = form.querySelector('#rdFetch'), status = form.querySelector('#rdImportStatus');
    const val = () => LinkImport.publicURL(u.value);
    el.querySelector('#rdOpen').onclick = () => { const v = val(); if (!v) { toast('請輸入公開網頁網址'); u.focus(); return; } window.open(v.href, '_blank', 'noopener'); };
    el.querySelector('#rdPaste').onclick = () => App.go('read', { mode: 'paste', share: { url: val()?.href || '', text: '', title: '' } });
    form.onsubmit = async e => {
      e.preventDefault();
      if (submit.disabled) return;
      const url = val();
      if (!url) { status.textContent = '請輸入公開的文章網址'; u.focus(); return; }
      submit.disabled = true;
      status.textContent = '正在擷取文章正文…';
      try {
        const d = await LinkImport.article(url.href);
        if (!form.isConnected) return;
        const id = await saveDoc({ ...d, src: 'url' });
        if (form.isConnected) App.go('read-article', { doc: id });
      } catch (err) {
        if (form.isConnected) status.textContent = (err.message || '匯入失敗') + '。也可以改用「手動貼上全文」。';
      } finally { submit.disabled = false; }
    };
    el.querySelector('#rdCopyBm').onclick = () => {
      const done = () => toast('✅ 已複製書籤程式碼', 'ok');
      const show = () => { const box = el.querySelector('#rdBmCode'); if (box) box.open = true; };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(bm).then(done).catch(show);
      else show();
    };
    if (params.auto) form.requestSubmit();
  }

  /* ---------------- 共用：詞的 HTML 與查詞卡（歌曲也用） ---------------- */
  const CONTENT = /^(n|v|i|na|adv|pron|name|exp|int|conj|pre|num|unk|ctr|suf)$/;
  // 文法詞（助詞、助動詞、斷定）：灰色短中文（の＝的、ように＝為了…），可在顯示「文法詞」關閉
  const GRAM_POS = /^(part|aux|cop)$/;
  function gramZh(g) {
    g = String(g || '').trim();
    const inner = g.match(/^[（(]([^）)]*)[）)]$/);
    if (inner) g = inner[1];
    g = g.replace(/（[^）]*）|\([^)]*\)/g, '').split(/[／/；;，,]/)[0].trim();
    return g.length > 6 ? g.slice(0, 6) : g;
  }
  // 句讀、右括號黏在前一個詞後面（避免出現在行首）
  const CLOSE = /^[、。，．！？!?」』）)】〕…ー～〜]+$/;
  function tokensHTML(tokens, key) {
    const out = [];
    tokenParts(tokens, key).forEach((h, k) => {
      const t = tokens[k];
      if (t.sym && CLOSE.test(t.s) && out.length && !/^<br>$/.test(out[out.length - 1])) out[out.length - 1] = `<span class="rd-nb">${out[out.length - 1]}${h}</span>`;
      else out.push(h);
    });
    return out.join('');
  }
  function tokenParts(tokens, key) {
    return tokens.map((t, k) => {
      if (t.sym) return t.s === '\n' ? '<br>' : esc(t.s);
      const lv = t.lv ? ' l-' + t.lv.toLowerCase() : '';
      const tracked = Tracker.has(t.catalogId || 'word:' + t.base) ? ' tk' : '';
      // 逐詞中文：辭書形意思＋活用語意（JPText.gloss：忘れられない→忘記不了、会いたかった→好想見面）
      const g0 = t.zh ? (JPText.gloss ? JPText.gloss(t) : String(t.zh).split(/[；;，,（(]/)[0].slice(0, 8)) : '';
      // 否定形：「見えない」顯示「不 看得見」；字典沒有的漢字詞顯示「未收錄」（整詞保留）
      const gl = CONTENT.test(t.pos) && t.zh && t.pos !== 'num' ? `<span class="rd-gl">${esc(g0)}</span>` : t.unreg ? '<span class="rd-gl rd-unreg">未收錄</span>' : GRAM_POS.test(t.pos || '') && t.zh && gramZh(g0) ? `<span class="rd-gl rd-gram">${esc(gramZh(g0))}</span>` : '';
      const og = window.Loan && Loan.isKata(t.s) ? Loan.label(t.s) : '';
      return `<span class="rd-w${lv}${tracked}${t.known ? '' : ' unk'}" data-k="${key}:${k}"><span class="rd-s">${JPText.ruby(t.s, t.pos === 'num' && /[0-9０-９]/.test(t.s) && String(t.kana || '').length > 6 ? '' : t.kana)}</span><span class="rd-ro">${esc(t.romaji || '')}</span>${gl}${og ? `<span class="rd-og" lang="en">${esc(og)}</span>` : ''}</span>`;
    });
  }
  function sentenceOf(text, i) {
    const s = JPText.sentences(text).find(x => i >= x.i && i < x.i + x.s.length);
    return s ? s.s.trim() : '';
  }
  // 多管道查詢（知識是公共財）：只連開放授權的辭典與例句庫，本站不抓取它們的內容
  const REFS = [['維基詞典・日', w => 'https://ja.wiktionary.org/wiki/' + encodeURIComponent(w)], ['維基詞典・中', w => 'https://zh.wiktionary.org/wiki/' + encodeURIComponent(w)],
    ['維基百科', w => 'https://ja.wikipedia.org/wiki/' + encodeURIComponent(w)], ['Tatoeba 例句', w => 'https://tatoeba.org/zh-tw/sentences/search?' + new URLSearchParams({ query: w, from: 'jpn', to: 'cmn' })]];
  const refLinks = w => w ? `<div class="rd-refs"><b class="rd-sh">查更多（開放資料）</b>${REFS.map(([n, u]) => `<a href="${esc(u(w))}" target="_blank" rel="noopener" class="chip">${esc(n)} ↗</a>`).join('')}</div>` : '';
  // ctx: {title, sentence, source:'📖 閱讀'|'🎵 歌曲', zh(整句中文，可無), onClose}
  function wordCard(t, ctx) {
    ctx = ctx || {};
    const base = t.base || t.s, bk = t.bkana || t.kana || '';
    const item = App.wordItem({ jp: base, kana: bk, romaji: JPText.romaji(bk), zh: (t.zh || '（自填）') + (window.Loan && Loan.label(base) ? '（' + Loan.label(base) + '）' : ''), hint: ctx.title ? `出自《${ctx.title}》：${ctx.sentence || ''}` : (ctx.sentence || ''), ex: ctx.sentence || '', exz: ctx.zh || '', exw: t.s || '', from: ctx.title || '' }, ctx.source || '📖 閱讀', 'word');
    if(t.catalogId)item.id=t.catalogId;
    const sent = ctx.sentence && ctx.sentence.length <= 60 ? App.wordItem({ jp: ctx.sentence, kana: '', zh: ctx.zh || '（整句）', hint: ctx.title ? `出自《${ctx.title}》` : '' }, ctx.source || '📖 閱讀', 'phrase') : null;
    const form = t.form && JPText.FORM_ZH[t.form] ? `・${JPText.FORM_ZH[t.form]}` : '';
    const html = `<div class="rd-card">
      <div class="wh">${Learn.bar(t.lv, item.id)}<div class="rd-big" lang="ja">${JPText.ruby(t.s, t.kana)}</div><button type="button" class="rd-say" id="rdSay" aria-label="聽讀音">${App.ico('speaker')}</button></div>
      ${pref().r && t.romaji ? `<div class="rd-kana">${esc(t.romaji)}</div>` : ''}
      ${base !== t.s ? `<div class="rd-base">原形：<b lang="ja">${JPText.ruby(base, bk)}</b>${esc(form)}</div>` : ''}
      <div class="rd-mean">${t.frag ? '<span class="muted">這是前一個詞的活用或口語語尾（例：〜ちゃ＝〜ては、〜とく＝〜ておく），不是獨立的單字，請點前一個詞看意思。</span>' : t.zh ? (t.neg ? '<span class="chip">否定</span> ' : '') + esc(String(t.zh).split('｜')[0]) : t.unreg ? `<span class="muted">未收錄：字典還沒有「${esc(t.s)}」這個詞${t.kana ? (t.src ? '，讀音取自原文' : '') : '，讀音未知'}。可在下面自己填中文。</span>` : '<span class="muted">字典沒有這個詞</span>'}</div>
      ${window.Loan && Loan.label(t.s, 1) ? `<div class="rd-loan">${esc(Loan.label(t.s, 1))}</div>` : window.Loan && Loan.isKata(t.s) && t.s.length > 2 && !(window.LOAN[t.s] && LOAN[t.s][0] === 'ja') ? `<div class="rd-loan muted">🌐 外來語（字典尚未收錄原文）</div>` : ''}
      ${t.alts && t.alts.length ? `<div class="rd-alts muted">也可能是：${t.alts.map(a => `${esc(a.jp)}（${esc(String(a.zh).split(/[；;]/)[0])}）`).join('、')}</div>` : ''}
      ${(!t.known && !t.frag) || t.user ? `<div class="rd-user"><input class="rd-in" id="rdUz" placeholder="自己填中文意思" value="${esc(t.user ? t.zh : '')}"><button type="button" class="btn sm" id="rdUs">存</button></div>` : ''}
      ${t.frag || t.hon ? '' : `<div class="rd-acts">${App.trackBtn(item)}</div>`}
      <details class="rd-more"><summary>看說明</summary>
        ${t.pos && JPText.POS_ZH[t.pos] ? `<p class="muted rd-pos">${esc(JPText.POS_ZH[t.pos])}</p>` : ''}
        <div class="rd-sen" hidden></div><div class="rd-kj" hidden></div>
        ${ctx.sentence ? `<b class="rd-sh">這一句</b><div class="rd-sent" lang="ja">${esc(ctx.sentence)}</div>${ctx.zh ? `<p class="rd-sentz">${esc(ctx.zh)}</p>` : ''}` : ''}
        ${sent ? `<div class="rd-row rd-card-btns"><button type="button" class="btn sm" id="rdSayS">聽整句</button>${ctx.zh ? '' : App.trLink(ctx.sentence)}</div>` : ''}
        ${t.frag || t.hon ? '' : (App.noteBtn ? `<b class="rd-sh">我的</b><div class="rd-row rd-card-btns">${App.noteBtn(item)}</div>` : '') + refLinks(base)}
      </details>
    </div>`;
    App.modal(html, [{ label: '關閉', onClick: ctx.onClose }]);
    const bg = document.body.lastElementChild;
    if (!bg) return;
    const $ = s => bg.querySelector(s);
    $('#rdSay').onclick = () => App.speak(t.s, .8);
    // 多義（data/reading/senses.js）與漢字音讀／訓讀（data/reading/kanji.js）：點開詞卡才載，載完補上
    if (t.known && !t.frag && JPText.senses) JPText.senses(t).then(G => {
      const box = $('.rd-sen'); if (!box || !G.length || G.reduce((a, g) => a + g.list.length, 0) < 2) return;
      box.innerHTML = `<b class="rd-sh">意思</b>` + G.map(g => `${G.length > 1 && g.kana ? `<div class="rd-sk" lang="ja">${JPText.ruby(base, g.kana)}</div>` : ''}<ol class="rd-sl">${g.list.map(x => `<li>${esc(x)}</li>`).join('')}</ol>`).join('');
      box.hidden = false;
    }).catch(() => { });
    if (t.known && !t.frag && JPText.kanji && JPText.hasKanji(t.base || t.s)) JPText.kanji(t).then(P => {
      const box = $('.rd-kj'); if (!box || !P.length) return;
      box.innerHTML = `<b class="rd-sh">漢字</b>${P[0] && P[0].jukuji ? '<p class="rd-kn muted">整詞特殊讀法（熟字訓），不能逐字拆音讀／訓讀</p>' : ''}<div class="rd-kl">${P.map(p => `<div class="rd-k"><span class="rd-kc" lang="ja">${esc(p.k)}</span><span class="rd-kr" lang="ja">${esc(p.r || '')}${p.t ? `<i class="rd-kt ${p.t === '音' ? 'on' : 'kun'}">${p.t}讀</i>` : ''}</span><small class="rd-kz">${esc(p.zh || '')}</small><small class="rd-ko muted" lang="ja">${p.on ? '音 ' + esc(p.on.replace(/,/g, '、')) : ''}${p.on && p.kun ? '・' : ''}${p.kun ? '訓 ' + esc(p.kun.replace(/,/g, '、')) : ''}</small></div>`).join('')}</div>${App.strokeFold(P.map(p => p.k).join(''))}`;
      box.hidden = false;
    }).catch(() => { });
    if ($('#rdSayS')) $('#rdSayS').onclick = () => App.speak(ctx.sentence, .85);
    if ($('#rdUs')) $('#rdUs').onclick = () => {
      const v = $('#rdUz').value.trim(); JPText.setUser(t.s, v);
      // 這張詞卡的「＋不會清單」立刻用剛填的中文（不用重開文章）；已在清單的也一併更新
      const zh = (v || '（自填）') + (window.Loan && Loan.label(base) ? '（' + Loan.label(base) + '）' : '');
      item.zh = zh; t.zh = v || t.zh; t.user = !!v;
      if (App.trackBtn) App.trackBtn(item);   // 同一個詞在下方詞表也註冊過（舊的「（自填）」）：改成指向剛存好中文的這一筆（R10／R11 content-import）
      if (v && window.Learn && Learn.get && Learn.get(item.id)) { const e = Learn.get(item.id); if (e && e.m) { e.m.zh = zh; App.save(); } }
      toast(v ? '✅ 已存，下次會顯示' : '已清除', 'ok');
    };
    // 背景點掉也要刷新底線
    const obs = new MutationObserver(() => { if (!bg.isConnected) { obs.disconnect(); ctx.onClose && ctx.onClose(); } });
    obs.observe(document.body, { childList: true });
  }
  function syncTrackBtns(root) {
    (root || document).querySelectorAll('.track-btn[data-track]:not([data-card-id]):not([data-pick-word])').forEach(x => { const on = Tracker.has(x.dataset.track); x.classList.toggle('on', on); x.textContent = on ? '✓ 在複習中' : '＋ 加入複習'; });
  }

  /* ---------------- 閱讀器 ---------------- */
  App.register('read-article', {
    title: '閱讀', icon: '📄', nav: false, navParent: 'read',
    render(el, params) { articleView(el, params || {}); }
  });

  async function loadArticle(params) {
    if (params.daily) {
      const a = READING.byId(params.daily); if (!a) return null;
      return { id: a.id, title: a.title, zh: a.zh, lv: a.lv, paras: a.p.map(x => ({ jp: x[0], zh: x[1] })), q: a.q, daily: true, icon: a.icon };
    }
    if (params.doc) {
      const d = await App.idb.get('doc:' + params.doc); if (!d) return null;
      const T = parseFuri(d.title);
      return { id: 'doc:' + d.id, title: T.jp, titleFuri: T.furi, url: d.url, news: d.src === 'news', paras: d.text.split(/\n+/).map(s => s.trim()).filter(Boolean).map((s, i) => Object.assign(parseFuri(s), { zh: (Array.isArray(d.zh) && d.zh[i]) || '' })), daily: false };
    }
    return null;
  }

  // 自訂文章留在 IndexedDB，進度只記文章代號和段落，避免把內文或標題寫進同步存檔。
  function rememberPosition(article, A, params) {
    const last = App.state.readLast, key = A.daily ? 'daily' : 'doc', id = params[key];
    const pos = last?.[key] === id && Number.isInteger(last.paragraph) ? last.paragraph : 0;
    const mark = App.state.readLast = { [key]: id, lv: App.profile().lv, paragraph: 0,
      title: A.daily ? A.title : '上次匯入的文章' };
    const bar = article.querySelector('.rd-bar'), top = document.getElementById('top');
    const offset = () => (top?.getBoundingClientRect().height || 0) + bar.offsetHeight + 8;
    const measure = () => article.style.setProperty('--rd-top', (top?.getBoundingClientRect().height || 0) + 'px');
    measure();
    const observer = window.ResizeObserver && new ResizeObserver(measure);
    if (observer && top) observer.observe(top);
    const paras = article.getElementsByClassName('rd-para');
    if (params.resume && pos > 0 && pos < paras.length) {
      mark.paragraph = pos;
      window.scrollBy(0, paras[pos].getBoundingClientRect().top - offset());
    }
    App.save();
    let frame = 0, pending = 0;
    function save() {
      clearTimeout(pending);
      if (App.state.readLast === mark) App.save();
      pending = 0;
    }
    function capture() {
      frame = 0;
      if (!article.isConnected || App.state.readLast !== mark || !paras.length) return;
      let lo = 0, hi = paras.length - 1;
      const y = offset();
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (paras[mid].getBoundingClientRect().bottom <= y) lo = mid + 1;
        else hi = mid;
      }
      if (mark.paragraph !== lo) {
        mark.paragraph = lo;
        clearTimeout(pending);
        pending = setTimeout(save, 300);
      }
    }
    const scroll = () => { if (!frame) frame = requestAnimationFrame(capture); };
    const flush = () => { if (pending) save(); };
    window.addEventListener('scroll', scroll, { passive: true });
    window.addEventListener('pagehide', flush);
    document.addEventListener('routechange', () => {
      window.removeEventListener('scroll', scroll);
      window.removeEventListener('pagehide', flush);
      if (observer) observer.disconnect();
      cancelAnimationFrame(frame);
      flush();
    }, { once: true });
  }
  async function articleView(el, params) {
    if (params.today) {
      const t = READING.pick(lvNow(), App.today());
      const a = ST().done[t.id] && READING.daily.find(v => v.lv === t.lv && !ST().done[v.id]);
      params = { daily: (a || t).id };
      App.replaceEntry('read-article', params);
    }
    el.innerHTML = '<p class="center muted rd-load">📖 準備字典中…</p>';
    const loading=el.firstElementChild;
    const A = await loadArticle(params);
    if(!loading.isConnected)return;
    if (!A && ((params.doc && App.state.readLast?.doc === params.doc) || (params.daily && App.state.readLast?.daily === params.daily))) {
      delete App.state.readLast; App.save();
    }
    if (!A) { el.innerHTML = '<div class="panel center"><p>找不到這篇文章（可能已刪除）。</p><button class="btn primary" type="button">回閱讀</button></div>'; el.querySelector('button').onclick = () => App.go('read'); return; }
    await JPText.ready();
    if (!loading.isConnected) return;
    const S = { A, tokens: [], tapped: 0, quiz: null, full: false };
    tokenizeAll(S);
    draw(el, S);
    const article=el.firstElementChild;
    rememberPosition(article, A, params);
    // 文章有字典裡沒有的漢字詞 → 再載 N2/N1 詞庫重算
    if (JPText.needsEnrich([A.title,...A.paras.map(p=>p.jp)].join('\n'))) {
      JPText.enrich([A.title,...A.paras.map(p=>p.jp)].join('\n')).then(() => {
        if(!article.isConnected)return;
        tokenizeAll(S);drawBody(el,S);drawExtras(el,S);
      });
    }
    JPText.ensureGrammar().then(() => { if (article.isConnected) drawExtras(el, S); });
  }
  function tokenizeAll(S) {
    const split = S.A.news && window.NewsLesson ? NewsLesson.segment : JPText.tokenize;
    S.tokens = S.A.paras.map(p => tokenizeFuri(p, split));
    S.titleTk = tokenizeFuri({ jp: S.A.title, furi: S.A.titleFuri }, split);
  }
  function draw(el, S) {
    const A = S.A, P = pref();
    const len = A.paras.reduce((n, p) => n + p.jp.length, 0);
    el.innerHTML = `<article class="rd-art">
      <div class="rd-bar">
        <span class="rd-meta">${A.lv ? esc(k3(A.lv)) : '我的文章'}・${len} 字</span>
        <button type="button" class="icon-btn rd-all" aria-label="朗讀全文">${App.ico('speaker')}</button>
        <div class="sg-disp"><button type="button" class="sg-dispb" aria-expanded="false" aria-controls="rdDisp">顯示</button>
        <div class="rd-tg sg-dispp" id="rdDisp" role="group" aria-label="顯示" hidden>
          <button type="button" data-t="y" aria-pressed="${!!P.y}" class="${P.y ? 'on' : ''}">讀音</button>
          <button type="button" data-t="r" aria-pressed="${!!P.r}" class="${P.r ? 'on' : ''}">羅馬字</button>
          <button type="button" data-t="z" aria-pressed="${!!P.z}" class="${P.z ? 'on' : ''}" aria-label="中文翻譯">中文</button>
          <button type="button" data-t="g" aria-pressed="${P.g !== false}" class="${P.g !== false ? 'on' : ''}" title="助詞、助動詞下面的灰色小字" aria-label="文法詞">文法</button>
        </div></div>
        <button type="button" class="btn sm primary rd-topdone" aria-label="讀完了">讀完</button>
      </div>
      <div class="rd-doc ${P.y ? 'y' : ''} ${P.r ? 'r' : ''} ${P.z ? 'z' : ''} ${P.g !== false ? 'g' : ''} ${A.daily ? 'daily' : 'mine'}">
        <h1 class="rd-title" lang="ja"><span class="rd-tt">${tokensHTML(S.titleTk, 't')}</span></h1>
        ${A.zh ? `<div class="rd-zh rd-tzh">${esc(A.zh)}</div>` : ''}
        ${A.url ? `<div class="rd-orig"><a href="${esc(A.url)}" target="_blank" rel="noopener" class="muted">原文 ↗</a>${licOf(A.url)}</div>` : ''}
        <p class="muted rd-tip rd-hint">👆 點單字看讀音和中文，也能加入字卡</p>
        <div class="rd-body" lang="ja"></div>
      </div>
      <div class="rd-endbox"></div>
      <div class="rd-extras"><p class="muted center">分析本文文法中…</p></div>
    </article>`;
    drawBody(el, S);
    drawEnd(el, S);
    if (P.z) trAll(el, S);
    const doc = el.querySelector('.rd-doc');
    el.querySelectorAll('[data-t]').forEach(b => b.onclick = () => {
      const k = b.dataset.t, v = !b.classList.contains('on');
      b.classList.toggle('on', v); b.setAttribute('aria-pressed', v); doc.classList.toggle(k, v); setPref(k, v);
      if (k === 'z' && v) trAll(el, S);
    });
    el.querySelector('.rd-all').onclick = e => readAll(el, S, e.currentTarget);
    { const db = el.querySelector('.sg-dispb'), dp = el.querySelector('.sg-dispp'); db.onclick = () => { dp.hidden = !dp.hidden; db.setAttribute('aria-expanded', String(!dp.hidden)); }; }
    el.querySelector('.rd-topdone').onclick = () => finish(S);
    doc.addEventListener('click', e => {
      const w = e.target.closest('.rd-w'); if (!w) return;
      const [key, k] = w.dataset.k.split(':');
      const t = key === 't' ? S.titleTk[+k] : S.tokens[+key][+k];
      if (!t) return;
      S.tapped++;
      const text = key === 't' ? A.title : A.paras[+key].jp;
      const zh = key === 't' ? A.zh : A.paras[+key].zh;
      el.querySelectorAll('.rd-w.sel').forEach(x => x.classList.remove('sel'));
      w.classList.add('sel');
      wordCard(t, { title: A.title, sentence: sentenceOf(text, t.i), zh: A.paras.length && zh && JPText.sentences(text).length === 1 ? zh : '', source: '📖 閱讀', onClose: () => { w.classList.remove('sel'); markTracked(el, S); } });
    });
  }
  // V3.45.0 使用者：文章也要整篇翻譯——開「中文翻譯」時，沒有中文的段落整篇送機器翻譯（同歌詞：Google→MyMemory），自己的文章存回本機
  async function trAll(el, S) {
    const A = S.A, need = A.paras.some(p => !String(p.zh || '').trim() && /[ぁ-んァ-ヶ一-龥]/.test(p.jp));
    if (!need || S.trBusy || !window.GrammarUI || !GrammarUI.autoTr || navigator.onLine === false) return;
    S.trBusy = true; const hint = el.querySelector('.rd-hint'), old = hint ? hint.textContent : '';
    if (hint) hint.textContent = '🌏 整篇翻譯中…';
    try {
      const lines = await GrammarUI.autoTr({ title: A.title, lines: A.paras.map(p => ({ jp: p.jp, zh: p.zh || '' })) });
      if (!lines) { if (hint) hint.textContent = '翻譯服務暫時連不上，稍後再開一次「中文翻譯」'; return; }
      lines.forEach((l, i) => { if (A.paras[i] && !String(A.paras[i].zh || '').trim() && l.zh) A.paras[i].zh = l.zh; });
      if (/^doc:/.test(A.id)) { const k = 'doc:' + A.id.slice(4), d = await App.idb.get(k); if (d) { d.zh = A.paras.map(p => p.zh || ''); await App.idb.set(k, d); } }
      if (el.isConnected) { drawBody(el, S); if (hint) hint.textContent = old; }
    } catch (e) { console.warn('trAll', e); if (hint) hint.textContent = old; }
    finally { S.trBusy = false; }
  }
  // 朗讀全文：一句一句念，念到哪標到哪；再按一次停止，下次從同一句接著念
  function readAll(el, S, btn) {
    const paint = q => { el.querySelectorAll('.rd-w.now').forEach(w => w.classList.remove('now')); btn.textContent = q ? '⏹' : '🔊'; btn.setAttribute('aria-label', q ? '停止朗讀' : '朗讀全文'); if (!q) return;
      let first = null; (S.tokens[q.k] || []).forEach((t, i) => { if (t.i >= q.a && t.i < q.b) { const w = el.querySelector(`.rd-w[data-k="${q.k}:${i}"]`); if (w) { w.classList.add('now'); first = first || w; } } });
      if (first) { const y = first.getBoundingClientRect(); if (y.top < 90 || y.bottom > innerHeight - 110) first.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); } };
    const run = S.read = (S.read || 0) + 1;
    if (S.reading) { S.reading = false; paint(null); try { speechSynthesis.cancel(); } catch (e) { } App.stopSpeak && App.stopSpeak(); return; }
    const Q = [].concat(...S.A.paras.map((p, k) => JPText.sentences(p.jp).map(s => ({ k, a: s.i, b: s.i + s.s.length, t: s.s.trim() }))));
    let i = S.readAt && S.readAt < Q.length ? S.readAt : 0; S.reading = true;
    const step = () => {
      if (S.read !== run || !btn.isConnected) return;
      const q = Q[i]; S.readAt = i;
      if (!q) { S.reading = false; S.readAt = 0; return paint(null); }
      paint(q);
      App.speak(q.t, .85, { onEnd: ok => { if (S.read !== run) return; if (!ok) { S.reading = false; return paint(null); } i++; setTimeout(step, 250); } });
    };
    step();
  }
  function drawBody(el, S) {
    const body = el.querySelector('.rd-body'); if (!body) return;
    body.innerHTML = S.A.paras.map((p, k) => `<div class="rd-para"><p class="rd-p">${tokensHTML(S.tokens[k], k)}<button type="button" class="rd-say" data-say="${k}" aria-label="朗讀這段">${App.ico('speaker')}</button></p>${p.zh ? `<p class="rd-zh">${esc(p.zh)}</p>` : ''}</div>`).join('');
    body.querySelectorAll('[data-say]').forEach(b => b.onclick = e => { e.stopPropagation(); App.speak(S.A.paras[+b.dataset.say].jp, .85); });
    const tt = el.querySelector('.rd-tt'); if (tt) tt.innerHTML = tokensHTML(S.titleTk, 't');
  }
  function markTracked(el, S) {
    el.querySelectorAll('.rd-w[data-k]').forEach(w => {
      const [key, k] = w.dataset.k.split(':');
      const t = key === 't' ? S.titleTk[+k] : (S.tokens[+key] || [])[+k];
      if (t) w.classList.toggle('tk', Tracker.has(t.catalogId || 'word:' + t.base));
    });
    syncTrackBtns(el);
  }

  // 本文單字依等級排序去重，閱讀與影音共用同一套字卡。
  const VPOS = /^(n|v|i|na|adv|exp|pron|int|conj|pre|unk|suf)$/;
  const LVR = { N5: 1, N4: 2, N3: 3, N2: 4, N1: 5 };
  function vocabList(tokenRows, texts, title, source, max, all) {   // all：連自己程度以下的字也列（歌曲「單字文法」）
    const seen = new Map();
    tokenRows.forEach((row, r) => (row || []).forEach((t, ti) => {
      if (t.sym || !VPOS.test(t.pos) || t.pos === 'num') return;
      if (JPText.isFunc && JPText.isFunc(t, row[ti - 1])) return;   // いる、こと、ため、そう…不列為本文單字
      if (!t.known && !(t.src && t.kana)) return;
      if (t.known && !t.zh) return;
      if (t.s.length < 2 && !JPText.hasKanji(t.s)) return;
      const base = t.base || t.s, k = t.catalogId || base;
      const o = seen.get(k);
      if (o) { o.n++; return; }
      const kana = t.bkana || t.kana || '';
      seen.set(k, { base, kana, catalogId:t.catalogId, romaji: JPText.romaji(kana), zh: t.zh || '', lv: t.lv || '', pos: t.pos || '', n: 1, s: t.s, sent: sentenceOf(texts[r] || '', t.i) });
    }));
    // 依使用者程度：N3 以上不列 N5／N4；自己的等級排最前，再來更難的，沒有等級的（未收錄）放最後
    const u = JPText.userLv ? JPText.userLv() : 0;
    const rank = lv => !LVR[lv] ? 30 : JPText.lvRank ? JPText.lvRank(lv, u) : LVR[lv];
    const list = [...seen.values()].filter(v => all || !JPText.lvKeep || JPText.lvKeep(v.lv, u)).sort((a, b) => rank(a.lv) - rank(b.lv) || b.n - a.n).slice(0, max || 60);
    const items = list.map(v => { const item = App.wordItem({ jp: v.base, kana: v.kana, romaji: v.romaji, zh: v.zh || '（自填）', hint: title ? `出自《${title}》：${v.sent}` : v.sent, ex: v.sent || '', exw: v.s || '', from: title || '' }, source, 'word'); if(v.catalogId)item.id=v.catalogId; if (v.lv) item.lv = v.lv; if (v.pos) item.pos = v.pos; return item; });   // 級數、詞性：背完考的時候選項才會同類
    return { list, items };
  }
  // 生字回到複習：先背 6 張（還不會、沒學過的優先）再考同一批，答對答錯都進複習紀錄
  function study(items, back) {
    const L = items.filter(x => x.zh && x.zh !== '（自填）').map(x => Object.assign({}, x, { id: Learn.idOf(x.id) || x.id, type: 'vocab' }));
    if (!L.length) return toast('這裡沒有可以背的單字');
    App.go('act', { title: '背單字', steps: Learn.memSteps('text', L, { sig: back ? JSON.stringify(back.params || {}) : '', quiz: L.length >= 4, params: { pool: L } }), back });
  }
  // 閱讀與影音的批次收藏只存有釋義的單字，不代替作答、也不改變複習日期。
  function saveWords(items) {
    const n=Learn.saveCards(items);
    WordCards.sync();
    const missing=items.some(it=>!it.zh||it.zh==='（自填）');
    toast(n?`已存 ${n} 張單字卡`+(missing?'，未填中文的字可另外選取。':''):missing?'未填中文的字可以點開後再存。':'這些單字已經存過了。',n?'ok':'');
  }
  function termButton(item) {
    return `<button type="button" data-reader-term="${esc(item.id)}" lang="ja"><b>${JPText.ruby(item.jp,item.kana)}</b></button>`;
  }
  function bindTerms(box,items,lines) {
    const words=new Map(items.map(it=>[it.id,it]));
    box.querySelectorAll('[data-reader-term]').forEach(b=>{
      b.onclick=()=>{
        const item=words.get(b.dataset.readerTerm);
        if(!item)return;
        const row=b.closest('.sf-g[data-l]');
        const line=row&&lines?.[+row.dataset.l];
        const data={...item,zh:item.zh==='（自填）'?'':item.zh};
        if(line?.jp){
          data.ex=line.jp;data.exz=line.zh||'';
          if(data.exw&&!data.ex.includes(data.exw))delete data.exw;
        }
        WordCards.show(data);
      };
    });
  }
  function vocabHTML(voc, label) {
    const { list, items } = voc;
    return `<section class="rd-sec">
        <div class="rd-sech"><h3>📚 ${label || '本文單字'} <small class="muted">${list.length}</small></h3>${list.length ? `<button type="button" class="btn sm primary" data-study>背 ${Math.min(6, list.length)} 張</button><button type="button" class="btn sm" data-all="v">存成字卡</button>` : ''}</div>
        ${list.length ? list.map((v, k) => `<div class="rd-li">${Learn.bar(v.lv, items[k].id)}
          <div class="rd-lih">${termButton(items[k])}${v.n > 1 ? `<small class="muted">出現 ${v.n} 次</small>` : ''}<button type="button" class="rd-say" data-sp="${esc(v.base)}" aria-label="朗讀">🔊</button></div>
          ${pref().r && v.romaji ? `<div class="rd-lik">${esc(v.romaji)}</div>` : ''}
          <div>${esc(v.zh || '（點加入字卡，自己填入中文）')}</div>
          ${window.Loan && Loan.label(v.base, 1) ? `<div class="rd-loan">${esc(Loan.label(v.base, 1))}</div>` : ''}
          ${App.trackBtn(items[k], true)}</div>`).join('') : '<p class="muted rd-tip">沒有找到可列出的單字。</p>'}
      </section>`;
  }

  // 文末：本文片語、本文文法
  function drawExtras(el, S) {
    const box = el.querySelector('.rd-extras'); if (!box) return;
    const A = S.A, text = A.paras.map(p => p.jp).join('\n');
    const all = [].concat(...S.tokens.map((tk, k) => { const off = A.paras.slice(0, k).reduce((n, p) => n + p.jp.length + 1, 0); return tk.map(t => Object.assign({}, t, { i: t.i + off })); }));
    const gram = JPText.findGrammar(text, all, 12, { lv: prof().lv || 'zero' });
    const phr = JPText.findPhrases(text, all, 10);
    const gItem = g => ({ id: g.id, jp: g.pat, kana: '', romaji: '', zh: g.zh, hint: (g.ex && g.ex[0] ? '例：' + g.ex[0] + '（' + (g.ex[1] || '') + '）' : '') + (g.conn ? '｜接續：' + g.conn : ''), source: '📐 文法' });
    const pItem = p => App.wordItem({ jp: p.jp, kana: p.kana, romaji: p.romaji, zh: p.zh, hint: `出自《${A.title}》：${p.sent}`, ex: p.sent || '', exw: p.key || p.jp, from: A.title || '' }, '🧩 片語', 'phrase');
    const mark = (s, a, b) => esc(s.slice(0, a)) + '<mark>' + esc(s.slice(a, b)) + '</mark>' + esc(s.slice(b));
    S.gItems = gram.map(gItem); S.pItems = phr.map(pItem);
    const voc = vocabList([S.titleTk].concat(S.tokens), [A.title].concat(A.paras.map(p => p.jp)), A.title, '📖 閱讀');
    S.vItems = voc.items;
    box.innerHTML = vocabHTML(voc) + `
      <section class="rd-sec">
        <div class="rd-sech"><h3>🧩 本文片語 <small class="muted">${phr.length}</small></h3></div>
        ${phr.length ? phr.map((p, k) => `<div class="rd-li">
          <div class="rd-lih"><b lang="ja">${App.ruby(p.jp, p.kana)}</b><button type="button" class="rd-say" data-sp="${esc(p.jp)}" aria-label="朗讀">🔊</button></div>
          ${p.romaji && pref().r ? `<div class="rd-lik">${esc(p.romaji)}</div>` : ''}
          <div>${esc(p.zh)} <span class="chip">${esc(p.src)}</span></div>
          ${p.sent ? `<div class="rd-src" lang="ja">${p.sent.indexOf(p.key) >= 0 ? mark(p.sent, p.sent.indexOf(p.key), p.sent.indexOf(p.key) + p.key.length) : esc(p.sent)}</div>` : ''}
          ${App.trackBtn(S.pItems[k], true)}</div>`).join('') : '<p class="muted rd-tip">這篇沒有找到常用片語。</p>'}
      </section>
      <section class="rd-sec">
        <div class="rd-sech"><h3>📐 本文文法 <small class="muted">${gram.length}</small></h3>${gram.length ? '<button type="button" class="btn sm" data-all="g">複習這些文法</button>' : ''}</div>
        ${gram.length ? gram.map((g, k) => `<div class="rd-li">${Learn.bar(g.lv, S.gItems[k].id)}
          <div class="rd-lih"><b lang="ja">${esc(g.pat)}</b>${g.count > 1 ? `<small class="muted">出現 ${g.count} 次</small>` : ''}</div>
          <div>${esc(g.zh)}</div>
          ${g.conn ? `<div class="muted rd-small">接續：${esc(g.conn)}</div>` : ''}
          <div class="rd-src" lang="ja">${mark(g.sent, g.hl[0], g.hl[1])}</div>
          ${g.ex && g.ex[0] ? `<div class="muted rd-small" lang="ja">例：${esc(g.ex[0])}　${esc(g.ex[1] || '')}</div>` : ''}
          ${App.trackBtn(S.gItems[k], true)}</div>`).join('') : '<p class="muted rd-tip">這篇沒有找到可列出的文法。</p>'}
      </section>`;
    bindTerms(box,voc.items);
    box.querySelectorAll('[data-sp]').forEach(b => b.onclick = () => App.speak(b.dataset.sp, .85));
    const sb = box.querySelector('[data-study]'); if (sb) sb.onclick = () => study(S.vItems, { route: 'read-article', params: S.A.daily ? { daily: S.A.id } : { doc: String(S.A.id).replace(/^doc:/, '') }, label: '回文章' });
    box.querySelectorAll('[data-all]').forEach(b => b.onclick = () => {
      if(b.dataset.all==='v'){
        saveWords(S.vItems);
        return;
      }
      const items = S.gItems;
      let n = 0; items.forEach(it => { if (!Tracker.has(it.id) && Tracker.add(it, true)) n++; });
      syncTrackBtns(el);
      toast(n ? `📌 已加入 ${n} 筆到複習` : '都已經在複習裡了', n ? 'ok' : '');
    });
  }

  // 理解題＋讀完
  function drawEnd(el, S) {
    const box = el.querySelector('.rd-endbox'); if (!box) return;
    const A = S.A, q = A.q;
    let opts = null;
    if (q) opts = App.shuffle([q[1], q[2], q[3]]);
    box.innerHTML = `${q ? `<section class="rd-sec rd-quiz"><h3>❓ 讀懂了嗎？</h3><p>${esc(q[0])}</p><div class="rd-qopts">${opts.map(o => `<button type="button" class="choice" data-o="${esc(o)}">${esc(o)}</button>`).join('')}</div></section>` : ''}
      <button type="button" class="btn primary block rd-finish">✔ 讀完了</button>`;
    box.querySelectorAll('[data-o]').forEach(b => b.onclick = () => {
      if (S.quiz != null) return;
      S.quiz = b.dataset.o === q[1];
      b.classList.add(S.quiz ? 'ok' : 'ng');
      if (!S.quiz) box.querySelectorAll('[data-o]').forEach(x => { if (x.dataset.o === q[1]) x.classList.add('ok'); });
      App.toast(S.quiz ? '⭕ 答對了！' : '❌ 再看一次文章吧', S.quiz ? 'ok' : '');
    });
    box.querySelector('.rd-finish').onclick = () => finish(S);
  }
  function finish(S) {
    const A = S.A;
    if (A.q && S.quiz == null) { toast('先回答上面的問題吧'); const q = document.querySelector('.rd-quiz'); if (q) q.scrollIntoView({ behavior: (window.Game && Game.reduced && Game.reduced() ? 'auto' : 'smooth'), block: 'center' }); return; }
    const stars = Math.max(1, Math.min(3, 1 + (S.tapped > 0 ? 1 : 0) + (A.q ? (S.quiz ? 1 : 0) : (S.tapped > 2 ? 1 : 0))));
    const r = App.reward('read:' + A.id, stars, '閱讀');
    const st = ST(); st.done[A.id] = Math.max(st.done[A.id] || 0, stars); if (A.daily) st.lastDay = App.today(); App.save();
    try { document.dispatchEvent(new CustomEvent('readdone', { detail: { id: A.id, stars } })); } catch (e) { }
    let next = null;
    if (A.daily) {
      const same = READING.daily.filter(a => a.lv === A.lv);
      const n = same.find(a => !st.done[a.id] && a.id !== A.id) || same[(same.findIndex(a => a.id === A.id) + 1) % same.length];
      if (n && n.id !== A.id) next = { label: '下一篇 ➜', route: 'read-article', params: { daily: n.id } };
    }
    App.showResult({
      title: '讀完了！', stars, gained: r && r.gained,
      note: `<p class="muted">${S.tapped ? `查了 ${S.tapped} 個詞。` : '下次試著點不懂的詞，查一查會多一顆星。'}${A.q ? (S.quiz ? '理解題答對！' : '理解題沒答對，可以再讀一次。') : ''}</p>`,
      back: { label: '回閱讀', route: 'read' }, next
    });
  }

  document.addEventListener('profilechange', () => { try { const m = document.getElementById('main'); if (m && /route-read$/.test(m.className)) App.render(); } catch (e) { } });

  // 首頁用：今日每日短文已讀完 → true
  function todayDone() {
    try {
      const t = READING.pick(lvNow(), App.today());
      return !!(t && ST().done[t.id]);
    } catch (e) { return false; }
  }

  window.Reader = { sectTabs, bindSect, tokensHTML, wordCard, syncTrackBtns, vocabList, vocabHTML, saveWords, termButton, bindTerms, study, parseFuri, applyFuri, lvBadge, pref, setPref, saveDoc, readShare, todayDone };
})();
