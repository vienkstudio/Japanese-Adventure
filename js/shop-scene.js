/* 店內場景 shop-scene.js：店員站在櫃台後面、在店裡用對話泡泡跟你說話（冒險地圖店內、實戰模擬、店員對話、情境任務共用）
   插畫為內嵌 SVG（內部固定色，外框與文字用變數）；樣式在 css/shop-scene.css。
   window.ShopScene = {
     bgOf(shop), bgFor(場景 id 或旅遊包 key), artSVG(bg), clerkSVG(bg, seed, npc, 只要臉),
     html({bg, seed, npc, talk, front, clerkId}) → 場景字串（talk：泡泡；front：櫃台上的東西）,
     wrap(host, {bg, seed, npc})：把現有的對話容器放進場景裡（host 變成泡泡區）
   } */
(function () {
  'use strict';
  const esc = App.esc;
  const SHOP_BG = {
    'ueno-konbini': 'konbini', 'osaka-hyakkin': 'konbini',
    'ueno-station': 'station', 'narita-skyliner': 'station', 'kyoto-bus': 'station',
    'narita-airport': 'airport', 'narita-sim': 'airport',
    'ueno-hotel': 'hotel', 'kyoto-ryokan': 'ryokan', 'niseko-onsen': 'ryokan',
    'asakusa-sensoji': 'shrine', 'kyoto-kiyomizu': 'shrine',
    'yokohama-izakaya': 'izakaya', 'shinjuku-yakiniku': 'izakaya', 'osaka-kushikatsu': 'izakaya', 'sapporo-genghis': 'izakaya', 'yokohama-ramen': 'izakaya', 'osaka-okonomiyaki': 'izakaya',
    'ginza-drugstore': 'shop', 'harajuku-clothes': 'shop', 'ginza-bungu': 'shop', 'shinjuku-denki': 'shop', 'sapporo-omiyage': 'shop', 'asakusa-kimono': 'shop',
    'asakusa-nakamise': 'market', 'kyoto-nishiki': 'market', 'osaka-kuromon': 'market', 'naha-makishi': 'market', 'ginza-depachika': 'market', 'yokohama-chukagai': 'market', 'osaka-takoyaki': 'market', 'motobu-michinoeki': 'market',
    'shinjuku-clinic': 'office', 'shinjuku-karaoke': 'office', 'asakusa-kanko': 'office', 'niseko-rental': 'office', 'naha-rentacar': 'office', 'motobu-marine': 'office',
    'yokohama-cosmo': 'street', 'motobu-aquarium': 'street', 'osaka-castle': 'street'
  };
  const SCENE_BG = { konbini: 'konbini', ramen: 'izakaya', cafe: 'restaurant', drugstore: 'shop', izakaya: 'izakaya', clothes: 'shop', directions: 'office', station: 'station', hotel: 'hotel', shrine: 'shrine', airport: 'airport', emergency: 'office', yakiniku: 'izakaya' };
  const bgOf = s => SHOP_BG[s.id] || SCENE_BG[s.scene] || (s.kind === 'eat' ? 'restaurant' : s.kind === 'service' ? 'office' : 'shop');
  const PROD = ['#e95a4f', '#f2b33d', '#4caf50', '#3d8bd9', '#f07fb0', '#8e6bd9', '#ffd84a', '#ff8a3d'];
  // 大面積的牆、地板用 token（--wd-art-*，見 world.css），跟著深淺色切換；小物件維持插畫固定色
  const T = { wall: 'var(--wd-art-wall)', warm: 'var(--wd-art-warm)', floor: 'var(--wd-art-floor)', line: 'var(--wd-art-line)', paper: 'var(--wd-art-paper)', sky: 'var(--sc-sky)', sky2: 'var(--sc-water2)' };
  const fillA = f => /^var\(/.test(f) ? `style="fill:${f}"` : `fill="${f}"`;
  const strokeA = f => /^var\(/.test(f) ? `style="stroke:${f}"` : `stroke="${f}"`;
  const rect = (x, y, w, h, f, more) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" ${fillA(f)}${more ? ' ' + more : ''}/>`;
  function floorP(y0, base, line, rows) {   // 透視地板
    base = T.floor; line = T.line;
    let s = rect(0, y0, 600, 240 - y0, base);
    for (let i = 0; i < 15; i++) { const xb = -400 + i * 100, xt = 300 + (xb - 300) * 0.42; s += `<path d="M${xt} ${y0}L${xb} 240" ${strokeA(line)} stroke-width="1.2"/>`; }
    (rows || [0.14, 0.34, 0.6, 0.9]).forEach(f => { s += `<path d="M0 ${y0 + (240 - y0) * f}H600" ${strokeA(line)} stroke-width="1"/>`; });
    return s;
  }
  function goods(x0, y, w, n, seed, h) {   // 一排商品
    let s = '';
    for (let i = 0; i < n; i++) { const c = PROD[(i * 3 + seed) % PROD.length], hh = (h || 20) - ((i + seed) % 3) * 3; s += rect(x0 + i * w, y - hh, w - 4, hh, c, 'rx="2"'); }
    return s;
  }
  const sky = id => `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--wd-art-sky1)"/><stop offset="1" style="stop-color:var(--wd-art-sky2)"/></linearGradient></defs>`;
  const lantern = (x, y) => `<g>${rect(x - 3, y - 36, 6, 8, '#2b2b2b')}<ellipse cx="${x}" cy="${y}" rx="22" ry="28" fill="#d9473c"/><path d="M${x - 21} ${y - 8}H${x + 21}M${x - 21} ${y + 8}H${x + 21}" stroke="#a83228" stroke-width="2"/>${rect(x - 12, y - 30, 24, 5, '#2b2b2b')}${rect(x - 12, y + 25, 24, 5, '#2b2b2b')}${rect(x - 4, y - 10, 8, 20, '#2b2b2b', 'opacity=".55"')}</g>`;
  const ART = {
    konbini() {
      let s = rect(0, 0, 600, 170, T.wall) + rect(0, 0, 600, 14, '#2a6fd0') + rect(0, 14, 600, 6, '#33a852');
      for (let x = 70; x < 560; x += 110) s += rect(x, 28, 70, 5, '#fffbe6', 'stroke="#d9dde2"');
      s += rect(40, 52, 320, 118, T.line, 'rx="4"');
      [86, 122, 158].forEach((y, r) => { s += rect(44, y, 312, 4, '#b8c0c8') + goods(50, y, 20, 15, r * 2, 26); });
      s += rect(380, 40, 190, 130, '#c9d3dc', 'rx="4"');
      for (let i = 0; i < 3; i++) { const x = 386 + i * 61; s += rect(x, 46, 56, 118, '#d9eef9', 'stroke="#9fb0bd"'); [80, 115, 150].forEach((y, r) => { s += goods(x + 4, y, 10, 5, i + r, 24); }); s += rect(x + 48, 90, 3, 30, '#7f8c97'); }
      return s + floorP(170, '#e9ecef', '#d3d8dd');
    },
    restaurant() {
      let s = rect(0, 0, 600, 170, T.warm) + rect(0, 118, 600, 52, '#a8723f');
      for (let x = 0; x < 600; x += 24) s += `<path d="M${x} 118V170" stroke="#8d5c30" stroke-width="2"/>`;
      [120, 250, 380].forEach(x => { s += rect(x, 40, 100, 58, '#3d2e22', 'rx="4"'); for (let i = 0; i < 4; i++) s += rect(x + 10, 52 + i * 11, 60 + (i * 7) % 20, 4, '#f4ead2', 'rx="2"'); });
      [80, 300, 520].forEach(x => { s += `<path d="M${x} 0V24" stroke="#555" stroke-width="2"/><path d="M${x - 20} 38 Q${x} 14 ${x + 20} 38Z" fill="#e4b34a"/>`; });
      return s + floorP(170, '#c89462', '#a8764a', [0.2, 0.5, 0.85]);
    },
    izakaya() {
      let s = rect(0, 0, 600, 240, '#6b4428');
      for (let x = 0; x < 600; x += 40) s += `<path d="M${x} 46V170" stroke="#5a3820" stroke-width="3"/>`;
      s += rect(0, 0, 600, 46, '#23395d');
      for (let x = 100; x < 600; x += 100) s += rect(x - 2, 6, 4, 40, '#6b4428');
      s += `<circle cx="300" cy="22" r="12" fill="none" stroke="#f4ead2" stroke-width="3"/>`;
      for (let i = 0; i < 8; i++) { const x = 190 + i * 28; s += rect(x, 62, 18, 78, '#f4ead2', 'rx="2"'); for (let j = 0; j < 4; j++) s += rect(x + 6, 70 + j * 16, 6, 9, '#2b2b2b'); }
      s += lantern(100, 100) + lantern(500, 100);
      return s + rect(0, 168, 600, 72, '#8b5a2b') + rect(0, 164, 600, 10, '#b07a42');
    },
    station() {
      let s = rect(0, 0, 600, 175, T.wall);
      for (let x = 0; x < 600; x += 30) s += `<path d="M${x} 0V175" stroke="#d6dce1"/>`;
      for (let y = 30; y < 175; y += 30) s += `<path d="M0 ${y}H600" stroke="#d6dce1"/>`;
      s += rect(170, 22, 260, 62, '#1d1f24', 'rx="4"');
      for (let i = 0; i < 4; i++) s += rect(182, 32 + i * 12, 70, 6, '#ffb02e') + rect(262, 32 + i * 12, 60, 6, '#6fdc6f') + rect(332, 32 + i * 12, 86, 6, '#ffb02e', 'opacity=".75"');
      s += rect(40, 40, 110, 26, '#1c5fb8', 'rx="3"') + rect(52, 50, 70, 6, '#fff') + rect(450, 40, 110, 26, '#f6c400', 'rx="3"') + rect(462, 50, 70, 6, '#111');
      s += floorP(175, '#d9d6cf', '#c4c0b7');
      for (let i = 0; i < 5; i++) { const x = 140 + i * 66; s += rect(x, 132, 26, 60, '#b9c2c9', 'rx="4"') + rect(x, 128, 26, 8, '#4fa3e0', 'rx="3"') + rect(x + 26, 150, 34, 4, '#e8b04a'); }
      return s + rect(0, 206, 600, 8, '#f2c200');
    },
    airport() {
      let s = sky('wd-sky') + rect(0, 0, 600, 165, T.wall) + rect(0, 16, 600, 112, 'url(#wd-sky)');
      s += `<path d="M330 84 L470 70 L486 60 L494 62 L486 74 L520 72 L524 78 L486 82 L470 98 L460 98 L466 84 L360 92Z" fill="#fff" opacity=".95"/>`;
      for (let x = 0; x <= 600; x += 75) s += rect(x - 3, 16, 6, 112, '#9fb0bd');
      s += rect(0, 10, 600, 8, '#9fb0bd') + rect(0, 126, 600, 6, '#9fb0bd');
      s += floorP(165, '#dfe4e8', '#cfd6dc', [0.25, 0.6]);
      return s + rect(180, 140, 240, 46, '#6e8ca6', 'rx="4"') + rect(176, 134, 248, 10, '#a9c0d3', 'rx="3"') + rect(270, 150, 60, 12, '#fff', 'rx="2" opacity=".85"');
    },
    hotel() {
      let s = rect(0, 0, 600, 168, T.warm);
      for (let x = 30; x < 600; x += 60) s += `<path d="M${x} 0V168" stroke="#e0d1b8" stroke-width="2"/>`;
      s += `<path d="M300 0V20" stroke="#b08d3a" stroke-width="2"/><ellipse cx="300" cy="30" rx="34" ry="10" fill="#f6d36b"/>`;
      [270, 290, 310, 330].forEach(x => { s += `<circle cx="${x}" cy="42" r="4" fill="#ffe9a8"/>`; });
      s += floorP(168, '#f3eee6', '#e2d9cb');
      s += rect(140, 120, 320, 70, '#7b4a2a', 'rx="4"') + rect(134, 112, 332, 12, '#a76c3e', 'rx="4"') + rect(270, 140, 60, 18, '#d4af37', 'rx="3"');
      return s + rect(40, 150, 36, 40, '#8a5a3b', 'rx="4"') + `<circle cx="48" cy="130" r="18" fill="#4a9a52"/><circle cx="70" cy="120" r="20" fill="#5bb063"/><circle cx="58" cy="104" r="16" fill="#4a9a52"/>`;
    },
    ryokan() {
      let s = rect(0, 0, 600, 175, '#a77b4f');
      for (let x = 10; x < 600; x += 120) { s += rect(x, 18, 110, 150, T.paper); for (let i = 1; i < 3; i++) s += `<path d="M${x + i * 36.7} 18V168" stroke="#a77b4f" stroke-width="2"/>`; for (let y = 48; y < 168; y += 30) s += `<path d="M${x} ${y}H${x + 110}" stroke="#a77b4f" stroke-width="2"/>`; }
      s += rect(0, 0, 600, 16, '#7a5230') + rect(430, 30, 46, 110, '#f4ead2') + `<path d="M446 50V110M458 60V100" stroke="#333" stroke-width="3"/>` + rect(428, 26, 50, 6, '#5a3c22') + rect(428, 138, 50, 6, '#5a3c22');
      s += rect(0, 175, 600, 65, 'var(--wd-art-tatami)');
      [0, 150, 300, 450].forEach(x => { s += rect(x, 175, 150, 65, 'none', 'stroke="#6b7d3b" stroke-width="3"'); });
      return s;
    },
    shrine() {
      let s = sky('wd-sky2') + rect(0, 0, 600, 240, 'url(#wd-sky2)');
      s += `<path d="M0 150 Q80 110 160 140 Q240 100 320 135 Q420 96 520 132 Q570 120 600 128V240H0Z" fill="#6aa86b"/>`;
      s += `<path d="M260 240 L285 172 H315 L340 240Z" fill="#cfc8bb"/>` + rect(0, 172, 600, 68, T.floor, 'opacity=".55"');
      s += rect(214, 46, 14, 140, '#d23a2c') + rect(372, 46, 14, 140, '#d23a2c') + rect(200, 66, 200, 10, '#d23a2c');
      s += `<path d="M184 40 Q300 26 416 40 L412 50 Q300 38 188 50Z" fill="#2b2b2b"/>` + rect(292, 50, 16, 18, '#2b2b2b');
      [110, 490].forEach(x => { s += rect(x - 6, 150, 12, 36, '#a9a59c') + rect(x - 16, 136, 32, 16, '#bdb9b0', 'rx="3"') + rect(x - 20, 128, 40, 8, '#97938a', 'rx="2"') + rect(x - 14, 186, 28, 6, '#97938a'); });
      return s;
    },
    shop() {
      let s = rect(0, 0, 600, 170, T.wall) + rect(0, 0, 600, 12, '#f28fb0');
      [100, 300, 500].forEach(x => { s += `<circle cx="${x}" cy="22" r="6" fill="#fff3c4" stroke="#e8d9a0"/>`; });
      [[30, 2], [420, 5]].forEach(([x, sd]) => { s += rect(x, 40, 150, 130, T.paper, 'stroke="#e5d9e0" stroke-width="2" rx="4"'); [78, 114, 150].forEach((y, r) => { s += rect(x + 4, y, 142, 3, '#e5d9e0') + goods(x + 10, y, 18, 7, sd + r, 22); }); });
      s += rect(240, 60, 120, 70, '#e7f3f6', 'stroke="#c9dde2" stroke-width="3" rx="6"');
      s += floorP(170, '#ead8c2', '#dcc6ab', [0.3, 0.75]);
      return s + rect(220, 150, 160, 40, '#e9dfe6', 'rx="6"') + goods(232, 150, 22, 6, 4, 14);
    },
    market() {
      let s = rect(0, 0, 600, 240, T.warm) + rect(0, 0, 600, 28, '#9fb7c6');
      for (let x = 0; x < 600; x += 50) s += `<path d="M${x} 28 Q${x + 25} 4 ${x + 50} 28" stroke="#7f98a8" fill="none" stroke-width="2"/>`;
      [[10, '#d9473c'], [205, '#2a6fd0'], [400, '#33a852']].forEach(([x, c], k) => {
        for (let i = 0; i < 6; i++) s += rect(x + i * 31.6, 52, 31.6, 26, i % 2 ? '#fff' : c);
        s += `<path d="M${x} 78 ${Array.from({ length: 6 }, (_, i) => `Q${x + i * 31.6 + 15.8} 90 ${x + (i + 1) * 31.6} 78`).join(' ')}Z" fill="${c}"/>`;
        s += rect(x + 50, 36, 90, 16, '#f6e7b0', 'rx="2"') + rect(x + 6, 128, 178, 52, '#b98a56', 'rx="3"');
        for (let i = 0; i < 8; i++) s += `<circle cx="${x + 20 + i * 21}" cy="122" r="9" fill="${PROD[(i + k * 3) % PROD.length]}"/>`;
      });
      return s + floorP(180, '#cfc6b8', '#bfb5a5', [0.4]);
    },
    office() {
      let s = rect(0, 0, 600, 168, T.wall);
      [[40, 30], [110, 40], [470, 32]].forEach(([x, y]) => { s += rect(x, y, 56, 72, '#fff', 'stroke="#c9d3dc" stroke-width="2"') + rect(x + 8, y + 10, 40, 22, '#9fc6e6') + rect(x + 8, y + 40, 34, 4, '#c9d3dc') + rect(x + 8, y + 50, 26, 4, '#c9d3dc'); });
      s += rect(250, 22, 100, 40, '#1d1f24', 'rx="4"') + rect(268, 34, 18, 16, '#ff5b4a') + rect(292, 34, 18, 16, '#ff5b4a') + rect(316, 34, 18, 16, '#ff5b4a');
      s += floorP(168, '#dcd8d0', '#cbc6bc');
      return s + rect(110, 82, 380, 58, '#dff0fb', 'opacity=".6"') + rect(100, 136, 400, 56, '#9fb3c4', 'rx="4"') + rect(94, 130, 412, 10, '#c8d6e1', 'rx="3"');
    },
    street() {
      let s = sky('wd-sky3') + rect(0, 0, 600, 240, 'url(#wd-sky3)');
      s += rect(0, 60, 90, 120, '#c9d3dc') + rect(80, 40, 80, 140, '#b7c3cc') + rect(440, 50, 90, 130, '#b7c3cc') + rect(520, 76, 80, 104, '#c9d3dc');
      for (let y = 70; y < 170; y += 22) s += rect(16, y, 14, 10, '#eaf6ff') + rect(46, y, 14, 10, '#eaf6ff') + rect(456, y, 14, 10, '#eaf6ff') + rect(490, y, 14, 10, '#eaf6ff');
      s += rect(0, 180, 600, 60, T.floor);
      s += rect(200, 70, 200, 116, '#f4efe6', 'rx="4"') + `<path d="M190 74 L300 36 L410 74Z" fill="#e4572e"/>` + rect(226, 100, 64, 44, '#bfe3f7', 'stroke="#8aa3b5" stroke-width="3"') + rect(310, 100, 64, 44, '#bfe3f7', 'stroke="#8aa3b5" stroke-width="3"');
      return s + `<path d="M170 60V186M430 60V186" stroke="#777" stroke-width="3"/><path d="M170 62L196 70L170 78Z" fill="#f6c400"/><path d="M430 62L456 70L430 78Z" fill="#33a852"/>`;
    }
  };
  const artSVG = bg => `<svg class="ss-bg" viewBox="0 0 600 240" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${(ART[bg] || ART.shop)()}</svg>`;

  // 店員人像：依店類型換制服與配件；髮色、長短髮依名稱雜湊
  const CLERK = {
    konbini: { u: '#2a6fd0', acc: 'stripe' }, restaurant: { u: '#f4f1ea', acc: 'apron', ap: '#3a3a3a', hat: 'band' }, izakaya: { u: '#23395d', hat: 'hachi' },
    station: { u: '#1f2d4d', hat: 'cap2', acc: 'tie' }, airport: { u: '#2b4a7a', acc: 'scarf' }, hotel: { u: '#2b2b2b', acc: 'vest' }, ryokan: { u: '#9b3b5a', acc: 'kimono' },
    shrine: { u: '#f4f1ea', acc: 'miko' }, shop: { u: '#f28fb0', acc: 'apron', ap: '#fff' }, market: { u: '#3d7a4a', acc: 'apron', ap: '#e8d9b0', hat: 'hachi' },
    office: { u: '#5f7d95', acc: 'tie' }, street: { u: '#e4572e', hat: 'cap' }
  };
  const HAIR = ['#2b2118', '#3b2a1e', '#1c1c1c', '#5a3d2b', '#7a7a7a'], SKIN = ['#f6d3b3', '#efc39d', '#f9dcc4'];
  const hash = s => [...String(s)].reduce((a, c) => (a * 31 + c.codePointAt(0)) >>> 0, 7);
  // 店員穿制服；路人、旅伴、客人穿便服
  const CASUAL = ['#7a9e7e', '#c98b5e', '#6f8fb5', '#b58aa5'];
  const clothes = (bg, npc, h) => { const w = (npc && npc.who) || ''; return /客|路人|旅伴/.test(w) ? { u: CASUAL[h % CASUAL.length], plain: 1 } : /警察/.test(w) ? CLERK.station : CLERK[bg] || CLERK.shop; };
  function clerkSVG(bg, seed, npc, face) {
    const h = hash(seed), c = clothes(bg, npc, h), hair = HAIR[h % HAIR.length], skin = SKIN[(h >>> 3) % SKIN.length];
    const fem = /👩|💁|女|阿姨|仲居|巫女/.test((npc && (npc.emoji + npc.who)) || '') || (!/👨|🧓|👴|大將|師傅/.test((npc && (npc.emoji + npc.who)) || '') && h % 2 === 1);
    const old = /🧓|👴|🧑‍🦳|職人|大將/.test((npc && (npc.emoji + npc.who)) || '');
    const hc = old ? '#9a9a9a' : hair;
    let body = `<path d="M14 160 Q16 110 60 104 Q104 110 106 160Z" fill="${c.acc === 'miko' ? '#f4f1ea' : c.u}"/>`;
    if (c.acc === 'miko') body += `<path d="M24 140 H96 L102 160 H18Z" fill="#d23a2c"/>`;
    if (c.acc === 'kimono') body += `<path d="M44 106 L60 136 L76 106 L70 104 L60 124 L50 104Z" fill="#f4ead2"/><rect x="24" y="132" width="72" height="12" fill="#e4b34a"/>`;
    else body += `<path d="M48 104 L60 120 L72 104Z" fill="#fff"/>`;
    if (c.acc === 'apron') body += `<path d="M38 116 H82 L86 160 H34Z" fill="${c.ap}"/><path d="M44 116 L52 104 M76 116 L68 104" stroke="${c.ap}" stroke-width="4"/>`;
    if (c.acc === 'stripe') body += `<rect x="16" y="128" width="88" height="6" fill="#33a852"/><rect x="16" y="136" width="88" height="3" fill="#fff"/>`;
    if (c.acc === 'tie') body += `<path d="M57 112 L63 112 L65 140 L60 146 L55 140Z" fill="#d23a2c"/>`;
    if (c.acc === 'vest') body += `<path d="M30 112 L52 118 L56 160 H24Z M90 112 L68 118 L64 160 H96Z" fill="#7b2d2d"/>`;
    if (c.acc === 'scarf') body += `<path d="M46 106 Q60 122 74 106 L80 112 Q60 132 40 112Z" fill="#f6c400"/>`;
    if (!c.plain) body += `<rect x="70" y="124" width="22" height="10" rx="2" fill="#fff" stroke="#999"/>`;
    const long = fem && !/hachi|cap2/.test(c.hat || '') ? `<path d="M28 64 Q26 96 36 100 L40 70Z M92 64 Q94 96 84 100 L80 70Z" fill="${hc}"/>` : '';
    const miko = c.acc === 'miko' ? `<path d="M30 64 Q28 104 40 112 L44 72Z M90 64 Q92 104 80 112 L76 72Z" fill="#1c1c1c"/>` : '';
    let hat = '';
    if (c.hat === 'cap') hat = `<path d="M30 54 Q32 30 60 30 Q88 30 90 54Z" fill="${c.u}"/><rect x="16" y="50" width="50" height="7" rx="3" fill="${c.u}"/>`;
    if (c.hat === 'cap2') hat = `<rect x="32" y="28" width="56" height="20" rx="5" fill="${c.u}"/><rect x="28" y="44" width="64" height="7" rx="3" fill="#111"/><circle cx="60" cy="37" r="4" fill="#e8c14a"/>`;
    if (c.hat === 'hachi') hat = `<rect x="29" y="48" width="62" height="9" rx="3" fill="#fff"/><path d="M88 50 L100 44 L98 56Z" fill="#fff"/>`;
    if (c.hat === 'band') hat = `<rect x="31" y="46" width="58" height="8" rx="3" fill="${c.ap || '#fff'}"/>`;
    const head = `<rect x="52" y="88" width="16" height="18" fill="${skin}"/>${long}${miko}<circle cx="60" cy="66" r="29" fill="${skin}"/>
      <path d="M31 64 Q30 34 60 34 Q90 34 89 64 Q84 47 60 46 Q40 47 31 64Z" fill="${hc}"/>${hat}
      <g class="ck-e0"><circle cx="49" cy="68" r="3.4" fill="#2b2b2b"/><circle cx="71" cy="68" r="3.4" fill="#2b2b2b"/></g>
      <path class="ck-e1" d="M44 69 Q49 63 54 69M66 69 Q71 63 76 69" stroke="#2b2b2b" stroke-width="2.6" fill="none" stroke-linecap="round"/>
      <path class="ck-br" d="M43 58 Q48.5 55 54 57.5M66 57.5 Q71.5 55 77 58" stroke="#2b2b2b" stroke-width="2" fill="none" stroke-linecap="round"/>
      <circle cx="42" cy="78" r="5" fill="#f4a3a3" opacity=".5"/><circle cx="78" cy="78" r="5" fill="#f4a3a3" opacity=".5"/>
      <path class="ck-m0" d="M53 80 Q60 86 67 80" stroke="#7a3b2e" stroke-width="2.4" fill="none" stroke-linecap="round"/>
      <path class="ck-m1" d="M51 78 Q60 92 69 78Z" fill="#7a3b2e"/>
      <path class="ck-m2" d="M54 84 Q60 80 66 84" stroke="#7a3b2e" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
    return face ? `<svg class="wd-pt" viewBox="24 28 72 72" aria-hidden="true">${head}</svg>` : `<svg class="wd-pt" viewBox="0 0 120 160" aria-hidden="true">${body}${head}</svg>`;
  }

  /* ---------------- 場景 ---------------- */
  const PACK_BG = { eat: 'restaurant', drug: 'shop', shop: 'shop', sight: 'shrine', market: 'market', rental: 'office', emer: 'office' };
  const bgFor = id => ART[id] ? id : SCENE_BG[id] || PACK_BG[id] || 'shop';
  function html(o) {
    const npc = o.npc || {}, who = npc.who || '店員', tag = o.clerkId ? 'button' : 'div';
    return `<div class="ss ss-${o.bg}">${artSVG(o.bg)}<div class="ss-in">
      <${tag} class="ss-clerk"${o.clerkId ? ` type="button" id="${o.clerkId}" aria-label="跟${esc(who)}說話"` : ' aria-hidden="true"'}>${clerkSVG(o.bg, o.seed || who, npc)}<span class="ss-tag">${esc(who)}</span><span class="ss-pop" hidden></span></${tag}>
      <div class="ss-talk" aria-live="polite">${o.talk || ''}</div></div>
      <div class="ss-front">${o.front || ''}</div></div>`;
  }
  function wrap(host, o) {
    if (!host || host.closest('.ss')) return;
    const t = document.createElement('div'); t.innerHTML = html(o);
    const ss = t.firstElementChild, slot = ss.querySelector('.ss-talk');
    host.replaceWith(ss); slot.replaceWith(host); host.classList.add('ss-talk'); host.setAttribute('aria-live', 'polite');
  }
  window.ShopScene = { bgOf, bgFor, artSVG, clerkSVG, html, wrap };
})();
