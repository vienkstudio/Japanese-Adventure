// 文法系統引擎（預寫版）：標註歌詞、查詞句文法卡、日檢填空解釋、循序課與練習題。
// 純函式、無 DOM 依賴（cardHTML 只回傳字串），瀏覽器與 Node 共用。資料來源：window.MIND（data/mind/grammar.js、grammar-ex.js）＋ GrammarMatch ＋ GrammarLookup。
(function (root) {
  const strip = s => String(s || '').replace(/[〜～・／\s]/g, '').replace(/（[^）]*）/g, '');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const idNum = id => String(id).replace(/^gram:/, '');

  function create(opt) {
    const M = opt.mind || { gram: [], GEX: {}, GCMP: [] };
    const RULES = (opt.rules || []).filter(r => !r.off);
    const LOOK = opt.lookup || [];
    const BY = new Map(M.gram.map(g => [g.id, g]));
    const GEX = M.GEX || {};
    const CMP = new Map();
    (M.GCMP || []).forEach(([a, b, t]) => { CMP.set(a + '|' + b, t); CMP.set(b + '|' + a, t); });
    const RULE_BY = new Map();
    RULES.forEach(r => r.ids.forEach(id => { if (!RULE_BY.has(id)) RULE_BY.set(id, []); RULE_BY.get(id).push(r); }));
    const okOnly = o => !(o && o.draft);   // 預設只輸出審核通過（st:'ok'）的規則

    const slim = g => g && { id: g.id, pat: g.pat, lv: g.lv, zh: g.zh, conn: g.conn, cat: g.cat, note: g.note || '' };

    /* ---------- 1. 歌詞／句子標註 ---------- */
    function annotate(text, o) {
      o = o || {}; text = String(text || '');
      const hits = [];
      for (const r of RULES) {
        if (okOnly(o) && r.st !== 'ok') continue;
        if (o.onlyHigh && r.c !== 'h') continue;
        const re = new RegExp(r.re.source, 'g');
        const xs = [];
        if (r.x) { const xr = new RegExp(r.x.source, 'g'); let m2; while ((m2 = xr.exec(text))) { xs.push([m2.index, m2.index + m2[0].length]); if (!m2[0].length) xr.lastIndex++; } }
        let m;
        while ((m = re.exec(text))) {
          const s = m.index, e = s + m[0].length;
          if (!m[0].length) { re.lastIndex++; continue; }
          if (xs.some(([a, b]) => s < b && e > a)) continue;
          hits.push({ ids: r.ids, start: s, end: e, text: m[0], conf: r.c === 'h' && r.ids.length === 1 ? 'ok' : 'ref' });
        }
      }
      // 同範圍保留一筆（合併 ids）；被更長的命中完整包住就丟掉
      const keyed = new Map();
      hits.forEach(h => { const k = h.start + ':' + h.end; const o2 = keyed.get(k); if (!o2) keyed.set(k, Object.assign({}, h)); else { o2.ids = Array.from(new Set(o2.ids.concat(h.ids))); if (h.conf === 'ref') o2.conf = 'ref'; } });
      const list = [...keyed.values()];
      const out = list.filter(h => !list.some(k => k !== h && k.start <= h.start && k.end >= h.end && (k.end - k.start) > (h.end - h.start)));
      out.sort((a, b) => a.start - b.start || b.end - a.end);
      out.forEach(h => { h.gram = h.ids.map(id => slim(BY.get(id))).filter(Boolean); if (h.ids.length > 1) h.conf = 'ref'; });
      return out.filter(h => h.gram.length);
    }

    // 整首歌（或任何一段文字）：逐行標註＋「這首用到的文法」摘要。不需要事先登記曲目，新匯入的歌直接呼叫即可。
    // 相同的一行（副歌）只算一次標註結果，摘要的 count 是出現行數。
    const SONGC = new Map();
    function annotateSong(lines, o) {
      o = o || {}; const key = JSON.stringify([o.draft, o.onlyHigh]);
      const rows = (lines || []).map((text, i) => {
        text = String(text == null ? '' : text); const k = key + text;
        if (!SONGC.has(k)) SONGC.set(k, text.trim() ? annotate(text, o) : []);
        return { index: i, text, hits: SONGC.get(k) };
      });
      const sum = new Map();
      rows.forEach(r => r.hits.forEach(h => h.ids.forEach(id => {
        let s = sum.get(id); if (!s) { s = { id, gram: slim(BY.get(id)), count: 0, lines: [], conf: h.conf }; sum.set(id, s); }
        if (!s.lines.includes(r.index)) { s.lines.push(r.index); s.count++; }
        if (h.conf === 'ref') s.conf = 'ref';
      })));
      const LVN = { N5: 5, N4: 4, N3: 3, N2: 2, N1: 1 };
      const summary = [...sum.values()].filter(s => s.gram).sort((a, b) => (LVN[b.gram.lv] || 0) - (LVN[a.gram.lv] || 0) || b.count - a.count || (BY.get(a.id).ord - BY.get(b.id).ord));
      return { lines: rows, summary };
    }

    /* ---------- 2. 查詞句：輸入 → 文法卡 ---------- */
    function search(q, o) {
      o = o || {}; q = String(q || '').trim(); if (!q) return [];
      const nq = strip(q).toLowerCase(), out = [], seen = new Set();
      const add = (id, why, rank) => { if (seen.has(id) || !BY.has(id)) return; seen.add(id); out.push(Object.assign(slim(BY.get(id)), { why, rank })); };
      LOOK.forEach(a => { if (a.q.some(x => strip(x).toLowerCase() === nq)) a.ids.forEach(id => add(id, a.note || '慣用說法', 0)); });
      annotate(q, { draft: true }).forEach(h => h.ids.forEach(id => add(id, '句中用到「' + h.text + '」', 1)));
      if (nq.length >= 2) M.gram.forEach(g => { const p = strip(g.pat); if (p && (p === nq || (nq.length >= 3 && p.includes(nq)))) add(g.id, '文法名稱符合', 2); });
      if (/[一-龥]/.test(q) && !/[ぁ-んァ-ヶ]/.test(q)) M.gram.forEach(g => { if (g.zh && g.zh.includes(q)) add(g.id, '中文釋義符合', 3); });
      out.sort((a, b) => a.rank - b.rank);
      return o.lv ? out.filter(x => x.lv === o.lv) : out;
    }

    /* ---------- 3. 單條卡片資料與易混比較 ---------- */
    function card(id) {
      const g = BY.get(id); if (!g) return null;
      const exs = [g.ex && g.ex[0] ? [g.ex[0], g.ex[1] || ''] : null].concat(GEX[id] || []).filter(Boolean);
      const confuse = [];
      (M.GCMP || []).forEach(([a, b, t]) => { if (a === id || b === id) { const o = a === id ? b : a; if (!confuse.some(c => c.id === o)) confuse.push({ id: o, pat: (BY.get(o) || {}).pat || idNum(o), text: t }); } });
      return Object.assign(slim(g), { examples: exs, confuse, pre: (g.pre || []).map(p => slim(BY.get(p))).filter(Boolean), rel: (g.rel || []).map(p => slim(BY.get(p))).filter(Boolean), hasRule: RULE_BY.has(id) });
    }
    function cardHTML(id, o) {
      const c = card(id); if (!c) return '';
      const ref = o && o.ref ? '<span class="gs-ref">參考</span>' : '';
      return `<div class="gs-card" data-gid="${esc(c.id)}"><div class="gs-h"><b class="jp">${esc(c.pat)}</b><span class="gs-lv">${esc(c.lv)}</span>${ref}</div>
<div class="gs-zh">${esc(c.zh)}</div><div class="gs-conn">接續：${esc(c.conn)}</div>${c.note ? `<div class="gs-note">💡 ${esc(c.note)}</div>` : ''}
${c.examples.slice(0, 3).map(e => `<div class="gs-ex"><span class="jp">${esc(e[0])}</span><small>${esc(e[1])}</small></div>`).join('')}
${c.confuse.length ? `<div class="gs-cmp"><b>易混淆</b>${c.confuse.slice(0, 2).map(x => `<p><span class="jp">${esc(x.pat)}</span>：${esc(x.text)}</p>`).join('')}</div>` : ''}</div>`;
    }
    // 歌詞一句 → 已標註的 HTML（只包裹命中字，不改原字）；之後由畫面層接點擊事件（data-gid）
    function annotateHTML(text, o) {
      const hs = annotate(text, o); let out = '', pos = 0;
      hs.forEach(h => { if (h.start < pos) return; out += esc(text.slice(pos, h.start)) + `<mark class="gs-m${h.conf === 'ref' ? ' gs-r' : ''}" data-gid="${esc(h.ids[0])}" data-gids="${esc(h.ids.join(','))}">${esc(h.text)}</mark>`; pos = h.end; });
      return out + esc(text.slice(pos));
    }

    /* ---------- 4. 日檢填空題解釋 ---------- */
    // q: quiz-bank 的 form 題 {q, zh, opts, ans, ref}；回傳每個錯誤選項為何不對
    function explainForm(q) {
      const refId = String(q.ref || '').replace(/^g:/, 'gram:');
      const good = BY.get(refId) || null;
      const opts = q.opts || [];
      const find = s => {
        const k = strip(s); if (!k) return null;
        return M.gram.find(x => strip(x.pat) === k && x.lv === (q.lv || x.lv)) || M.gram.find(x => strip(x.pat) === k) || null;
      };
      const wrong = [];
      opts.forEach((o, i) => {
        if (i === q.ans) return;
        const g = find(o), filled = String(q.q || '').replace(/（\s*）|（　+）/, o);
        const hits = annotate(filled, { draft: true }).filter(h => h.text.includes(o) || o.includes(h.text));
        const asG = g || (hits[0] && BY.get(hits[0].ids[0])) || null;
        let why;
        if (asG && good) {
          const t = CMP.get(asG.id + '|' + good.id);
          why = `「${o}」${asG.zh ? '＝' + asG.zh : ''}，這句要表達「${q.zh || good.zh}」，要用「${good.pat.replace(/^〜/, '')}」。` + (t ? ' ' + t : '');
        } else if (asG) why = `「${o}」${asG.zh ? '＝' + asG.zh : ''}，放進句子後語意不通。`;
        else why = `「${o}」放進句子後，語意或接續都不通順。`;
        wrong.push({ index: i, opt: o, gram: slim(asG), why, hasCompare: !!(asG && good && CMP.get(asG.id + '|' + good.id)) });
      });
      return { correct: good ? slim(good) : null, wrong, fully: wrong.length > 0 && wrong.every(w => w.gram) };
    }

    /* ---------- 5. 循序課與練習題 ---------- */
    function lessons(lv) {
      const list = M.gram.filter(g => !lv || g.lv === lv).slice().sort((a, b) => a.ord - b.ord);
      const issues = [];
      list.forEach(g => (g.pre || []).forEach(p => { const pg = BY.get(p); if (!pg) issues.push({ id: g.id, pre: p, why: '先修條目不存在' }); else if (pg.ord > g.ord) issues.push({ id: g.id, pre: p, why: '先修排在後面' }); }));
      return { list, issues };
    }
    // 由規則＋例句出填空題：把命中字挖空，錯誤選項取其他規則樣本中的字面
    // 語料庫（選用）：opt.corpus＝[[日文, 中文], …]（閱讀短文、手冊、場景句…）；例句不夠時從這裡找也命中該文法的句子，並供詞彙題找例句
    const CORP = (opt.corpus || []).filter(x => x && x[0]);
    let CIDX = null;
    const corpusHits = id => {
      if (!CIDX) { CIDX = new Map(); CORP.forEach(s => annotate(s[0], { draft: true }).forEach(h => h.ids.forEach(i => { if (!CIDX.has(i)) CIDX.set(i, []); CIDX.get(i).push(s); }))); }
      return CIDX.get(id) || [];
    };
    function makeQuiz(id, n) {
      n = n || 3; if (!RULE_BY.has(id)) return [];
      const g = BY.get(id); if (!g) return [];
      const own = [].concat(g.ex && g.ex[0] ? [[g.ex[0], g.ex[1] || '']] : [], GEX[id] || []);
      const sents = own.length >= n + 1 ? own : own.concat(corpusHits(id).filter(s => s[1] && !own.some(o => o[0] === s[0])).slice(0, 6));
      const pool = [];
      RULES.forEach(r => { if (r.ids.includes(id)) return; r.pos.forEach(p => { const m = new RegExp(r.re.source).exec(p); if (m && m[0].length >= 2 && m[0].length <= 8) pool.push(m[0]); }); });
      const out = [];
      for (const [jp, zh] of sents) {
        const hit = annotate(jp, { draft: true }).find(h => h.ids.includes(id)); if (!hit) continue;
        const ans = hit.text, others = Array.from(new Set(pool.filter(x => x !== ans && !ans.includes(x) && !x.includes(ans))));
        if (others.length < 3) continue;
        // 錯誤選項：挑長度與答案最接近的（避免靠長短猜答案），同長度內用句子長度當種子輪流取
        const near = others.slice().sort((a, b) => Math.abs(a.length - ans.length) - Math.abs(b.length - ans.length));
        const span = Math.min(near.length, 9), seed = (jp.length * 7 + ans.length) % span, pick = [];
        for (let k = 0; pick.length < 3 && k < span; k++) pick.push(near[(seed + k) % span]);
        const opts = pick.concat([ans]), at = (jp.charCodeAt(0) + out.length) % 4;
        opts.splice(at, 0, opts.pop());
        out.push({ gid: id, q: jp.slice(0, hit.start) + '（　　）' + jp.slice(hit.end), zh, opts, ans: at, exp: `${g.pat}＝${g.zh}\n接續：${g.conn}\n${jp}\n${zh}` });
        if (out.length >= n) break;
      }
      return out;
    }

    /* ---------- 6. 詞彙題例句（P3：詞彙題至少有例句） ---------- */
    // word：題幹裡的日文詞（可傳 'この間' 或 '耳'）；回傳語料庫裡含有該詞的最短一句（有中文優先）
    function vocabExample(word) {
      const w = String(word || '').split(/[\n（(]/)[0].trim(); if (!w) return null;
      const pool = [];
      M.gram.forEach(g => { if (g.ex && g.ex[0]) pool.push([g.ex[0], g.ex[1] || '']); });
      Object.values(GEX).forEach(a => a.forEach(e => pool.push(e)));
      CORP.forEach(s => pool.push(s));
      // 動詞／い形容詞字典形可能以活用形出現（暖まる→暖まった）：全形找不到再用去掉語尾的詞幹（至少含一個漢字）
      const stem = w.length >= 3 && /[一-龥]/.test(w) && /[ぁ-ん]$/.test(w) ? w.slice(0, -1) : null;
      let hit = pool.filter(s => s[0].includes(w) && s[1]);
      if (!hit.length && stem) hit = pool.filter(s => s[0].includes(stem) && s[1]);
      hit.sort((a, b) => a[0].length - b[0].length);
      return hit[0] || null;
    }
    // 詞彙題：mean／read 類題目取題幹第一行當詞
    function explainVocab(q) { const w = String(q.q || '').split('\n')[0]; const ex = vocabExample(w); return { word: w, example: ex, exp: q.exp || '' }; }

    /* ---------- 7. 循序課流程（純資料，不碰 DOM／儲存；主站接 hooks） ---------- */
    // hooks.onWrong(learnId, q)：答錯時呼叫（主站接 Tracker.add／Learn）；hooks.onDone(summary)
    const learnId = id => 'g:' + idNum(id);
    function lesson(id, n) { const c = card(id); if (!c) return null; return { id, learnId: learnId(id), card: c, questions: makeQuiz(id, n || 3) }; }
    // 主站「不會清單」項目格式（與 core.js Tracker.add 一致：id／jp／zh／hint／source）；id 沿用 learn_id 慣例 'g:'+型態
    function trackerItem(id, q) {
      const g = BY.get(id); if (!g) return null;
      return { id: learnId(id), jp: g.pat, kana: '', romaji: '', zh: g.zh || '', hint: (g.conn ? '接續：' + g.conn : '') + (q && q.exp ? '　' + q.exp : ''), emoji: '📗', source: '文法' };
    }
    // 一行接線：lesson 的 hooks＝sys.trackerHooks(window.Tracker)；答錯自動收進不會清單（Tracker.add(item, true) 靜音）
    function trackerHooks(T) {
      return { onWrong: (lid, q) => { const id = 'gram:' + String(lid).replace(/^g:/, ''); const it = trackerItem(id, q); if (it && T && T.add) return T.add(it, true); return false; } };
    }
    function grade(L, qi, pick, hooks) {
      hooks = hooks || {}; const q = L.questions[qi]; if (!q) return null;
      const ok = pick === q.ans;
      if (!ok && hooks.onWrong) hooks.onWrong(L.learnId, q);
      return { correct: ok, answer: q.opts[q.ans], exp: q.exp };
    }

    return { annotate, annotateHTML, annotateSong, search, card, cardHTML, explainForm, explainVocab, vocabExample, lesson, grade, trackerItem, trackerHooks, learnId, lessons, makeQuiz, ruleIds: () => [...RULE_BY.keys()], rules: RULES, gram: M.gram, byId: id => BY.get(id), strip };
  }

  const api = { create, strip };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.GrammarSys = api;
})(typeof window !== 'undefined' ? window : globalThis);
