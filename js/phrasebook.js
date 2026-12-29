/* 旅遊會話手冊：依情境分類、中日文／羅馬字搜尋（含同義詞）、每句語音、全螢幕「給店員看」。
   路由：phrasebook（nav:false，navParent lookup，從「查」或店內 📖 進入）。參數：App.go('phrasebook', {q:'關鍵字'}) 或 {cat:'eat'}（cat 也可給場景 id，如 'konbini'）。
   五十音不在手冊（五十音表在路線五十音分頁）；舊連結 {tab:'kana'} 轉到 App.go('path', {goal:'kana'})。
   對外 window.Phrasebook：MUST、SYN、terms、search(q)、loadWorld、kataKana、showBig(w) 全螢幕大字、romOf、kanaOf、showRom（「查」頁共用）。
   資料：⭐ 必備句、🆘 緊急句、同義詞（data/phrasebook-data.js）＋ SCENES 的 phrases / vocab ＋ 冒險世界 WORLD 各店（搜尋時才載入全部地區）。
   零基礎或提示「全部顯示」時，每句加羅馬字；kana 欄保留片假名。 */
(function () {
  'use strict';
  const esc = App.esc;
  // 必備句、緊急句、同義詞放在 data/phrasebook-data.js（內容資料庫管理；第 7 階段從程式移出）
  const D = window.PHRASEBOOK_DATA || {};
  const CATS = [
    ['must', '⭐ 必備', []],
    ['emer', '🆘 緊急', ['emergency']],
    ['move', '🚃 交通', ['airport', 'station', 'directions']],
    ['eat', '🍜 點餐', ['ramen', 'izakaya', 'yakiniku', 'cafe']],
    ['shop', '🛍️ 購物', ['konbini', 'drugstore', 'clothes']],
    ['stay', '🏨 住宿', ['hotel']],
    ['see', '⛩️ 觀光', ['shrine']]
  ];
  const UI = { cat: 'must', q: '' };
  const cats = () => CATS;
  // V3.44.1 分類鈕用 SVG 圖示（和首頁、學習分頁同一套），不用 emoji
  const CI = { must: 'star', emer: 'sos', move: 'move', eat: 'eat', shop: 'shop', stay: 'stay', see: 'see' };
  const CICO = (id, n) => App.ico && CI[id] ? App.ico(CI[id]) + ' ' + String(n).replace(/^\S+\s/, '') : n;
  // 五十音：唯一入口是五十音路線。先把目前這筆歷史的參數清掉，返回時才不會又被轉走
  function toKana() {
    try { const s = history.state; if (s && s.jpq && s.name === 'phrasebook') history.replaceState(Object.assign({}, s, { params: {} }), ''); } catch (e) { }
    App.go('path', { goal: 'kana' });
  }

  /* ---------- ⭐ 必備句（旅遊最常用；羅馬字一律由 Phrase.romaji 產生） ---------- */
  const MUST = (D.MUST || []).map(([cat, jp, kana, romaji, zh, use]) => ({ cat, jp, kana, romaji, zh, use, src: '⭐ 必備' }));

  /* ---------- 🗺️ 熱門地點（給計程車司機、站務員看；評審 v18：嵐山、伏見稻荷、奈良、環球影城搜不到） ---------- */
  const SPOTS = [
    ['嵐山', 'あらしやま', '嵐山（京都）', '嵐山 arashiyama 渡月橋 竹林'],
    ['伏見稲荷大社', 'ふしみいなりたいしゃ', '伏見稻荷大社（京都）', '伏見稻荷 伏見 稻荷 千本鳥居 fushimi inari'],
    ['金閣寺', 'きんかくじ', '金閣寺（京都）', '金閣寺 kinkakuji'],
    ['清水寺', 'きよみずでら', '清水寺（京都）', '清水寺 kiyomizu'],
    ['京都駅', 'きょうとえき', '京都車站', '京都車站 京都站 kyoto station'],
    ['奈良公園', 'ならこうえん', '奈良公園（鹿）', '奈良 奈良公園 鹿 nara'],
    ['東大寺', 'とうだいじ', '東大寺（奈良）', '東大寺 大佛 奈良 todaiji'],
    ['ユニバーサル・スタジオ・ジャパン', 'ゆにばーさるすたじおじゃぱん', '日本環球影城（大阪）', '環球影城 環球 usj universal'],
    ['大阪城', 'おおさかじょう', '大阪城', '大阪城 osaka castle'],
    ['道頓堀', 'どうとんぼり', '道頓堀（大阪）', '道頓堀 dotonbori'],
    ['関西空港', 'かんさいくうこう', '關西機場', '關西機場 關西空港 kix'],
    ['浅草寺', 'せんそうじ', '淺草寺（東京）', '淺草寺 淺草 asakusa'],
    ['東京駅', 'とうきょうえき', '東京車站', '東京車站 東京站 tokyo station'],
    ['成田空港', 'なりたくうこう', '成田機場', '成田機場 narita'],
    ['羽田空港', 'はねだくうこう', '羽田機場', '羽田機場 haneda']
  ].map(([n, k, zh, kw]) => ({ cat: 'move', jp: n + 'までお願いします。', kana: k + 'までおねがいします', zh: '請到' + zh + '。', use: '給計程車司機看；問路可改說「' + n + 'はどこですか」・' + kw, src: '🗺️ 地點' }))
    .concat([{ cat: 'shop', jp: '安くできますか。', kana: 'やすくできますか', zh: '可以算便宜一點嗎？', use: '市集、二手店、家電行（一般商店多半不議價）便宜 殺價', src: '⭐ 必備' }]);

  /* ---------- 🆘 緊急：號碼卡＋求救句（緊急分類最上方） ---------- */
  const TEL = [['110', '🚓', '警察', '事故、竊盜、遇到危險'], ['119', '🚑', '救護車・消防', '急病、受傷、火災（免費）']];
  const HOTLINE = ['050-3816-2787', 'Japan Visitor Hotline（24 小時，可說中文）'];
  const EMER = (D.EMER || []).map(([jp, kana, zh, use]) => ({ cat: 'emer', jp, kana, zh, use, src: '🆘 緊急' }));
  function telCard() {
    return `<div class="pb-tel" role="group" aria-label="緊急電話">
      ${TEL.map(([n, i, name, use]) => `<a class="pb-call" href="tel:${n}"><b>${n}</b><span class="n">${esc(name)}</span><small>${esc(use)}</small></a>`).join('')}
      <a class="pb-hot" href="tel:${HOTLINE[0].replace(/-/g, '')}">${esc(HOTLINE[0])}<small>${esc(HOTLINE[1])}</small></a>
      <p class="pb-tel-tip">點號碼就能撥打。撥通後先說「<span lang="ja">救急です</span>」（叫救護車）或「<span lang="ja">事件です</span>」（找警察），再說地點。</p></div>`;
  }

  /* ---------- 同義詞：查其中一個，其他也一起找 ---------- */
  const SYN = D.SYN || [];
  const norm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[\s'’\-・]/g, '');
  const SYN_N = SYN.map(g => g.map(norm));
  function terms(q) {
    const n = norm(q), out = new Set([n]);
    if (!n) return [];
    const minPart = /^[\x00-\x7f]+$/.test(n) ? 4 : 2;   // 羅馬字要打夠長才用「部分符合」展開，避免 ka 帶出一堆
    SYN_N.forEach(g => { if (g.some(t => t.length >= 2 && (n.includes(t) || (n.length >= minPart && t.includes(n))))) g.forEach(t => out.add(t)); });
    return [...out].filter(Boolean);
  }

  /* ---------- 讀音：片假名保留、羅馬字 ---------- */
  const toHira = s => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
  // 資料的 kana 欄常把片假名寫成平假名（かーど）：依 jp 的片假名段落還原
  function kataKana(jp, kana) {
    if (!kana) return '';
    let out = String(kana), pos = 0;
    (String(jp || '').match(/[ァ-ヺー]+/g) || []).forEach(run => {
      if (/^ー+$/.test(run)) return;
      const h = toHira(run), i = out.indexOf(h, pos);
      if (i >= 0) { out = out.slice(0, i) + run + out.slice(i + h.length); pos = i + run.length; }
    });
    return out;
  }
  // V3.43.0 U20：大字與清單只在詞界換行（これは｜いくらですか。）。用瀏覽器內建斷詞，沒有斷詞功能就照舊
  const SEG = (() => { try { return new Intl.Segmenter('ja', { granularity: 'word' }); } catch (e) { return null; } })();
  function units(jp) {
    const s = String(jp || ''); if (!SEG) return [s];
    const out = []; let last = '';
    for (const { segment: w } of SEG.segment(s)) {
      const cur = out[out.length - 1];
      // 只在兩種地方可換行（且一定是斷詞邊界）：助詞、「、」之後；假名之後接漢字或片假名的詞。其他一律黏在前面
      const cut = cur != null && !/^[\s、。！？!?」』）)ー]/.test(w) && !/^[お御ご「『（(]$/.test(cur) && (/^(は|が|を|に|で|と|も|へ|ので|から|ても|でも|、|。|？)$/.test(last) && cur.length > 1 || /[ぁ-ゖ]$/.test(cur) && /^[㐀-鿿々ァ-ヺ]/.test(w));
      if (cur == null || cut) out.push(w); else out[out.length - 1] += w;
      last = w;
    }
    return out;
  }
  const wrapJP = (jp, kana) => App.ruby(jp, kana, units(jp));   // 讀音標在漢字上方，只在詞界換行
  const bare = s => String(s || '').replace(/[、。！？!?\s「」]/g, '');
  const kanaOf = w => { const k = kataKana(w.jp, w.kana); return k && bare(k) !== bare(w.jp) ? k : ''; };
  // 羅馬字：資料裡有人工校對的 romaji 就優先用（分好詞）；沒有才用 Phrase.romaji 自動產生
  const MACRON = { ā: 'aa', ī: 'ii', ū: 'uu', ē: 'ei', ō: 'ou' };
  function romOf(w) {
    if (w._r != null) return w._r;
    // 評審 v18：資料的長音符號（ō 可能是 おお 或 おう）無法判斷，有讀音就一律由 Phrase.romaji 依讀音產生（全站同一套：oo／ou 照假名）
    let r = w.romaji && !/[āīūēō]/.test(w.romaji) ? String(w.romaji) : '';
    if (!r) try {
      const src = w.kana || (/^[぀-ヿー、。！？\s〜]+$/.test(w.jp || '') ? w.jp : '');
      if (src && window.Phrase && Phrase.romaji) r = Phrase.romaji(src, w.jp);
    } catch (e) { r = ''; }
    if (!r && w.romaji) r = String(w.romaji).replace(/[āīūēō]/g, c => MACRON[c]);
    return (w._r = r.replace(/\s+/g, ' ').trim());
  }
  const showRom = () => { const p = App.profile(); return p.lv === 'zero' || p.assist === 'full'; };

  (function css() {
    if (document.getElementById('css-pb')) return;
    const s = document.createElement('style'); s.id = 'css-pb';
    s.textContent = `
.pb{max-width:720px;margin:0 auto;padding:6px 4px 48px}
.pb h1{font-size:var(--fs-xl);margin:6px 0 10px}
.pb-search{width:100%;font:inherit;font-size:var(--fs-md);padding:12px 16px;border-radius:var(--r-pill);border:1px solid var(--line2);background:var(--card);color:var(--text);min-height:48px}
.pb-cats{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px;padding:10px 0 4px}
.pb .pb-cats button{padding:6px 2px;display:flex;align-items:center;justify-content:center;gap:4px;min-width:0;font-size:var(--t-cap);border-radius:var(--r-m)}
@media(max-width:690px){.pb-cats{grid-template-columns:repeat(4,minmax(0,1fr))}}
@media(max-width:380px){.pb .pb-cats button{flex-direction:column}}
@media(max-width:500px){:is([data-fs=l],[data-fs=xl]) .pb-cats{grid-template-columns:repeat(3,minmax(0,1fr))}}
.pb-cats::-webkit-scrollbar{display:none}
.pb-cats button{flex:none;border:1px solid var(--line2);border-radius:var(--r-pill);background:var(--card);color:var(--text);font:inherit;font-weight:800;padding:8px 16px;min-height:44px;cursor:pointer}
.pb-cats button.on{background:var(--pri);color:var(--on-pri);border-color:var(--pri)}
.pb-cats button.emer:not(.on){background:var(--pri-t);color:var(--pri-d)}
.pb h2{font-size:var(--fs-md);margin:18px 0 6px}
.pb-row{display:flex;gap:10px;align-items:flex-start;background:var(--card);border-radius:var(--r-m);box-shadow:var(--shadow);padding:10px 12px;margin:8px 0}
.pb-say,.pb-show{flex:none;border:none;border-radius:50%;width:44px;height:44px;font-size:1.15em;cursor:pointer;background:var(--pri-t);color:var(--pri)}
.pb-t{flex:1;min-width:0}
.pb-t p{margin:0}
.pb-t .jp{font-size:var(--fs-lg);font-weight:700;word-break:keep-all;overflow-wrap:anywhere}
.pb-t .k{color:var(--muted);font-size:var(--fs-sm)}
.pb-t .k,.pb-t .rm,.pb-t .zh,.pb-t .use,.pb-t .src{overflow-wrap:anywhere}
.pb-t .rm{color:var(--acc-d);font-size:var(--fs-sm);font-weight:700}
.pb-t .zh{font-size:var(--fs-md)}
.pb-t .use,.pb-t .src{color:var(--muted);font-size:var(--fs-xs)}
.pb-act{display:flex;flex-direction:column;gap:6px;align-items:flex-end}
.pb-act .track-btn{font-size:var(--fs-xs);padding:2px 10px}
.pb details{margin:10px 0}
.pb summary{cursor:pointer;font-weight:800;min-height:44px;display:flex;align-items:center}
.pb-voc{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}
.pb-voc button{border:none;background:var(--card);box-shadow:var(--shadow);border-radius:var(--r-m);padding:8px 10px;text-align:left;font:inherit;color:var(--text);cursor:pointer;min-height:44px}
.pb-voc button{min-width:0;overflow-wrap:anywhere}
.pb-voc b{display:block}.pb-voc small{display:block;color:var(--muted);font-size:var(--fs-xs)}
.pb-empty,.pb-load{color:var(--muted);text-align:center;margin:20px 0}
.pb-more{color:var(--muted);font-size:var(--fs-sm);text-align:center}
.pb-full{position:fixed;inset:0;overflow-x:hidden;overflow-y:auto;z-index:300;background:var(--card);color:var(--text);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px;text-align:center;cursor:pointer}
.pb-full .big{font-size:var(--pbz,clamp(2.8rem,15vw,7rem));font-weight:800;line-height:1.25;word-break:keep-all;overflow-wrap:anywhere;font-family:"Noto Sans JP","Hiragino Sans","Yu Gothic","Meiryo",sans-serif}
.pb-t .jp{word-break:keep-all;overflow-wrap:anywhere}
.pb-full>*{max-width:100%;min-width:0;box-sizing:border-box}
.pb-full .kk,.pb-full .rr,.pb-full .zz{overflow-wrap:anywhere}
.pb-full .kk{font-size:1.5rem;color:var(--muted);margin-top:12px}
.pb-full .rr{font-size:1.3rem;color:var(--acc-d);font-weight:700;margin-top:6px}
.pb-full .zz{font-size:1.3rem;color:var(--muted);margin-top:18px}
.pb-full .x{position:absolute;top:calc(12px + env(safe-area-inset-top,0px));right:12px;width:48px;height:48px;border-radius:50%;border:1px solid var(--line2);background:var(--card);color:var(--text);font-size:1.3em;cursor:pointer}
.pb-off{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;margin:6px 0;font-size:var(--fs-sm)}.pb-off:empty{display:none}
.pb-tel{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:6px 0 4px}
.pb-call{display:flex;flex-direction:column;align-items:center;gap:2px;padding:12px 8px;border-radius:var(--r-m);background:var(--err);color:var(--on-pri);text-decoration:none;box-shadow:var(--shadow);min-height:44px;text-align:center}
.pb-call .i{font-size:1.5em;line-height:1}.pb-call b{font-size:var(--fs-2xl);line-height:1.1}.pb-call .n{font-weight:800;font-size:var(--fs-md)}.pb-call small{font-size:var(--fs-xs);opacity:.92}
.pb-hot{grid-column:1/-1;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:4px 10px;padding:10px 12px;border-radius:var(--r-m);background:var(--card);color:var(--text);border:1px solid var(--line2);text-decoration:none;font-weight:800;min-height:44px}
.pb-hot small{font-weight:400;color:var(--muted);font-size:var(--fs-xs)}
.pb-tel-tip{grid-column:1/-1;margin:2px 0 0;color:var(--muted);font-size:var(--fs-sm)}
.pb-fill{box-sizing:border-box;display:flex;flex-direction:column;gap:6px;width:min(100%,520px);margin-bottom:18px;text-align:left;font-size:var(--fs-sm);color:var(--muted)}
.pb-fill input{width:100%;min-width:0;box-sizing:border-box;font:inherit;font-size:var(--fs-lg);padding:10px 14px;border-radius:var(--r-m);border:2px solid var(--pri);background:var(--card);color:var(--text);min-height:48px}
.pb-full .pb-fsay{margin-top:16px;min-height:48px}
.pb-full .tip{position:absolute;bottom:calc(20px + env(safe-area-inset-bottom,0px));font-size:var(--fs-sm);color:var(--muted)}`;
    document.head.insertBefore(s, document.getElementById('themeCss'));
  })();

  const scenes = () => (window.SCENES || []).filter(s => s && s.id);
  const sceneOf = id => scenes().find(s => s.id === id);

  /* ---------- 冒險世界：各店的回答、請求、詢問、品項 → 可搜尋的句子 ---------- */
  let WIDX = null, WN = -1, wLoad = null, wDone = false;
  function worldIdx() {
    const W = window.WORLD;
    if (!W || !W.shops) return [];
    const ids = Object.keys(W.shops);
    if (WIDX && WN === ids.length) return WIDX;
    WIDX = []; WN = ids.length;
    const seen = new Set(MUST.concat(EMER).map(w => bare(w.jp)));
    const regName = id => { const r = (W.regions || []).find(x => x.id === id); return r ? r.name : ''; };
    ids.forEach(id => {
      const s = W.shops[id]; if (!s) return;
      const src = '📍 ' + [regName(s.region), s.name].filter(Boolean).join('・');
      const add = (jp, kana, zh, use, kind) => {
        if (!jp) return; const k = bare(jp); if (seen.has(k)) return; seen.add(k);
        WIDX.push({ jp, kana: kana || '', zh: zh || '', use, src, kind });
      };
      (s.asks || []).forEach(a => (a.a || []).forEach(x => x && add(x.jp, x.kana, x.zh, a.zh ? `店員問「${a.zh}」時回答` : '回答店員', 'a')));
      (s.acts || []).forEach(x => x && x.jp && add(x.jp + 'ください。', x.kana ? x.kana + 'ください' : '', '請' + (x.zh || ''), '請店員幫忙', 'act'));
      (s.may || []).forEach(x => x && x.jp && add(x.jp + 'もいいですか。', x.kana ? x.kana + 'もいいですか' : '', '可以' + (x.zh || '') + '嗎？', '先問可不可以', 'may'));
      (s.info || []).forEach(x => x && x.q && add(x.q.jp, x.q.kana, x.q.zh, '問店家', 'info'));
      (s.items || []).forEach(x => {
        if (!x || !x.jp) return;
        x = Object.assign({}, x, { zh: (x.zh || '').replace(/（[^）]*(免費|借用|收費|付費|租借|出借)[^）]*）/g, '') });   // 品項的「（免費借用）」等是該店條件，通用句不帶；「（小孩）」「（中碗）」等區辨保留
        const kn = x.kana || '', price = x.price ? `（約 ${x.price} 日圓）` : '';
        if ((x.tags || []).includes('dest')) { add(x.jp + 'へ行きたいです。', kn && kn + 'へいきたいです', '我想去' + (x.zh || ''), '說目的地', 'item'); return; }
        add(x.jp + 'をください。', kn && kn + 'をください', '請給我' + (x.zh || ''), '點餐・購物' + price, 'item');
        add(x.jp + 'はありますか。', kn && kn + 'はありますか', '有' + (x.zh || '') + '嗎？', '找東西', 'item');
      });
    });
    return WIDX;
  }
  // 搜尋時才載入全部地區的資料（約 1.5MB，只載一次；World.loadRegion 會去重）
  function loadWorld() {
    if (wLoad) return wLoad;
    const W = window.WORLD;
    if (!W || !W.regions) { wDone = true; return (wLoad = Promise.resolve()); }
    const one = r => (window.World && typeof World.loadRegion === 'function')
      ? Promise.resolve(World.loadRegion(r.id)).catch(() => { })
      : (r.files || []).reduce((p, f) => p.then(() => App.loadScript('data/world/' + f + '.js').catch(() => { })), Promise.resolve());
    return (wLoad = Promise.all(W.regions.map(one)).then(() => { wDone = true; WIDX = null; }));
  }

  /* ---------- 列表 ---------- */
  let KEYS = [];
  const key = w => { KEYS.push(w); return KEYS.length - 1; };
  function row(w, srcName) {
    const k = key(w), rm = showRom() ? romOf(w) : '', kn = kanaOf(w);
    const it = App.wordItem({ jp: w.jp, kana: kn || w.kana, romaji: romOf(w), zh: w.zh, hint: w.hint }, srcName || w.src || '手冊', 'phrase');
    return `<div class="pb-row"><div class="pb-t" data-show="${k}"><p class="jp" lang="ja">${window.WordCards ? WordCards.line(it) : wrapJP(w.jp, w.kana)}</p>${rm ? `<p class="rm">${esc(rm)}</p>` : ''}<p class="zh">${esc(w.zh)}</p>${window.Loan ? Loan.textHTML(w.jp, 'pb-og') : ''}${w.use ? `<p class="use">${esc(w.use)}</p>` : ''}${w.src && !srcName ? `<p class="src">${esc(w.src)}</p>` : ''}</div>
      <div class="pb-act"><button type="button" class="pb-say" data-say="${k}" aria-label="聽發音，${esc(w.zh)}">${App.ico('speaker')}聽發音</button><button type="button" class="pb-show" data-show="${k}" aria-label="放大給對方看，${esc(w.zh)}">${App.ico ? App.ico('show') : ''}放大</button>${App.trackBtn(it, true)}</div></div>`;
  }
  const vocab = w => { const k = key(w), rm = showRom() ? romOf(w) : ''; return `<button type="button" data-say="${k}"><b lang="ja">${App.ruby(w.jp, w.kana)}</b>${rm ? `<small>${esc(rm)}</small>` : ''}<small>${esc(w.zh)}</small>${window.Loan ? Loan.textHTML(w.jp, 'pb-og') : ''}</button>`; };

  function search(q) {
    const T = terms(q);
    const hay = w => [w.jp, kataKana(w.jp, w.kana), w.kana, romOf(w), w.zh, w.use].map(norm).join('\n');
    const hit = w => { const h = hay(w); return T.some(t => h.includes(t)); };
    // 去重：同一句只列一次；只差助詞は／を／が、中文意思相同（免税できますか／免税はできますか）也合併
    const seen = new Set(), ph = [], vo = [];
    const loose = w => '~' + bare(w.jp).replace(/[はをが]/g, '') + '|' + bare(String(w.zh || '').replace(/（[^）]*）|\([^)]*\)/g, ''));
    const add = (arr, w, src) => { const id = bare(w.jp); if (!id || seen.has(id)) return; const lk = loose(w); if (seen.has(lk)) return; seen.add(id); seen.add(lk); arr.push(src ? Object.assign({}, w, { src: w.src || src }) : w); };
    MUST.filter(hit).forEach(w => add(ph, w));
    EMER.filter(hit).forEach(w => add(ph, w));
    SPOTS.filter(hit).forEach(w => add(ph, w));
    scenes().forEach(sc => (sc.phrases || []).filter(hit).forEach(w => add(ph, w, '💬 ' + sc.name)));
    worldIdx().filter(w => w.kind !== 'item').filter(hit).forEach(w => add(ph, w));
    worldIdx().filter(w => w.kind === 'item').filter(hit).forEach(w => add(ph, w));
    const sv = new Set();
    scenes().forEach(sc => (sc.vocab || []).filter(hit).forEach(w => { const id = bare(w.jp); if (sv.has(id)) return; sv.add(id); vo.push(w); }));
    // 原字面完全符合先列；同義詞擴展只補候選，避免「有點數卡嗎」被無關購物句蓋住。
    const original = bare(norm(String(q || '').normalize('NFKC')));
    const score = w => {
      const jp = bare(norm(w.jp)), kana = bare(norm(w.kana)), zh = bare(norm(w.zh)), rm = bare(norm(romOf(w)));
      if ([jp,kana,zh,rm].includes(original)) return 0;
      if ([jp,kana,zh,rm].some(t=>t.includes(original))) return 1;
      return 2;
    };
    ph.sort((a,b)=>score(a)-score(b)); vo.sort((a,b)=>score(a)-score(b));
    return { ph, vo };
  }

  function list() {
    KEYS = [];
    const q = String(UI.q || '').trim();
    if (q) {
      const { ph, vo } = search(q);
      const loading = !wDone ? `<p class="pb-load">⏳ 正在載入冒險世界各店的句子…</p>` : '';
      if (!ph.length && !vo.length) return loading || `<p class="pb-empty">找不到「${esc(q)}」，換個關鍵字試試（中文、日文、羅馬字都可以）</p>`;
      return (ph.length ? `<h2>句子（${ph.length}）</h2>` + ph.slice(0, 60).map(w => row(w)).join('') + (ph.length > 60 ? `<p class="pb-more">只列前 60 句，再多打幾個字縮小範圍</p>` : '') : '') +
        (vo.length ? `<h2>單字（${vo.length}）</h2><div class="pb-voc">${vo.slice(0, 60).map(vocab).join('')}</div>` : '') + loading;
    }
    const cat = CATS.find(c => c[0] === UI.cat) || CATS[0];
    const must = MUST.concat(SPOTS.filter(w => w.cat !== 'move')).filter(w => cat[0] === 'must' ? w.src === '⭐ 必備' : w.cat === cat[0]);
    const spotH = cat[0] === 'move' ? `<h2>🗺️ 熱門地點（放大給司機看）</h2>${SPOTS.filter(w => w.cat === 'move').map(w => row(w, '🗺️ 地點')).join('')}` : '';
    const mustH = must.length ? `<h2>⭐ 必備句</h2>${must.map(w => row(w, '⭐ 必備')).join('')}` : '';
    // 緊急：號碼卡與求救句置頂，必備句放最後
    const seenE = new Set(EMER.map(w => bare(w.jp)));
    const emerH = cat[0] === 'emer' ? `<h2>求救用語</h2>${EMER.map(w => row(w, '🆘 緊急')).join('')}` : '';
    // 緊急：只顯示號碼與求救句；醫療、求助的其他句子收進一列（紅隊 v2 P2：不再開成整本手冊）
    const sceneH = cat[2].map(sceneOf).filter(Boolean).map(sc => `<h2>${esc(sc.icon || '')} ${esc(sc.name)}</h2>
      ${(sc.phrases || []).filter(w => !emerH || !seenE.has(bare(w.jp))).map(w => row(w, sc.name)).join('')}
      <details><summary>常用單字 ${(sc.vocab || []).length} 個</summary><div class="pb-voc">${(sc.vocab || []).map(vocab).join('')}</div></details>`).join('');
    if (emerH) return emerH + `<details class="pb-more"><summary>更多：看病、藥局、求助的句子</summary>${sceneH}</details>`;
    return mustH + spotH + sceneH;
  }

  function showBig(w) {
    const d = document.createElement('div');
    d.className = 'pb-full';
    const fill = /[〜~～]/.test(w.jp);
    const rm0 = showRom() ? romOf(w) : '';
    // 字數少就放到最大：依字數算字級（手機橫寬約可放 6～7 字一行）
    const size = jp => { const len = String(jp).length, longest = Math.max(1, ...units(jp).map(x => x.length)), vw = Math.min(len <= 4 ? 22 : len <= 8 ? 15 : len <= 14 ? 11 : 8.5, Math.max(5, 82 / longest)); d.style.setProperty('--pbz', `min(${vw.toFixed(1)}vw, ${len <= 4 ? 9 : 6}rem)`); };   // 最長的一個詞也要放得進一行
    size(w.jp);
    d.innerHTML = `<button type="button" class="x">關閉 <span aria-hidden="true">✕</span></button>
      ${fill ? `<label class="pb-fill"><span>在「〜」填入地名、品名或部位</span><input type="text" lang="ja" placeholder="例：浅草、財布、頭" autocomplete="off"></label>` : ''}
      <div class="big" lang="ja">${wrapJP(w.jp, w.kana)}</div>${rm0 ? `<div class="rr">${esc(rm0)}</div>` : ''}<div class="zz">${esc(w.zh)}</div>
      <button type="button" class="btn pb-fsay">唸給對方聽</button>
      <div class="tip">${fill ? '填好後，按「唸給對方聽」。' : '點句子或按「關閉」就能返回。'}</div>`;
    const close = App.layer ? App.layer(d) : (document.body.appendChild(d), () => d.remove());
    const inp = d.querySelector('.pb-fill input');
    const sub = (t, v) => String(t || '').replace(/[〜~～]/g, v || '〜');
    const spoken = () => sub(w.kana || w.jp, inp ? inp.value.trim() : '').replace(/〜/g, '');
    d.querySelector('.x').onclick = e => { e.stopPropagation(); close(); };
    d.querySelector('.pb-fsay').onclick = e => { e.stopPropagation(); App.speak(spoken()); };
    if (fill) {
      inp.oninput = () => {
        const v = inp.value.trim(), jp = sub(w.jp, v);
        size(jp);
        d.querySelector('.big').innerHTML = wrapJP(jp, sub(w.kana, v));
        // 填入假名才算得出羅馬字；有漢字時那一段保留「~」
        const rr = d.querySelector('.rr');
        if (rr) rr.textContent = v && /^[぀-ヿー]+$/.test(v) && window.Phrase && Phrase.conv ? rm0.replace(/~/g, Phrase.conv(v)) : rm0;
      };
    } else d.onclick = () => close();
    App.speak(spoken());
  }

  // 參數 cat 可以是分類 id，也可以是場景 id（如 konbini）
  function catOf(c) {
    if (!c) return null;
    if (cats().some(x => x[0] === c)) return c;
    const hit = CATS.find(x => x[2].includes(c));
    return hit ? hit[0] : null;
  }

  /* ---------- 📥 離線狀態：手冊＋緊急句由 sw.js 安裝時預快取；完整的「旅遊必備包」在首頁「📥 離線準備」（js/offline.js）下載並逐檔核對 ---------- */
  const OFFLINE_BASE = ['js/phrase.js', 'data/phrasebook-data.js', 'js/phrasebook.js', 'data/world/index.js', 'data/scenes-1.js', 'data/scenes-2.js', 'data/scene-ext.js', 'data/vocab-families.js', 'data/grammar-match.js', 'data/grammar-lookup.js', 'data/grammar-expect.js', 'data/grammar-extra.js', 'data/grammar-core.js', 'js/grammar-sys.js', 'js/lyric-translate.js', 'css/grammar-sys.css', 'js/vocab-overlay.js', 'data/mind/conj.js', 'js/deinflect.js', 'js/lookup.js', 'css/lookup.css', 'js/grammar-ui.js', 'index.html', 'js/dict-catalog.js', 'data/mind/lex-n5.js', 'data/mind/lex-n4.js', 'data/mind/lex-n3.js', 'data/mind/lex-n2.js', 'data/mind/lex-n1.js', 'data/loan.js', 'data/travel-dict.js'];
  const hasAll = fs => Promise.all(fs.map(f => caches.match(new URL(f, location.href).href, { ignoreSearch: true }))).then(rs => rs.every(Boolean));
  function offlineBox(el) {
    const box = el.querySelector('#pb-off'); if (!box) return;
    if (!('caches' in window) || !navigator.serviceWorker) { box.innerHTML = '<small class="muted">這個瀏覽器不支援離線保存；出國前請先截圖緊急句。</small>'; return; }
    let full = false; try { const s = JSON.parse(localStorage.getItem('jpq-offline') || '{}'); full = !!(s.app && s.app.v === App.VERSION); } catch (e) { }
    hasAll(OFFLINE_BASE).then(base => {
      if (!box.isConnected) return;
      box.innerHTML = `<span>${full ? '旅遊必備包已核對，可離線使用' : base ? '必備句、緊急句可以離線使用' : '必備句、緊急句還沒存到這台裝置'}</span>${full ? '' : `<button type="button" class="btn sm" id="pb-dl">離線準備${base ? '（各地店家句、全部功能）' : ''}</button>`}`;
      const b = box.querySelector('#pb-dl'); if (b) b.onclick = () => App.go('offline');
    }).catch(() => { });
  }

  function render(el, params) {
    params = params || {};
    if (params.q != null && String(params.q).trim()) { UI.q = String(params.q); }
    else if (params.cat) { const c = catOf(params.cat); if (c) { UI.cat = c; UI.q = ''; } }
    if (params.tab === 'kana') return toKana();
    if (UI.cat === 'kana') UI.cat = 'must';
    el.innerHTML = `<section class="pb">
      <h1 class="vh">旅遊手冊</h1>
      ${params.cat === 'emer' ? '' : window.NAV?.query?.('phrasebook') || ''}
      <div class="pb-urgent"></div>
      <input class="pb-search" type="search" placeholder="搜尋句子，例如「多少錢」" value="${esc(UI.q)}" aria-label="搜尋會話">
      <div class="pb-cats" role="group" aria-label="旅途情境">${cats().map(([id, n]) => `<button type="button" data-cat="${id}" class="${id === 'emer' ? 'emer ' : ''}${!UI.q && UI.cat === id ? 'on' : ''}" aria-pressed="${!UI.q && UI.cat === id}">${CICO(id, n)}</button>`).join('')}</div>
      <details class="pb-prepare easy-more"><summary>出國前先存好常用句</summary><div class="pb-off" id="pb-off" role="status"></div></details>
      <div id="pb-list"></div>${App.voiceHTML ? App.voiceHTML() : ''}</section>`;
    offlineBox(el);
    const box = el.querySelector('#pb-list'), urgent = el.querySelector('.pb-urgent');
    const paint = () => {
      const sos = !UI.q.trim() && UI.cat === 'emer';
      urgent.innerHTML = sos ? '<h2>緊急電話</h2>' + telCard() : '';
      el.querySelector('.pb-prepare').hidden = sos;
      box.innerHTML = list();
      window.WordCards?.bind(box);
      el.querySelectorAll('[data-cat]').forEach(b => { const on = !UI.q && b.dataset.cat === UI.cat; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    };
    const ensureWorld = () => {
      if (wDone || !String(UI.q || '').trim()) return;
      loadWorld().then(() => { if (box.isConnected && String(UI.q || '').trim()) paint(); });
    };
    box.onclick = e => {
      if(e.target.closest('.wc-line'))return;
      const s = e.target.closest('[data-say]'), b = e.target.closest('[data-show]');
      if (s) { const w = KEYS[+s.dataset.say]; if (w) App.speak(String(w.kana || w.jp).replace(/〜/g, '')); }
      if (b) { const w = KEYS[+b.dataset.show]; if (w) showBig(w); }
    };
    const inp = el.querySelector('.pb-search');
    let t = null;
    inp.oninput = () => {
      UI.q = inp.value; clearTimeout(t);
      t = setTimeout(() => {
        if (!box.isConnected) return;
        App.replaceEntry('phrasebook', { ...(UI.q.trim() ? { q: UI.q } : { cat: UI.cat }), ...(params.main ? { main: 1 } : {}) });
        paint(); ensureWorld();
      }, 120);
    };
    el.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => { clearTimeout(t); UI.cat = b.dataset.cat; UI.q = ''; inp.value = ''; App.replaceEntry('phrasebook', { cat: UI.cat, ...(params.main ? { main: 1 } : {}) }); paint(); window.scrollTo(0, 0); });
    paint(); ensureWorld();
  }

  App.register('phrasebook', { title: '旅遊手冊', icon: '📖', nav: false, navParent: 'lookup', render });
  window.Phrasebook = { MUST, EMER, SPOTS, SYN, terms, search: q => search(q).ph, loadWorld, kataKana, showBig, romOf, kanaOf, showRom };
})();
