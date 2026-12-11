/* 歌詞翻譯系統（通用，不含任何曲目或歌詞）
 *
 * 做法：整首歌一次處理，不逐曲手譯。
 *   1. segment      分段＋去重（副歌同一行只譯一次）、略過非日文行（英文／♪）
 *   2. 供應者       myMemory／gtx（免金鑰機翻）、anthropic（自備金鑰，整首上下文＋信達雅提示＋文法提示）、mock（測試）
 *   3. translateSong 分批、重試（退避）、批次失敗降級成逐句、快取、可中止、不覆蓋使用者自己填的中文
 *   4. check        品質檢查：空白／原樣／殘留假名／簡體字／長度異常／術語表不符 → 旗標，交給 UI 標「參考」
 *   5. merge        把結果寫回 [{jp,zh,t}]：只填空的 zh，並以 zs 標來源（user／mt）
 * 全部為純函式＋注入 fetch，不碰 DOM、localStorage、IndexedDB；金鑰只由呼叫端傳入，本檔不保存。
 * 機翻不保證「信達雅」；系統以「旗標＋文法／語法標註＋可手動修改」補足，並把 LLM 供應者的提示寫成信達雅準則。
 */
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.LyricTranslate = f(); })(this, function () {
  const norm = s => String(s == null ? '' : s).replace(/[\s　]+/g, ' ').trim();
  const hasJa = s => /[ぁ-んァ-ヶ一-龥]/.test(s);
  const hash = s => { let h = 5381; for (const c of String(s)) h = ((h << 5) + h + c.charCodeAt(0)) | 0; return (h >>> 0).toString(36); };
  const lineJp = l => (typeof l === 'string' ? l : (l && l.jp) || '');
  const lineZh = l => (typeof l === 'string' ? '' : (l && l.zh) || '');

  /* ---------- 1. 分段＋去重 ---------- */
  // 回傳 { units:[{key,jp,idx:[行號…],prev,next}], skip:{行號:原因}, stanzas:[[行號…]] }
  function segment(lines) {
    const units = [], by = new Map(), skip = {}, stanzas = []; let cur = [];
    const flush = () => { if (cur.length) stanzas.push(cur); cur = []; };
    lines.forEach((l, i) => {
      const jp = norm(lineJp(l));
      if (!jp) { skip[i] = 'blank'; flush(); return; }
      if (!hasJa(jp)) { skip[i] = 'non-ja'; return; }
      cur.push(i);
      let u = by.get(jp);
      if (!u) { u = { key: jp, jp, idx: [], prev: '', next: '' }; by.set(jp, u); units.push(u); }
      u.idx.push(i);
    });
    flush();
    // 前後文（同段內最近的日文行；以第一次出現為準）
    stanzas.forEach(st => st.forEach((i, k) => {
      const u = by.get(norm(lineJp(lines[i]))); if (u.idx[0] !== i) return;
      u.prev = k > 0 ? norm(lineJp(lines[st[k - 1]])) : '';
      u.next = k < st.length - 1 ? norm(lineJp(lines[st[k + 1]])) : '';
    }));
    return { units, skip, stanzas };
  }

  /* ---------- 4. 品質檢查 ---------- */
  // 只列「簡體獨有、繁體不會出現」的字，避免誤判
  const S2T = (() => { const p = '这這为為么麼们們说說会會来來时時经經见見爱愛没沒还還对對让讓谢謝样樣现現觉覺应應别別间間开開关關边邊听聽给給实實该該吗嗎个個门門问問题題过過伤傷泪淚梦夢飞飛谁誰带帶温溫冻凍气氣国國车車长長风風东東马馬鸟鳥鱼魚龙龍习習书書买買卖賣读讀写寫话話语語认認识識请請选選远遠进進运運动動场場师師机機电電报報业業务務错錯难難乐樂欢歡灯燈灵靈终終线線红紅绿綠蓝藍岁歲阳陽无無当當头頭紧緊声聲双雙雾霧恋戀笔筆记記许許诉訴诗詩谱譜', m = {}; const a = [...p]; for (let i = 0; i < a.length; i += 2) m[a[i]] = a[i + 1]; return m; })();
  const S_RE = new RegExp('[' + Object.keys(S2T).join('') + ']');
  const fixSimplified = s => String(s).replace(new RegExp('[' + Object.keys(S2T).join('') + ']', 'g'), c => S2T[c]);
  function check(jp, zh, o) {
    o = o || {}; const f = [], z = norm(zh), j = norm(jp);
    if (!z) return ['empty'];
    if (z === j) f.push('same');
    const kana = (z.match(/[ぁ-んァ-ヶ]/g) || []).length;
    if (z.length >= 3 && kana / z.length > 0.25) f.push('kana');
    if ((o.to || 'zh-TW') === 'zh-TW' && S_RE.test(z)) f.push('simplified');
    const r = z.length / Math.max(1, j.length);
    if (j.length >= 4 && (r < 0.15 || r > 3.5)) f.push('length');
    (o.glossary || []).forEach(([k, v]) => { if (j.includes(k) && !z.includes(v)) f.push('glossary:' + k); });
    return f;
  }

  // 文法反查：原文命中某文法點，譯文卻沒有該文法應有的中文線索 → 'grammar:<型態>'（機翻最常見的「功能譯反／漏譯」）
  // expect＝GrammarExpect.EXPECT（型態→線索正規式字串）；sys＝GrammarSys 實例
  function grammarFlags(jp, zh, sys, expect) {
    if (!sys || !expect) return [];
    const out = [], seen = new Set();
    // 確定命中（conf 'ok'）逐一反查；「參考」級只在「多個可能的文法都有線索表、且譯文一個線索都沒有」才標
    // （掴みたい＝〜たい或〜みたいだ，譯文有「想」就不標；思うがまま 這類單一參考級不標，避免誤報）
    sys.annotate(jp).forEach(h => {
      const pats = h.ids.map(id => String(id).replace(/^gram:/, ''));
      if (h.conf !== 'ok') {
        if (pats.length < 2 || !pats.every(p => expect[p]) || pats.some(p => new RegExp(expect[p]).test(zh))) return;
        const p = pats[0]; if (!seen.has(p)) { seen.add(p); out.push('grammar:' + p); } return;
      }
      pats.forEach(pat => {
        if (seen.has(pat) || !expect[pat]) return; seen.add(pat);
        if (!new RegExp(expect[pat]).test(zh)) out.push('grammar:' + pat);
      });
    });
    return out;
  }

  /* ---------- 供應者：translate(items, ctx) → Promise<string[]>，長度須等於 items ---------- */
  // items＝[{jp, prev, next, hint:[{text,pat,zh}]}]；ctx＝{to, title, glossary}
  const mock = (fn) => ({ name: 'mock', translate: async (items, ctx) => items.map((it, i) => (typeof fn === 'function' ? fn(it, i, ctx) : (fn || {})[it.jp] || '')) });

  function myMemory(o) {
    const F = (o && o.fetch) || (typeof fetch === 'function' ? fetch : null);
    return { name: 'mymemory', translate: async (items, ctx) => {
      const out = [];
      for (const it of items) {
        const u = 'https://api.mymemory.translated.net/get?q=' + encodeURIComponent(it.jp) + '&langpair=ja|' + (ctx.to || 'zh-TW');
        const r = await F(u); if (!r.ok) throw new Error('MyMemory HTTP ' + r.status);
        const j = await r.json(); const t = j && j.responseData && j.responseData.translatedText;
        if (!t || /MYMEMORY WARNING|QUERY LENGTH LIMIT/i.test(t) || j.responseStatus >= 400 && j.responseStatus !== '200') throw new Error('MyMemory：' + (t || j.responseStatus));
        out.push(t);
      }
      return out;
    } };
  }

  // Google 免金鑰：translate.googleapis.com 的 client=gtx 在瀏覽器被 CORS 擋（只在 Node 能用），改用有 CORS 的 clients5 端點；
  // 一次可帶多個 q（整批一個請求），回傳字串陣列（sl=auto 時是 [譯文, 語言] 陣列）
  function gtx(o) {
    const F = (o && o.fetch) || (typeof fetch === 'function' ? fetch : null);
    return { name: 'gtx', translate: async (items, ctx) => {
      const u = 'https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=ja&tl=' + (ctx.to || 'zh-TW') + items.map(it => '&q=' + encodeURIComponent(it.jp)).join('');
      const r = await F(u); if (!r.ok) throw new Error('Google HTTP ' + r.status);
      const j = await r.json(); const a = Array.isArray(j) ? j : [];
      return items.map((_, k) => { const x = a[k]; return Array.isArray(x) ? (typeof x[0] === 'string' ? x[0] : (x[0] || []).map(y => y[0]).join('')) : String(x == null ? '' : x); });
    } };
  }
  // 預設：先用 Google，整批失敗（被擋、額度、斷線）就改用 MyMemory，之後同一次翻譯都走 MyMemory
  function auto(o) {
    const g = gtx(o), m = myMemory(o); let down = false;
    return { name: 'auto', translate: async (items, ctx) => {
      if (!down) { try { return await g.translate(items, ctx); } catch (e) { down = true; } }
      return m.translate(items, ctx);
    } };
  }

  /* LLM：整首歌上下文＋信達雅準則＋文法提示，要求回傳等長 JSON 陣列 */
  const STYLE = '你是日文歌詞譯者，翻成繁體中文（台灣用語）。準則：【信】忠實原意，不增不漏、不誤解；日文常省略主詞，依上下文補出最合理的人稱，但不要憑空添加情節。【達】通順自然的中文歌詞語感，不逐字硬翻、不翻譯腔；保留語氣（疑問、感嘆、懇求、命令）。【雅】盡量保留意象與修辭（比喻、季節、顏色、擬聲），用詞凝練，不口水化；不為押韻犧牲原意。專有名詞（人名、歌名、地名）保持原文或通行譯名。不要加註解、不要加引號。';
  function buildPrompt(items, ctx) {
    const payload = { title: ctx.title || '', glossary: (ctx.glossary || []).map(([k, v]) => k + '＝' + v), lines: items.map((it, i) => ({ i, jp: it.jp, prev: it.prev || '', next: it.next || '', grammar: (it.hint || []).map(h => h.text + '：' + h.pat + '（' + h.zh + '）') })) };
    return { system: STYLE + ' 只輸出一個 JSON 字串陣列，長度必須等於 lines 的數量，順序一致，不要其他文字。grammar 欄位是此句用到的文法與含義，用來確認語意（例如「〜てしまう」帶遺憾或完成），不必在譯文中逐項說明。', user: JSON.stringify(payload) };
  }
  function parseJsonArray(text, n) {
    const s = String(text || ''), a = s.indexOf('['), b = s.lastIndexOf(']'); if (a < 0 || b <= a) return null;
    let arr; try { arr = JSON.parse(s.slice(a, b + 1)); } catch (e) { return null; }
    if (!Array.isArray(arr) || arr.length !== n) return null;
    return arr.map(x => (typeof x === 'string' ? x : x == null ? '' : String(x)));
  }
  function anthropic(o) {
    o = o || {}; const F = o.fetch || (typeof fetch === 'function' ? fetch : null);
    return { name: 'anthropic', translate: async (items, ctx) => {
      if (!o.apiKey) throw new Error('缺少 API 金鑰');
      const p = buildPrompt(items, ctx);
      const r = await F('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': o.apiKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' }, body: JSON.stringify({ model: o.model || 'claude-sonnet-5-5', max_tokens: o.maxTokens || 4096, system: p.system, messages: [{ role: 'user', content: p.user }] }) });
      if (!r.ok) throw new Error('Anthropic HTTP ' + r.status);
      const j = await r.json(); const text = (j.content || []).map(c => c.text || '').join('');
      const arr = parseJsonArray(text, items.length); if (!arr) throw new Error('回傳格式不符（需要等長 JSON 陣列）');
      return arr;
    } };
  }

  /* ---------- 3. 整首翻譯 ---------- */
  async function translateSong(lines, opt) {
    opt = opt || {}; const prov = opt.provider; if (!prov || !prov.translate) throw new Error('需要 provider');
    const to = opt.to || 'zh-TW', batch = Math.max(1, opt.batch || 12), retries = opt.retries == null ? 2 : opt.retries;
    const sleep = opt.sleep || (ms => new Promise(r => setTimeout(r, ms)));
    const cache = opt.cache || new Map(), gloss = opt.glossary || [];
    const seg = segment(lines), got = new Map(), failed = new Set();
    const ckey = u => hash(prov.name + '|' + to + '|' + u.jp);
    // 使用者已填中文的行：不送出、不覆蓋
    const userZh = new Map(); lines.forEach((l, i) => { const z = norm(lineZh(l)); if (z) userZh.set(i, z); });
    const need = seg.units.filter(u => { if (u.idx.every(i => userZh.has(i))) return false; const c = cache.get(ckey(u)); if (c) { got.set(u.key, c); return false; } return true; });
    if (opt.sys) need.forEach(u => { u.hint = opt.sys.annotate(u.jp, { draft: false }).map(h => { const g = opt.sys.byId(h.ids[0]); return g ? { text: h.text, pat: g.pat, zh: g.zh } : null; }).filter(Boolean).slice(0, 4); });
    const ctx = { to, title: opt.title || '', glossary: gloss };
    let done = 0; const total = need.length;
    const run = async items => {
      let err;
      for (let t = 0; t <= retries; t++) {
        if (opt.signal && opt.signal.aborted) throw new Error('aborted');
        try { const r = await prov.translate(items, ctx); if (Array.isArray(r) && r.length === items.length) return r; err = new Error('回傳數量不符'); }
        catch (e) { err = e; if (e && e.message === 'aborted') throw e; }
        if (t < retries) await sleep(400 * Math.pow(2, t));
      }
      throw err;
    };
    let aborted = false;
    for (let b = 0; b < need.length && !aborted; b += batch) {
      const grp = need.slice(b, b + batch);
      try {
        let res;
        try { res = await run(grp); }
        catch (e) { if (e && e.message === 'aborted') throw e; if (grp.length === 1) throw e; res = []; for (const u of grp) { try { res.push((await run([u]))[0]); } catch (e2) { if (e2 && e2.message === 'aborted') throw e2; res.push(null); } } }
        grp.forEach((u, k) => { const z = res[k]; if (z == null || !norm(z)) { failed.add(u.key); return; } got.set(u.key, norm(z)); cache.set(ckey(u), norm(z)); });
      } catch (e) { if (e && e.message === 'aborted') { aborted = true; break; } grp.forEach(u => failed.add(u.key)); }
      done += grp.length; if (opt.onProgress) opt.onProgress({ done, total });
    }
    const out = lines.map((l, i) => {
      const jp = norm(lineJp(l));
      if (userZh.has(i)) return { index: i, jp, zh: userZh.get(i), zs: 'user', flags: [] };
      if (seg.skip[i]) return { index: i, jp, zh: '', zs: '', flags: [seg.skip[i]] };
      let zh = got.get(jp) || '', flags = [];
      if (!zh) return { index: i, jp, zh: '', zs: '', flags: [failed.has(jp) ? 'failed' : aborted ? 'aborted' : 'empty'] };
      if (to === 'zh-TW' && S_RE.test(zh)) { zh = fixSimplified(zh); flags.push('fixed-simplified'); }
      flags = flags.concat(check(jp, zh, { to, glossary: gloss }), grammarFlags(jp, zh, opt.sys, opt.expect));
      return { index: i, jp, zh, zs: 'mt', flags };
    });
    const stats = { lines: lines.length, units: seg.units.length, requested: total, failed: failed.size, flagged: out.filter(x => x.flags.some(f => !/^(blank|non-ja|fixed-simplified)$/.test(f))).length, aborted };
    return { lines: out, stats, provider: prov.name };
  }

  /* ---------- 5. 寫回 ---------- */
  // songLines＝[{jp,zh,t}]；只填空的 zh，標 zs；不改 jp／t
  function merge(songLines, result) {
    return songLines.map((l, i) => {
      const r = result.lines[i]; const cur = norm(l.zh);
      if (cur || !r || !r.zh) return Object.assign({}, l, cur ? { zs: l.zs || 'user' } : {});
      return Object.assign({}, l, { zh: r.zh, zs: 'mt' });
    });
  }

  return { segment, check, grammarFlags, fixSimplified, buildPrompt, parseJsonArray, providers: { mock, myMemory, gtx, auto, anthropic }, translateSong, merge, hash, norm };
});
