/* 查（路由 lookup，導覽 3）：一個搜尋框跨「手冊句子、MIND 單字與文法、外來語、我的文章與歌曲」＋導引（js/nav.js：🆘 緊急、為你推薦、全部功能、功能搜尋置頂）。
   依賴：App、Phrasebook（js/phrasebook.js，⭐ 必備＋🆘 緊急句、大字出示）、Phrase（羅馬字）。
   其他資料搜尋時才載入：SCENES（data/scenes-*.js）、冒險世界 WORLD（data/world，京阪等地名・景點・店內句子）、MIND（data/mind/grammar.js、lex-n*.js）、LOAN（data/loan.js）；
   我的文章／歌曲直接讀 IndexedDB 索引（docs:index、songs:index），不必先載入 reader／songs。
   旅遊：🆘 緊急置頂、常用句點一下就全螢幕大字（給店員看）；冷啟動 → 查 → 點句子＝2 步，打字搜尋＝3 步。
   樣式 css/lookup.css（前綴 lk-）。 */
(function () {
  'use strict';
  const esc = App.esc;
  const edited = w => w.origin==='self' || w.origin==='mixed';
  const catalogCredits = rows => [...new Set(rows.map(w => w.attribution || (w.origin==='self'?'本站自編':w.origin==='mixed'?'JMdict／Tomoshi；本站自編':'JMdict／Tomoshi')))].join('；');
  const SCN = ['data/scenes-1.js', 'data/scenes-2.js', 'data/scene-ext.js'];
  const LVS = ['N5', 'N4', 'N3', 'N2', 'N1'];
  const UI = { q: '' };
  let CATALOG = {q:'',rows:[],busy:false,error:false};
  let catalogRequest=0;
  // 沒下載完整詞典又斷網：改查預存的離線常用詞（data/travel-dict.js，和延伸詞典同一份來源）
  function searchLite(q) {
    return load('data/travel-dict.js').then(() => {
      const n = norm(q), h = toHira(n), out = [];
      (window.TRAVEL_DICT || []).forEach(a => {
        const j = norm(a[0]), k = toHira(norm(a[1])), zs = a[2].split(/[；;、，]/).map(norm);
        const s = j === n || k === h ? 0 : zs.includes(n) ? 1 : j.startsWith(n) || k.startsWith(h) ? 2 : n.length > 1 && (j.includes(n) || a[2].includes(n)) ? 3 : 9;
        if (s < 9) out.push([s, { jp: a[0], kana: a[1], zh: a[2], lv: a[3], id: a[4], origin: a[5] || '', common: true, key: j }]);
      });
      return out.sort((a, b) => a[0] - b[0] || a[1].jp.length - b[1].jp.length).slice(0, 12).map(x => x[1]);
    }).catch(() => []);
  }
  function searchCatalog(value, refresh) {
    const q=value.trim(), request=++catalogRequest;
    CATALOG={q,rows:[],bases:[],busy:!!q,error:false};
    if(!q)return;
    App.loadScript('js/dict-catalog.js').then(()=>DictCatalog.search(q,40)).then(async rows=>{
      if(request!==catalogRequest)return;
      if(rows.length || !DictCatalog.searchParts)return {rows};
      // 變化後的動詞：先找原形，找到就不把字拆開猜
      const bases=DictCatalog.bases ? (await DictCatalog.bases(q,3)).map(w=>({...w,cat:1,base:1,seg:q})) : [];
      if(bases.length)return {rows:[],bases};
      if(request!==catalogRequest || findSplit(q).length)return {rows:[],noBase:true};   // 名詞＋動詞都認得，不必再拆
      CATALOG.noBase=true;
      const parts=await DictCatalog.searchParts(q,40);
      return {...parts,mode:parts.rows.length?'parts':''};
    }).then(result=>{
      if(request!==catalogRequest || !result)return;
      CATALOG={q,...result,busy:false,error:!!result.partial};refresh();
    }).catch(()=>{
      return searchLite(q).then(rows=>{
        if(request!==catalogRequest)return;
        CATALOG={q,rows,busy:false,error:true,lite:true};refresh();
      });
    });
  }
  function catalogHTML(raw, few, seen, covered) {
    if(CATALOG.q!==raw)return '';
    if(CATALOG.mode==='parts'&&covered)return '';   // V3.43.0 U17：整串已由單字（活用）或文法解釋，不再硬拆成碎片（食べました→真下）
    const dup=new Set((seen||[]).map(w=>w.jp+'|'+(w.kana||w.jp)));   // V3.36.3：上方「單字」已列的詞不再重列
    const all=CATALOG.rows.filter(w=>!dup.has(w.jp+'|'+(w.kana||w.jp)));
    if(!CATALOG.busy&&!CATALOG.error&&!CATALOG.rows.length&&few)return ''; // 已有基本詞結果時避免重複空區塊
    const rows=CATALOG.all?all:all.slice(0,few?3:12), hid=all.length-rows.length;
    return `<section class="lk-catalog"><h2 class="lk-h">📚 ${App.bi(CATALOG.mode==='parts'?'品名／句子中的詞':CATALOG.lite&&rows.length?'離線常用詞':'延伸詞典')}<small>更多相關詞</small></h2>${CATALOG.mode==='parts'?`<p class="lk-tip">找不到完整品名或句子。以下是其中可辨識的詞，並非完整品名翻譯。${CATALOG.unmatched?.length?` 尚未辨識：${esc(CATALOG.unmatched.join('、'))}。`:''}${CATALOG.truncated?' 內容較長，僅解析部分。':''}${CATALOG.partial?' 部分詞庫未載入，結果可能不完整。':''}</p>`:''}${CATALOG.lite&&(rows.length||few)?`<p class="lk-tip" role="status">現在連不到完整詞典，先查這台裝置裡存好的詞。<button type="button" class="btn sm" data-catalog-retry>重新查詢</button> <button type="button" class="btn sm" data-catalog-offline>下載離線包</button></p>`:CATALOG.error?'<p><button type="button" class="btn sm" data-catalog-retry>重新查詢</button> <button type="button" class="btn sm" data-catalog-offline>查看離線準備</button></p>':''}
      ${rows.length ? `<div class="lk-list">${rows.map(w=>`<button type="button" class="lk-w" data-catalog="${key(w)}">${Learn.bar(w.lv, w.id || '')}<b lang="ja">${App.ruby(w.jp, w.kana)}</b><span class="zh${zhLong(w.zh) ? ' wide' : ''}">${esc(w.zh)}</span>${/[。？！?!]$|ください$|ますか$|ません$|ました$|ませ$|でしょうか$/.test(w.jp)?'<span class="chip lk-kind" title="完整的固定說法（寒暄、客套、叮嚀），不是可拆開的單字">💬 慣用說法</span>':''}${w.work?'<span class="chip lk-work" title="工作專業術語：一般學習不必背">專業</span>':''}${edited(w)?'<span class="chip lk-work" title="含本站自編補充（AI 協助），尚未經人工審校；請對照其他來源">⚠ 自編・未審</span>':''}${App.Notes&&App.Notes.get(w)?'<span class="chip" title="有我的備註">📝</span>':''}</button>`).join('')}</div>${hid>0?`<button type="button" class="lk-all" data-catalog-more>看全部 ${CATALOG.rows.length} 筆相關詞（含同系列）</button>`:''}<p class="lk-tip">${esc(catalogCredits(rows))}${rows.some(edited)?'；標「自編・未審」的含本站自編補充、尚未經人工審校':''}・CC BY-SA 4.0。未標級數的詞不推定日檢等級。</p>` :
        CATALOG.lite&&few?'':`<p class="lk-tip" role="status">${CATALOG.busy?'正在查延伸詞典…':CATALOG.error?'延伸詞典暫時無法載入（可能是網路中斷）。上方既有詞庫仍可用，或按「重試」。':'延伸詞典沒有符合的詞，試試辭書形、完整讀音或中文詞義。商品名或整句中若有已收錄詞，會另列出可辨識的部分。'}</p>${!CATALOG.busy&&!CATALOG.error?`<p class="lk-tip"><a href="https://ja.wiktionary.org/wiki/${encodeURIComponent(raw)}" target="_blank" rel="noopener noreferrer">到維基詞典查此詞（外部網站）</a> · <a href="https://github.com/vienkstudio/Japanese-Adventure/issues/new?title=${encodeURIComponent('缺詞回報：'+raw)}" target="_blank" rel="noopener noreferrer">回報缺詞（GitHub，需登入）</a><small>外部結果未經本站審校；回報請補上原句與預期意思。</small></p>`:''}`}</section>`;
  }
  // V3.43.2 使用者：搜尋結果點單字不再跳到辭典頁，先在原地開小卡；要看完整說明再進去
  const WMAP = {};
  function wordCard(w) {
    if (!w) return;
    const { jp, kana, zh, lv } = w;
    const id = (w.id && Learn.idOf(w.id)) || Learn.idOf({ jp, kana }, 'vocab');
    const item = { id, jp, kana, zh, lv, type: 'vocab', source: w.id ? '辭典' : '常用詞' };
    const actions = [{ label: '聽讀音', keepOpen: true, onClick: () => App.speak(kana || jp) }];
    if (w.id) actions.push({ label: '完整說明 ›', onClick: () => App.go('kb-page', { id: w.id }) });
    actions.push({ label: '關閉' });
    App.modal(`<h2 class="wh">${Learn.bar(lv, id)}<span lang="ja">${App.ruby(jp, kana)}</span></h2><p class="mean">${esc(zh || '')}</p>
      <div class="wh-act">${App.trackBtn(item)}${App.noteBtn ? App.noteBtn(item, () => wordCard(w)) : ''}</div>${App.strokeFold(jp)}`, actions);
  }
  function catalogCard(w) {
    if(!w)return;
    const source=w.attribution || (w.origin==='self'?'本站自編（AI協助，待審核）':w.origin==='mixed'?'JMdict © EDRDG／Tomoshi 繁體中文 © Y1Z；本站自編補充（AI協助，待審核）':'JMdict © EDRDG／Tomoshi 繁體中文 © Y1Z');
    const item={...w,source:'延伸詞典・'+source,hint:source+'・CC BY-SA 4.0'};
    const KD=window.VocabOverlay&&VocabOverlay.KIND&&w.kind?VocabOverlay.KIND[w.kind]:null;
    App.modal(`<h2 class="wh">${Learn.bar(w.lv, w.id || '')}<span lang="ja">${App.ruby(w.jp, w.kana)}</span></h2><p class="mean">${esc(w.zh)}</p>
      ${KD||w.family?`<p class="lk-relation">${KD?`${KD[0]} ${esc(KD[1])}`:''}${KD&&w.family?'・':''}${w.family?esc(w.family)+(w.relation&&w.relation!==w.family?'・'+esc(w.relation):''):''}</p>`:''}
      ${w.exampleJp?`<p class="lk-relation">例句：<span lang="ja">${esc(w.exampleJp)}</span>${w.exampleZh?'<br>'+esc(w.exampleZh):''}</p>`:''}
      <div class="wh-act">${App.trackBtn(item)}${App.noteBtn?App.noteBtn(w,()=>catalogCard(w)):''}</div>
      <p class="muted">來源：${esc(source)}・CC BY-SA 4.0。<a href="data/dictionary/README.md" target="_blank" rel="noopener">來源與授權</a></p>`,
      [{label:'聽讀音',keepOpen:true,onClick:()=>App.speak(w.kana || w.jp)},{label:'關閉'}]);
  }

  /* ---------- 載入（同一檔只載一次；失敗不擋搜尋） ---------- */
  const P = {};
  const load = src => P[src] || (P[src] = App.loadScript(src).catch(() => { }));
  const seq = list => list.reduce((p, s) => p.then(() => load(s)), Promise.resolve());
  let more = null;   // 搜尋需要的資料：第一次打字才開始載
  function loadMore(onEach) {
    if (more) return more;
    const tick = () => { try { onEach(); } catch (e) { } };
    return (more = Promise.all([
      seq(SCN).then(tick),
      load('data/mind/grammar.js').then(() => { GRAM = null; tick(); }),
      load('data/loan.js').then(tick),
      Promise.all(LVS.map(l => load('data/mind/lex-' + l.toLowerCase() + '.js').then(() => { delete WORDS[l]; tick(); }))),
      mine().then(tick),
      // 冒險世界：地區索引＋各地區店家（京阪地名、景點、店內句子）；搜尋時才載
      load('data/world/index.js').then(() => { const pb = PB(); return pb && pb.loadWorld ? pb.loadWorld() : seq(worldFiles()); }).then(() => { PL = null; tick(); })
    ]));
  }

  /* ---------- 正規化 ---------- */
  const toHira = s => String(s || '').replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
  const toKata = s => String(s || '').replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x60));
  // 長音符號羅馬字（kōhī、tōkyō）先展開成 koohii、toukyou，才會走羅馬字比對（R10 colloquial／R11 language L5）
  const DEMAC = { ā: 'aa', ī: 'ii', ū: 'uu', ē: 'ee', ō: 'ou', â: 'aa', î: 'ii', û: 'uu', ê: 'ee', ô: 'ou' };
  const demac = s => String(s || '').toLowerCase().replace(/[āīūēōâîûêô]/g, c => DEMAC[c]);
  // 手冊句子的羅馬字索引可能寫 koohii 或 kouhii：ō 兩種展開都查，合併結果
  const pbFind = (pb, raw) => { const a = pb.search(demac(raw)); if (!/[ōô]/i.test(raw)) return a; const b = pb.search(String(raw).toLowerCase().replace(/[ōô]/g, 'oo').replace(/[āīūēâîûê]/g, c => DEMAC[c])); const seen = new Set(a.map(x => x.jp || JSON.stringify(x))); return a.concat(b.filter(x => !seen.has(x.jp || JSON.stringify(x)))); };
  const norm = s => demac(String(s || '').toLowerCase().normalize('NFC')).normalize('NFKC').replace(/[\s'’\-・。、！？!?〜~～「」（）()]/g, '');
  const isAscii = s => /^[\x00-\x7f]+$/.test(s);
  const MAC = { ā: 'a', ī: 'i', ū: 'u', ē: 'e', ō: 'o' };
  const romN = s => String(s || '').toLowerCase().replace(/[āīūēō]/g, c => MAC[c]).replace(/[^a-z]/g, '').replace(/([aiueo])\1+/g, '$1').replace(/ou/g, 'o');
  const rom = k => { try { return window.Phrase && Phrase.romaji ? Phrase.romaji(k) : ''; } catch (e) { return ''; } };

  /* ---------- MIND 單字／文法 ---------- */
  const WORDS = {};
  const jp0 = s => window.Learn && Learn.jp0 ? Learn.jp0(s) : (String(s).split(/[;；]/)[0].replace(/[（(][^）)]*[）)]/g, '').replace(/[〜～]/g, '').trim()) || s;   // 全站同一份清理（js/learn.js lexForm）
  function words(lv) {
    if (WORDS[lv]) return WORDS[lv];
    const raw = window.MIND && MIND.lex && MIND.lex[lv]; if (!raw) return [];
    return (WORDS[lv] = raw.map((a, i) => {
      const jp = jp0(a[0]), kana = String(a[1] || '').replace(/\s*[（(].*?[）)]/g, '') || jp;
      return { id: 'w:' + lv + ':' + i, lv, jp, kana, pos: a[3] || '', grp: a[4] || '', zh: a[2] || '', core: !!a[7], nj: norm(jp), nk: toHira(norm(kana)), r: null };
    }));
  }
  let GRAM = null;
  const grams = () => GRAM || (GRAM = ((window.MIND && MIND.gram) || []).map(g => ({ id: g.id, lv: g.lv, jp: g.pat, zh: g.zh || '', nj: norm(g.pat) })));
  // V3.36.0 文法依語言單位類別標示（MIND 的 cat → 助詞／連接・逆接／敬語…）
  const GCAT = { '助詞': '🔗 助詞', '主題提示': '🔗 助詞', '敬語': '🙇 敬語', '授受': '🙇 授受', '逆接讓步': '➰ 逆接', '原因理由': '➰ 原因', '條件假設': '➰ 條件', '時間先後': '➰ 時間', '列舉舉例': '➰ 列舉', '附帶同時': '➰ 同時' };
  const gcat = id => { const g = ((window.MIND && MIND.gram) || []).find(x => x.id === id); const k = g && GCAT[g.cat]; return k ? `<span class="chip lk-kind" title="${esc(g.cat)}">${k}</span>` : (g && g.cat ? `<span class="chip lk-kind">🧩 ${esc(g.cat)}</span>` : ''); };
  const lvI = l => { const i = LVS.indexOf(l); return i < 0 ? 9 : i; };
  function findWords(q, qh, qa, n) {
    const out = [];
    LVS.forEach(lv => words(lv).forEach(w => {
      let s = 9;
      if (w.nj === q || w.nk === qh) s = 0;
      else if (w.nj.startsWith(q) || w.nk.startsWith(qh)) s = 1;
      // 短的純假名（くま、いち）只算整詞或開頭相同：字中間命中（悪魔 あくま、飽くまで）會蓋掉延伸詞典裡真正的詞（熊）
      else if ((w.nj.includes(q) || (qh.length > 1 && w.nk.includes(qh))) && !(qh.length <= 3 && /^[ぁ-ゖー]+$/.test(qh))) s = 3;
      else if (!qa && w.zh.includes(q)) s = w.zh.split(/[；;、，]/).some(z => norm(z) === q) ? 1 : 2;
      else if (qa && q.length >= 3) { if (w.r == null) w.r = romN(rom(w.kana)); const r = romN(q); if (w.r === r) s = 1; else if (w.r.startsWith(r)) s = 2; }
      if (s < 9) out.push([s - (w.core ? 0.5 : 0) + lvI(lv) * 0.1, w]);
    }));
    return out.sort((a, b) => a[0] - b[0]).slice(0, n).map(x => x[1]);
  }

  /* ---------- 變化還原（js/deinflect.js）：查「食べられなかった」找得到 食べる ---------- */
  // 全部級數的詞（由淺到深、核心詞在前）；詞庫還在載入時先用已經有的
  let ALLW = { n: -1, all: [], infl: [] };
  function allWords() {
    const L = LVS.map(words), n = L.reduce((a, x) => a + x.length, 0);
    if (ALLW.n !== n) { const all = [].concat(...L.map(x => x.filter(w => w.core).concat(x.filter(w => !w.core)))); ALLW = { n, all, infl: all.filter(w => /^(v|i|na)$/.test(w.pos) || w.grp === 's') }; BASE = { q: null }; }
    return ALLW;
  }
  // 變化後的字 → [原形…]（via＝中文說明，seg＝輸入裡變化的那一段）
  let BASE = { q: null };
  const mkBase = (l, seg, n) => { const max = l.length ? l[0].s.length : 0, seen = new Set(); return l.filter(x => x.s.length === max && ![x.w.jp, x.zh].some(k => seen.has(k)) && seen.add(x.w.jp).add(x.zh)).slice(0, n).map(x => Object.assign({}, x.w, { via: x.zh, seg, base: 1, state: x.state })); };
  function findBase(raw) {
    const D = window.Deinflect, W = allWords(); if (!D) return [];
    if (BASE.q !== raw) BASE = { q: raw, r: mkBase(D.find(raw, W.infl), raw.trim(), 3) };
    return BASE.r;
  }
  // 整句是「名詞＋變化後的動詞」：兩個都列（おなかすいた → お腹、空く）
  function findSplit(raw) {
    const D = window.Deinflect, p = D && D.split(raw, allWords().all);
    return p ? [Object.assign({}, p.noun, { base: 1 })].concat(mkBase(p.hits, p.seg, 2)) : [];
  }
  /* ---------- 詞庫沒收的常用詞（交通 IC 卡、水果…）：補在這裡，查得到、可發音 ---------- */
  const EXTRA = [
    { jp: 'スイカ', kana: 'すいか', zh: '西瓜；Suica（JR 東日本的交通 IC 卡，搭車、便利商店付款）', al: ['suica', 'suika', 'スイカ', 'すいか', '西瓜', 'ic卡', '交通卡', '悠遊卡'] },
    { jp: '西瓜', kana: 'すいか', zh: '西瓜（水果）', al: ['西瓜', 'すいか', 'suika'] },
    { jp: 'ICカード', kana: 'あいしーかーど', zh: '交通 IC 卡（Suica、ICOCA、PASMO…）', al: ['icカード', 'ic卡', '交通卡', '悠遊卡', 'icoca', 'pasmo', 'suica'] }
  ].map(x => Object.assign(x, { nal: x.al.map(a => norm(a)) }));
  const findExtra = q => EXTRA.filter(x => x.nal.some(a => a === q || (q.length >= 2 && a.startsWith(q))));
  function findGram(q, qa, n) {
    if (qa) return [];
    const out = [];
    grams().forEach(g => {
      let s = 9;
      if (g.nj === q) s = 0; else if (g.nj.includes(q)) s = 1; else if (g.zh.includes(q)) s = 2;
      if (s < 9) out.push([s + lvI(g.lv) * 0.1, g]);
    });
    return out.sort((a, b) => a[0] - b[0]).slice(0, n).map(x => x[1]);
  }

  /* ---------- 冒險世界地名：地區、街區、景點、店家（data/world，搜尋時才載） ---------- */
  const worldFiles = () => { const W = window.WORLD; return W && W.regions ? [].concat(...W.regions.map(r => (r.files || []).map(f => 'data/world/' + f + '.js'))) : []; };
  let PL = null;
  function places() {
    if (PL) return PL;
    const W = window.WORLD; if (!W || !W.regions) return [];
    const out = [], seen = new Set();
    const rn = id => { const r = W.regions.find(x => x.id === id); return r ? r.name : ''; };
    const add = (o, sub) => {
      if (!o || !o.jp) return; const k = o.jp + '|' + (o.name || ''); if (seen.has(k)) return; seen.add(k);
      const kana = String(o.kana || '').replace(/[・\s]/g, '');
      out.push({ jp: o.jp, kana: o.kana || '', zh: o.name || o.zh || '', icon: o.icon || '📍', sub, tip: o.tip || o.desc || '', say: o.say && o.say.jp ? o.say : null,
        nj: norm(o.jp), nk: toHira(norm(kana)), nz: norm(o.name || ''), r: null });
    };
    W.regions.forEach(r => add(r, '地區'));
    Object.values(W.districts || {}).forEach(d => {
      add(d, rn(d.region) + '・街區');
      Object.values(d.places || {}).forEach(p => { if (p && (p.type === 'spot' || p.type === 'gate')) add(p, [rn(d.region), d.name].filter(Boolean).join('・')); });
    });
    Object.values(W.shops || {}).forEach(s => {
      const d = (W.districts || {})[Object.keys(W.districts || {}).find(k => (W.districts[k].places && Object.values(W.districts[k].places).some(p => p && p.shop === s.id))) || ''];
      add(s, [rn(s.region), d && d.name].filter(Boolean).join('・'));
    });
    return (PL = out);
  }
  function findPlace(q, qh, qa, n) {
    const out = [];
    places().forEach(p => {
      let s = 9;
      if (qa) {
        if (q.length < 3) return;
        if (p.r == null) p.r = romN(rom(p.kana || p.jp));
        const r = romN(q);
        if (p.r === r) s = 0; else if (p.r.startsWith(r)) s = 1; else if (r.length >= 4 && p.r.includes(r)) s = 2;
      } else if (p.nj === q || p.nz === q || (p.nk && p.nk === qh)) s = 0;
      else if (p.nj.startsWith(q) || p.nz.startsWith(q) || (p.nk && p.nk.startsWith(qh))) s = 1;
      else if (p.nj.includes(q) || p.nz.includes(q) || (qh.length > 1 && p.nk.includes(qh))) s = 2;
      if (s < 9) out.push([s + (p.sub === '地區' ? -0.5 : 0) + p.jp.length / 100, p]);
    });
    return out.sort((a, b) => a[0] - b[0]).slice(0, n).map(x => x[1]);
  }

  /* ---------- 外來語 LOAN ---------- */
  let LKEYS = null;
  function findLoan(q, qa, n) {
    const L = window.LOAN; if (!L) return [];
    if (!LKEYS) LKEYS = Object.keys(L).filter(k => L[k][0] !== 'ja');
    const qk = toKata(q), out = [];
    for (const k of LKEYS) {
      const e = L[k], src = String(e[1] || '').toLowerCase();
      let s = 9;
      if (k === qk) s = 0; else if (!qa && qk.length >= 2 && k.includes(qk)) s = 1;
      else if (qa && q.length >= 3 && src.replace(/[^a-z]/g, '').includes(q)) s = src === q ? 0 : 2;
      if (s < 9) out.push([s + k.length / 100, k]);
    }
    return out.sort((a, b) => a[0] - b[0]).slice(0, n).map(x => ({ jp: x[1], o: window.Loan ? Loan.get(x[1]) : null, e: L[x[1]] }));
  }

  /* ---------- 我的文章與歌曲（IndexedDB 索引） ---------- */
  let MINE = { docs: [], songs: [] }, mineP = null;
  const mine = () => mineP || (mineP = Promise.all([App.idb.get('docs:index'), App.idb.get('songs:index')])
    .then(([d, s]) => { MINE = { docs: Array.isArray(d) ? d : [], songs: Array.isArray(s) ? s : [] }; })
    .catch(() => { }));
  const plain = s => String(s || '').replace(/｜([^｜《》\n]+)《[^《》\n]+》/g, '$1');
  function findMine(q, n) {
    const hit = t => norm(plain(t)).includes(q) || toHira(norm(plain(t))).includes(toHira(q));
    return MINE.songs.filter(x => hit(x.title)).map(x => ({ k: x.cat ? 'video' : 'song', id: x.id, t: plain(x.title) }))
      .concat(MINE.docs.filter(x => hit(x.title)).map(x => ({ k: 'doc', id: x.id, t: plain(x.title) }))).slice(0, n);
  }

  /* ---------- 畫面 ---------- */
  let KEYS = [], HOTK = [];
  const key = w => { KEYS.push(w); return KEYS.length - 1; };
  const PB = () => window.Phrasebook || null;
  const romOf = w => { const pb = PB(); return pb && pb.showRom && pb.showRom() && pb.romOf ? pb.romOf(w) : ''; };
  function phRow(w) {
    const k = key(w), rm = romOf(w);
    return `<button type="button" class="lk-ph" data-big="${k}" aria-label="${esc(w.zh)}：放大給店員看">
      <span class="t"><b lang="ja">${App.ruby(w.jp, w.kana)}</b>${rm ? `<small class="rm">${esc(rm)}</small>` : ''}<span class="zh">${esc(w.zh)}</span></span><span class="go" aria-hidden="true">📢</span></button>`;
  }
  // 地名列：點一下全螢幕大字（給司機、站員看）；景點附一句現場用得到的話
  function plRow(p) {
    const k = key({ jp: p.jp, kana: p.kana, zh: p.zh }), rm = romOf({ jp: p.jp, kana: p.kana });
    return `<button type="button" class="lk-ph lk-pl" data-big="${k}" aria-label="${esc(p.zh)}：放大給對方看">
      <span class="t"><b lang="ja">${esc(p.icon)} ${App.ruby(p.jp, p.kana)}</b>${rm ? `<small class="rm">${esc(rm)}</small>` : ''}<span class="zh">${esc(p.zh)}<small> ・${esc(p.sub)}</small></span></span><span class="go" aria-hidden="true">📢</span></button>` +
      (p.say ? phRow({ jp: p.say.jp, kana: p.say.kana || '', zh: p.say.zh || '' }) : '');
  }
  const zhLong = t => String(t || '').length > 12;   // V3.36.3：長中文釋義另起一行，不擠在讀音旁邊
  const lvB = lv => lv ? `<span class="lv-b ${String(lv).toLowerCase()}">${esc(lv)}</span>` : '';

  // 旅遊常用句（點一下就大字）：從手冊 ⭐ 必備挑
  const QUICK = ['袋はいりません。', 'これください。', 'これはいくらですか。', 'カードで払えますか。', 'トイレはどこですか。', '免税できますか。'];
  const quick = n => { const pb = PB(); if (!pb || !pb.MUST) return []; return QUICK.map(j => pb.MUST.find(w => w.jp === j)).filter(Boolean).slice(0, n); };

  const TRIP = [['🚃', '交通', 'c', 'move'], ['🏨', '住宿', 'c', 'stay'], ['🥜', '過敏', 's', '過敏'], ['🛂', '遺失', 's', 'なくしました'], ['🚻', '廁所', 's', '廁所'], ['💧', '喝水', 's', 'お水']];
  // 搜尋框範例依目的（第一個目的優先）
  const HINT = '中文、日文或羅馬字';   // V3.36.3：375 寬不截字（備註也查得到）
  // 功能卡（js/nav.js 的 NAV.TOOLS）：data-nv＝工具 id；推薦卡第 4 格「上次用的」帶參數（data-last）
  const NV = () => window.NAV || null;
  const navCard = (t, cls) => `<button type="button" class="lk-tool${cls ? ' ' + cls : ''}" data-nv="${esc(t.id)}"${t.last ? ' data-last="1"' : ''}><span class="i" aria-hidden="true">${esc(t.icon)}</span><span><b>${esc(t.name)}</b><small>${esc(t.last ? t.lastTxt || '上次用的' : t.desc)}</small></span></button>`;
  function home() {
    const p = App.profile(), gs = p.goals && p.goals.length ? p.goals : ['travel'], travel = gs[0] === 'travel', N = NV();
    const q = travel ? quick(gs.length > 2 ? 3 : 4) : [];
    // 🧳 旅途中：急用的分類一鍵直達手冊（緊急、交通、住宿、過敏、遺失、廁所、喝水）
    const trip = `<h2 class="lk-h">🧳 旅途中<small>急用的句子一鍵打開</small></h2><div class="lk-trip" role="group" aria-label="旅途中常用">${TRIP.map(([i, n, k, v]) => `<button type="button" data-pb${k}="${esc(v)}"><span aria-hidden="true">${i}</span>${esc(n)}</button>`).join('')}</div>`;
    const travelH = (travel ? trip : '') + (q.length ? `<h2 class="lk-h">💬 常用句<small>點一下放大給店員看</small></h2><div class="lk-list">${q.map(phRow).join('')}</div>` : '');
    return travelH;   // 辭典在「學習」；緊急在頂列 🆘
  }
  // 搜尋結果最上面：功能命中（≤3）；其他功能命中排在內容後面
  function navHits(raw) {
    const N = NV(); if (!N) return { top: '', more: '' };
    const r = N.search(raw);
    const top = r.top.slice(0, 2), rest = r.top.slice(2).concat(r.more);
    return {
      pills: top.length ? `<div class="lk-pills" role="group" aria-label="要找的功能"><span>🧭 要找：</span>${top.map(t => `<button type="button" class="lk-pill" data-nv="${esc(t.id)}">${esc(t.icon)} ${esc(t.name)} ›</button>`).join('')}</div>` : '',
      top: '',
      more: rest.length ? `<h2 class="lk-h">🧭 相關功能</h2><div class="lk-list">${rest.slice(0, 4).map(t => navCard(t, 'lk-row')).join('')}</div>` : ''
    };
  }

  /* ---------- 文法句型（日檢，依級數）／敬語・商務句型（商務）：查頁內的精簡清單，一次 ≤12 個 ---------- */
  const BIZF = ['data/biz/units-1.js', 'data/biz/units-2.js', 'data/biz/units-3.js', 'data/biz/units-4.js'];
  const GV = { lv: '', tab: 'keigo', n: 12 };
  const exOf = ex => !ex ? [] : Array.isArray(ex) && typeof ex[0] === 'string' ? [[ex[0], ex[1] || '']] : Array.isArray(ex) ? ex.map(x => Array.isArray(x) ? x : x && x.jp ? [x.jp, x.zh || ''] : null).filter(Boolean) : [];
  const gOf = g => ({ pat: g.pat, zh: g.zh, conn: g.conn, ex: exOf(g.ex), id: g.id, lv: g.lv, note: g.note });
  function gramList(view) {
    const G = (window.MIND && MIND.gram) || [];
    if (view === 'gram') return G.filter(g => g.lv === (GV.lv || 'N5')).slice().sort((a, b) => (a.ord || 0) - (b.ord || 0)).map(gOf);
    if (GV.tab === 'keigo') return G.filter(g => g.cat === '敬語').slice().sort((a, b) => lvI(a.lv) - lvI(b.lv) || (a.ord || 0) - (b.ord || 0)).map(gOf);
    const out = [], seen = new Set();
    ((window.BIZ && BIZ.units) || []).forEach(u => (u.grammar || []).forEach(g => {
      if (!g || !g.pat || seen.has(g.pat)) return; seen.add(g.pat);
      out.push({ pat: g.pat, zh: g.zh, conn: g.conn, ex: exOf(g.ex), id: g.gid && G.some(x => x.id === g.gid) ? g.gid : '', lv: u.lv, unit: [u.icon, u.title].filter(Boolean).join(' ') });
    }));
    return out;
  }
  function gramRow(g) {
    return `<details class="lk-g"><summary>${Learn.bar(g.lv, g.id || '')}<b lang="ja">${esc(g.pat)}</b><span class="zh">${esc(g.zh || '')}</span>${gcat(g.id)}</summary>
      <div class="lk-gd">${g.conn ? `<p><small>接續</small> ${esc(g.conn)}</p>` : ''}${g.ex.slice(0, 2).map(e => `<p class="ex"><span lang="ja">${esc(e[0])}</span><small>${esc(e[1] || '')}</small></p>`).join('')}${g.note ? `<p class="nt">💡 ${esc(g.note)}</p>` : ''}${g.unit ? `<p class="nt">出自商務情境：${esc(g.unit)}</p>` : ''}${g.id ? `<button type="button" class="lk-all" data-kb="${esc(g.id)}">完整說明與例句 ›</button>` : ''}</div></details>`;
  }
  function gramView(view) {
    const isG = view === 'gram';
    if (isG) { const l = String(App.profile().lv || '').toUpperCase(); GV.lv = LVS.includes(l) ? l : 'N5'; }   // V3.48.0 級數只看左上角
    const all = gramList(view), list = all.slice(0, GV.n);
    const tabs = isG ? ''
      : [['keigo', '🙇 敬語'], ['biz', '💼 商務句型']].map(([k, n]) => `<button type="button" class="lk-tab${GV.tab === k ? ' on' : ''}" data-gt="${k}" aria-pressed="${GV.tab === k}">${n}</button>`).join('');
    return `<h1 class="lk-title">${isG ? '📗 ' + GV.lv + ' 文法句型' : '🙇 敬語・商務句型'}<small>${all.length ? all.length + ' 個・點一下看接續與例句' : ''}</small></h1>
      ${tabs ? `<div class="lk-tabs" role="group" aria-label="分類">${tabs}</div>` : ''}
      ${list.length ? `<div class="lk-list">${list.map(gramRow).join('')}</div>` : `<p class="lk-tip">⏳ 載入中…</p>`}
      ${all.length > list.length ? `<button type="button" class="lk-all" data-gmore="1">再顯示 ${Math.min(12, all.length - list.length)} 個（共 ${all.length}）</button>` : ''}`;
  }
  function renderGram(el, view) {
    el.innerHTML = `<section class="lk" id="lk-g"></section>`;
    const box = el.querySelector('#lk-g');
    const paint = () => { if (box.isConnected) box.innerHTML = gramView(view); };
    paint();
    Promise.all([load('data/mind/grammar.js')].concat(view === 'keigo' ? [seq(BIZF)] : [])).then(paint);
    el.querySelectorAll('.lk-tools [data-tool],.lk-tools [data-pbc]').forEach(b => b.onclick = () => { const t = b.dataset.tool; if (b.dataset.pbc) App.go('phrasebook', { cat: b.dataset.pbc }); else if (t === 'dict') App.go('kb'); else App.go(t); });
    box.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      const d = b.dataset;
      if (d.gl) { GV.lv = d.gl; GV.n = 12; paint(); }
      else if (d.gt) { GV.tab = d.gt; GV.n = 12; paint(); }
      else if (d.gmore) { GV.n += 12; paint(); }
      else if (d.kb) App.go('kb-page', { id: d.kb });
    };
  }

  /* ---------- 公有領域歌曲（維基文庫；未匯入也搜得到）：優先讀 Songs.HOT（songs.js 對外時），否則用這份歌名清單（與 songs.js HOT 同步） ---------- */
  const HOT0 = [['アイドル', 'YOASOBI', 'ZRtdQ81jPUQ'], ['夜に駆ける', 'YOASOBI', 'by4SYYWlhEs'], ['Bling-Bang-Bang-Born', 'Creepy Nuts', 'mLW35YMzELE'], ['ライラック', 'Mrs. GREEN APPLE', 'QjrkrVmC-8M'], ['ケセラセラ', 'Mrs. GREEN APPLE', 'Jy-QS27q7lA'], ['怪獣の花唄', 'Vaundy', 'UM9XNpgrqVk'], ['Lemon', '米津玄師', 'SX_ViT4Ra7k'], ['KICK BACK', '米津玄師', 'M2cckDmNLMI'], ['新時代', 'Ado', '1FliVTcX8bQ'], ['唱', 'Ado', 'pgXpM4l_MwI'], ['Pretender', 'Official髭男dism', 'TQ8WlA2GXbk'], ['Subtitle', 'Official髭男dism', 'hN5MBlGv2Ac'], ['水平線', 'back number', 'iqEr3P78fz8'], ['SPECIALZ', 'King Gnu', 'fhzKLBZJC3w'], ['はいよろこんで', 'こっちのけんと', 'jzi6RNVEOtA'], ['晩餐歌', 'tuki.', 'oZpYEEcvu5I'], ['ドライフラワー', '優里', 'kzZ6KXDM1RI'], ['紅蓮華', 'LiSA', 'x1FV6IrjZCY'], ['群青', 'YOASOBI', 'Y4nEEZwckuU'], ['ベテルギウス', '優里', 'cbqvxDTLMps'], ['青と夏', 'Mrs. GREEN APPLE', '-MKfbxHy_NA'], ['オトノケ', 'Creepy Nuts', 'tRwHpyOq4P4'], ['さよーならまたいつか！', '米津玄師', '-wb2PAx6aEs']];
  const hotList = () => (window.Songs && Array.isArray(Songs.HOT) && Songs.HOT.length ? Songs.HOT : HOT0);
  function findHot(q, n) {
    const have = new Set(MINE.songs.map(x => String(x.id))), out = [];
    hotList().forEach(h => {
      const t = norm(h[0]), a = norm(h[1]);
      let s = 9;
      if (t === q) s = 0; else if (t.startsWith(q)) s = 1;
      else if (q.length >= 2 && (t.includes(q) || toHira(t).includes(toHira(q)))) s = 2;
      else if (q.length >= 2 && a.includes(q)) s = 3;
      if (s < 9 && !have.has('yt:' + h[2])) out.push([s, { t: h[0], a: h[1], yt: h[2] }]);
    });
    return out.sort((x, y) => x[0] - y[0]).slice(0, n).map(x => x[1]);
  }
  // 點公有領域歌曲：未匯入 → Songs.importHot（若有）；否則開歌曲列表、按那首的「一鍵匯入」（匯入完自動進歌曲頁）
  function openHot(h) {
    const id = 'yt:' + h.yt;
    if (MINE.songs.some(x => String(x.id) === id)) return App.go('song', { id });
    if (window.Songs && typeof Songs.importHot === 'function') {
      App.toast('⏳ 匯入歌詞中…');
      return Promise.resolve(Songs.importHot(h.t, h.a, h.yt)).then(i => App.go('song', { id: i || id })).catch(() => App.toast('匯入失敗，請稍後再試'));
    }
    App.go('songs');
    let n = 0;
    const tick = () => {
      const b = [...document.querySelectorAll('#main [data-hot]')].find(x => { const t = x.querySelector('b'); return t && t.textContent.trim() === h.t; });
      if (b) { b.scrollIntoView({ block: 'center' }); b.click(); return; }
      if (++n < 60) setTimeout(tick, 150);
    };
    setTimeout(tick, 100);
  }

  // [正式全名或長說法, 詞典裡的詞, 說明]
  const ALIAS = [
    [/^ファースナー[。.!！?？]?$/, 'ファスナー', '拉鍊通常寫作ファスナー；按下後查正確表記'],
    [/^refund$/i, '返金', '英語可能指退款；車票退費也常說払い戻し，需依情境選詞'],
    [/^いいんだ[。.!！?？]?$/, '〜んだ', '可拆成いい＋んだ；語氣及意思須看前後文'],
    [/不在.*(連絡|通知)?票|ご不在/, '不在票', '宅配沒人在家時留的通知單'],
    [/再配達/, '再配達', '重新配送'],
    [/いちいちきゅう|ひゃくじゅうきゅう/, '119番', '救護車・消防'],
    [/いちいちぜろ|いちいちまる|ひゃくとお/, '110番', '警察']
  ];
  const EMER_RE = /救護|救命|急救|警察|報警|受傷|生病|發燒|医院|醫院|病院|火災|失火|地震|被偷|搶劫|不見|掉了|遺失|弄丟|迷路|過敏|緊急|求救|help|110|119|救急|警察|なくし|落とし/i;
  // 工具區頂端：現場最常用的 4 個入口（不計 XP、不問程度）
  const TOOLBAR = `<div class="lk-tools" role="group" aria-label="常用工具"><button type="button" class="lk-t" data-tool="phrasebook">${App.ico ? App.ico('chat') : '<span aria-hidden="true">💬</span>'}<b>旅遊手冊</b></button><button type="button" class="lk-t" data-tool="offline">${App.ico ? App.ico('offline') : '<span aria-hidden="true">📥</span>'}<b>離線包</b></button></div>`;
  function ovHTML(raw) {
    if (!window.VocabOverlay) return null;
    const rows = VocabOverlay.search(raw, 40), K = VocabOverlay.KIND;
    const units = rows.filter(w => w.kind && !['word', 'phrase'].includes(w.kind) && w.score <= 10).slice(0, 6);
    const fam = rows.filter(w => w.kind === 'word').slice(0, 10);
    const row = w => `<button type="button" class="lk-w" data-catalog="${key(w)}"><b lang="ja">${App.ruby(w.jp, w.kana)}</b><span class="zh${zhLong(w.zh) ? ' wide' : ''}">${esc(w.zh)}</span>${K[w.kind] && w.kind !== 'word' ? `<span class="chip lk-kind">${K[w.kind][0]} ${esc(K[w.kind][1])}</span>` : ''}${w.family && w.kind === 'word' ? `<small class="lk-relation">${esc(w.family)}${w.relation && w.relation !== w.family ? '・' + esc(w.relation) : ''}</small>` : ''}${w.exampleJp && w.kind !== 'word' ? `<small class="lk-relation" lang="ja">例：${esc(w.exampleJp)}${w.exampleZh ? `（${esc(w.exampleZh)}）` : ''}</small>` : ''}${App.Notes && App.Notes.get(w) ? '<small class="lk-own-note">📝 有備註</small>' : ''}${w.origin === 'self' ? '<span class="chip lk-work" title="本站自編（AI 協助），尚未經人工審校">⚠ 自編・未審</span>' : ''}</button>`;
    return {
      units: units.length ? `<h2 class="lk-h">🧩 語言單位<small>文法・助詞・敬語等（例句只當示範）</small></h2><div class="lk-list">${units.map(row).join('')}</div>` : '',
      fam: fam.length ? `<h2 class="lk-h">🧺 詞族<small>同一類的詞一起看</small></h2><div class="lk-list">${fam.map(row).join('')}</div>` : ''
    };
  }
  function results(raw) {
    const q = norm(raw), qh = toHira(q), qa = isAscii(q);
    if (!q) return '';
    const pb = PB();
    const ph = pb && pb.search ? pbFind(pb, raw) : [];
    const oneWord = !qa && findBase(raw).length > 0;   // 輸入就是一個變化後的動詞（待ってください）：先出單字
    const phraseFirst = ph.length && !((App.profile().goals || []).includes('exam')) && (ph.some(w=>norm(w.jp)===q) || !oneWord && (raw.length>=5 && /[？?]|です|ます|ください|怎麼|如何/.test(raw) || raw.trim().length>=4 && /^[㐀-鿿，、？?！!\s]+$/.test(raw.trim())));   // 意見 B1：中文整句（太貴了、請寫下來）先給句子
    const phraseH = ph.length ? `<h2 class="lk-h">💬 ${phraseFirst?'可能要說的句子':'句子'}<small>點一下放大給對方看</small></h2><div class="lk-list">${ph.slice(0,5).map(phRow).join('')}</div><p class="lk-note">本站整理的旅遊句，尚未經日語母語者逐句審校</p>${ph.length>5?`<button type="button" class="lk-all" data-pbq="1">在手冊看全部 ${ph.length} 句 ›</button>`:''}` : '';
    const pl = findPlace(q, qh, qa, 4);
    const ex0 = findExtra(q);
    // 文法卡（GrammarSys.search）：查的是慣用說法（すみません）或句子裡用到文法句型時，排在單字之前；下方文法清單不重列
    const GS = window.GrammarUI && GrammarUI.now(); let gsr = GS && !qa ? GS.search(raw).filter(x => x.rank <= 1).slice(0, 2) : [];
    const fw = findWords(q, qh, qa, 4), exact = fw.filter(w => w.nj === q || w.nk === qh);
    // 詞庫沒有這個動詞時，用延伸詞典找到的原形（売り切れました → 売り切れる）
    let base = qa ? [] : findBase(raw);
    if (!base.length && !exact.length && !qa && CATALOG.q === raw.trim()) base = (CATALOG.bases || []).length ? CATALOG.bases : CATALOG.noBase || !CATALOG.busy ? findSplit(raw) : [];   // 意見 B3：完全相同的詞（すみません）排在活用推回的動詞（住む）前面
    // 延伸詞典裡本身就有這個詞（連れていく、がんばって）：它自己排第一，原形跟在後面
    // 閉まっています 是「關著」：文法卡也要列「狀態」，不列「進行」
    if (base.some(b => b.state) && gsr.length) {
      const st = 'gram:〜ている（狀態）', ids = new Set();
      gsr = gsr.map(x => x.id === 'gram:〜ている（進行）' ? Object.assign({}, x, GS.card(st) || {}) : x).filter(x => !ids.has(x.id) && ids.add(x.id));
    }
    const self = base.length && !exact.length && CATALOG.q === raw.trim() ? CATALOG.rows.filter(w => w.common && !w.work && (norm(w.jp) === q || toHira(norm(w.kana)) === qh && !/^(n|na|name|suf|ctr)$/.test(w.pos)) && !base.some(b => b.jp === w.jp)).slice(0, 1).map(w => Object.assign({}, w, { cat: 1 })) : [];
    const ws = exact.concat(self, base.filter(b => !exact.some(e => e.id === b.id)), fw.filter(w => !exact.includes(w) && !base.some(b => b.id === w.id))).slice(0, 5), gm = findGram(q, qa, 3).filter(g => !gsr.some(x => x.id === g.id)), ln = findLoan(q, qa, 2), my = findMine(q, 2), hot = findHot(q, 3);
    HOTK = hot;
    const hotH = hot.length ? `<h2 class="lk-h">🎵 熱門歌<small>點一下匯入歌詞、開始跟唱</small></h2><div class="lk-list">${hot.map((x, i) => `<button type="button" class="lk-w" data-hot="${i}"><span aria-hidden="true">🎵</span><b lang="ja">${esc(x.t)}</b><span class="zh" lang="ja">${esc(x.a)}</span><span class="go" aria-hidden="true">▶</span></button>`).join('')}</div>` : '';
    let h = '';
    if (ws.length) h += `<h2 class="lk-h">📘 ${App.bi('單字')}</h2><div class="lk-list">${ws.map(w => `<button type="button" class="lk-w" ${w.cat ? `data-catalog="${key(w)}"` : `data-kw="${(WMAP[w.id] = w, esc(w.id))}"`}>${Learn.bar(w.lv, w.id)}<b lang="ja">${App.ruby(w.jp, w.kana)}</b><span class="zh">${esc(w.zh)}${w.via ? `<em class="lk-via">「${esc(w.seg)}」＝${esc(w.via)}</em>` : ''}</span></button>`).join('')}</div>`;
    if (ex0.length) h = `<h2 class="lk-h">📘 常用詞</h2><div class="lk-list">${ex0.map(x => `<button type="button" class="lk-w" data-extra="${key(x)}"><b lang="ja">${App.ruby(x.jp, x.kana)}</b><span class="zh">${esc(x.zh)}</span><span class="go" aria-hidden="true">›</span></button>`).join('')}</div>` + h;   // 單字排最前（查「水」先看到 みず）
    const nt = App.Notes ? App.Notes.search(raw).slice(0, 5) : [];
    if (nt.length) h = `<h2 class="lk-h">📝 ${App.bi('我的備註')}<small>點一下編輯</small></h2><div class="lk-list">${nt.map(n => `<button type="button" class="lk-w" data-wnq="${esc(n.k)}"><b lang="ja">${App.ruby(n.jp, n.kana)}</b><span class="zh">📝 ${esc(n.t)}</span></button>`).join('')}</div>` + h;
    const ovH = ovHTML(raw);   // V3.36.0 詞族與語言單位：文法、助詞、連接詞、敬語、叮嚀語分開列；情境句不當單字
    const covered = ex0.some(x => norm(x.jp) === q) || ws.some(w => w.base || w.nj === q || w.nk === qh) || findGram(q, qa, 5).some(g => norm(g.jp).replace(/[〜~～]/g, '') === q) || gsr.some(x => norm(x.jp || x.name || '').replace(/[〜~～]/g, '') === q);
    h += catalogHTML(raw, !!h, ws, covered) + (ovH ? ovH.fam : '');   // V3.36.3：詞族緊接在詞典之後（不再落在頁尾）   // 已有基本詞結果時，延伸詞典只列 2 筆（排在基本詞之後）
    if (pl.length) h += `<h2 class="lk-h">📍 地名・景點<small>點一下放大給司機、店員看</small></h2><div class="lk-list">${pl.map(plRow).join('')}</div>`;
    // 目的是日檢、或查的字就是文法句型本身：文法排在句子前（「ように」不先出旅遊句「プレゼント用に」；評審 v15 P1-11）
    const gm0 = gm.length && ((App.profile().goals || []).includes('exam') || gm.some(g => g.nj === q));
    const gmH = gm.length ? `<h2 class="lk-h">📗 ${App.bi('文法')}</h2><div class="lk-list">${gm.map(g => `<button type="button" class="lk-w" data-kb="${esc(g.id)}">${Learn.bar(g.lv, g.id)}<b lang="ja">${esc(g.jp)}</b><span class="zh">${esc(g.zh)}</span>${gcat(g.id)}</button>`).join('')}</div>` : '';
    if (gm0) h += gmH;
    if (!phraseFirst) h += phraseH;
    if (!gm0) h += gmH;
    if (ln.length) h += `<h2 class="lk-h">🌐 外來語</h2><div class="lk-list">${ln.map(x => `<button type="button" class="lk-w" data-say="${key({ jp: x.jp })}"><b lang="ja">${esc(x.jp)}</b><span class="zh">${esc(x.o ? x.o.name + '：' + x.o.src : String(x.e[1] || ''))}</span><span class="go" aria-hidden="true">🔊</span></button>`).join('')}</div>`;
    h += hotH;
    if (my.length) h += `<h2 class="lk-h">⭐ 我的文章、歌曲與影片</h2><div class="lk-list">${my.map(x => `<button type="button" class="lk-w" data-mine="${x.k}:${esc(x.id)}"><span aria-hidden="true">${{ song: '🎵', video: '🎬' }[x.k] || '📄'}</span><b>${esc(x.t)}</b></button>`).join('')}</div>`;
    if (phraseFirst) h = phraseH + `<details class="lk-more"><summary>詞義與更多結果</summary>${h}</details>`;
    const busy = !(more && more.done) || CATALOG.q !== raw.trim() || CATALOG.busy;   // U18：各來源都回來之前不說「找不到」
    const nv = navHits(raw);
    // 正式全名找不到時，導到詞典裡的常用說法（R10 daily-life R10-04：郵便物等ご不在等連絡票 → 不在票）
    const al = ALIAS.find(x => x[0].test(raw) && norm(x[1]) !== q);
    if (al) h = `<p class="lk-tip lk-alias">🔎 你要找的可能是 <button type="button" class="btn sm" data-aliasq="${esc(al[1])}" lang="ja">${esc(al[1])}</button>${al[2] ? `<small class="muted">（${esc(al[2])}）</small>` : ''}</p>` + h;
    if (ovH) h = ovH.units + h;
    const gsH = gsr.length ? `<h2 class="lk-h">📗 ${App.bi('文法')}<small>${esc(gsr[0].why)}</small></h2>${gsr.map(x => GS.cardHTML(x.id) + `<button type="button" class="lk-all" data-kb="${esc(x.id)}">完整說明與例句 ›</button>`).join('')}` : '';
    // V3.38.0 E8：文法卡排在單字區塊之後（查詢先出單字）
    const afterWords = (x, ins) => { const r = /<h2 class="lk-h">📘[\s\S]*?<div class="lk-list">[\s\S]*?<\/div>/g; let m, end = -1; while ((m = r.exec(x))) end = r.lastIndex; return end < 0 ? null : x.slice(0, end) + ins + x.slice(end); };
    if (gsH) h = phraseFirst ? h.replace('<details class="lk-more">', gsH + '<details class="lk-more">') : (afterWords(h, gsH) || gsH + h);
    if (EMER_RE.test(raw)) h = `<button type="button" class="lk-sos" data-pbc="emer"><span aria-hidden="true">🆘</span><span><b>緊急求助頁</b><small>110 警察・119 救護車・24 小時中文熱線・求救句（大字）</small></span></button>` + h;   // 意見 B5：緊急先導向手冊
    h = h + nv.pills + nv.more;   // V3.38.0 E8：「要找」膠囊移到結果後面，單字永遠是第一個結果區塊
    if (!h) return busy ? `<p class="lk-tip">⏳ 搜尋中…</p>` : `<p class="lk-tip">找不到「${esc(raw)}」，請換個說法</p>`;
    return h + (busy ? `<p class="lk-tip">⏳ 還在載入更多資料…</p>` : '');
  }

  function render(el, params) {
    params = params || {};
    if (params.view === 'gram' || params.view === 'keigo') return renderGram(el, params.view);
    UI.q = params.q != null ? String(params.q) : '';   // 從底部導覽進來＝空白（看推薦）；按返回回到搜尋結果（查詢存在歷史紀錄）
    // 隨時能從工具頁接續最近一次確實作答的練習。
    const C = window.NAV && NAV.cont && NAV.cont(), cont = C && Date.now() - (C.t || 0) < 14 * 864e5 ? `<button type="button" class="lk-cont" id="lkCont">⏯ 繼續上次：<b>${esc(C.title)}</b>${C.where && C.where !== C.title ? `<small>${esc(C.where)}</small>` : ''}<span aria-hidden="true">›</span></button>` : '';
    el.innerHTML = `<section class="lk"><h1 class="vh">查日文</h1>
      ${window.NAV?.hops?.('tools')||''}
      <label class="easy-label" for="lkQuery" aria-label="查單字或句子，輸入中文或日文">查單字或句子</label>
      <div class="lk-sbar"><input id="lkQuery" class="lk-q" type="search" enterkeyhint="search" autocomplete="off" placeholder="${esc(HINT)}" value="${esc(UI.q)}">
      <button type="button" class="lk-x" aria-label="清除"${UI.q ? '' : ' hidden'}>✕</button></div>
      <div class="easy-examples" role="group" aria-label="查詢範例">${['車站', '謝謝', '水'].map(w => `<button type="button" data-example="${w}">${w}</button>`).join('')}</div>
      ${!App.state.lessons?.live?cont:''}
      <div class="study-shelf">
      <button type="button" class="btn" data-open-saved>我的字卡</button>
      <button type="button" class="btn" data-study-tool="kana-drill">五十音手寫</button>
      <button type="button" class="btn" data-study-tool="review">複習錯題</button>
      <button type="button" class="btn" data-study-tool="counter">和店員對話</button>
      </div>${TOOLBAR}
      <div id="lk-box"></div></section>`;
    const box = el.querySelector('#lk-box'), inp = el.querySelector('.lk-q'), x = el.querySelector('.lk-x');
    el.querySelectorAll('[data-study-tool]').forEach(b=>b.onclick=()=>App.go(b.dataset.studyTool,b.dataset.studyTool==='kana-drill'?{m:'write'}:{}));
    const lc = el.querySelector('#lkCont'); if (lc) lc.onclick = () => App.go(C.name, C.params || {});
    if (params.focus) setTimeout(() => { try { inp.focus(); } catch (e) { } }, 50);   // 頂列 🔍 進來直接可打字
    let t = null, rt = null, last = '';   // t＝打字防抖；rt＝資料載入後重畫（分開，免得載入回呼取消打字的查詢）
    const paint = force => {
      const q = UI.q.trim();
      if (!force && q === last && box.childElementCount) return;
      last = q; KEYS = [];
      el.querySelector('.lk').classList.toggle('searching', !!q);
      box.innerHTML = q ? results(q) : home();
      x.hidden = !UI.q;
    };
    const refresh = () => { if (box.isConnected && UI.q.trim()) paint(true); };
    const kick = () => {
      searchCatalog(UI.q,refresh);
      if (!UI.q.trim()) return;
      if (window.GrammarUI && !GrammarUI.now()) GrammarUI.ready().then(refresh).catch(() => { });   // 文法卡：第一次查詢才載文法庫
      const p = loadMore(() => { clearTimeout(rt); rt = setTimeout(refresh, 60); });
      const fin = () => { p.done = true; refresh(); }; p.then(fin, fin);
    };
    const keepQ = () => { if (box.isConnected && App.replaceEntry) App.replaceEntry('lookup',{...(params.quick?{quick:true}:{}),...(params.tools?{tools:true}:{}),...(UI.q.trim()?{q:UI.q}:{})}); };
    let composing = false;
    const run = () => {
      clearTimeout(t);
      if (!box.isConnected || composing) return;
      const changed = UI.q !== inp.value;
      UI.q = inp.value;
      if (!changed && last === UI.q.trim() && box.childElementCount) return;
      kick(); paint(true); keepQ();
    };
    el.querySelectorAll('[data-example]').forEach(b => b.onclick = () => {
      composing = false; inp.value = b.dataset.example; run(); inp.blur();
    });
    inp.addEventListener('compositionstart', () => { composing = true; clearTimeout(t); });
    inp.addEventListener('compositionend', () => { composing = false; run(); });
    inp.oninput = e => {
      clearTimeout(t);
      x.hidden = !inp.value;
      if (!composing && !e.isComposing) t = setTimeout(run, 150);
    };
    inp.onkeydown = e => {
      if (e.key !== 'Enter' || e.isComposing || composing || e.keyCode === 229) return;
      e.preventDefault(); run(); inp.blur();
    };
    x.onclick = () => {
      clearTimeout(t); composing = false; inp.value = ''; UI.q = '';
      catalogRequest++; CATALOG = { q: '', rows: [], busy: false, error: false };
      paint(true); keepQ(); inp.focus();
    };
    box.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      const d = b.dataset;
      if (d.big != null) { const w = KEYS[+d.big]; if (!w) return; const pb = PB(); if (pb && pb.showBig) pb.showBig(w); else App.speak(w.kana || w.jp); }
      else if (d.say != null) { const w = KEYS[+d.say]; if (w) App.speak(w.jp); }
      else if (d.extra != null) wordCard(KEYS[+d.extra]);
      else if (d.catalog != null) catalogCard(KEYS[+d.catalog]);
      else if (d.wnq != null) { const n = App.Notes.all().find(x => x.k === d.wnq); if (n) App.Notes.edit(n, () => paint(true)); }
      else if (d.catalogMore != null) { CATALOG.all = true; paint(true); }
      else if (d.catalogRetry != null) { searchCatalog(UI.q, refresh); refresh(); }
      else if (d.catalogOffline != null) App.go('offline');
      else if (d.nv) { const N = NV(); if (N) N.go(N.byId(d.nv), d.last && (App.state.nav || {}).last); }
      else if (d.kw) wordCard(WMAP[d.kw]);
      else if (d.kb) App.go('kb-page', { id: d.kb });
      else if (d.pbq) App.go('phrasebook', { q: UI.q });
      else if (d.pbc) App.go('phrasebook', { cat: d.pbc });
      else if (d.pbs) App.go('phrasebook', { q: d.pbs });
      else if (d.aliasq) { UI.q = d.aliasq; inp.value = d.aliasq; paint(); kick(); keepQ(); }
      else if (d.hot != null) { const hh = HOTK[+d.hot]; if (hh) openHot(hh); }
      else if (d.mine) { const i = d.mine.indexOf(':'), k = d.mine.slice(0, i), id = d.mine.slice(i + 1); App.go(k === 'doc' ? 'read-article' : k, k === 'doc' ? { doc: id } : { id }); }
    };
    kick(); paint(true);
    if (!NV()) withNav(() => { if (box.isConnected && !UI.q.trim()) paint(true); else refresh(); });
  }
  // nav.js 由 index.html 與查頁一起載入；萬一沒有就補載
  function withNav(fn, el) {
    if (window.NAV) return fn();
    if (el) el.innerHTML = '<p class="lk-tip">⏳ 載入中…</p>';
    App.loadScript('js/nav.js').then(fn, () => { if (el) el.innerHTML = '<p class="lk-tip">載入失敗，請稍後再試</p>'; });
  }

  App.register('lookup', { title: '工具', icon: '🧰', nav: true, navOrder: 2, render });
  window.Lookup = { search: q => { const n = norm(q), qa = isAscii(n); return { places: findPlace(n, toHira(n), qa, 10), ph: PB() && PB().search ? pbFind(PB(), q) : [], words: findWords(n, toHira(n), qa, 10), gram: findGram(n, qa, 10), loan: findLoan(n, qa, 10), mine: findMine(n, 10), hot: findHot(n, 10) }; }, loadMore: () => loadMore(() => { }) };
})();
