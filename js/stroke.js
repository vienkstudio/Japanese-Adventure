/* 筆順動畫（V3.47.0）：畫面放 <div data-stk="學校"></div>，再呼叫 App.stroke(容器) 就會載入本檔並播放。
   一次顯示一個字，多個字用上方小鈕切換；點圖或「▶ 重播」再播一次。系統設定「減少動態」時直接顯示完成的字與筆畫號碼。
   資料：data/stroke/（KanjiVG © Ulrich Apel，CC BY-SA 3.0；tools/build-strokes.mjs 產生） */
(function () {
  'use strict';
  const esc = App.esc, FILES = {}, SEC = .45, GAP = .15;
  const fileOf = ch => { const c = ch.codePointAt(0); return c >= 0x3041 && c <= 0x30ff ? 'kana' : 'k-' + (c % 64).toString(16).padStart(2, '0'); };
  function get(ch) {   // → ['M…', …]；沒有這個字回 []；連不上會 reject（不快取失敗，下次可再試）
    const f = fileOf(ch);
    if (!FILES[f]) { FILES[f] = fetch('data/stroke/' + f + '.json').then(r => { if (!r.ok) throw new Error('stroke ' + r.status); return r.json(); }); FILES[f].catch(() => { delete FILES[f]; }); }
    return FILES[f].then(d => d[ch] ? d[ch].split('|') : []);
  }
  const still = () => { try { return window.Game && Game.reduced ? Game.reduced() : matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  const at = d => (d.match(/^M\s*(-?[\d.]+)[,\s]*(-?[\d.]+)/) || [0, 0, 0]).slice(1).map(Number);
  function svg(ch, P) {
    const anim = !still();
    return `<svg viewBox="0 0 109 109" class="stk-svg${anim ? ' run' : ''}" role="img" aria-label="${esc(ch)} 的筆順，共 ${P.length} 筆"><path class="stk-grid" d="M54.5 0V109M0 54.5H109"/>
      ${P.map(d => `<path class="stk-bg" d="${esc(d)}"/>`).join('')}
      ${P.map((d, i) => `<path class="stk-ln" pathLength="1" d="${esc(d)}" style="animation-delay:${(i * (SEC + GAP) + .2).toFixed(2)}s"/>`).join('')}
      ${P.map((d, i) => { const p = at(d); return `<text class="stk-no" font-size="8" x="${Math.max(2, p[0] - 7).toFixed(1)}" y="${Math.max(7, p[1] - 1).toFixed(1)}">${i + 1}</text>`; }).join('')}</svg>`;
  }
  function mount(box) {
    const L = [...new Set([...(box.dataset.stk || '')].filter(c => /[ぁ-ゖァ-ヺー㐀-鿿々]/.test(c)))]; if (!L.length) { box.remove(); return; }
    box.classList.add('stk-box');
    let cur = L[0], req = 0;
    const draw = () => {
      const id = ++req, tabs = L.length > 1 ? `<div class="stk-tabs" role="group" aria-label="選字">${L.map(c => `<button type="button" class="${c === cur ? 'on' : ''}" aria-pressed="${c === cur}" data-c="${esc(c)}" lang="ja">${esc(c)}</button>`).join('')}</div>` : '';
      const put = (mid, n) => { if (id !== req || !box.isConnected) return; box.innerHTML = `${tabs}<div class="stk-v">${mid}</div>${n ? `<div class="stk-f"><span>${n} 筆</span><button type="button" class="btn sm" data-re>▶ 重播</button><a href="http://kanjivg.tagaini.net" target="_blank" rel="noopener noreferrer">KanjiVG・CC BY-SA 3.0</a></div>` : ''}`; };
      get(cur).then(P => put(P.length ? svg(cur, P) : '<p class="stk-msg">這個字還沒有筆順資料</p>', P.length), () => put('<p class="stk-msg">筆順載入失敗 <button type="button" class="btn sm" data-re>重試</button></p>', 0));
    };
    box.onclick = e => {
      const b = e.target.closest('[data-c],[data-re],.stk-svg,a'); e.stopPropagation(); if (!b || b.tagName === 'A') return;   // 放在可點的卡片裡時，不要連帶翻面
      if (b.dataset && b.dataset.c) cur = b.dataset.c;
      draw();
    };
    box.addEventListener('keydown', e => e.stopPropagation());   // pointerdown 不擋：從筆順圖上開始滑也要能換卡（js/swipe.js）
    draw();
  }
  window.Stroke = { mount, get };
})();
