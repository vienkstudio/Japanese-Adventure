// N5–N1 挑戰（仿 JLPT 題型）：路由 challenge（等級選單）、challenge-play（作答）
// 題目從 data/mind/lex-n*.js、data/mind/grammar.js、data/reading/daily.js 自動產生；資料需要時才載入。
// 存檔：App.state.chal = { timed, best:{'N5:vocab':0..100}, pass:{N5:1} }；單字／文法掌握走 Learn.record（App.state.learn，舊 chal.m 由 learn.js 遷移）
// 星數走 App.reward('chal:N5:vocab', stars)，存在 App.state.cleared。
(function () {
  const esc = s => App.esc(String(s == null ? '' : s));
  const LVS = ['N5', 'N4', 'N3', 'N2', 'N1'];
  const lvN = L => LVS.indexOf(L);
  const zhOK = L => lvN(L) <= 1;   // N5、N4 題幹可附中文；N3 以上作答前不給中文（解說才有）
  const LV_TIP = { N5: '基本單字・句型', N4: '日常簡單會話', N3: '日常與一般文章', N2: '工作、新聞程度', N1: '論說文、高階表達' };
  const TYPES = [
    { id: 'vocab', ic: '🔤', name: '單字', desc: '漢字讀音・表記・文脈規定・意思' },
    { id: 'grammar', ic: '🧩', name: '文法', desc: '文法形式判斷・句子重組 ★' },
    { id: 'reading', ic: '📄', name: '讀解', desc: '短文讀解・句意理解' },
    { id: 'listen', ic: '🎧', name: '聽解', desc: '聽單字・聽句子後選答案' },
    { id: 'mock', ic: '📝', name: '30 題診斷測驗', desc: '四大題・參考換算分（不是正式成績）' }
  ];
  // 首頁「今日任務」用的綜合 10 題（不列在選單）
  const MIX = { id: 'mix', ic: '🎯', name: '綜合', desc: '單字・文法・讀解各幾題' };
  const typeOf = t => t === 'mix' ? MIX : TYPES.find(x => x.id === t);
  const SEC = { vocab: '文字・語彙', grammar: '文法', reading: '讀解', listen: '聽解' };
  const PASS = { N5: 44, N4: 50, N3: 53, N2: 50, N1: 55 };
  // 模擬考配分（仿 JLPT 180 分制）：N1–N3 文字語彙 30＋文法 30（言語知識 60）、讀解 60、聽解 60；N4–N5 文字語彙 40＋文法 40＋讀解 40（言語知識・讀解 120）、聽解 60
  // 合格：總分 ≥ 合格點，且每個得分區分 ≥ 基準點（60 分區分 19、120 分區分 38）
  const PTS = L => lvN(L) >= 2 ? { vocab: 30, grammar: 30, reading: 60, listen: 60 } : { vocab: 40, grammar: 40, reading: 40, listen: 60 };
  const AREAS = L => lvN(L) >= 2 ? [['言語知識（文字・語彙・文法）', ['vocab', 'grammar'], 19], ['讀解', ['reading'], 19], ['聽解', ['listen'], 19]] : [['言語知識（文字・語彙・文法）・讀解', ['vocab', 'grammar', 'reading'], 38], ['聽解', ['listen'], 19]];
  const PASS180 = { N1: 100, N2: 90, N3: 95, N4: 90, N5: 80 };   // 合格線（總分 %，參考 JLPT 合格點／總分）；另每大題需 ≥ 1/3
  const PLAN = {
    vocab: [['kanji', 3], ['spell', 2], ['ctx', 3], ['mean', 2]],
    grammar: [['form', 6], ['order', 4]],
    reading: [['daily', 2], ['para', 3], ['sent', 5]],
    listen: [['lword', 4], ['ljp', 2], ['lsent', 3], ['lpara', 1]],
    mix: [['kanji', 2], ['mean', 2], ['form', 2], ['order', 1], ['sent', 2], ['para', 1]]
  };
  const MOCK = [
    ['vocab', [['kanji', 2], ['spell', 2], ['ctx', 2], ['mean', 2]]],
    ['grammar', [['form', 5], ['order', 3]]],
    ['reading', [['daily', 1], ['para', 2], ['sent', 4]]],
    ['listen', [['lword', 3], ['ljp', 1], ['lsent', 2], ['lpara', 1]]]
  ];
  const FALLBACK = { kanji: 'mean', spell: 'mean', ctx: 'mean', mean: 'lword', form: 'gmean', gmean: 'sent', order: 'form', daily: 'para', para: 'sent', sent: 'mean', lword: 'mean', ljp: 'lword', lsent: 'lword', lpara: 'lsent' };
  const SECS = { kanji: 20, spell: 20, ctx: 30, mean: 20, form: 35, gmean: 25, order: 50, daily: 120, para: 60, sent: 40, lword: 25, ljp: 25, lsent: 40, lpara: 60 };
  const LABEL = { kanji: '漢字讀音', spell: '表記', ctx: '文脈規定', mean: '語意', form: '文法形式判斷', gmean: '文法意思', order: '句子重組', daily: '短文讀解', para: '短文讀解', sent: '句意理解', lword: '聽解・單字', ljp: '聽解・單字', lsent: '聽解・句子', lpara: '聽解・短文' };

  /* ---------------- 存檔 ---------------- */
  function rec() {
    const S = App.state;
    const c = S.chal && typeof S.chal === 'object' ? S.chal : (S.chal = {});
    if (!c.best || typeof c.best !== 'object') c.best = {};
    if (!c.pass || typeof c.pass !== 'object') c.pass = {};
    return c;
  }
  // 已掌握：統一進度 App.state.learn（Learn）中，該級單字／文法狀態 ≥ review 的數量（與知識庫、複習同一份）
  function masteredCount(L) { const a = Learn.stats({ lv: L, type: 'v' }), b = Learn.stats({ lv: L, type: 'g' }); return a.known + b.known; }
  // 已學：和學習分頁的「已學 n／m」同一個定義（最後一次答對，或已進入複習）
  function studiedCount(L) { const LL = App.state.learn || {}; let n = 0; for (const id in LL) { const e = LL[id]; if (/^(v|g):/.test(id) && e && e.m && e.m.lv === L && (e.s === 'review' || e.s === 'mastered' || (e.reps > 0 && e.g > 0))) n++; } return n; }
  // 作答記進 Learn：第一次就答對＝本來就會（3 簡單）；之後答對 2；答錯 0
  function recordAns(q, L, ok) {
    if (!q.item) return;
    const id = Learn.idOf(q.item.id); if (!id) return;
    Learn.record(id, ok ? (Learn.status(id) === 'new' ? 3 : 2) : 0, { src: 'chal', lv: L, item: Object.assign({}, q.item, { lv: L }), nosave: true });
  }
  const starsOf = (L, t) => (App.state.cleared || {})['chal:' + L + ':' + t] || 0;
  const lvKey = () => { const p = App.profile().lv; return p && p !== 'zero' ? p.toUpperCase() : 'N5'; };

  /* ---------------- 資料載入 ---------------- */
  // 有等級時也載入 JPText（挖空要以詞為單位檢查；載入失敗也照常出題，只是不用替代例句）
  function need(L) {
    const src = ['data/mind/grammar.js', 'data/mind/grammar-ex.js'];   // grammar-ex：每條文法另外 2 句例句（替代例句優先用）
    if (L) src.push('data/mind/lex-' + L.toLowerCase() + '.js', 'data/reading/daily.js');
    const base = src.reduce((p, s) => p.then(() => App.loadScript(s)), Promise.resolve());
    if (!L) return base;
    return base.then(() => App.loadScript('js/jp-text.js').then(() => window.JPText && JPText.ready ? JPText.ready(lvN(L) >= 3) : 0).catch(() => { }));
  }

  /* ---------------- 工具 ---------------- */
  const KJ = /[㐀-鿿々〆ヶ]/;
  const KANA = /^[぀-ヿー]+$/;
  const HIRA = /^[぀-ゟ]+$/;
  const shuf = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const clean = s => String(s || '').replace(/\s*[（(][^）)]*[)）]\s*/g, '').replace(/[〜～]/g, '').trim();
  const segs = z => String(z || '').replace(/（[^）]*）|\([^)]*\)/g, '').split(/[；;，,、／/・。]/).map(s => s.trim()).filter(Boolean);
  // 兩個中文意思是否「同義／重疊」：任一義項相同或互相包含（2 字以上）
  function zhClash(a, b) {
    const A = segs(a), B = segs(b);
    return A.some(x => B.some(y => x === y || (x.length >= 2 && y.length >= 2 && (x.includes(y) || y.includes(x)))));
  }
  // 從 pool 依序挑 n 個符合 ok(c, chosen) 的；pool 可以是多層（先挑前面的）
  function pick(pools, n, ok) {
    const out = [];
    for (const pool of pools) {
      for (const c of shuf(pool)) { if (out.length >= n) return out; if (ok(c, out)) out.push(c); }
    }
    return out;
  }
  // 例句去重：makeQuestions(…, {avoid:[句子…]}) 時，題目不再用這些句子（字卡已看過的例句）
  let AVOID = null;
  const avKey = s => String(s || '').replace(/[\s　。．.！!？?、，,「」『』]/g, '');
  const avoided = s => !!(AVOID && s && AVOID.has(avKey(s)));
  /* ---- 挖空以詞為單位：挖空範圍前後不得把一個詞切開（おみや（　）、きょ（　）は 這種不出） ---- */
  const CONT = /^(n|pron|adv|num|name|unk|user|conj|int|exp)$/;
  const jpReady = () => !!(window.JPText && typeof JPText.tokenize === 'function' && JPText.size > 0);
  const TK = new Map();
  const toks = s => { if (!TK.has(s)) { let t = []; try { t = JPText.tokenize(s); } catch (e) { } TK.set(s, t); } return TK.get(s); };
  // 回傳：false＝沒切到詞（可出）；token＝被切開的詞；null＝JPText 未就緒無法判斷
  function midWord(s, a, b) {
    if (!jpReady()) return null;
    for (const t of toks(s)) { const e = t.i + t.s.length; if (CONT.test(t.pos) && ((t.i < a && a < e) || (t.i < b && b < e))) return t; }
    return false;
  }
  const blankOK = (s, a, b) => midWord(s, a, b) === false;
  function unusedOf(list, used, key) { const c = list.filter(x => !used.has(key(x))); return c.length ? c[Math.floor(Math.random() * c.length)] : null; }

  /* ---------------- 題庫（每級建一次） ---------------- */
  const BANK = {};
  function stripPat(pat) {
    if (/[〜～]/.test(String(pat || '').replace(/^\s*[〜～]/, ''))) return null;   // 成對句型（〜なり〜なり、〜から〜まで…）去掉〜會變成錯字串
    const p = String(pat || '').replace(/[〜～]/g, '').replace(/（[^）]*）|\([^)]*\)/g, '').trim();
    if (!p || /[＋+／/…・A-Za-z\s]/.test(p)) return null;
    return p;
  }
  function bank(L) {
    if (BANK[L]) return BANK[L];
    const M = window.MIND || { lex: {}, gram: [] };
    const raw = (M.lex && M.lex[L]) || [];
    const words = [];
    raw.forEach((r, i) => {
      const jp = clean(String(r[0] || '').split(/;\s*/)[0]);
      const alts = String(r[1] || r[0] || '').split(/;\s*/).map(clean).filter(Boolean);
      const kana = alts[0] || jp;
      if (!jp || !r[2]) return;
      words.push({ i, jp, kana, alts, zh: String(r[2]), pos: r[3] || '', kj: KJ.test(jp) && KANA.test(kana) && kana !== jp, kn: KANA.test(kana) });
    });
    const readings = {};   // 同一個寫法的所有讀音（避免把另一個正確讀音當干擾）
    words.forEach(w => { (readings[w.jp] = readings[w.jp] || new Set()); w.alts.forEach(k => readings[w.jp].add(k)); });
    const grams = (M.gram || []).filter(g => g.lv === L).map((g, i) => ({ g, i, p: stripPat(g.pat), ex: Array.isArray(g.ex) ? g.ex : [] }));
    const gform = grams.filter(x => {
      if (!x.p || !x.ex[0] || !x.ex[1]) return false;
      const s = x.ex[0], k = s.indexOf(x.p);
      if (k < 0) return false;
      if (x.p.length === 1 && s.indexOf(x.p, k + 1) >= 0) return false;   // 單一假名出現兩次以上，挖空位置不明確
      return true;
    });
    const sents = grams.filter(x => x.ex[0] && x.ex[1]);
    const gorder = grams.map(orderOf).filter(Boolean);
    const R = window.READING, lo = L.toLowerCase();
    const arts = R && Array.isArray(R.daily) ? R.daily.filter(a => a.lv === lo) : [];
    const paraOf = a => (a.p || []).map((x, k) => ({ id: a.id + ':' + k, jp: x[0], zh: x[1], a }));
    const paras = [].concat(...arts.map(paraOf));
    const allParas = R && Array.isArray(R.daily) ? [].concat(...R.daily.map(paraOf)) : paras;
    const B = BANK[L] = {
      L, words, readings, grams, gform, sents, gorder, arts, paras, allParas,
      dailyQ: arts.filter(a => Array.isArray(a.q) && a.q.length >= 3),
      ctx: null
    };
    return B;
  }
  // 文脈規定：找出例句中「原形」出現的本級單字（例句來源：全部文法例句＋每日短文）
  function ctxOf(B) {
    if (B.ctx) return B.ctx;
    const M = window.MIND || { gram: [] };
    const pool = [];
    // 例句只取本級以下的文法與短文，避免 N5 題目出現 N2 句型
    (M.gram || []).forEach(g => { if (g.ex && g.ex[0] && g.ex[1] && lvN(g.lv) >= 0 && lvN(g.lv) <= lvN(B.L)) pool.push([g.ex[0], g.ex[1]]); });
    B.allParas.forEach(p => { if (lvN(String(p.a.lv || '').toUpperCase()) <= lvN(B.L)) pool.push([p.jp, p.zh]); });
    const out = [];
    B.words.forEach(w => {
      const s = w.jp;
      if (s.length < 2 || (HIRA.test(s) && s.length < 3)) return;
      let n = 0;
      for (const [jp, zh] of pool) {
        const k = jp.indexOf(s);
        if (k < 0) continue;
        const a = jp[k - 1] || '', b = jp[k + s.length] || '';
        if (KJ.test(s[0]) && KJ.test(a)) continue;   // 是更長的漢字詞的一部分
        if (KJ.test(s[s.length - 1]) && KJ.test(b)) continue;
        if (HIRA.test(s[0]) && HIRA.test(a)) continue;
        if (/^[゠-ヿー]/.test(s) && /[゠-ヿー]/.test(a)) continue;
        if (/[゠-ヿー]$/.test(s) && /[゠-ヿー]/.test(b)) continue;
        if (midWord(jp, k, k + s.length)) continue;   // JPText 判斷挖空會切開一個詞
        out.push({ w, jp, zh, k });
        if (++n >= 2) break;
      }
    });
    return (B.ctx = out);
  }
  // 句子重組：依助詞切成小段，取連續 4 段打亂，問 ★ 位置
  function chunks(s) {
    const out = []; let cur = '';
    const isK = c => KJ.test(c) || /[゠-ヿ0-9０-９A-Za-z「]/.test(c);
    for (let i = 0; i < s.length; i++) {
      const c = s[i], nx = s[i + 1];
      cur += c;
      if (nx == null) break;
      let cut = false;
      if (c === '、' || c === 'を') cut = true;
      else if ('はがにでともへ'.includes(c) && isK(nx) && cur.length >= 2) cut = true;
      else if (/(から|まで|より|ので|のに|けど|ても|たら|れば)$/.test(cur) && cur.length > 2 && nx !== '。') cut = true;
      if (cut) { out.push(cur); cur = ''; }
    }
    if (cur) out.push(cur);
    return out;
  }
  function orderOf(x) {
    const s0 = x.ex[0], zh = x.ex[1];
    if (!s0 || !zh) return null;
    const m = s0.match(/^(.*?)([。！？!?]*)$/);
    const body = m[1], end = m[2];
    if (/[「」『』]/.test(body)) return null;
    let cs = chunks(body);
    // 不足 4 段時，在文法句型開頭再切一刀
    if (cs.length < 4 && x.p && x.p.length >= 2) {
      const k = body.indexOf(x.p);
      if (k > 0) {
        let pos = 0; const n = [];
        cs.forEach(c => { if (k > pos && k < pos + c.length) n.push(c.slice(0, k - pos), c.slice(k - pos)); else n.push(c); pos += c.length; });
        cs = n;
      }
    }
    cs = cs.filter(Boolean);
    if (cs.length < 4 || cs.some(c => c.length > 14)) return null;
    // 找含句型的段，取包含它的 4 段視窗；避免 4 段中有重複或「同助詞結尾」（順序可能可以互換）
    const pAt = x.p ? body.indexOf(x.p) : -1;
    let pk = -1;
    if (pAt >= 0) { let pos = 0; cs.forEach((c, i) => { if (pk < 0 && pAt < pos + c.length) pk = i; pos += c.length; }); }
    const wins = [];
    for (let a = 0; a + 4 <= cs.length; a++) wins.push(a);
    const ok = a => {
      const w = cs.slice(a, a + 4);
      if (new Set(w).size < 4) return false;
      const tails = w.slice(0, 3).map(c => c.slice(-1)).filter(t => 'はがにでともへを'.includes(t));
      return new Set(tails).size === tails.length;
    };
    const good = wins.filter(ok);
    if (!good.length) return null;
    const pref = pk >= 0 ? good.filter(a => pk >= a && pk < a + 4) : [];
    const a = (pref.length ? pref : good)[0];
    return { x, pre: cs.slice(0, a).join(''), parts: cs.slice(a, a + 4), post: cs.slice(a + 4).join('') + end, zh };
  }

  /* ---------------- 讀音干擾：長音／促音／濁音／拗音 變化 ---------------- */
  const DK = 'かがきぎくぐけげこごさざしじすずせぜそぞただちぢつづてでとどはばひびふぶへべほぼ';
  const HD = 'はぱひぴふぷへぺほぽ';
  const O_ROW = 'おこごそぞとどのほぼぽもよろょ', E_ROW = 'えけげせぜてでねへべぺめれ';
  function mutate(k) {
    const out = new Set(), a = [...k];
    a.forEach((c, i) => {
      const d = DK.indexOf(c);
      if (d >= 0) { const r = a.slice(); r[i] = DK[d % 2 ? d - 1 : d + 1]; out.add(r.join('')); }
      const h = HD.indexOf(c);
      if (h >= 0) { const r = a.slice(); r[i] = HD[h % 2 ? h - 1 : h + 1]; out.add(r.join('')); }
      if (c === 'う' && i > 0 && O_ROW.includes(a[i - 1])) out.add(a.slice(0, i).concat(a.slice(i + 1)).join(''));
      if (c === 'い' && i > 0 && E_ROW.includes(a[i - 1])) out.add(a.slice(0, i).concat(a.slice(i + 1)).join(''));
      if (O_ROW.includes(c) && a[i + 1] !== 'う' && i < a.length - 1) out.add(a.slice(0, i + 1).concat(['う'], a.slice(i + 1)).join(''));
      if (c === 'っ') out.add(a.slice(0, i).concat(a.slice(i + 1)).join(''));
      if (i > 0 && i < a.length - 1 && /[かきくけこさしすせそたちつてとぱぴぷぺぽ]/.test(c) && a[i - 1] !== 'っ' && !/[っゃゅょ]/.test(a[i - 1])) out.add(a.slice(0, i).concat(['っ'], a.slice(i)).join(''));
      if (c === 'ゅ' || c === 'ょ') { const r = a.slice(); r[i] = c === 'ゅ' ? 'ょ' : 'ゅ'; out.add(r.join('')); }
    });
    out.delete(k);
    return [...out].filter(x => x.length >= 2 && kanaOK(x, k));
  }
  // 干擾項也必須是「念得出來的日語」（評審 v17、v18：かんっしょう、せっぢ 這種假字不能出現）
  function kanaOK(x, k) {
    if (/^[っゃゅょーん]/.test(x) || /っ$/.test(x)) return false;
    if (/[ぢづ]/.test(x) && !/[ぢづ]/.test(k)) return false;   // ぢ／づ 只在原詞有時才用
    const a = [...x];
    for (let i = 0; i < a.length; i++) {
      const c = a[i], p = a[i - 1] || '', pp = a[i - 2] || '';
      if (c === 'っ') {
        if (!/^[かきくけこさしすせそたちつてとぱぴぷぺぽ]$/.test(a[i + 1] || '')) return false;   // 促音後面只能接清音 k／s／t／p
        if (/[んっーゃゅょ]/.test(p) || (p === 'う' && O_ROW.includes(pp)) || (p === 'い' && E_ROW.includes(pp))) return false;   // ん、長音之後不會有促音
      }
      if (/[ゃゅょ]/.test(c) && !/[きしちにひみりぎじぢびぴ]/.test(p)) return false;
    }
    return true;
  }

  // 假名寫的詞：中文裡和它同音的漢字寫法（あいまい→曖昧）拿掉
  let KANA2KJ = null;
  function zhNoSpell(w) {
    if (!w || !w.zh || KJ.test(w.jp)) return w && w.zh;
    if (!KANA2KJ) { KANA2KJ = new Map(); const lex = (window.MIND && MIND.lex) || {}; Object.keys(lex).forEach(L => (lex[L] || []).forEach(r => { const j = String(r[0] || '').split(/[;；,、(（]/)[0].trim(), k = String(r[1] || '').split(/[;；,、(（]/)[0].trim(); if (j && k && KJ.test(j)) { if (!KANA2KJ.has(k)) KANA2KJ.set(k, new Set()); KANA2KJ.get(k).add(j); } })); }
    const S = KANA2KJ.get(w.kana || w.jp) || new Set(), k0 = String(w.kana || w.jp);
    const sameRead = s => { if (!/^[㐀-鿿々]{2,}$/.test(s) || !window.JPText || !JPText.tokenize) return false; try { const t = JPText.tokenize(s).filter(x => !x.sym); return t.length === 1 && t[0].known && JPText.toHira(t[0].kana || '') === JPText.toHira(k0); } catch (e) { return false; } };
    const parts = String(w.zh).split(/[；;]/).map(s => s.trim()).filter(Boolean), keep = parts.filter(s => !S.has(s) && !sameRead(s));
    return keep.length && keep.length < parts.length ? keep.join('；') : w.zh;
  }
  // 評審 v18：句子中文會洩答案（社長→「從社長那裡」、だから→「正因為如此」）就不顯示
  function zhLeak(zh, w) {
    zh = String(zh || ''); if (!zh) return false;
    if ([...String(w.jp)].some(ch => KJ.test(ch) && zh.includes(ch))) return true;
    return String(w.zh || '').replace(/（[^）]*）|\([^)]*\)/g, '').split(/[；;，,、／/]/).map(s => s.trim()).some(s => s.length >= 2 && zh.includes(s));
  }
  /* ---------------- 題目產生器 ---------------- */
  // 題目：{k, label, ask, body, opts, ans, explain, item, mk:[kind,i], say, col, key}
  const wordItem = (w, L) => ({ id: 'word:' + w.jp, jp: w.jp, kana: w.kana !== w.jp ? w.kana : '', romaji: '', zh: w.zh, hint: '', source: '🏆 挑戰 ' + L });
  const gramItem = x => ({ id: x.g.id, jp: x.g.pat, kana: '', romaji: '', zh: x.g.zh, hint: (x.ex[0] ? '例：' + x.ex[0] + '（' + (x.ex[1] || '') + '）' : '') + (x.g.conn ? '｜接續：' + x.g.conn : ''), source: '📐 文法' });
  const sentItem = (jp, zh, L) => ({ id: 'phrase:' + jp, jp, kana: '', romaji: '', zh, hint: '', source: '🏆 挑戰 ' + L });
  const wordExplain = w => `<b class="jp">${esc(w.jp)}</b>${w.kana !== w.jp ? `（<span class="jp">${esc(w.kana)}</span>）` : ''}＝${esc(w.zh)}`;
  const gramExplain = x => `<b class="jp">${esc(x.g.pat)}</b>＝${esc(x.g.zh)}${x.g.conn ? `<br><span class="muted">接續：${esc(x.g.conn)}</span>` : ''}${x.ex[0] ? `<br><span class="jp">${esc(x.ex[0])}</span><br><span class="muted">${esc(x.ex[1] || '')}</span>` : ''}${x.g.note ? `<br><span class="muted">💡 ${esc(x.g.note)}</span>` : ''}`;
  function build(q, ans, dis) {
    if (dis.length < 2) return null;
    const opts = shuf([ans].concat(dis.slice(0, 3)));
    return Object.assign(q, { opts, ans: opts.indexOf(ans) });
  }
  const FUNC = ['conj', 'adv', 'int', 'exp', 'part'];
  const posPools = (w, cand) => FUNC.includes(w.pos) ? [cand.filter(x => !FUNC.includes(x.pos))] : [cand.filter(x => x.pos === w.pos), cand];
  const overlap = (a, b) => a.includes(b) || b.includes(a);   // 紙／手紙 這種互相包含的寫法不能同時當選項
  // 中文同形：日文寫法（新字體轉繁體後）就是中文意思之一，例：原則＝原則、交渉＝交涉
  const SHIN = '渉涉対對応應国國学學会會価價経經済濟発發説說読讀転轉鉄鐵気氣図圖歩步毎每様樣楽樂薬藥来來売賣続續実實写寫帰歸広廣戦戰関關円圓区區単單断斷権權歴歷験驗険險検檢証證総總労勞営營栄榮覚覺挙舉拠據処處当當党黨伝傳体體声聲圧壓囲圍辺邊変變恋戀湾灣両兩満滿県縣軽輕弁辯与與仮假巻卷勧勸拡擴乱亂礼禮辞辭鉱礦児兒従從縦縱獣獸渋澀弾彈脳腦悩惱焼燒畳疊譲讓醸釀剰剩浄淨状狀条條触觸嘱囑尽盡粋粹酔醉随隨枢樞数數静靜窃竊専專浅淺践踐銭錢潜潛繊纖禅禪壮壯争爭荘莊捜搜挿插巣巢装裝蔵藏臓臟属屬堕墮駄馱帯帶滞滯台臺沢澤担擔胆膽団團遅遲昼晝虫蟲鋳鑄庁廳聴聽逓遞点點灯燈闘鬪独獨届屆弐貳廃廢麦麥髪髮抜拔晩晚蛮蠻秘祕浜濱払拂仏佛並竝舗舖宝寶豊豐没沒万萬黙默訳譯予豫余餘揺搖謡謠頼賴覧覽竜龍猟獵緑綠塁壘涙淚励勵霊靈齢齡暦曆炉爐楼樓録錄駅驛観觀顔顏亀龜偽僞戯戲犠犧旧舊峡峽狭狹郷鄉暁曉勲勳径徑茎莖恵惠掲揭渓溪蛍螢鶏鷄芸藝撃擊倹儉剣劍圏圈献獻顕顯厳嚴効效恒恆黄黃号號砕碎雑雜参參桟棧蚕蠶惨慘賛贊残殘糸絲歯齒湿濕舎舍釈釋寿壽収收粛肅叙敍奨獎将將称稱壌壤嬢孃寝寢慎愼真眞穂穗髄髓斉齊摂攝絶絕双雙聡聰層層騒騷増增即卽滝瀧択擇脱脫痴癡猪豬鎮鎭盗盜稲稻徳德覇霸拝拜麺麵弥彌誉譽';
  const S2T = (() => { const m = {}; for (let i = 0; i + 1 < SHIN.length; i += 2) if (!m[SHIN[i]]) m[SHIN[i]] = SHIN[i + 1]; return m; })();
  const toT = s => [...String(s || '')].map(c => S2T[c] || c).join('');
  function sameForm(w) {
    if (!w || !w.jp || w.jp.length < 2 || !/^[㐀-鿿々]+$/.test(w.jp)) return false;
    const j = toT(w.jp);
    return segs(w.zh).some(z => z === w.jp || toT(z) === j);
  }
  const sameWordOK = (B, w) => x => x.jp !== w.jp && !w.alts.includes(x.kana) && !x.alts.includes(w.kana) && !zhClash(x.zh, w.zh);

  // 文法形式題換句：字卡已看過該文法的例句時，改用本級以下其他文法的例句中「只出現一次」這個句型的句子
  //（排除句型互相包含的文法，例：〜たばかり 的例句不能拿來考 〜ばかり）
  //（以詞為單位：JPText 斷詞後挖空範圍不得切開名詞等詞；單一假名的句型不換句；JPText 未就緒就不換句）
  function altSent(B, x) {
    const M = window.MIND || { gram: [] };
    if (!x.p || x.p.length < 2 || !jpReady()) return null;
    // 先用這條文法自己的其他例句（grammar-ex.js 的 GEX）
    const own = ((M.GEX && M.GEX[x.g.id]) || []).filter(e => e[0] && e[1] && !avoided(e[0]) && e[0].length <= 45)
      .filter(e => { const k = e[0].indexOf(x.p); return k >= 0 && e[0].indexOf(x.p, k + 1) < 0 && blankOK(e[0], k, k + x.p.length); });
    if (own.length) return own[Math.floor(Math.random() * own.length)];
    const near = new Set((M.gram || []).filter(g => { const p = stripPat(g.pat); return p && g.id !== x.g.id && (p.includes(x.p) || x.p.includes(p)); }).map(g => g.id));
    const c = (M.gram || []).filter(g => g.id !== x.g.id && !near.has(g.id) && g.ex && g.ex[0] && g.ex[1] && lvN(g.lv) >= 0 && lvN(g.lv) <= lvN(B.L) && !avoided(g.ex[0]))
      .map(g => g.ex).filter(e => { const k = e[0].indexOf(x.p); return k >= 0 && e[0].indexOf(x.p, k + 1) < 0 && e[0].length <= 45 && blankOK(e[0], k, k + x.p.length); });
    return c.length ? c[Math.floor(Math.random() * c.length)] : null;
  }
  // 干擾項是否「也放得進這個空格」：它自己的例句裡，句型前一字的字種與後面接的詞（だ／です／の／に…）都和題目相同 → 可能一題兩解，不當干擾
  const tailOf = t => { const m = String(t || '').match(/^(です|でし|だっ|だ|では|でも|なら|なの|な|の|に|を|が|は|と|も|で|。|、)/); return m ? (/^(です|でし|だっ|だ)$/.test(m[1]) ? 'COP' : m[1]) : ''; };
  const cls = c => !c ? '' : KJ.test(c) || /[゠-ヿー]/.test(c) ? 'N' : /[぀-ゟ]/.test(c) ? 'H' : 'O';
  function slotFits(y, before, after) {
    const e = y.ex && y.ex[0]; if (!e || !y.p) return false;
    const j = e.indexOf(y.p); if (j < 0) return false;
    const a = tailOf(after); if (!a) return false;
    return a === tailOf(e.slice(j + y.p.length)) && cls(before) === cls(e[j - 1] || '');
  }
  const GEN = {
    // 漢字讀音：畫線的字怎麼念
    kanji(B, used, w0) {
      const w = w0 || unusedOf(B.words.filter(w => w.kj), used, w => 'w' + w.i); if (!w) return null;
      const bad = B.readings[w.jp] || new Set(w.alts);
      const fake = mutate(w.kana).filter(k => !bad.has(k));
      const real = B.words.filter(x => x.kj && x.pos === w.pos && !bad.has(x.kana) && Math.abs(x.kana.length - w.kana.length) <= 1).map(x => x.kana);
      const dis = [];
      const add = k => { if (dis.length < 3 && !dis.includes(k) && k !== w.kana && !bad.has(k)) dis.push(k); };
      // 干擾項照日檢：先用長音、促音、濁音、拗音只差一點的假讀音，不夠才用其他詞的讀音（同長度、同開頭優先）
      shuf(fake).forEach(add);
      shuf(real).sort((a, b) => (b[0] === w.kana[0]) - (a[0] === w.kana[0])).forEach(add);
      // 題目放進句子裡、畫線（文法例句或更多例句中最短、出現一次的那句）；找不到才只出單字
      const M = window.MIND || {}, sents = [];
      // 本級以下文法的例句優先（N4 題盡量不出 N1 句型的句子），其次較高級的短句
      const pen = g => lvN(g.lv) >= 0 && lvN(g.lv) <= lvN(B.L) ? 0 : 1000;
      (M.gram || []).forEach(g => { if (g.ex && g.ex[0]) sents.push([g.ex[0], pen(g)]); if (M.GEX) (M.GEX[g.id] || []).forEach(e => { if (e && e[0]) sents.push([e[0], pen(g)]); }); });
      // 每日短文（本站原創）的句子：短文級數 ≤ 本級優先
      const RD = window.READING && READING.daily;
      if (Array.isArray(RD)) RD.forEach(a => { const al = a.lv === 'zero' ? 'N5' : String(a.lv || '').toUpperCase(), p = lvN(al) >= 0 && lvN(al) <= lvN(B.L) ? 0 : 1000; (a.p || []).forEach(pp => String(pp[0] || '').split(/(?<=[。！？])/).forEach(s => { s = s.trim(); if (s) sents.push([s, p]); })); });
      const sn0 = sents.filter(([s, p]) => { const k = s.indexOf(w.jp); return k >= 0 && s.indexOf(w.jp, k + 1) < 0 && s.length <= (p ? 28 : 40) && !avoided(s) && !KJ.test(s[k - 1] || '') && !KJ.test(s[k + w.jp.length] || ''); }).sort((a, b) => a[1] + a[0].length - b[1] - b[0].length)[0], sn = sn0 ? sn0[0] : null;
      const body = sn ? `<div class="ch-sent jp">${esc(sn.slice(0, sn.indexOf(w.jp)))}<u>${esc(w.jp)}</u>${esc(sn.slice(sn.indexOf(w.jp) + w.jp.length))}</div>` : `<div class="ch-big jp"><u>${esc(w.jp)}</u></div>`;
      return build({ k: 'kanji', key: 'w' + w.i, ask: '畫線的字怎麼念？', body, explain: wordExplain(w), item: wordItem(w, B.L), mk: ['w', w.i] }, w.kana, dis);
    },
    // 表記：假名寫成漢字
    spell(B, used) {
      const w = unusedOf(B.words.filter(w => w.kj), used, w => 'w' + w.i); if (!w) return null;
      const ok = sameWordOK(B, w);
      const cand = B.words.filter(x => x.kj && ok(x));
      const share = cand.filter(x => x.pos === w.pos && [...x.jp].some(c => KJ.test(c) && w.jp.includes(c)));
      const same = cand.filter(x => x.pos === w.pos && x.jp.length === w.jp.length);
      const dis = pick([share, same, cand], 3, (c, o) => !overlap(c.jp, w.jp) && !o.some(y => overlap(y.jp, c.jp))).map(x => x.jp);
      return build({ k: 'spell', key: 'w' + w.i, ask: '寫成漢字是哪一個？', body: `<div class="ch-big jp">${esc(w.kana)}</div>`, explain: wordExplain(w), item: wordItem(w, B.L), mk: ['w', w.i] }, w.jp, dis);
    },
    // 文脈規定：（　　）裡放哪個字
    ctx(B, used, w0) {
      const c = unusedOf(ctxOf(B).filter(c => !avoided(c.jp) && (!w0 || c.w === w0)), used, c => 'w' + c.w.i); if (!c) return null;
      const w = c.w, ok = sameWordOK(B, w);
      const cand = B.words.filter(x => ok(x) && !c.jp.includes(x.jp) && !(x.jp.length === 1 && w.jp.length > 1));   // 評審 v18：不拿單字碎片（営、様）當干擾
      const near = cand.filter(x => x.pos === w.pos && Math.abs(x.jp.length - w.jp.length) <= 1 && KJ.test(x.jp) === KJ.test(w.jp));
      const dis = pick([near, cand.filter(x => x.pos === w.pos)], 3, (x, o) => !overlap(x.jp, w.jp) && !o.some(y => overlap(y.jp, x.jp) || zhClash(y.zh, x.zh))).map(x => x.jp);
      const s = esc(c.jp.slice(0, c.k)) + '<span class="ch-blank">（　　）</span>' + esc(c.jp.slice(c.k + w.jp.length));
      return build({ k: 'ctx', key: 'w' + w.i, ask: '（　　）裡放哪個字最適合？', body: `<div class="ch-sent jp">${s}</div>` + (zhOK(B.L) && !zhLeak(c.zh, w) ? `<p class="muted center">${esc(c.zh)}</p>` : ''), explain: wordExplain(w) + `<br><span class="jp">${esc(c.jp)}</span><br><span class="muted">${esc(c.zh)}</span>`, item: wordItem(w, B.L), mk: ['w', w.i] }, w.jp, dis);
    },
    // 語意：單字的中文意思（中文同形詞如 原則＝原則 看字就對，改出讀音題或文脈題）
    mean(B, used) {
      const w = unusedOf(B.words, used, w => 'w' + w.i); if (!w) return null;
      if (sameForm(w)) { const q = (w.kj && GEN.kanji(B, used, w)) || GEN.ctx(B, used, w); if (q) return q; used.add('w' + w.i); return null; }
      const ok = sameWordOK(B, w);
      const cand = B.words.filter(ok);
      const dis = pick(posPools(w, cand), 3, (x, o) => !o.some(y => zhClash(y.zh, x.zh))).map(x => x.zh);
      // 評審 v18：N2／N1 不附讀音；假名詞（あいまい）的中文若寫出漢字寫法（曖昧；模糊），把那一段拿掉免得送分
      const showKana = w.kana !== w.jp && !/^N[12]$/.test(B.L);
      return build({ k: 'mean', key: 'w' + w.i, ask: '意思是哪一個？', body: `<div class="ch-big jp">${esc(w.jp)}</div>${showKana ? `<p class="muted center jp">${esc(w.kana)}</p>` : ''}`, explain: wordExplain(w), item: wordItem(w, B.L), mk: ['w', w.i] }, zhNoSpell(w), dis);
    },
    // 文法形式判斷：（　　）裡放哪個句型
    form(B, used) {
      const x0 = unusedOf(B.gform, used, x => 'g' + x.i); if (!x0) return null;
      let x = x0;
      if (avoided(x0.ex[0])) { const alt = altSent(B, x0); if (!alt) return GEN.gmean(B, used, x0); x = Object.assign({}, x0, { ex: alt }); }
      const g = x.g, head = c => String(c || '').split(/[＋+／]/)[0].slice(0, 2);
      const k0 = x.ex[0].indexOf(x.p), after = x.ex[0].slice(k0 + x.p.length), before = x.ex[0][k0 - 1] || '';
      const okD = y => y.p && y.i !== x.i && y.p !== x.p && !y.p.includes(x.p) && !x.p.includes(y.p) && y.g.zh !== g.zh
        && !(g.rel || []).includes(y.g.id) && !(g.pre || []).includes(y.g.id) && !(y.g.rel || []).includes(g.id) && !zhClash(y.g.zh, g.zh)
        && x.ex[0].replace(x.p, y.p) !== x.ex[0] && !slotFits(y, before, after);
      const cand = B.grams.filter(okD);
      const p1 = cand.filter(y => y.g.cat !== g.cat && head(y.g.conn) === head(g.conn));
      const p2 = cand.filter(y => y.g.cat !== g.cat);
      const dis = pick([p1, p2, cand], 3, (y, o) => !o.some(z => z.p === y.p || z.p.includes(y.p) || y.p.includes(z.p))).map(y => y.p);
      const s = x.ex[0], k = s.indexOf(x.p);
      const body = `<div class="ch-sent jp">${esc(s.slice(0, k))}<span class="ch-blank">（　　）</span>${esc(s.slice(k + x.p.length))}</div>` + (zhOK(B.L) ? `<p class="muted center">${esc(x.ex[1])}</p>` : '');
      // gx：答錯時給 GrammarUI.explainHTML 解釋其他選項（挖空句、句意、正解文法）
      return build({ k: 'form', key: 'g' + x.i, ask: '（　　）裡放什麼最適合？', body, explain: gramExplain(x), item: gramItem(x), mk: ['g', x.i], gx: { s: s.slice(0, k) + '（　）' + s.slice(k + x.p.length), zh: x.ex[1] || '', ref: g.id, lv: B.L } }, x.p, dis);
    },
    // 文法意思：句型的中文意思（字卡已用掉例句、或句型挖不了空時，仍考到本課文法）
    gmean(B, used, x0) {
      const x = x0 || unusedOf(B.grams.filter(x => x.g.zh), used, x => 'g' + x.i); if (!x || !x.g.zh) return null;
      const g = x.g;
      const cand = B.grams.filter(y => y.i !== x.i && y.g.zh && y.g.pat !== g.pat && !zhClash(y.g.zh, g.zh) && !(g.rel || []).includes(y.g.id) && !(y.g.rel || []).includes(g.id) && !(g.pre || []).includes(y.g.id));
      // 干擾項取不同類別的句型（同類別多是近義句型，可能一題兩解）
      const dis = pick([cand.filter(y => y.g.cat !== g.cat)], 3, (y, o) => !o.some(z => zhClash(z.g.zh, y.g.zh))).map(y => y.g.zh);
      return build({ k: 'gmean', key: 'g' + x.i, ask: '這個句型的意思是？', body: `<div class="ch-big jp">${esc(g.pat)}</div>${g.conn ? `<p class="ch-conn muted center">接續：${esc(g.conn)}</p>` : ''}`, col: true, explain: gramExplain(x), item: gramItem(x), mk: ['g', x.i] }, g.zh, dis);
    },
    // 句子重組：★ 放哪一段
    order(B, used) {
      const o = unusedOf(B.gorder.filter(o => !avoided(o.x.ex[0])), used, o => 'g' + o.x.i); if (!o) return null;
      // ★ 放在不能自由移動的段（不以 は/が/に/で/と/も/、 結尾的段，通常是述語），降低「換順序也通」的機會
      const fixed = [1, 2, 3].filter(i => !/[はがにでとも、]$/.test(o.parts[i]));
      const star = fixed.length ? fixed[Math.floor(Math.random() * fixed.length)] : 3;
      const slots = [0, 1, 2, 3].map(i => `<span class="ch-slot${i === star ? ' star' : ''}">${i === star ? '★' : ''}</span>`).join('');
      const ans = o.parts[star];
      const opts = shuf(o.parts);
      const body = `<div class="ch-sent jp ch-order">${esc(o.pre)}${slots}${esc(o.post)}</div>` + (zhOK(B.L) ? `<p class="muted center">${esc(o.zh)}</p>` : '');
      const full = esc(o.pre) + o.parts.map((p, i) => i === star ? `<b class="ch-ans">${esc(p)}</b>` : esc(p)).join('') + esc(o.post);
      return { k: 'order', key: 'g' + o.x.i, ask: '把四段排成正確的句子，★ 放哪一段？', body, opts, ans: opts.indexOf(ans), explain: `<span class="jp">${full}</span><br>` + gramExplain(o.x), item: gramItem(o.x), mk: ['g', o.x.i] };
    },
    // 短文讀解：每日短文＋題目
    daily(B, used) {
      const a = unusedOf(B.dailyQ, used, a => 'a' + a.id); if (!a) return null;
      const body = `<div class="ch-passage jp">${a.p.map(x => `<p>${esc(x[0])}</p>`).join('')}</div><p class="ch-qq">${esc(a.q[0])}</p>`;
      const opts = shuf(a.q.slice(1, 4)), ans = a.q[1];
      return { k: 'daily', key: 'a' + a.id, ask: '讀完短文，回答問題。', body, opts, ans: opts.indexOf(ans), col: true, explain: `<b>${esc(ans)}</b><br>` + a.p.map(x => `<span class="muted">${esc(x[1])}</span>`).join('<br>'), item: null };
    },
    // 短文讀解：段落意思
    para(B, used) {
      const p = unusedOf(B.paras.filter(p => !avoided(p.jp)), used, p => 'p' + p.id); if (!p) return null;
      const others = B.allParas.filter(y => y.zh !== p.zh && y.jp !== p.jp);
      const dis = pick([others.filter(y => y.a.lv === p.a.lv && y.a.id !== p.a.id), others], 3, (y, o) => !o.some(z => z.zh === y.zh)).map(y => y.zh);
      return build({ k: 'para', key: 'p' + p.id, ask: '這段文章的意思是？', body: `<div class="ch-passage jp"><p>${esc(p.jp)}</p></div>`, col: true, explain: `<span class="jp">${esc(p.jp)}</span><br><b>${esc(p.zh)}</b>`, item: p.jp.length <= 40 ? sentItem(p.jp, p.zh, B.L) : null }, p.zh, dis);
    },
    // 句意理解：例句意思
    sent(B, used) {
      const x = unusedOf(B.sents.filter(x => !avoided(x.ex[0])), used, x => 'g' + x.i); if (!x) return null;
      const dis = pick([B.sents.filter(y => y.i !== x.i && y.ex[1] !== x.ex[1] && y.ex[0] !== x.ex[0])], 3, (y, o) => !o.some(z => z.ex[1] === y.ex[1])).map(y => y.ex[1]);
      return build({ k: 'sent', key: 'g' + x.i, ask: '這句話的意思是？', body: `<div class="ch-sent jp">${esc(x.ex[0])}</div>`, col: true, explain: `<span class="jp">${esc(x.ex[0])}</span><br><b>${esc(x.ex[1])}</b><br>` + gramExplain(x), item: gramItem(x), mk: ['g', x.i] }, x.ex[1], dis);
    },
    // 聽解：聽單字選意思
    lword(B, used) {
      const w = unusedOf(B.words.filter(w => w.kn), used, w => 'w' + w.i); if (!w) return null;
      const bad = B.readings[w.jp] || new Set(w.alts);
      const homoZh = B.words.filter(y => y.alts.includes(w.kana)).map(y => y.zh);   // 同音字的意思都不能當干擾
      const ok = sameWordOK(B, w);
      const cand = B.words.filter(x => ok(x) && !bad.has(x.kana) && !homoZh.some(z => zhClash(z, x.zh)));
      const dis = pick(posPools(w, cand), 3, (x, o) => !o.some(y => zhClash(y.zh, x.zh))).map(x => x.zh);
      return build({ k: 'lword', key: 'w' + w.i, ask: '聽到的單字是什麼意思？', say: w.kana, body: '', explain: wordExplain(w), item: wordItem(w, B.L), mk: ['w', w.i] }, w.zh, dis);
    },
    // 聽解：聽單字選寫法
    ljp(B, used) {
      const w = unusedOf(B.words.filter(w => w.kn && w.kj), used, w => 'w' + w.i); if (!w) return null;
      const homo = new Set(B.words.filter(y => y.alts.includes(w.kana)).map(y => y.jp));   // 同音字都不能當干擾
      const cand = B.words.filter(x => x.kj && !homo.has(x.jp) && !x.alts.includes(w.kana) && sameWordOK(B, w)(x));
      const dis = pick([cand.filter(x => x.pos === w.pos && x.jp.length === w.jp.length), cand.filter(x => x.pos === w.pos), cand], 3, (x, o) => !overlap(x.jp, w.jp) && !o.some(y => overlap(y.jp, x.jp))).map(x => x.jp);
      return build({ k: 'ljp', key: 'w' + w.i, ask: '聽到的是哪一個字？', say: w.kana, body: '', explain: wordExplain(w), item: wordItem(w, B.L), mk: ['w', w.i] }, w.jp, dis);
    },
    // 聽解：聽句子選意思
    lsent(B, used) {
      const q = GEN.sent(B, used); if (!q) return null;
      return Object.assign(q, { k: 'lsent', ask: '聽到的句子是什麼意思？', say: B.sents.find(x => 'g' + x.i === q.key).ex[0], body: '' });
    },
    // 聽解：聽短文段落
    lpara(B, used) {
      const short = B.paras.filter(p => p.jp.length <= 70);
      const p = unusedOf(short, used, p => 'p' + p.id); if (!p) return null;
      const q = GEN.para(Object.assign({}, B, { paras: [p] }), used); if (!q) return null;
      return Object.assign(q, { k: 'lpara', ask: '聽完這段話，意思是？', say: p.jp, body: '' });
    }
  };
  /* ---------------- 題目自動檢查：選項唯一、不重疊、無疊字錯誤、N3 以上題幹無中文 ---------------- */
  const JPK = ['kanji', 'spell', 'ctx', 'form', 'ljp', 'order'], ZHK = ['mean', 'lword', 'gmean'];
  function problems(q, L) {
    const e = [], o = (q && q.opts) || [];
    if (!q) return ['null'];
    if (o.length < 3) e.push('選項不足');
    if (!(q.ans >= 0 && q.ans < o.length)) e.push('正解索引錯');
    if (o.some(x => !String(x).trim())) e.push('空選項');
    if (new Set(o.map(x => String(x).trim())).size !== o.length) e.push('選項重複');
    if (JPK.includes(q.k)) o.forEach((a, i) => o.forEach((b, j) => { if (i !== j && a.length && b.includes(a) && q.k !== 'order' && q.k !== 'kanji') e.push('選項包含：' + a + '⊂' + b); }));
    if (ZHK.includes(q.k)) o.forEach((a, i) => o.forEach((b, j) => { if (i < j && zhClash(a, b)) e.push('中文同義：' + a + '≈' + b); }));
    if (q.k === 'form') o.forEach(a => { if (/[〜～＋+／]/.test(a) || /^(.{2,})\1$/.test(a)) e.push('疊字或殘留符號：' + a); });
    if (!zhOK(L) && /<p class="muted center">/.test(q.body || '')) e.push('N3+ 題幹附中文');
    if (q.k === 'mean' && q.item && sameForm({ jp: q.item.jp, zh: q.opts[q.ans] })) e.push('中文同形送分');
    return [...new Set(e)];
  }
  function gen(k, B, used) {
    let q = null, kk = k, n = 0, tries = 0;
    while (!q && kk && n++ < 6) {
      try { q = GEN[kk](B, used); } catch (e) { console.warn('challenge gen', kk, e); q = null; }
      if (q && problems(q, B.L).length) { used.add(q.key); q = null; if (++tries < 4) { n--; continue; } }
      if (!q) kk = FALLBACK[kk];
    }
    if (q) { used.add(q.key); q.label = LABEL[q.k]; }
    return q;
  }
  function makeRound(L, t) {
    const B = bank(L), used = new Set(), qs = [];
    if (t === 'mock') {
      MOCK.forEach(([sec, plan]) => {
        const part = [];
        plan.forEach(([k, n]) => { for (let i = 0; i < n; i++) { const q = gen(k, B, used); if (q) { q.sec = sec; part.push(q); } } });
        qs.push(...shuf(part));
      });
    } else {
      (PLAN[t] || PLAN.vocab).forEach(([k, n]) => { for (let i = 0; i < n; i++) { const q = gen(k, B, used); if (q) { q.sec = t; qs.push(q); } } });
      return shuf(qs);
    }
    return qs;
  }

  // 共用出題（路線日檢單元、活動 choice）：Challenge.makeQuestions(lv, kind, n, {ids?})
  //   kind：GEN 題型（'mean'、'kanji'、'form'…）、題型陣列（輪流出）、或 'vocab'|'grammar'|'reading'|'listen'|'mix'|'mock'（同挑戰選單）
  //   opt.ids：只考這些 Learn id（'v:<jp>'、'g:<句型>'）；干擾項仍取同級題庫。需先載入 grammar.js＋當級 lex（Challenge.need(lv)）
  //   回傳挑戰題目格式 {k, label, ask, body(html), opts, ans, explain(html), item, say?, col?} 另加 id（Learn id，可為 null）
  function makeQuestions(L, kind, n, opt) {
    L = String(L || 'N5').toUpperCase(); if (lvN(L) < 0) L = 'N5';
    opt = opt || {}; n = Math.max(1, n || 10);
    const B = bank(L), used = new Set();
    let qs = [];
    AVOID = Array.isArray(opt.avoid) && opt.avoid.length ? new Set(opt.avoid.map(avKey).filter(x => x.length >= 4)) : null;
    if (Array.isArray(opt.ids)) {
      const J = window.Learn && Learn.jp0 ? Learn.jp0 : clean;
      const want = new Set(opt.ids.map(id => window.Learn ? Learn.idOf(id) : id).filter(Boolean));
      B.words.forEach(w => { if (!want.has('v:' + J(w.jp))) used.add('w' + w.i); });
      B.grams.forEach(x => { if (!want.has('g:' + String(x.g.id).replace(/^gram:/, ''))) used.add('g' + x.i); });
      B.arts.forEach(a => used.add('a' + a.id)); B.allParas.forEach(p => used.add('p' + p.id));
    }
    if (typeof kind === 'string' && !GEN[kind]) qs = makeRound(L, PLAN[kind] || kind === 'mock' ? kind : 'mix').slice(0, n);
    else {
      const ks = (Array.isArray(kind) ? kind : [kind]).filter(k => GEN[k]);
      if (!ks.length) ks.push('mean');
      for (let i = 0, miss = 0; qs.length < n && miss < ks.length * 2; i++) {
        const q = gen(ks[i % ks.length], B, used);
        if (q) { q.sec = q.sec || 'unit'; qs.push(q); miss = 0; } else miss++;
      }
    }
    AVOID = null;
    qs.forEach(q => { q.id = q.item && window.Learn ? Learn.idOf(q.item.id) : null; });
    return qs;
  }

  /* ---------------- 等級選單 ---------------- */
  let selLv = null;
  function renderMenu(el, params = {}) {
    selLv = LVS.includes(params.lv) ? params.lv : lvKey();
    el.innerHTML = '<p class="center muted" style="margin:48px 0">載入中…</p>';
    const loading = el.firstElementChild;
    need(null).then(() => { if (loading.isConnected) drawMenu(el); }).catch(() => { if (loading.isConnected) el.innerHTML = App.failHTML(); });
  }
  function drawMenu(el) {
    const L = selLv || (selLv = lvKey());
    const c = rec(), st = (window.MIND && MIND.STATS) || { lex: {}, gram: {} };
    const sumStars = l => TYPES.reduce((s, t) => s + starsOf(l, t.id), 0);
    const tot = (st.lex[L] || 0) + (st.gram[L] || 0), got = masteredCount(L);
    const pct = tot ? Math.min(100, Math.round(got / tot * 100)) : 0;
    const pds = pending(), isPd = t => pds.find(x => x.G.L === L && x.G.t === t);   // U09：有做到一半的就標出來
    const passed = c.pass[L], mockBest = c.best[L + ':mock'];
    el.innerHTML = `<section class="ch">
      <h1 class="ch-h">🏆 N5–N1 挑戰<small>仿 JLPT 題型・10 題一輪・答對 70% 以上得星</small></h1>
      <div class="tabs ch-tabs" role="group" aria-label="選擇等級">${LVS.map(l => `<button type="button" data-lv="${l}" class="${l === L ? 'on' : ''}" aria-pressed="${l === L}">${l}<small>${sumStars(l) ? ` ⭐${sumStars(l)}` : ''}${c.pass[l] ? ' 🎓' : ''}</small></button>`).join('')}</div>
      <div class="panel ch-lv">
        <div class="ch-lvh"><span class="ch-badge" style="background:color-mix(in srgb,var(--${L.toLowerCase()}) 78%,#fff)">${L}</span><b>${esc(LV_TIP[L])}</b></div>
        <div class="ch-row"><span>已掌握</span><b>${pct}%</b><small class="muted">${got}／${tot} 個單字與文法・已學 ${studiedCount(L)} 個（隔天以上還記得才算掌握）</small></div>
        <div class="bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><div style="width:${pct}%"></div></div>
        <div class="ch-row"><span>星數</span><b>⭐ ${sumStars(L)}／${TYPES.length * 3}</b><small class="muted">診斷測驗：${passed ? '🎓 曾在計時考試模式達參考門檻' : mockBest != null ? `最佳 ${mockBest}%` : isPd('mock') ? `進行中 ${isPd('mock').n}／${isPd('mock').G.qs.length}` : '尚未做'}</small></div>
      </div>
      ${pds.map((pd, k) => `<button type="button" class="btn${k ? '' : ' primary'} block ch-cont" data-cont="${k}">▶ 繼續上次：${pd.G.L} ${esc(typeOf(pd.G.t).name)}　${pd.n}／${pd.G.qs.length}</button>`).join('')}
      <div class="ch-list">${TYPES.map(t => {
        const s = starsOf(L, t.id), b = c.best[L + ':' + t.id];
        return `<button type="button" class="ch-item${t.id === 'mock' ? ' mock' : ''}" data-t="${t.id}">
          <span class="ic" aria-hidden="true">${t.ic}</span>
          <span class="tx"><b>${esc(t.name)}${t.id === 'mock' ? `<small> 參考門檻 ${PASS180[L]}／180</small>` : ''}</b><small>${esc(t.desc)}</small></span>
          <span class="rt"><span class="st" aria-label="${s} 星">${[0, 1, 2].map(i => i < s ? '⭐' : '☆').join('')}</span><small>${isPd(t.id) ? `<b class="ch-pd">進行中 ${isPd(t.id).n}／${isPd(t.id).G.qs.length}，繼續</b>` : b != null ? `最佳 ${b}%` : '未挑戰'}</small></span>
        </button>`;
      }).join('')}</div>
      <div class="ch-opt"><button type="button" class="btn sm" id="ch-timer" aria-pressed="${!!c.timed}">⏱ 限時作答：${c.timed ? '開' : '關'}</button><small class="muted">開啟後每題有作答時間，時間到算答錯（診斷測驗另計）</small></div>
      <div class="ch-opt"><button type="button" class="btn sm" id="ch-mmode" aria-pressed="${c.mockMode !== 'practice'}">📝 診斷測驗：${c.mockMode !== 'practice' ? '考試模式（交卷後看答案）' : '練習模式（每題看答案）'}</button><button type="button" class="btn sm" id="ch-mtimer" aria-pressed="${c.mockTimer !== false}">⏱ 診斷測驗計時：${c.mockTimer !== false ? '開' : '關'}</button><small class="muted">開始後不能切換，結果會註明作答條件</small></div>
    </section>`;
    el.querySelectorAll('[data-cont]').forEach(b => b.onclick = () => { const G = pds[+b.dataset.cont].G; App.go('challenge-play', { lv: G.L, t: G.t }); });
    el.querySelectorAll('[data-lv]').forEach(b => b.onclick = () => { selLv = b.dataset.lv; App.replaceEntry('challenge', { lv: selLv }); drawMenu(el); el.querySelector('[data-lv="' + selLv + '"]')?.focus({ preventScroll: true }); });
    el.querySelectorAll('[data-t]').forEach(b => b.onclick = () => App.go('challenge-play', { lv: L, t: b.dataset.t }));
    el.querySelector('#ch-timer').onclick = () => { c.timed = !c.timed; App.save(); drawMenu(el); };
    el.querySelector('#ch-mmode').onclick = () => { c.mockMode = c.mockMode === 'practice' ? 'exam' : 'practice'; App.save(); drawMenu(el); };
    el.querySelector('#ch-mtimer').onclick = () => { c.mockTimer = c.mockTimer === false; App.save(); drawMenu(el); };
  }

  /* ---------------- 作答 ---------------- */
  let TIMER = null, MT = null;
  const stopTimer = () => { if (TIMER) { clearInterval(TIMER); TIMER = null; } };
  const stopMock = () => { if (MT) { clearInterval(MT); MT = null; } };
  const mmss = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  function startMock(el, G) {
    stopMock();
    MT = setInterval(() => {
      if (!el.isConnected || G.over) { stopMock(); return; }
      if (!G.deadline) return;
      const left = Math.max(0, Math.round((G.deadline - Date.now()) / 1000)), t = el.querySelector('#ch-mt');
      if (t) { t.textContent = '⏱ ' + mmss(left); t.classList.toggle('low', left < 60); }
      if (left <= 0) { stopMock(); stopTimer(); G.timeUp = true; finish(el, G); }
    }, 500);
  }
  // 評審 v18：「繼續上次」回到同一場（同等級同題型、還沒交卷）接著作答，不重開新的一份；重新挑戰才出新題
  // 還沒交卷的一場存在 localStorage（重新整理、關掉分頁也能接著做；交卷或重新挑戰就清掉）
  // V3.43.0 U09：診斷測驗與一般題型分開存，開一輪單字題不會把做到一半的 30 題診斷蓋掉
  const RUN_KEY = 'jpq-chal-run', LAST = {}, kOf = t => t === 'mock' ? 'mock' : 'set', keyOf = t => RUN_KEY + (t === 'mock' ? '-mock' : '');
  const saveRun = G => { try { if (G && !G.over) localStorage.setItem(keyOf(G.t), JSON.stringify(G)); } catch (e) { } };
  const dropRun = t => { delete LAST[kOf(t)]; try { localStorage.removeItem(keyOf(t)); const o = JSON.parse(localStorage.getItem(RUN_KEY) || 'null'); if (o && o.t === t) localStorage.removeItem(RUN_KEY); } catch (e) { } };
  const loadRun = t => { try { for (const k of [keyOf(t), RUN_KEY]) { const G = JSON.parse(localStorage.getItem(k) || 'null'); if (G && kOf(G.t) === kOf(t) && Array.isArray(G.qs) && G.qs.length && !G.over) return G; } } catch (e) { } return null; };
  const runOf = t => { const G = LAST[kOf(t)]; return G && !G.over ? G : loadRun(t); };
  // 考試模式的作答在交卷（或放棄這份、重開新的）時一次記進 Learn
  function flushExam(G) { if (!G || !G.defer || G.flushed) return; G.flushed = 1; G.qs.forEach((q, i) => { const k = (G.picks || [])[i]; if (k != null) recordAns(q, G.L, k === q.ans); }); }
  const pending = () => ['mock', 'set'].map(runOf).filter(Boolean).map(G => ({ G, n: (G.picks || []).filter(x => x != null).length })).filter(x => x.n);
  function renderPlay(el, params) {
    stopTimer(); stopMock();
    const L = LVS.includes(params && params.lv) ? params.lv : lvKey();
    const t = typeOf(params && params.t) ? params.t : 'vocab';
    if (params && params.fresh) { flushExam(runOf(t)); dropRun(t); }
    const R = runOf(t);
    if (R && R.L === L && R.t === t && R.i < R.qs.length) {
      const G = LAST[kOf(t)] = R; if (G.answered === G.i) G.i++;   // 上次已作答、還沒按下一題
      if (G.i >= G.qs.length) return finish(el, G);
      if (t === 'mock' && G.paused != null) { G.deadline = Date.now() + G.paused; delete G.paused; }
      if (t === 'mock' && G.deadline) { if (G.deadline <= Date.now()) { G.timeUp = true; return finish(el, G); } startMock(el, G); }
      return play(el, G);
    }
    el.innerHTML = '<p class="center muted" style="margin:48px 0">出題中…</p>';
    const loading = el.firstElementChild;
    need(L).then(() => {
      if (!loading.isConnected) return;
      const qs = makeRound(L, t);
      if (!qs.length) { el.innerHTML = '<div class="panel center"><p>😵 這個等級暫時出不了題</p></div>'; return; }
      flushExam(runOf(t));   // 換一份：上一份未交卷的作答先記下來
      const G = LAST[kOf(t)] = { L, t, qs, i: 0, ok: 0, wrong: [], sec: {}, timed: !!rec().timed && t !== 'mock', picks: [], textSub: [] };
      // 診斷測驗：作答條件開始時決定、中途不能切換（考試模式＝交卷後才看答案；整場計時預設開，時間到直接交卷，沒作答的算錯）
      if (t === 'mock') { G.exam = rec().mockMode !== 'practice'; G.defer = G.exam; G.limit = qs.reduce((n, q) => n + (SECS[q.k] || 30), 0); G.timedMock = rec().mockTimer !== false; if (G.timedMock) G.deadline = Date.now() + G.limit * 1000; startMock(el, G); }
      saveRun(G);
      play(el, G);
    }).catch(() => { if (loading.isConnected) el.innerHTML = App.failHTML(); });
  }
  function voiceState() { try { return App.voiceOK ? App.voiceOK() : null; } catch (e) { return null; } }
  // 意見 D3：診斷測驗中途按返回要確認；離開期間計時暫停（G.paused＝剩餘毫秒），回來從同一題接著做
  document.addEventListener('routechange', e => {
    if (e.detail?.name !== 'challenge-play') { stopMock(); stopTimer(); }
  });
  let REL = null;
  function guardMock(G) {
    if (REL) { REL(); REL = null; }
    if (G.t !== 'mock' || G.over || !App.guardBack) return;
    const pause = () => { if (G.deadline && !G.over) { G.paused = Math.max(0, G.deadline - Date.now()); G.deadline = 0; saveRun(G); } stopMock(); stopTimer(); };
    const out = () => { if (REL) { REL(); REL = null; } pause(); App.back(); };
    REL = App.guardBack(() => {
      const q = document.querySelector('.ch-leave-q');
      if (q) { const m = q.closest('.modal-bg'); if (m) m.remove(); return; }
      App.modal('<h3 class="ch-leave-q">要離開診斷測驗嗎？</h3><p>作答進度會保存；離開期間計時<b>暫停</b>，回來從這一題接著做。</p>', [{ label: '繼續作答', cls: 'primary' }, { label: '暫停並離開', onClick: out }]);
    }, () => { REL = null; pause(); });
  }
  function play(el, G) {
    guardMock(G);
    stopTimer();
    const q = G.qs[G.i], n = G.qs.length, T = typeOf(G.t);
    const listen = !!q.say, noVoice = listen && voiceState() === false;
    const secName = G.t === 'mock' ? SEC[q.sec] : G.t === 'mix' ? LABEL[q.k] || T.name : T.name;
    el.innerHTML = `<section class="ch ch-play">
      <div class="ch-top"><span class="pill">${G.L}・${esc(secName)}</span><span class="ch-n">${G.i + 1}／${n}</span>${G.t === 'mock' ? `<span class="pill ch-mt" id="ch-mt">${G.deadline ? '⏱ ' + mmss(Math.max(0, Math.round((G.deadline - Date.now()) / 1000))) : '未計時'}</span>` : `<span class="ch-ok">✓ ${G.ok}</span>`}</div>
      <div class="bar"><div style="width:${G.i / n * 100}%"></div></div>
      ${G.timed ? `<div class="ch-time" aria-hidden="true"><i id="ch-tm"></i></div>` : ''}
      <div class="panel ch-card">
        <p class="ch-lab">${esc(q.label)}</p>
        <p class="ch-ask">${esc(q.ask)}</p>
        ${listen ? `<div class="ch-say"><button type="button" class="btn primary" id="ch-say">🔊 再聽一次</button><button type="button" class="btn sm" id="ch-slow">🐢 慢速</button></div>${noVoice ? `<p class="ch-nov muted">🔇 這台裝置沒有日文語音，改看文字：<b class="jp">${esc(q.say)}</b></p>` : ''}` : ''}
        ${q.body || ''}
        <div class="choices${q.col ? ' ch-col' : ''}">${q.opts.map((o, i) => `<button type="button" class="choice${q.col ? ' ch-long' : ''}${/[぀-ヿ㐀-鿿]/.test(o) && !q.col ? ' jp' : ''}" data-i="${i}">${esc(o)}</button>`).join('')}</div>
        <div class="feedback" id="ch-fb" aria-live="polite"></div>
      </div>
    </section>`;
    const say = r => { if (q.say && voiceState() !== false) App.speak(q.say, r); };
    if (listen) {
      el.querySelector('#ch-say').onclick = () => say();
      el.querySelector('#ch-slow').onclick = () => say(0.6);
      setTimeout(() => { if (el.isConnected && G.qs[G.i] === q) say(); }, 250);
    }
    let done = false;
    const answer = k => {
      if (done) return; done = true; stopTimer(); G.answered = G.i;
      const ok = k === q.ans, bs = el.querySelectorAll('.choice');
      if (!G.picks) G.picks = []; G.picks[G.i] = k;
      if (noVoice) { if (!Array.isArray(G.textSub)) G.textSub = []; if (!G.textSub.includes(G.i)) G.textSub.push(G.i); }   // 裝置沒有日文語音：這題聽解以文字替代完成
      if (G.exam) {
        // 考試模式：不顯示對錯、不放音效特效（專心作答），交卷後逐題檢討
        if (ok) G.ok++;
        bs.forEach((b, i) => { b.disabled = true; if (i === k) b.classList.add('on'); });
        const sec = G.sec[q.sec] || (G.sec[q.sec] = { ok: 0, n: 0 }); sec.n++; if (ok) sec.ok++;
        if (!G.defer) recordAns(q, G.L, ok);   // U08：考試模式交卷才記進複習（中途記會從「我的」紅點看出對錯）
        if (!ok && q.item && !G.wrong.some(w => w.id === q.item.id)) G.wrong.push(q.item);
        App.save(); saveRun(G);
        const last = G.i + 1 >= n;
        el.querySelector('#ch-fb').innerHTML = `<p class="muted">已作答（考試模式：交卷後一起看答案）</p><button type="button" class="btn primary block" id="ch-next">${last ? '交卷看結果' : '下一題 ➜'}</button>`;
        const nx = el.querySelector('#ch-next');
        nx.onclick = () => { if (last) finish(el, G); else { G.i++; saveRun(G); play(el, G); window.scrollTo(0, 0); } };
        try { nx.focus({ preventScroll: true }); } catch (e) { }
        return;
      }
      bs.forEach((b, i) => { b.disabled = true; if (i === q.ans) b.classList.add('ok'); else if (i === k) b.classList.add('ng'); });
      if (ok) G.ok++;
      // 打擊感（評審 v15 P1-7）：音效（3 連升調）、粒子、浮字、震動、連擊
      try {
        const F = window.Game, t = bs[k] || bs[q.ans];
        if (F) {
          if (ok) { G.combo = (G.combo || 0) + 1; F.sfx(G.combo >= 3 ? 'combo' : 'ok', G.combo); F.vibrate && F.vibrate(15); if (t) { F.burst && F.burst(t, 12); F.floatText && F.floatText(t, G.combo >= 3 ? '🔥' + G.combo : '+1'); } F.bump && F.bump('ok'); }
          else { G.combo = 0; F.sfx('ng'); F.vibrate && F.vibrate([60, 40, 60]); if (t) F.floatText && F.floatText(t, '✗', true); }
        }
      } catch (e) { }
      const sec = G.sec[q.sec] || (G.sec[q.sec] = { ok: 0, n: 0 }); sec.n++; if (ok) sec.ok++;
      recordAns(q, G.L, ok);
      if (!ok && q.item && !G.wrong.some(w => w.id === q.item.id)) G.wrong.push(q.item);
      App.save(); saveRun(G);
      const last = G.i + 1 >= n;
      el.querySelector('#ch-fb').innerHTML = `<div class="ch-exp ${ok ? 'ok' : 'ng'}">
        <p class="ch-res">${ok ? '⭕ 答對了！' : k < 0 ? '⏰ 時間到' : '❌ 答錯了'}${ok ? '' : `　正解：<b>${esc(q.opts[q.ans])}</b>`}</p>
        <div class="ch-why">${q.explain || ''}</div>
        ${q.say ? `<p class="ch-script muted">聽到的內容：<span class="jp">${esc(q.say)}</span></p>` : ''}
        ${q.item ? `<div class="ch-tb">${App.trackBtn(q.item, true)}</div>` : ''}
      </div>
      <button type="button" class="btn primary block" id="ch-next">${last ? '看結果' : '下一題 ➜'}</button>`;
      const nx = el.querySelector('#ch-next');
      nx.onclick = () => { if (last) finish(el, G); else { G.i++; saveRun(G); play(el, G); window.scrollTo(0, 0); } };
      try { nx.focus({ preventScroll: true }); } catch (e) { }
      // 答錯：文法題補「其他選項為什麼不對」、詞彙題補例句（GrammarUI；載入失敗就只顯示原本的解說）
      if (!ok && window.GrammarUI) { const why = el.querySelector('#ch-fb .ch-why'); GrammarUI.explainHTML(q).then(h => { if (h && why && why.isConnected) why.insertAdjacentHTML('beforeend', h); }).catch(() => { }); }
      setTimeout(() => { try { el.querySelector('#ch-fb').scrollIntoView({ block: 'nearest', behavior: (window.Game && Game.reduced && Game.reduced() ? 'auto' : 'smooth') }); } catch (e) { } }, 60);
    };
    el.querySelectorAll('.choice').forEach(b => b.onclick = () => answer(+b.dataset.i));
    if (G.timed) {
      const total = (SECS[q.k] || 30) * 1000, t0 = Date.now(), bar = el.querySelector('#ch-tm');
      TIMER = setInterval(() => {
        if (!el.isConnected || G.qs[G.i] !== q) { stopTimer(); return; }
        const left = Math.max(0, 1 - (Date.now() - t0) / total);
        if (bar) { bar.style.width = (left * 100) + '%'; bar.classList.toggle('low', left < 0.25); }
        if (left <= 0) answer(-1);
      }, 200);
    }
  }
  function finish(el, G) {
    if (REL) { REL(); REL = null; }
    stopTimer(); stopMock();
    if (G.over) return; G.over = true; dropRun(G.t); flushExam(G);
    const n = G.qs.length, c = rec(), key = G.L + ':' + G.t;
    const sub = Array.isArray(G.textSub) ? G.textSub.length : 0;
    let pct = Math.round(G.ok / n * 100);
    let stars = pct >= 100 ? 3 : pct >= 85 ? 2 : pct >= 70 ? 1 : 0;
    let note = '', title = '';
    if (G.t === 'mock') {
      // 分科：題數以整份考卷為準（時間到沒作答的算錯），依配分換算成 180 分制
      const P = PTS(G.L), sc = {};
      MOCK.forEach(([s]) => { const tot = G.qs.filter(q => q.sec === s).length, ok = (G.sec[s] || { ok: 0 }).ok; sc[s] = { ok, n: tot, pt: tot ? Math.round(ok / tot * P[s]) : 0, max: P[s] }; });
      const areas = AREAS(G.L).map(([name, ks, base]) => { const pt = ks.reduce((a, k) => a + sc[k].pt, 0), max = ks.reduce((a, k) => a + sc[k].max, 0); return { name, pt, max, base, good: pt >= base }; });
      const total = areas.reduce((a, x) => a + x.pt, 0);
      pct = Math.round(total / 180 * 100);
      const pass = total >= PASS180[G.L] && areas.every(x => x.good);
      stars = pass ? (pct >= 90 ? 3 : pct >= 75 ? 2 : 1) : 0;
      // 只有「考試模式＋全程計時＋聽解全用語音」達門檻才記進選單的 🎓（練習模式、未計時、文字替代只顯示本次結果）
      const strict = G.exam && G.timedMock && !sub;
      if (pass && strict) c.pass[G.L] = 1;
      title = pass ? `${G.L} 30 題診斷測驗：本次達參考門檻` : `${G.L} 30 題診斷測驗：本次未達參考門檻`;
      const cond = [G.exam ? '考試模式（交卷後看答案）' : '練習模式（每題看答案）', G.timedMock ? `全程計時 ${Math.round((G.limit || 0) / 60)} 分鐘` : '未計時', sub ? `聽解 ${sub} 題以文字替代完成（裝置沒有日文語音）` : '', G.timeUp ? '時間到自動交卷' : ''].filter(Boolean).join('・');
      note = `<b>參考換算分 ${total}／180</b>（參考門檻 ${PASS180[G.L]}）<br><small>作答條件：${esc(cond)}</small><br>` +
        MOCK.map(([s]) => `${esc(SEC[s])} ${sc[s].ok}／${sc[s].n} 題＝${sc[s].pt}／${sc[s].max} 分`).join('<br>') + '<br>' +
        areas.map(x => `${esc(x.name)} ${x.pt}／${x.max}${x.good ? '' : ` <span class="ch-low">未達基準 ${x.base}</span>`}`).join('<br>') +
        '<br><small class="muted">限制：只有 30 題（正式考試題數多很多），題目由站內題庫自動產生，分數依 JLPT 配分比例換算；只能當診斷參考，不代表正式考試會合格。' + (strict ? '' : '這次不是「考試模式＋全程計時＋語音聽解」，不記入 🎓。') + '</small>';
    } else {
      title = stars ? `${G.L} ${typeOf(G.t).name} 過關！` : '再試一次';
      note = `答對率 ${pct}%${stars ? '' : '（70% 以上得星）'}${sub ? `<br><small>聽解 ${sub} 題以文字替代完成（裝置沒有日文語音）</small>` : ''}`;
    }
    if (c.best[key] == null || pct > c.best[key]) { c.best[key] = pct; if (pct) note += '　🏅 新紀錄'; }
    if (G.t === 'mock' && G.exam) note += review(G);   // 考試模式：逐題檢討放最後
    if (!App.state.lastDone || typeof App.state.lastDone !== 'object') App.state.lastDone = {};
    App.state.lastDone.chal = App.today();   // 首頁「今日 3 件事」：做完一輪就算（不論得星）
    App.save();
    const r = App.reward('chal:' + key, stars, G.L + ' 挑戰');
    const nextLv = LVS[LVS.indexOf(G.L) + 1];
    selLv = G.L;   // N5→N4…；N1 沒有下一級
    App.showResult({
      title, stars, correct: G.ok, total: n, gained: r.gained, wrong: G.wrong, note,
      retry: () => App.go('challenge-play', { lv: G.L, t: G.t, fresh: 1 }),
      back: { label: nextLv ? '挑戰選單' : '換題型', route: 'challenge', params: { lv: G.L } },
      next: stars && nextLv && G.t !== 'mock' && G.t !== 'mix' ? { label: `挑戰 ${nextLv} ➜`, route: 'challenge-play', params: { lv: nextLv, t: G.t } } : null
    });
  }

  // 考試模式交卷後的逐題檢討
  function review(G) {
    const rows = G.qs.map((q, i) => {
      const k = (G.picks || [])[i], ok = k === q.ans;
      return `<li class="${ok ? 'ok' : 'ng'}"><b>${i + 1}. ${esc(SEC[q.sec] || '')}</b> ${esc(q.ask)}<br>${ok ? '⭕' : '❌'} 你選：${k == null || k < 0 ? '未作答' : `<span class="jp">${esc(q.opts[k])}</span>`}${ok ? '' : `　正解：<b class="jp">${esc(q.opts[q.ans])}</b>`}${q.say ? `<br><small class="muted">聽到的內容：<span class="jp">${esc(q.say)}</span></small>` : ''}${ok ? '' : `<div class="ch-why">${q.explain || ''}</div>`}</li>`;
    }).join('');
    return `<details class="ch-review"><summary>逐題檢討（錯 ${G.qs.length - G.ok} 題）</summary><ol>${rows}</ol></details>`;
  }
  App.register('challenge', { title: '日檢挑戰', icon: '🏆', nav: false, navParent: 'path', render: renderMenu });
  App.register('challenge-play', { title: '日檢挑戰', icon: '🏆', nav: false, navParent: 'path', render: renderPlay });
  // 自我檢查：每級每題型產生 n 題，回傳有問題的題目（開發用：Challenge.selfTest(200)）
  function selfTest(n) {
    const out = { total: 0, bad: [], perKind: {} };
    LVS.forEach(L => {
      const B = bank(L);
      Object.keys(GEN).forEach(k => {
        let made = 0;
        for (let i = 0; i < (n || 200); i++) {
          let q = null; try { q = GEN[k](B, new Set()); } catch (e) { out.bad.push([L, k, 'throw ' + e.message]); continue; }
          if (!q) continue;
          made++; out.total++;
          const p = problems(q, L);
          if (p.length) out.bad.push([L, k, p.join('；'), q.opts.join('｜')]);
        }
        out.perKind[L + ':' + k] = made;
      });
    });
    return out;
  }
  window.Challenge = { zhNoSpell, bank, makeRound, makeQuestions, need, mutate, chunks, GEN, LVS, TYPES, problems, selfTest, midWord, sameForm };
})();
