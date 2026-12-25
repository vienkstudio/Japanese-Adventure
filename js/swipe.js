// 左右滑字卡（全站共用）：App.swipe(box, { left, right, tap, tags: [左滑的字, 右滑的字] }, 回傳下一張 HTML 的函式) → { go(right) }
// - 拖超過 56px，或快速一甩（24px 以上）就換下一張；滑過去就是滑過去，不會彈回來
// - 從喇叭等按鈕上開始滑也可以；沒有滑動才算按那顆按鈕
// - 有給下一張時，下一張墊在後面；拖得越遠越靠近，滑走就接著出現，不會閃一下白的
// - 上下滑照常捲頁；頁面剛好一個畫面、不用捲時，整張卡都留給左右滑（斜著滑也算）
(function () {
  'use strict';
  const FAR = 56, FLICK = 24, SPEED = .3, SLOP = 8;
  const now = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
  const calm = () => { try { return !!(window.Game && Game.reduced && Game.reduced()) || matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  // 這一下算不算滑過去：dx＝左右移動的距離、ms＝花的時間
  const hit = (dx, ms) => Math.abs(dx) >= FAR || (Math.abs(dx) >= FLICK && Math.abs(dx) / Math.max(1, ms) >= SPEED);

  function swipe(box, o, nextHTML) {
    let id = null, sx = 0, sy = 0, dx = 0, t0 = 0, moved = false, gone = false;
    const tags = o.tags || [];
    box.classList.add('sw');
    const tag = r => { if (r == null || !tags[r ? 1 : 0]) { delete box.dataset.tag; delete box.dataset.to; } else { box.dataset.tag = tags[r ? 1 : 0]; box.dataset.to = r ? 'r' : 'l'; } };
    let under = null;
    const near = (p, ms) => { if (!under) return; under.style.transition = ms ? `transform ${ms}ms ease-out, opacity ${ms}ms` : ''; under.style.transform = `scale(${(.93 + .07 * p).toFixed(3)})`; under.style.opacity = String(.35 + .65 * p); };
    const lay = () => {   // 第一次拖動才放，平常不多畫一張
      if (under || !nextHTML || !box.parentNode) return;
      const h = nextHTML(); if (!h) return;
      under = document.createElement('div'); under.className = 'sw-next'; under.setAttribute('aria-hidden', 'true'); under.inert = true; under.innerHTML = h;
      under.style.cssText = `top:${box.offsetTop}px;left:${box.offsetLeft}px;width:${box.offsetWidth}px;height:${box.offsetHeight}px`;
      box.parentNode.insertBefore(under, box); near(0);
    };
    const rest = () => { box.style.transition = 'transform .15s'; box.style.transform = ''; near(0, 150); tag(null); };
    const go = right => {
      if (gone) return; gone = true;
      const f = right ? o.right : o.left;
      if (calm()) return f();
      tag(right); lay(); near(1, 170);
      box.style.transition = 'transform .18s ease-out, opacity .18s'; box.style.transform = `translateX(${right ? 115 : -115}%) rotate(${right ? 9 : -9}deg)`; box.style.opacity = '0';
      setTimeout(f, 170);
    };
    const end = () => {
      if (id == null) return; id = null;
      if (!moved) return;
      setTimeout(() => { moved = false; }, 60);   // 放開後的那一下 click 不算點卡片
      if (hit(dx, now() - t0)) go(dx > 0); else rest();
    };
    box.addEventListener('pointerdown', e => { if (gone || id != null || e.button > 0 || e.isPrimary === false) return; id = e.pointerId; sx = e.clientX; sy = e.clientY; dx = 0; moved = false; t0 = now(); box.style.transition = ''; });
    box.addEventListener('pointermove', e => {
      if (id == null || e.pointerId !== id || gone) return;
      dx = e.clientX - sx;
      if (!moved) { if (Math.abs(dx) < SLOP || Math.abs(dx) < Math.abs(e.clientY - sy) * .7) return; moved = true; lay(); try { box.setPointerCapture(id); } catch (er) { } }
      box.style.transform = `translateX(${dx}px) rotate(${dx / 30}deg)`; near(Math.min(1, Math.abs(dx) / 160)); tag(Math.abs(dx) >= FLICK ? dx > 0 : null);
    });
    box.addEventListener('pointerup', e => { if (e.pointerId === id) end(); });
    box.addEventListener('pointercancel', e => { if (e.pointerId === id) end(); });   // 系統中途收走手勢：滑得夠遠照樣算
    box.addEventListener('dragstart', e => e.preventDefault());
    box.addEventListener('click', e => {
      if (moved || gone) { moved = false; e.stopPropagation(); e.preventDefault(); return; }
      if (o.tap && !(e.target.closest && e.target.closest('button,a,input,select,summary,[data-stk]'))) o.tap(e);
    }, true);
    const fit = () => { if (box.isConnected) box.classList.toggle('sw-all', document.documentElement.scrollHeight <= innerHeight + 2); };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(fit);
    return { go };
  }
  swipe.hit = hit;
  App.swipe = swipe;
})();
