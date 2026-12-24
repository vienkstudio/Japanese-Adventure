// 練習頁每一項都要打開它自己：node tools/test-practice-entry.mjs
// 以前只查程式裡有沒有「跟著念」三個字，點進去是排句子也測不出來。這裡照按鈕送出的路由真的執行一次，核對打開的是不是那個功能
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
class El {
  constructor() { this._h = ''; this.kids = {}; this.style = {}; this.dataset = {}; this.isConnected = true; this.classList = { add() { }, remove() { }, toggle() { } }; }
  set innerHTML(h) { this._h = String(h); this.kids = {}; } get innerHTML() { return this._h; }
  get firstElementChild() { return this.kids.__f || (this.kids.__f = new El()); }
  querySelector(s) { return this.kids[s] || (this.kids[s] = new El()); }
  querySelectorAll() { return []; } setAttribute() { } appendChild() { } insertAdjacentHTML() { } addEventListener() { } scrollIntoView() { } focus() { } remove() { }
}
const text = e => e._h + Object.values(e.kids).map(text).join('');

// 載入聽力與題組，路由照實執行
function boot(speech) {
  const R = {}, gone = [];
  const App = { state: { learn: {} }, esc: String, ruby: x => String(x), shuffle: a => a, register: (n, d) => { R[n] = d; }, save() { }, toast() { }, speak() { }, stopSpeak() { }, voiceOK: () => true, ico: () => '', trackBtn: () => '', replaceEntry() { }, reward: () => ({}), showResult() { }, loadScript: () => Promise.resolve(),
    profile: () => ({ lv: 'n5', goals: ['travel'] }), wordItem: (w, s, t) => Object.assign({ id: t + ':' + w.jp, type: t }, w), go: (r, p) => gone.push([r, p]) };
  const c = { console, App, setTimeout() { }, clearTimeout() { }, matchMedia: () => ({ matches: false }), document: { createElement: () => new El(), head: { appendChild() { } }, getElementById: () => null, querySelector: () => null, addEventListener() { } }, Learn: { idOf: x => x.id, get: () => null, level: () => 'new', record() { }, right() { } } };
  if (speech) c.SpeechRecognition = class { };
  c.window = c; vm.createContext(c);
  c.SCENES = [{ id: 's', name: '便利商店', phrases: Array.from({ length: 12 }, (_, i) => ({ jp: '袋を' + i + '枚ください', kana: 'ふくろを' + i + 'まいください', zh: '請給我袋子' })), vocab: 'おにぎり お茶 傘 パン 電池 薬 靴 駅'.split(' ').map(jp => ({ jp, kana: jp, zh: jp, emoji: '🍙' })) }];
  vm.runInContext(rd('data/drills.js'), c); vm.runInContext(rd('js/drill.js'), c);
  return { open(r, p) { const el = new El(); gone.length = 0; R[r].render(el, p); return { html: text(el), go: gone[0] }; }, R, MODES: c.DrillAPI.MODES };
}

// 練習頁的清單：從 js/path.js 取出來執行，不另抄一份
const src = rd('js/path.js'), at = src.indexOf("const kana = ['aiu'"), end = src.indexOf('if (zero) L.unshift', at);
ok(at > 0 && end > at, '找不到練習頁的清單');
const L = vm.runInNewContext(`(() => { ${src.slice(at, end)}; return [kana, ...L]; })()`).map(x => [...x]);
const routes = new Set([...rd('index.html').matchAll(/r\('([a-z0-9-]+)'/g)].map(m => m[1])), B = boot(true), N = boot(false);
const nav = {}; { const c = { console, App: { state: { profile: {} }, esc: String, save() { }, go() { }, profile: () => ({ lv: 'n5', goals: ['travel'] }), loadScript: () => Promise.resolve(), register() { } }, document: { addEventListener() { }, getElementById: () => null, querySelector: () => null }, matchMedia: () => ({ matches: false, addEventListener() { } }) }; c.window = c; vm.createContext(c); vm.runInContext(rd('js/classic.js'), c); vm.runInContext(rd('js/nav.js'), c); nav.title = c.NAV.title; }
// 每一項：打開之後要看得到什麼
const WANT = {
  '五十音小考': x => x[3] === 'kana-quiz',
  '字卡': x => x[3] === 'cards',
  '聽力': x => /店員問句聽解/.test(B.open(x[3], x[4]).html),
  '排句子': x => (B.open(x[3], x[4]).go || [])[1]?.title === '排句子',
  '看圖選字': x => (B.open(x[3], x[4]).go || [])[1]?.title === '看圖選字',
  '跟著念': x => /按下後照著說/.test(B.open(x[3], x[4]).html) && nav.title(x[3], x[4]) === '跟著念',
  '看標示': x => { const h = B.open(x[3], x[4]).html; return /看標示/.test(h) && /看板閱讀/.test(h) && !/店員問句/.test(h); },
  '情境任務': x => x[3] === 'path' && x[4].tab === 'drill' && x[4].k === 'place' && nav.title(x[3], x[4]) === '情境任務',
  '遊戲': x => x[3] === 'games'
};
ok(L.length === Object.keys(WANT).length, `練習頁有 ${L.length} 項，這裡只核對 ${Object.keys(WANT).length} 項：新增的項目要補核對`);
L.forEach(x => { ok(routes.has(x[3]), `${x[1]}：沒有「${x[3]}」這一頁`); let r = false; try { r = !!(WANT[x[1]] && WANT[x[1]](x)); } catch (e) { console.log(e.message); } ok(r, `${x[1]}：點進去打開的不是「${x[1]}」（${x[3]} ${JSON.stringify(x[4])}）`); });
{ const x = L.find(y => y[1] === '跟著念'), h = N.open(x[3], x[4]); ok(/這個瀏覽器不能聽你說話/.test(h.html) && !/按下後照著說/.test(h.html), '沒有語音辨識時，跟著念要說清楚，不能點了沒反應'); }
ok(/params\.from === 'drill' \? \{ label: '回練習', route: 'path', params: \{ tab: 'drill' \} \}/.test(rd('js/drill.js')), '跟著念做完要能回練習頁');

// 日檢小標「科目・題型」：同一個詞不寫兩次
{
  const App = { state: { chal: {} }, esc: String, register() { }, onChange() { }, onMigrate() { }, save() { }, profile: () => ({ lv: 'n5', goals: ['exam'] }) };
  const c = { console, App, setTimeout() { }, clearTimeout() { }, matchMedia: () => ({ matches: false }), document: { addEventListener() { } } }; c.window = c; vm.createContext(c); vm.runInContext(rd('js/challenge.js'), c);
  const { labOf, SEC, LABEL, TYPES } = c.Challenge, G = { vocab: ['kanji', 'spell', 'ctx', 'mean'], grammar: ['form', 'gmean', 'order'], reading: ['daily', 'para', 'sent'], listen: ['lword', 'ljp', 'lsent', 'lpara'] };
  ok(Object.keys(LABEL).every(k => Object.values(G).flat().includes(k)), '有題型沒核對到小標');
  for (const [s, ks] of Object.entries(G)) for (const k of ks) for (const [who, sec] of [['分科', TYPES.find(t => t.id === s).name], ['模擬考', SEC[s]], ['綜合', LABEL[k]]]) {
    const t = labOf(sec, LABEL[k]), p = t.split('・'); ok(new Set(p).size === p.length && !p.some((a, i) => p.some((b, j) => i !== j && b.includes(a))) && t.includes(LABEL[k]), `${who} 小標重複：${t}`);
  }
  ok(/class="ch-lab">\$\{esc\(labOf\(secName, q\.label\)\)\}/.test(rd('js/challenge.js')), '作答畫面的小標要用 labOf');
}

// 底部分頁：字至少 12px，沒選中的顏色對比至少 4.5
{
  const css = rd('css/theme.css'), m = css.match(/#nav a\{color:var\((--[a-z]+)\);font-size:([\d.]+)rem/), hex = (v, s) => (s.match(new RegExp(v + ':(#[0-9a-f]{6})')) || [])[1];
  const lum = h => { const v = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(x => x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; }, con = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const dark = css.match(/:root\[data-theme=dark\]\{--faint[^}]*\}/)[0];
  ok(m && +m[2] >= .75, '底部分頁的字要 12px 以上'); ok(m && con(hex(m[1], css), '#ffffff') >= 4.5 && con(hex(m[1], dark), '#1c1c1e') >= 4.5, '底部分頁沒選中的顏色對比要 4.5 以上');
}
console.log(fail ? `✗ test-practice-entry：${pass} 通過，${fail} 失敗` : `✓ test-practice-entry：${pass} 通過，0 失敗`); process.exit(fail ? 1 : 0);
