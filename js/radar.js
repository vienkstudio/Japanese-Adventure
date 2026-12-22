/* 弱項圖 window.Radar（日檢挑戰、我的共用；V3.47.0）
   Radar.html([[名稱, 0–100 或 null, 補充說明], …]) → HTML：有資料的軸 ≥3 個畫雷達圖，否則畫橫條；下方一律附數字。
   只畫作答算出來的數字；null＝還沒有資料，不當成 0 分。 */
(function () {
  'use strict';
  const esc = s => App.esc(String(s == null ? '' : s));
  function html(axes) {
    const A = axes.filter(a => a[1] != null), n = A.length;
    if (!n) return '';
    const low = Math.min(...A.map(a => a[1])), W = 280, H = 210, cx = W / 2, cy = H / 2, R = 70;
    const pt = (i, r) => { const t = -Math.PI / 2 + i * 2 * Math.PI / n; return [cx + Math.cos(t) * r, cy + Math.sin(t) * r]; };
    const poly = f => A.map((a, i) => pt(i, f(a)).map(v => v.toFixed(1)).join(',')).join(' ');
    const svg = n < 3 ? '' : `<svg class="rdr" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(A.map(a => a[0] + ' ' + a[1] + '%').join('、'))}">
      ${[0.25, 0.5, 0.75, 1].map(k => `<polygon class="g" points="${poly(() => R * k)}"/>`).join('')}
      ${A.map((a, i) => { const p = pt(i, R); return `<line class="g" x1="${cx}" y1="${cy}" x2="${p[0].toFixed(1)}" y2="${p[1].toFixed(1)}"/>`; }).join('')}
      <polygon class="v" points="${poly(a => R * Math.max(2, a[1]) / 100)}"/>
      ${A.map((a, i) => { const p = pt(i, R + 16), q = pt(i, R * Math.max(2, a[1]) / 100), c = Math.abs(p[0] - cx) < 8 ? 'middle' : p[0] > cx ? 'start' : 'end'; return `<circle class="d" cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="3"/><text x="${p[0].toFixed(1)}" y="${(p[1] + 4).toFixed(1)}" text-anchor="${c}">${esc(a[0])}</text>`; }).join('')}</svg>`;
    return `${svg}<ul class="rdr-l">${axes.map(a => `<li class="${a[1] != null && a[1] === low && n > 1 && low < 100 ? 'low' : ''}"><span>${esc(a[0])}</span><i><b style="width:${a[1] || 0}%"></b></i><em>${a[1] == null ? '還沒有資料' : a[1] + '%'}</em>${a[2] ? `<small>${esc(a[2])}</small>` : ''}</li>`).join('')}</ul>`;
  }
  window.Radar = { html };
})();
