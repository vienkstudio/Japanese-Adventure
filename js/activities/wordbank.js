/* 活動 wordbank：看中文，把詞塊排成日文句子（沿用 Phrase.chunk 分詞）
   可接受多種詞序：item.accept（[[詞塊…]…]，例如 Phrase.make 的 accept）＋自動規則：
     述語（最後一塊）前、以助詞（は が を に で へ と も から まで）結尾的相鄰詞塊可以互換位置
   第一次排對 2、排錯 0（最後重排一次，排對 1）
   詞塊全部放好就自動檢查（不用按「檢查」）；排對 1.2 秒自動下一題，排錯才停下顯示正解
   詞塊下方顯示羅馬字（依 assist：full 或零基礎；Phrase.romaji，全站同一套長音寫法）
   params：{retry?:bool（預設 true）, max?:詞塊上限（預設 6）, n?:從 items 挑幾題（3 塊以上優先）} */
(function () {
  'use strict';
  const shuf = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const PART = /(?:[はがをにでへとも]|から|まで)$/;
  const strip = s => String(s || '').replace(/[\s　。．.！!？?]+$/g, '').replace(/[\s　]/g, '');
  const key = a => a.map(strip).join('');
  // 用斷詞結果切塊（V3.47.0）：助詞、助動詞、補助動詞、修飾語跟著前後的詞走，不會切出「か買い物と」「が｜る」這種塊
  //   mv＝這塊可以和相鄰的塊換位置（主題、受詞、時間…）；cl＝塊裡有修飾子句，前面的塊可能屬於那個子句，不能跨過去換
  const TIME = /^(今日|きょう|昨日|きのう|明日|あした|今朝|けさ|今晩|今夜|昨夜|夕べ|毎日|毎朝|毎晩|毎週|毎月|毎年|先週|今週|来週|先月|今月|来月|去年|昨年|今年|来年|最近|いつも|よく|時々|ときどき|たいてい)$/;
  // 複合助詞、接尾：斷詞器當成獨立的詞，排句子時要跟著前面的詞（ピカソによって、日本の文化について、忘れっぽい、散歩がてら）
  const TAIL = /^(に(よ|関|対|つい|つき|つけ|おい|おけ|向|とっ|わた|際|先|伴|沿|基|反し|加え|応じ|かけ|あた|当た)|を(めぐ|受け|はじめ|通|もっ|もと|問わ|きっかけ|中心|除|込め)|っ|てら|てはじめ|がてら|かね|とく$|だから|とともに|いただけ(に)?$)/;
  const AFTER_NI = /^(とって|ついて|つれて|よっ|より|よる|よれ|おいて|おける|わたって|関し|関す|対し|対す|際し|伴[いっう]|基づ|応じ|限って|限らず|かけて|かたくな)/;
  function byToken(jp) {
    const J = window.JPText; if (!J || !J.tokenize || !(J.levels || []).length) return null;
    const T = J.tokenize(String(jp).replace(/[。．.！!\s]+$/, '')), out = [];
    T.forEach((t, i) => {
      const p = T[i - 1], pos = t.pos || '', pp = p ? p.pos || '' : '';
      const open = p && /[「『（(]$/.test(p.s), afterPart = pp === 'part' && !/[てで]$/.test(p.s) && p.s !== 'の';
      let glue = !!p && (open || p.s === 'の' || (pos === 'sym' && !/^[「『（(]/.test(t.s)) || /^(part|aux|cop|suf)$/.test(pos)
        || (/^(pre|num|unk)$/.test(pp) && !TIME.test(p.base || p.s) && !(pp === 'num' && /[^0-9０-９一二三四五六七八九十百千万]/.test(p.s))) || (pos === 'unk' && (/^[ぁ-ゖ]$/.test(t.s) || (!afterPart && !TIME.test(p.base || p.s))))
        || /^[おご]$/.test(p.s) || TAIL.test(t.s) || (/^(すると|する|し)/.test(t.s) && /^(n|name)$/.test(pp) && /^(v|conj)$/.test(pos) && t.s !== 'しか') || (/^は[ぁ-ゖ]$/.test(t.s) && /^(n|name|pron)$/.test(pp)) || (/に$/.test(p.s) && AFTER_NI.test(t.s)) || (/と$/.test(p.s) && /^(いう|いっ[てた]|いえ)/.test(t.s))
        || (/^(i|na|adn|v)$/.test(pp) && /^(n|name|num|na)$/.test(pos) && !(pp === 'v' && /([てでにばら]|ながら)$/.test(p.s)))
        || (/^(n|name)$/.test(pp) && /^(n|name|num|na|v)$/.test(pos) && !TIME.test(p.base || p.s))
        || (J.isFunc && J.isFunc(t, p) && !afterPart));
      if (p && /[、？?]$/.test(p.s)) glue = false;
      if (/^(ください|下さい|お願い|おねがい)/.test(t.s) && !open) glue = false;
      if (glue && out.length) { const o = out[out.length - 1]; if (/^(v|i)$/.test(pp) && /^(n|name)$/.test(pos)) o.cl = true; o.s += t.s; o.t.push(t); } else out.push({ s: t.s, t: [t], cl: false });
    });
    out.forEach(o => { const l = o.t[o.t.length - 1]; o.mv = !o.t.some(t => t.pos === 'v' && t === l) && ((l.pos === 'part' && /^(は|が|を|に|で|へ|と|から|まで|には|では|にも)$/.test(l.s) && !/^(v|i|aux)$/.test((o.t[o.t.length - 2] || {}).pos || '')) || (o.t.length === 1 && TIME.test(l.base || l.s))); });
    return out;
  }
  // 句子 → 詞塊（≤max 塊；太多就把相鄰的短塊合併）
  function chunks(jp, max) {
    max = max || 6;
    const B = byToken(jp);
    if (B && B.length > 1) {
      while (B.length > max) {
        let k = 0, bl = Infinity;
        for (let i = 0; i < B.length - 1; i++) { const l = B[i].s.length + B[i + 1].s.length + (/[、？?]$/.test(B[i].s) ? 6 : 0); if (l < bl) { bl = l; k = i; } }
        const a = B[k], b = B[k + 1]; B.splice(k, 2, { s: a.s + b.s, t: a.t.concat(b.t), cl: a.cl || b.cl || a.mv, mv: b.mv && !a.mv });
      }
      const r = B.map(x => x.s); r.mv = B.map(x => x.mv); r.cl = B.map(x => x.cl); return r;
    }
    let c = [];
    try { c = window.Phrase && typeof Phrase.chunk === 'function' ? Phrase.chunk(jp) : []; } catch (e) { c = []; }
    if (!c.length) c = String(jp).replace(/[。！!]$/, '').split(/(?<=[、？?])/).map(s => s.trim()).filter(Boolean);
    // 「払え｜ますか」：以助動詞開頭的塊併回前一塊（不是斷詞字典，只是不讓語尾單獨成塊）
    for (let i = c.length - 1; i > 0; i--) if (/^(ます|ませ|まし|です|でし|でしょ|ない|なかっ|たい|たく)/.test(c[i]) && !/[、。？?！!]$/.test(c[i - 1])) c.splice(i - 1, 2, c[i - 1] + c[i]);
    while (c.length > max) {
      let best = 0, bl = Infinity;
      for (let i = 0; i < c.length - 1; i++) { const l = c[i].length + c[i + 1].length; if (l < bl) { bl = l; best = i; } }
      c.splice(best, 2, c[best] + c[best + 1]);
    }
    return c;
  }
  const perms = a => a.length <= 1 ? [a] : a.flatMap((x, i) => perms(a.slice(0, i).concat(a.slice(i + 1))).map(p => [x].concat(p)));
  // 純函式：所有可接受的詞序（字串陣列的陣列，第一個＝原句）
  function orders(c, extra) {
    const out = [c.slice()], seen = new Set([key(c)]);
    const add = a => { const k = key(a); if (!seen.has(k)) { seen.add(k); out.push(a); } };
    (extra || []).forEach(a => Array.isArray(a) && add(a.slice()));
    // 找出述語前、連續的助詞結尾詞塊（最多 4 塊一起換）
    let i = 0;
    while (i < c.length - 1) {
      const mv = k => c.mv ? c.mv[k] : PART.test(strip(c[k]));
      if (!mv(i)) { i++; continue; }
      let j = i; while (j + 1 < c.length - 1 && mv(j + 1) && !(c.cl && c.cl[j + 1])) j++;
      if (j > i && j - i < 4) {
        const run = c.slice(i, j + 1), bag = a => a.map(strip).sort().join('\u0001');
        out.slice().forEach(base => {
          if (base.length !== c.length || bag(base.slice(i, j + 1)) !== bag(run)) return;
          perms(run).forEach(p => add(base.slice(0, i).concat(p, base.slice(j + 1))));
        });
      }
      i = j + 1;
    }
    return out;
  }
  // 純函式：每個詞塊的讀音（整句讀音依詞塊切開；漢字段用非貪婪比對）→ [kana|''…]
  const toH = s => String(s || '').replace(/[ァ-ヶ]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0x60));
  const PUN = /[\s　。．.！!？?、，,「」]/g;
  function chunkKana(c, kana) {
    if (!kana) return c.map(() => '');
    const KJ = /[一-鿿々〆ヶ0-9０-９]/;
    const esc = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pat = c.map(t => '(' + toH(t.replace(PUN, '')).split(/([一-鿿々〆ヶ0-9０-９]+)/).map(x => !x ? '' : KJ.test(x) ? '.+?' : esc(x)).join('') + ')').join('');
    let m = null;
    try { m = new RegExp('^' + pat + '$').exec(toH(String(kana).replace(PUN, ''))); } catch (e) { m = null; }
    return c.map((t, i) => m ? m[i + 1] : KJ.test(t) ? '' : toH(t.replace(PUN, '')));
  }
  const PART_RO = { は: 'wa', へ: 'e', を: 'o' };
  function chunkRomaji(t, k) {
    const jp = String(t || '').replace(PUN, ''); k = k || '';
    if (!k || !window.Phrase || typeof Phrase.romaji !== 'function') return '';
    if (PART_RO[jp]) return PART_RO[jp];
    try { return Phrase.romaji(k, jp) || ''; } catch (e) { return ''; }
  }
  // 純函式：玩家排的詞塊 seq 對不對
  function judge(seq, accept) {
    const k = key(seq);
    return (accept || []).some(a => key(a) === k);
  }

  // 排錯的原因：找第一個放錯的位置，依助詞與句尾規則說明（最多兩條）；規則說不出來就只指出該接在誰後面
  const WHY = { は: '標示主題', が: '標示誰、什麼', を: '標示動作的對象', に: '標示時間、地點或對象', で: '標示場所或方法', へ: '標示方向', と: '表示「和」', も: '表示「也」', から: '表示起點或原因', まで: '表示終點' };
  function why(c, picked) {
    const out = [], n = c.length, last = c[n - 1], q = t => '「' + strip(t) + '」';
    if (strip(picked[n - 1]) !== strip(last)) out.push(`${q(last)}是句尾，要放在最後。`);
    const i = c.findIndex((t, k) => strip(t) !== strip(picked[k]));
    if (i >= 0 && i < n - 1) {
      const t = strip(c[i]), m = t.match(/(から|まで|[はがをにでへとも])$/), nx = c[i + 1];
      if (/の$/.test(t) && t.length > 1) out.push(`${q(t)}修飾後面的${q(nx)}，要緊接在它前面。`);
      else if (m && t.length > m[1].length) out.push(`${q(t)}的「${m[1]}」${WHY[m[1]]}，這句要放在${q(nx)}前面。`);
      else out.push(i ? `${q(t)}要接在${q(c[i - 1])}後面。` : `這句從${q(t)}開始。`);
    }
    return out.slice(0, 2);
  }

  Activity.register('wordbank', {
    why, chunks, orders, judge, chunkKana, chunkRomaji,
    start(el, ctx) {
      const p = ctx.params, retry = p.retry !== false, max = p.max || 6;
      const ready = window.Phrase ? Promise.resolve() : App.loadScript('js/phrase.js').catch(() => { });
      // 斷詞字典最多等 6 秒，載不到就用規則切
      const dict = Promise.race([(window.JPText ? Promise.resolve() : App.loadScript('js/jp-text.js')).then(() => JPText.ready()).catch(() => { }), new Promise(r => setTimeout(r, 6000))]);
      return Promise.all([ready, dict]).then(() => new Promise(resolve => {
        const qs = [], cut = new Map();
        const cOf = it => { if (!cut.has(it)) cut.set(it, it.accept && it.accept[0] ? it.accept[0].slice() : chunks(it.jp, max)); return cut.get(it); };
        // params.n：從 items 挑 n 題，3 塊以上的優先（兩塊的句子幾乎不用想）
        let src = ctx.items.filter(it => it.type !== 'kana' && it.jp && cOf(it).length > 1);
        if (p.n) src = src.filter(it => cOf(it).length > 2).concat(src.filter(it => cOf(it).length < 3)).slice(0, p.n);
        src.forEach(it => {
          const c = cOf(it);
          const ks = chunkKana(c, it.kana || (Activity.isKanaStr(it.jp) ? it.jp : ''));
          qs.push({ it, c, ro: c.map((t, i) => chunkRomaji(t, ks[i])), accept: orders(c, it.accept), second: false });
          if (ctx.useEx) ctx.useEx(it.jp);
        });
        let n = 0;
        const show = () => {
          if (!ctx.alive()) return resolve({ results: ctx.results });
          const q = qs[n];
          if (!q) return resolve({ results: ctx.results, meta: { n: qs.length } });
          ctx.progress(n, qs.length);
          const it = q.it, esc = ctx.esc;
          // 打亂：至少和原句不同（原句只有一種排法時盡量換）
          const showRo = ctx.showRo(it);
          let bank = shuf(q.c.map((t, i) => ({ t, i, r: showRo ? q.ro[i] : '' })));
          for (let k = 0; k < 5 && judge(bank.map(b => b.t), q.accept); k++) bank = shuf(bank);
          const picked = [];
          el.innerHTML = `<div class="ac-card ac-wb-q"><p class="ac-zh-big">${esc(it.zh || '（排出這句日文）')}</p>
              <button type="button" class="ac-say" aria-label="聽整句">🔊</button></div>
            <p class="ac-ask">${q.second ? '再一次：' : ''}點詞塊，排成日文句子</p>
            <div class="ac-wb-ans" aria-label="你的句子" aria-live="polite"></div>
            <div class="ac-wb-bank"></div>
            <div class="ac-fb" aria-live="polite"></div>`;
          el.querySelector('.ac-say').onclick = () => ctx.say(it);
          const ansEl = el.querySelector('.ac-wb-ans'), bankEl = el.querySelector('.ac-wb-bank');
          const chip = b => `<span class="jp" lang="ja">${esc(b.t)}</span>${b.r ? `<small class="ac-chip-ro">${esc(b.r)}</small>` : ''}`;
          const draw = () => {
            ansEl.innerHTML = picked.length ? picked.map((b, k) => `<button type="button" class="ac-chip on" data-a="${k}">${chip(b)}</button>`).join('') : '<span class="ac-ph">（點下面的詞塊）</span>';
            bankEl.innerHTML = bank.map((b, k) => `<button type="button" class="ac-chip" data-b="${k}"${picked.includes(b) ? ' disabled' : ''}>${chip(b)}</button>`).join('');
            ansEl.querySelectorAll('[data-a]').forEach(x => x.onclick = () => { picked.splice(+x.dataset.a, 1); draw(); });
            bankEl.querySelectorAll('[data-b]').forEach(x => x.onclick = () => { const b = bank[+x.dataset.b]; if (!picked.includes(b)) picked.push(b); draw(); if (picked.length === bank.length) check(); });
          };
          draw();
          const check = () => {
            const ok = judge(picked.map(b => b.t), q.accept);
            ctx.mark(it, ok ? (q.second ? 1 : 2) : 0);
            if (!ok && retry && !q.second) qs.push(Object.assign({}, q, { second: true }));
            ansEl.classList.add(ok ? 'ok' : 'ng');
            ansEl.querySelectorAll('button').forEach(x => x.disabled = true);
            ctx.sfx(ok, ansEl, { big: true });   // 排完自動檢查的完成特效（粒子較多）
            bankEl.innerHTML = '';
            const ro = ctx.showRo(it) ? ctx.romaji(it) : '', kn = ctx.showKana() ? ctx.kana(it) : '';
            const fb = el.querySelector('.ac-fb');
            fb.className = 'ac-fb ' + (ok ? 'ok' : 'ng');
            fb.innerHTML = `<p>${ok ? '✓ 排對了！' : '✗ 正確的句子：'}</p><div class="ac-exp"><span class="jp" lang="ja">${esc(q.c.join(''))}</span>${kn ? `<small class="jp" lang="ja">${esc(kn)}</small>` : ''}${ro ? `<small>${esc(ro)}</small>` : ''}<span>${esc(it.zh)}</span></div>${ok ? '' : `<ul class="ac-why">${why(q.c, picked.map(b => b.t)).concat(it.hint ? [it.hint] : []).map(x => `<li>${esc(x)}</li>`).join('')}</ul>`}`;
            ctx.say(it);
            ctx.advance(ok, el, () => { n++; show(); }, 1200);
          };
        };
        show();
      }));
    }
  });
})();
