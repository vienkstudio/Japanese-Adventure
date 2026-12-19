/* 3D 心智圖與平面樹共用文法和動詞資料。
   旋轉三維座標後投影，使用原生標籤按鈕保留鍵盤和讀屏操作。 */
(function () {
  'use strict';
  const { esc, ico } = App;
  const TYPES = { before: '先學', after: '後續', similar: '相關' };
  const progress = { ok: '已熟悉', ing: '學習中', '': '未學' };
  const clean = s => String(s || '').normalize('NFKC').replace(/[〜～~]/g, '').replace(/\s/g, '').toLowerCase();
  function render(root, p, model) {
    const { GRAM, G_BY, C_BY, kidsOf, ancestors, st } = model;
    const tab = p.focus ? (C_BY.has(p.focus) ? 'conj' : 'gram') : p.tab === 'conj' ? 'conj' : 'gram';
    const dict = tab === 'conj' ? C_BY : G_BY, ids = [...dict.keys()];
    if (!ids.length) { root.innerHTML = App.failHTML(); return; }
    const level = App.profile().lv === 'zero' ? 'N5' : App.profile().lv.toUpperCase();
    const title = key => { const g = dict.get(key); return g?.pat || g?.name || key; };
    const first = tab === 'gram' && GRAM.find(g => g.lv === level && ancestors(g.id).length && kidsOf(g.id).length && g.rel?.length);
    const saved = App.state.mindFocus?.[tab + level];
    const id = dict.has(p.focus) ? p.focus : dict.has(saved) ? saved : first?.id || ids[0];
    const g = dict.get(id), seen = new Set([id]), edges = [];
    function add(kind, nodes) {
      for (const key of nodes) {
        if (seen.has(key) || !dict.has(key)) continue;
        seen.add(key); edges.push({ id: key, kind });
      }
    }
    add('before', ancestors(id)); add('after', kidsOf(id));
    // rel 只代表相關，不能當作先修或用同級節點湊數。
    if (tab === 'gram') add('similar', g.rel || []);
    App.replaceEntry('mind3d', { focus: id, tab });
    if (saved !== id) {
      App.state.mindFocus = { ...App.state.mindFocus, [tab + level]: id };
      App.save();
    }
    const label = tab === 'gram' ? '文法' : '動詞變化';
    const item = { id: Learn.idOf(id), jp: title(id), zh: g.zh || g.rule || '', lv: g.lv || '', hint: g.conn || (typeof g.ex === 'string' ? g.ex : ''),
      type: tab === 'gram' ? 'grammar' : 'conj', source: '3D 心智圖' };
    const example = Array.isArray(g.ex) ? g.ex : [g.ex];
    const groups = Object.entries(TYPES).map(([kind, name]) => {
      const list = edges.filter(x => x.kind === kind);
      if (!list.length) return '';
      return `<section class="ms-family"><h3>${name} · ${list.length}</h3><div>${list.map(x => {
        const a = dict.get(x.id);
        return `<button type="button" data-ms-key="${esc(x.id)}"><span><b lang="ja">${esc(title(x.id))}</b><small>${esc(a.zh || a.ex || '')}</small></span>${ico('arrow')}</button>`;
      }).join('')}</div></section>`;
    }).join('');
    root.innerHTML = markup({ id, title, g, item, tab, label, example, groups, status: progress[st(id)] });
    const el = root.firstElementChild, $ = sel => el.querySelector(sel);
    $('.ms-list').onclick = () => App.go('tree', { tab, focus: id });
    if (example[0]) $('.ms-ex button').onclick = () => App.speak(example[0]);
    const hits = $('.ms-hits'), q = $('.ms-select input');
    el.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      const d = b.dataset;
      if (d.msInfo != null) App.go('kb-page', { id });
      else if (d.msKey === id) { q.value = ''; q.oninput(); $('.ms-sun').focus(); }
      else if (dict.has(d.msKey)) App.go('mind3d', { focus: d.msKey });
      else if (d.msTab && d.msTab !== tab) App.go('mind3d', { tab: d.msTab });
    };
    q.oninput = () => {
      const s = clean(q.value);
      hits.hidden = !s;
      if (!s) { hits.innerHTML = ''; return; }
      const found = ids.filter(key => {
        const a = dict.get(key); return clean([title(key), a.zh, a.rule, a.ex, a.lv].join(' ')).includes(s);
      }).sort((a, b) => Number(clean(title(b)) === s) - Number(clean(title(a)) === s)).slice(0, 40);
      hits.innerHTML = found.map(key => `<button type="button" data-ms-key="${esc(key)}"><b lang="ja">${esc(title(key))}</b>${esc(dict.get(key).zh || dict.get(key).ex || '')}</button>`).join('') || '<p role="status">找不到符合項目，試試較短的關鍵字。</p>';
    };
    q.onkeydown = e => {
      if (e.isComposing) return;
      if (e.key === 'Escape') { q.value = ''; q.oninput(); }
      if (e.key === 'ArrowDown') { e.preventDefault(); hits.querySelector('button')?.focus(); }
      if (e.key === 'Enter') hits.querySelector('button')?.click();
    };
    orbit(el, edges, title);
  }
  function markup({ id, title, g, item, tab, label, example, groups, status }) {
    return `<section class="ms">
      <div class="ms-bar"><h1>3D 心智圖</h1><button type="button" class="ms-list">${ico('tree')} 樹狀清單</button></div>
      <div class="ms-select">
        <div role="group" aria-label="關聯種類">${[['gram','文法'],['conj','動詞變化']].map(([key,name]) =>
          `<button type="button" data-ms-tab="${key}" aria-pressed="${key === tab}">${name}</button>`).join('')}</div>
        <label>${ico('lookup')}<input type="search" autocomplete="off" placeholder="搜尋${label}或中文" aria-label="搜尋${label}"></label>
      </div>
      <div class="ms-hits" hidden></div>
      <div class="ms-layout">
        <section class="ms-sky" aria-label="以${esc(title(id))}為中心的關聯圖">
          <div class="ms-caption"><span>拖曳旋轉 · 點選換中心</span><span class="ms-count"></span></div>
          <div class="ms-orbit" tabindex="0" role="group" aria-label="心智圖。方向鍵旋轉，Home 鍵回正">
            <svg aria-hidden="true" class="ms-net"></svg>
            <button class="ms-sun" type="button" data-ms-info aria-label="${esc(title(id))} 完整說明"><small>${esc(g.lv || label)}</small><b lang="ja">${esc(title(id))}</b></button>
            <div class="ms-nodes"></div>
          </div>
          <div class="ms-ctrl">
            <button type="button" data-ms-turn="-1" aria-label="往左旋轉">↶</button>
            <button type="button" data-ms-turn="0">回正</button>
            <button type="button" data-ms-turn="1" aria-label="往右旋轉">↷</button>
            <button type="button" class="ms-next" hidden>下一組</button>
          </div>
        </section>
        <article class="ms-info">
          <div class="ms-state">${esc(g.lv || label)} · ${status}</div>
          <h2 lang="ja">${esc(title(id))}</h2><p>${esc(item.zh)}</p>
          ${g.conn ? `<p class="muted">${esc(g.conn)}</p>` : ''}
          ${example[0] ? `<div class="ms-ex"><p lang="ja">${esc(example[0])}</p>${example[1] ? `<small>${esc(example[1])}</small>` : ''}<button type="button" aria-label="聽例句">${ico('speaker')}</button></div>` : ''}
          <div class="ms-buttons"><button type="button" class="btn primary" data-ms-info>看完整說明</button>${App.trackBtn(item, true)}</div>
        </article>
      </div>
      ${groups || '<p class="muted">這個項目沒有直接關聯。試試搜尋其他項目。</p>'}
    </section>`;
  }
  function orbit(el, edges, title) {
    const $ = s => el.querySelector(s), stage = $('.ms-orbit'), net = $('.ms-net'), box = $('.ms-nodes'), more = $('.ms-next');
    const tau = Math.PI * 2, clamp = (x, a, b) => Math.max(a, Math.min(x, b));
    let angle = 0, tilt = .29, page = 0, limit = 0, nodes = [], drag, frame = 0;
    const draw = () => {
      frame = 0;
      const w = stage.clientWidth, h = stage.clientHeight;
      if (!w || !h) return;
      const n = w >= 490 ? 6 : 4;
      if (n !== limit) {
        limit = n; page = 0;
        more.hidden = edges.length <= n;
        redrawNodes();
      }
      const cx = w / 2, cy = h / 2, ct = Math.cos(tilt), st = Math.sin(tilt);
      const turn = (x, y, z) => {
        const a = Math.cos(angle) * x - Math.sin(angle) * y;
        const b = Math.sin(angle) * x + Math.cos(angle) * y;
        const depth = st * b + ct * z, scale = 4.6 / (4.6 - depth);
        return { x: cx + a * w * .399 * scale, y: cy + (ct * b - st * z) * h * .405 * scale, z: depth };
      };
      const wire = (lat, meridian) => {
        const points = [];
        for (let k = 0; k <= 64; k++) {
          const t = tau * k / 64, x = Math.cos(t) * Math.cos(lat), y = Math.sin(t) * Math.cos(lat), z = Math.sin(lat);
          const p = meridian ? turn(x, z, y) : turn(x, y, z);
          points.push(p.x.toFixed(1) + ',' + p.y.toFixed(1));
        }
        return `<polyline points="${points.join(' ')}"/>`;
      };
      let svg = `<g class="ms-wire">${wire(0)}${wire(.62)}${wire(-.62)}${wire(0,true)}${wire(.78,true)}${wire(-.78,true)}</g>`;
      const points = nodes.map((node, i) => {
        const t = tau * i / nodes.length + (nodes.length === 4 || nodes.length === 2 ? Math.PI * 1.25 : -Math.PI / 2);
        const p = turn(Math.cos(t), Math.sin(t), .26 * Math.sin(2 * t + .7));
        const scale = clamp(1 + p.z * .15, .88, 1.09);
        const dx = node.offsetWidth * scale / 2 + 4, dy = node.offsetHeight * scale / 2 + 4;
        return { ...p, scale, dx, dy, node };
      });
      // 相機轉到側邊時把螢幕標籤分開，線端一起移動。小螢幕分頁，完整關係始終列在下方。
      const center = $('.ms-sun');
      const fixed = { x: cx, y: cy, dx: center.offsetWidth / 2 + 3, dy: center.offsetHeight / 2 + 3 };
      for (let iter = 0; iter < 12; iter++) {
        points.forEach((a, i) => {
          for (let j = -1; j < i; j++) {
            const b = j < 0 ? fixed : points[j];
            const x = a.dx + b.dx - Math.abs(a.x - b.x), y = a.dy + b.dy - Math.abs(a.y - b.y);
            if (x <= 0 || y <= 0) continue;
            const axis = x < y && Math.max(w - a.dx - b.x, b.x - a.dx) > a.dx + b.dx ? 'x' : 'y';
            const push = (axis === 'x' ? x : y) * (a[axis] < b[axis] ? -1 : 1) * (j < 0 ? 1 : .5);
            a[axis] += push;
            if (j >= 0) b[axis] -= push;
          }
          a.x = clamp(a.x, a.dx, w - a.dx); a.y = clamp(a.y, a.dy, h - a.dy);
        });
      }
      // 正側視時，正交投影會讓兩個標籤重疊。只在碰撞時依角度分到最近的外圈格位。
      const crowded = points.some((a, i) => a.x < a.dx - 1 || a.x > w - a.dx + 1 || a.y < a.dy - 1 || a.y > h - a.dy + 1 ||
        [fixed, ...points.slice(0, i)].some(b => Math.abs(a.x - b.x) < a.dx + b.dx - 1 && Math.abs(a.y - b.y) < a.dy + b.dy - 1));
      if (crowded) {
        const cols = points.length > 4 ? 3 : 2;
        const order = points.slice().sort((a, b) => a.y - b.y);
        for (let i = 0; i < order.length; i += cols) {
          const row = order.slice(i, i + cols).sort((a, b) => a.x - b.x);
          row.forEach((a, k) => {
            a.scale = Math.min(a.scale, (w / row.length - 9) / a.node.offsetWidth);
            const margin = a.node.offsetHeight * a.scale / 2 + 6;
            a.x = (k + .5) * w / row.length;
            a.y = i === 0 ? margin : h - margin;
          });
        }
      }
      points.forEach(pt => {
        const { node, x, y, z, scale } = pt, kind = node.dataset.msKind;
        node.style.left = x + 'px'; node.style.top = y + 'px';
        node.style.zIndex = String(Math.round(10 + z * 6));
        node.style.transform = `translate(-50%,-50%) scale(${scale})`;
        const f = kind === 'before' ? .64 : .36;
        const tx = cx * (1 - f) + x * f, ty = cy * (1 - f) + y * f;
        svg += `<g class="ms-${kind}"><line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}"/><circle cx="${tx}" cy="${ty}" r="3"/></g>`;
      });
      net.innerHTML = svg;
    };
    const request = () => { if (!frame) frame = requestAnimationFrame(draw); };
    function redrawNodes() {
      const shown = edges.slice(page * limit, (page + 1) * limit);
      $('.ms-count').textContent = edges.length <= limit ? edges.length + ' 個關聯' : `${page + 1} / ${Math.ceil(edges.length / limit)} 組`;
      box.innerHTML = shown.map(x => `<button type="button" data-ms-key="${esc(x.id)}" data-ms-kind="${x.kind}" class="ms-${x.kind}" title="${esc(title(x.id))}"><small>${TYPES[x.kind]}</small><b lang="ja">${esc(title(x.id))}</b></button>`).join('');
      nodes = [...box.children];
    }
    const turn = dir => {
      if (dir) angle += dir * Math.PI / 7;
      else { angle = 0; tilt = .29; }
      request();
    };
    el.querySelectorAll('[data-ms-turn]').forEach(b => b.onclick = () => turn(+b.dataset.msTurn));
    more.onclick = () => { page = (page + 1) % Math.ceil(edges.length / limit); redrawNodes(); turn(0); };
    stage.onkeydown = e => {
      const n = ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home'].indexOf(e.key);
      if (n < 0) return;
      e.preventDefault();
      if (n === 2 || n === 3) { tilt = clamp(tilt + (n === 2 ? -.12 : .12), -.68, .68); request(); }
      else turn(n === 4 ? 0 : n ? 1 : -1);
    };
    stage.onpointerdown = e => {
      if (e.button || e.target.closest('button') || !e.isPrimary) return;
      drag = { x: e.clientX, y: e.clientY, a: angle, b: tilt, ptr: e.pointerId };
      stage.setPointerCapture(e.pointerId);
    };
    stage.onpointermove = e => {
      if (!drag || e.pointerId !== drag.ptr) return;
      angle = drag.a + (e.clientX - drag.x) * .012;
      tilt = clamp(drag.b + (e.clientY - drag.y) * .009, -.68, .68);
      request();
    };
    stage.onlostpointercapture = () => { drag = null; };
    const ro = window.ResizeObserver && new ResizeObserver(request);
    if (ro) ro.observe(stage);
    else window.addEventListener('resize', request);
    document.addEventListener('routechange', function cleanup() {
      if (stage.isConnected) return;
      document.removeEventListener('routechange', cleanup);
      if (ro) ro.disconnect(); else window.removeEventListener('resize', request);
      cancelAnimationFrame(frame);
    });
    draw();
  }
  window.MindSpace = { render };
})();
