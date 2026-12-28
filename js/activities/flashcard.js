/* 活動 flashcard（全站唯一字卡：今日課、路線單元、複習共用；定案 2 鈕；卡面＝Activity.card）
   - 第一次看到（Learn 沒有紀錄）：直接顯示答案（先教再考）→「✓ 記住了」（grade 1）或「😊 早就會了」（grade 3），1 下
   - 看過的：正面 →「😊 記得」直接下一張（grade 2，免翻面），或「👀 看答案」→「😵 忘了」（0）／「🙂 想起來了」（1），1–2 下
   - 自評結果帶 self:true：不佔答對率（runner summarize）
   - 文法卡正面問「什麼意思？怎麼接？」；答案面一律顯示讀音（「不要提示」也顯示）
   params：{zhFirst?:bool（預設讀 localStorage jpq.act.zhFirst）, speak?:bool（自動念，預設 true）,
            teach?:'auto'|true|false（auto＝依 Learn 紀錄；true 全部先教（今日課新學）；false 全部先考（複習、今日課到期））,
            tog?:bool（顯示「中文先」切換，預設 true）,
            teachOnly?:bool（單元先教：只看答案按「下一張」，不自評、不記進度；學會與否由後面的小考決定）} */
(function () {
  'use strict';
  const PREF = 'jpq.act.zhFirst';
  const getPref = () => { try { return localStorage.getItem(PREF) === '1'; } catch (e) { return false; } };
  const setPref = v => { try { localStorage.setItem(PREF, v ? '1' : '0'); } catch (e) { } };
  const KATA = /^[ァ-ヺー・]{2,}$/;

  // 例句：同一 session 用過的換下一句；都用過就不顯示
  function pickEx(it, ctx) {
    const pool=it.ex?.length?it.ex:window.Path?.exOf?.(it,it.lv);
    const ex = (pool || []).filter(e => e && e.jp && !(ctx.exUsed && ctx.exUsed(e.jp)));
    const e = ex[0] || null;
    if (e && ctx.useEx) ctx.useEx(e.jp);
    return e || false;
  }
  // 只增強答案面。看題時不洩漏讀音或中文。
  function interactive(root,it){
    const card=root.querySelector('.ac-card.flip'), w=window.WordCards;
    if(!card||!w)return;
    const jp=card.querySelector('.ac-jp');
    if(!jp)return;
    if(it.type==='kana'){
      const c=it.kana||it.jp, sample=window.LessonNotes?.words.get(c);
      if(!sample)return;
      const kat=c.replace(/[ぁ-ゖ]/g,ch=>String.fromCharCode(ch.charCodeAt(0)+96));
      const coach=LessonNotes.sounds[c];
      const note=document.createElement('div');note.className='ac-mini-lesson';
      note.innerHTML=`<p>平假名 <b lang="ja">${App.esc(c)}</b> 和片假名 <b lang="ja">${App.esc(kat)}</b> 同音</p>
        ${coach?`<p>${App.esc(coach)}</p>`:''}
        <button type="button" data-kana-sample><b lang="ja">${App.esc(sample.kana)}</b>　${App.esc(sample.zh)} · 看單字</button>`;
      note.querySelector('button').onclick=()=>w.show(sample);
      const hint=card.querySelector('.ac-hint');
      if(hint)hint.replaceWith(note);else (card.querySelector('.ac-zh')||jp).after(note);
    }else if(it.type==='phrase'){
      jp.innerHTML=w.line(it,it.source||'練習');w.bind(jp);
    }else if(it.type==='vocab'&&it.zh){
      const b=document.createElement('button');b.className='ac-term';b.type='button';
      b.innerHTML=jp.innerHTML;b.onclick=()=>w.show(it);
      jp.replaceChildren(b);
      card.querySelector('.ac-zh')?.insertAdjacentHTML('afterend',App.trackBtn(it,true));
    }
    const ex=card.querySelector('.ac-ex .jp'),zh=card.querySelector('.ac-ex small:not(.ac-exsrc)');
    if(ex){
      const text=ex.textContent.replace(/^(原句|例)：/,'');
      if(!text)return;
      ex.innerHTML=w.line({jp:text,zh:zh?.textContent||''},it.source||'課堂例句');w.bind(ex);
    }
  }
  const seen = id => { try { const e = Learn.get(id); return !!(e && (e.reps || e.s !== 'new')); } catch (e) { return false; } };
  const btn = (g, emo, t, pri) => `<button type="button" class="btn${pri ? ' primary' : ''}" data-g="${g}">${t}</button>`;

  Activity.register('flashcard', {
    start(el, ctx) {
      const p = ctx.params, items = ctx.items.filter(it => !p.leftSince || ((Learn.get(it.id) || {}).last || 0) < p.leftSince);   // leftSince：只補前一步沒出到題的
      let zhFirst = p.zhFirst != null ? !!p.zhFirst : getPref();
      const autoSay = p.speak !== false;
      // 進活動前就決定哪些是第一次看到（活動中記錄後不會變）
      const teach = {};
      items.forEach(it => { teach[it.id] = p.teach === true ? true : p.teach === false ? false : !seen(it.id); });
      const pre = !window.Loan && items.some(it => KATA.test(it.jp)) ? App.loadScript('data/loan.js').catch(() => { }) : Promise.resolve();
      return pre.then(() => new Promise(resolve => {
        // 左滑「要學」的，這一輪最後再看一次答案（只看，不再記一次）
        const again = [], N = items.length;
        let i = 0;
        const next = () => { i++; show(); };
        const peekNext = () => { const n = i + 1, r = n >= N, x = r ? again[n - N] : items[n]; return x ? Activity.card(x, { face: r || p.teachOnly || teach[x.id] ? 'back' : 'front', zhFirst, ex: false }) : ''; };
        // l、r＝左滑、右滑各算幾分；tap＝點卡片
        const bind = (it, l, r, tap) => {
      interactive(el,it);
          App.stroke(el);   // 假名卡答案面附筆順
          const b = el.querySelector('.ac-say'); if (b) b.onclick = () => ctx.say(it);
          let busy = false;
          const mark = (g, x) => { busy = true; ctx.mark(it, g, { self: true }); if (ctx.self) ctx.self(g >= 1, x); if (!g) again.push(it); };
          const box = el.querySelector('.ac-sw');
          const sw = App.swipe(box, { tags: ['要學', '會了'], tap, left: () => { if (!busy) mark(l, box); next(); }, right: () => { if (!busy) mark(r, box); next(); } }, peekNext);
          // 自評按鈕：記得（≥1）＝小音效；忘了＝溫和、不懲罰。和滑卡同一個動畫
          el.querySelectorAll('[data-g]').forEach(x => x.onclick = () => { if (busy) return; const g = +x.dataset.g; mark(g, x); sw.go(g >= 1); });
        };
        const TIP = '<p class="ac-tip">也可以左滑再練，右滑繼續</p>';
        const look = (it, o, last) => {   // 只看答案：左右滑或按鈕都是下一張
          el.innerHTML = `<p class="ac-tip">${p.teachOnly ? '看著字，跟著念一遍' : '再看一次剛才不熟的字'}</p><div class="ac-sw">${Activity.card(it, Object.assign({ face: 'back', ex: pickEx(it, ctx) }, o))}</div>
              <div class="ac-act ac-dock"><button type="button" class="btn primary block" id="acNext">${last}</button></div>`;
          interactive(el,it);
        const b = el.querySelector('.ac-say'); if (b) b.onclick = () => ctx.say(it);
          const sw = App.swipe(el.querySelector('.ac-sw'), { left: next, right: next }, peekNext);
          el.querySelector('#acNext').onclick = () => sw.go(false);
          if (autoSay) ctx.say(it);
          App.stroke(el);
        };
        const show = () => {
          if (!ctx.alive()) return resolve({ results: ctx.results });
          const it = items[i], re = again[i - N];
          if (re) { ctx.progress(N - 1, N); return look(re, {}, i - N === again.length - 1 ? (p.guided ? '開始小測驗' : '看完了') : '下一張'); }
          if (!it) return resolve({ results: ctx.results, meta: { n: N } });
          ctx.progress(i, N);
          if (p.teachOnly) return look(it, { isNew: !seen(it.id) }, i === N - 1 ? '開始小考' : '下一張');
          if (teach[it.id]) {
            // 初學者不用先判斷自己是否早就認得這個字。稍後再看等同左滑，這輪末尾會再顯示。
            const nextLabel = i + 1 < N ? '下一張' : again.length ? '再看不熟的字' : '開始小測驗';
            const actions = p.guided
              ? btn(0, '', '稍後再看') + btn(1, '', nextLabel, true)
              : btn(3, '', '早就會了') + btn(1, '', '記住了，繼續', true);
            el.innerHTML = `<div class="ac-sw">${Activity.card(it, { face: 'back', isNew: true, ex: pickEx(it, ctx) })}</div>${TIP}
              <div class="ac-act ac-dock"><div class="ac-grade two">${actions}</div></div>`;
            bind(it, 0, 1); if (autoSay) ctx.say(it);
            return;
          }
          const flip = () => {
            el.innerHTML = `<div class="ac-sw">${Activity.card(it, { face: 'back', ex: pickEx(it, ctx) })}</div>${TIP}
              <div class="ac-act ac-dock"><div class="ac-grade two">${btn(0, '😵', '忘了')}${btn(1, '🙂', '想起來了', true)}</div></div>`;
            bind(it, 0, 1); if (autoSay) ctx.say(it);
          };
          el.innerHTML = `<div class="ac-sw">${Activity.card(it, { face: 'front', zhFirst })}</div>${TIP}
            <div class="ac-act ac-dock">
              <div class="ac-grade two"><button type="button" class="btn ac-flip">看答案</button>${btn(2, '😊', '記得', true)}</div>
            </div>
            ${p.tog === false ? '' : `<button type="button" class="ac-tog" aria-pressed="${zhFirst}">${zhFirst ? '✓ ' : ''}先看中文</button>`}`;
          bind(it, 0, 2, flip);
          if (!zhFirst && autoSay) ctx.say(it);
          const tg = el.querySelector('.ac-tog'); if (tg) tg.onclick = () => { zhFirst = !zhFirst; setPref(zhFirst); show(); };
          el.querySelector('.ac-flip').onclick = flip;
        };
        show();
      }));
    }
  });

  /* 活動 swipe：右滑「會了」、左滑「要學」
     - 正面先想，點卡翻面看答案；滑動、下方兩鈕、鍵盤 ← → 都可以，一滑就換下一張
     - 沒看答案就左滑的，這一輪最後會再出現一次，直接看答案
     - 自己說會只當「還不熟」：後面接選擇題，隔天再考一次才算「記住了」；不到 0.7 秒就右滑的只算「有印象」
     params：{speak?:bool} */
  const MIN_LOOK = 700;
  Activity.register('swipe', {
    start(el, ctx) {
      const items = ctx.items.slice(), N = items.length, again = [], auto = ctx.params.speak !== false;
      return new Promise(resolve => {
        let i = 0;
        const next = () => { i++; show(); };
        const show = () => {
          if (!ctx.alive()) return resolve({ results: ctx.results });
          const re = i >= N, it = re ? again[i - N] : items[i];
          if (!it) return resolve({ results: ctx.results, meta: { n: N } });
          ctx.progress(re ? N - 1 : i, N);
          let back = re, peek = false, done = false; const t0 = Date.now();
          el.innerHTML = `<div class="ac-sw" tabindex="0" role="group" aria-label="${re ? '再看一次答案，左右滑都是下一張' : '單字卡，點一下翻面，右滑會了，左滑要學'}"></div><p class="ac-tip">${re ? '剛才要學的，再看一次' : '左滑要學・右滑會了，點一下看意思'}</p>
            <div class="ac-act ac-dock">${re ? `<button type="button" class="btn primary block" data-sw="0">${i - N === again.length - 1 ? '看完了' : '下一張'}</button>` : '<div class="ac-grade two"><button type="button" class="btn" data-sw="0">要學</button><button type="button" class="btn primary" data-sw="1">會了</button></div>'}</div>`;
          const box = el.querySelector('.ac-sw');
          const nextCard = () => { const n = i + 1, r = n >= N, x = r ? again[n - N] : items[n]; return x ? Activity.card(x, { face: r ? 'back' : 'front', ex: false }) : ''; };
          const face = () => {
            box.innerHTML = Activity.card(it, { face: back ? 'back' : 'front', ex: back ? pickEx(it, ctx) : false });
            if(back)interactive(box,it);
          App.stroke(box);
            const b = box.querySelector('.ac-say'); if (b) b.onclick = () => ctx.say(it);
          };
          const flip = () => { if (re) return; back = !back; peek = true; face(); if (back && auto) ctx.say(it); };
          const mark = ok => {
            if (done || re) return; done = true;
            ctx.mark(it, ok ? (peek || Date.now() - t0 < MIN_LOOK ? 1 : 2) : 0, { self: true });   // 翻過答案、或一眼就滑走的「會了」：只算有印象
            if (!ok && !peek) again.push(it);
            if (ctx.self) ctx.self(ok, box);
          };
          face(); if (re && auto) ctx.say(it);
          const sw = App.swipe(box, { tags: re ? [] : ['要學', '會了'], tap: flip, left: () => { mark(false); next(); }, right: () => { mark(true); next(); } }, nextCard);
          box.onkeydown = e => { if (e.target !== box) return; if (e.key === 'ArrowRight') sw.go(true); else if (e.key === 'ArrowLeft') sw.go(false); else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } };
          el.querySelectorAll('[data-sw]').forEach(b => b.onclick = () => sw.go(b.dataset.sw === '1'));
          try { if (matchMedia('(hover: hover)').matches) box.focus({ preventScroll: true }); } catch (e) { }   // 有鍵盤滑鼠的裝置才先選好卡片（← →）；手機不要出現黑框
        };
        show();
      });
    }
  });
})();
