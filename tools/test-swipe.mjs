// 左右滑字卡：node tools/test-swipe.mjs。滑過去一定換卡、不彈回；按鈕上起滑也可以；全站字卡都用同一套
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
let clock = 0; const q = [];
const c = { console, App: {}, performance: { now: () => clock }, setTimeout: (f, ms) => { q.push([clock + ms, f]); }, matchMedia: () => ({ matches: false }), innerHeight: 800, document: { documentElement: { scrollHeight: 700 } }, requestAnimationFrame: f => f() };
c.window = c; vm.createContext(c); vm.runInContext(rd('js/swipe.js'), c);
const run = ms => { clock += ms; for (let i = 0; i < q.length;) { if (q[i][0] <= clock) q.splice(i, 1)[0][1](); else i++; } };
const mk = o => {
  const L = {}, box = { style: {}, dataset: {}, isConnected: true, cls: new Set(), classList: { add: x => box.cls.add(x), toggle: (x, on) => on ? box.cls.add(x) : box.cls.delete(x) }, setPointerCapture() { }, addEventListener: (n, f) => { (L[n] = L[n] || []).push(f); } };
  const log = [], api = c.App.swipe(box, Object.assign({ left: () => log.push('L'), right: () => log.push('R'), tap: () => log.push('T'), tags: ['要學', '會了'] }, o));
  const ev = (n, x, y, more) => { const e = Object.assign({ pointerId: 1, isPrimary: true, button: 0, clientX: x, clientY: y, target: { closest: () => null }, stopPropagation() { e.stop = 1; }, preventDefault() { } }, more); (L[n] || []).forEach(f => f(e)); return e; };
  const drag = (dx, dy, ms, last = 'pointerup', more) => { ev('pointerdown', 100, 100, more); for (let i = 1; i <= 5; i++) { clock += ms / 5; ev('pointermove', 100 + dx * i / 5, 100 + dy * i / 5, more); } ev(last, 100 + dx, 100 + dy, more); return ev('click', 100 + dx, 100 + dy, more); };
  return { box, log, drag, ev, api };
};
const t = (name, dx, dy, ms, want, last) => { const b = mk(); b.drag(dx, dy, ms, last); run(400); ok(b.log.join('') === want, `${name}：得到「${b.log.join('')}」，應為「${want}」`); return b; };
t('慢慢往右拖', 160, 4, 500, 'R'); t('慢慢往左拖', -160, 4, 500, 'L');
t('快速一甩（40px）', 40, 2, 70, 'R'); t('快速往左一甩', -40, 2, 70, 'L');
t('斜著滑', 120, 60, 200, 'R'); t('系統中途收走手勢，已經滑得夠遠', 120, 5, 200, 'R', 'pointercancel');
{ const b = t('只動一點點', 20, 0, 400, ''); ok(b.box.style.transform === '', '沒滑過去要回到原位'); }
t('上下滑不算', 10, 150, 200, 'T');   // 真的手機上下滑會變成捲頁，不會有 click
t('點一下', 0, 0, 60, 'T');
{ const b = mk(); const e = b.drag(150, 0, 200, 'pointerup', { target: { closest: s => (/button/.test(s) ? {} : null) } }); run(400); ok(b.log.join('') === 'R' && e.stop, '從喇叭按鈕上開始滑也要換卡，而且不念出來'); }
{ const b = mk(); b.ev('pointerdown', 100, 100, { target: { closest: s => (/button/.test(s) ? {} : null) } }); b.ev('pointerup', 100, 100); const e = b.ev('click', 100, 100, { target: { closest: s => (/button/.test(s) ? {} : null) } }); run(400); ok(!b.log.length && !e.stop, '按喇叭就只按喇叭'); }
{ const b = mk(); b.drag(150, 0, 200); b.drag(150, 0, 200); run(400); ok(b.log.join('') === 'R', '飛出去的時候再滑，不能連跳兩張'); }
{ const b = mk(); b.api.go(false); ok(/-115%/.test(b.box.style.transform) && b.box.dataset.tag === '要學', '按鈕也用同一個動畫'); run(400); ok(b.log.join('') === 'L', '按鈕也換卡'); }

/* 全站字卡都能滑 */
const F = rd('js/activities/flashcard.js'), P = rd('js/practice.js'), H = rd('index.html'), css = fs.readdirSync(path.join(ROOT, 'css')).filter(f => f.endsWith('.css')).map(f => rd('css/' + f)).join('\n');
ok(/<script src="js\/swipe\.js">/.test(H) && rd('sw.js').includes('./js/swipe.js'), 'swipe.js 要跟著外殼載入，離線也有');
ok(!/onpointer(down|move|up)/.test(F + P), '字卡不能再各寫各的滑動');
ok((F.match(/App\.swipe\(/g) || []).length >= 2 && /App\.swipe\(/.test(P), '今日練習、背單字、字卡頁都要能滑');
ok(/App\.swipe\(card, \{ tags: \['要學', '會了'\], left: \(\) => rate\(false\), right: \(\) => rate\(true\) \}[,)]/.test(P) && /const rate = [\s\S]{0,300}Learn\.record\(/.test(P), '字卡頁也要右滑會了、左滑要學，而且要記錄');
ok(!/pointerdown'/.test(rd('js/stroke.js')), '從卡片裡的筆順圖開始滑也要能換卡');
ok((F.match(/\}, (peekNext|nextCard)\)/g) || []).length === 3 && /list\.length > 1 \? \(\) => faceHTML\(/.test(P), '拖動時，下一張要墊在後面');
/* 水彩插圖（js/wash.js）：全自製、離線可用；配得到的詞要配對，配不到的畫風景 */
{ const w = { console, App: {} }; w.window = w; vm.createContext(w); vm.runInContext(rd('js/wash.js'), w); const W = w.App.washOf;
  [['水', 'water'], ['水果', 'apple'], ['沒問題；不要緊', 'ok'], ['茶色', 'brown'], ['冷的（天氣）', 'snow'], ['年輕的', ''], ['鬧鐘', 'clock'], ['電車', 'train'], ['車站', 'train'], ['家兄', 'man'], ['廁所', 'toilet']].forEach(([z, k]) => ok(W({ zh: z }) === k || (z === '年輕的' && W({ zh: z }) !== 'calendar'), `「${z}」配圖要是 ${k}，現在是 ${W({ zh: z })}`));
  w.App.washPics.forEach(k => { const h = w.App.wash(k); ok(h.includes(`data-w="${k}"`) && !/NaN|undefined/.test(h), `插圖 ${k} 畫壞了`); });
  ok(!/<image|https?:|url\((?!#)/.test(w.App.wash('rice')), '插圖不能連外部圖檔');
  ok((rd('index.html').match(/js\/wash\.js/g) || []).length >= 2, '練習頁和字卡頁都要載入 wash.js'); }
ok(!/太快了/.test(F), '滑太快也要換卡，不能擋下來');
ok(/\.sw\{[^}]*touch-action:pan-y/.test(css) && /\.sw \*\{[^}]*touch-action:inherit/.test(css), '卡片裡面每一層都要讓給左右滑（卡片有 overflow:hidden，只設外層不保險）');
console.log(fail ? `✗ test-swipe：${pass} 通過，${fail} 失敗` : `✓ test-swipe：${pass} 通過，0 失敗`);
process.exit(fail ? 1 : 0);
