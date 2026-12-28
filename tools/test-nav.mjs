// 導引 js/nav.js 回歸測試（離線）：node tools/test-nav.mjs
// 1) 每項（含子入口）有已註冊的 route 或 run；need:'pack' 的每一項在有場景的旅遊包都找得到 PathExtra 項目
// 2) 分類（docs/詞庫與分類/01-工具分類.md 第 3 節）：側邊樹＝底部 4 鈕；每個工具只在一個地方；名稱、圖示全站唯一；路由標題＝工具名稱
// 3) 6 種身分的推薦（固定、不含今日課）
// 4) 說法第一筆功能正確（學習分頁、工具、子入口）
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let fail = 0, pass = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('✗ ' + msg); } };

// 已註冊路由：index.html 的 r('x', …) ＋ 各 js 的 App.register('x'
const routes = new Set();
for (const m of rd('index.html').matchAll(/r\('([a-z0-9-]+)'/g)) routes.add(m[1]);
for (const f of fs.readdirSync(path.join(ROOT, 'js')).filter(f => f.endsWith('.js'))) for (const m of rd('js/' + f).matchAll(/App\.register\('([a-z0-9-]+)'/g)) routes.add(m[1]);

const state = { profile: {} };
const App = { state, esc: s => String(s), save() { }, profile: () => ({ lv: state.profile.lv || 'zero', goals: (state.profile.goals && state.profile.goals.length ? state.profile.goals : ['travel']).slice() }), go() { }, loadScript: () => Promise.resolve(), toast() { }, register() { } };
const ctx = { console, App, document: { addEventListener() { }, getElementById: () => null, querySelector: () => null }, matchMedia: () => ({ matches: false, addEventListener() { } }) };
ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(rd('js/classic.js'), ctx, { filename: 'classic.js' });
vm.runInContext(rd('js/nav.js'), ctx, { filename: 'nav.js' });
const N = ctx.NAV;

// 1) route / run / need
const OLD = ['trip', 'practice-map', 'scene'];
const subs = N.TOOLS.flatMap(t => (t.sub || []).map((x, i) => N.byId(t.id + '~' + i)));
N.TOOLS.concat(N.PLACES, subs).forEach(t => {
  ok(!!(t.route ? routes.has(t.route) : typeof t.run === 'function' || t.need === 'pack'), `${t.id}：route「${t.route}」未註冊且沒有 run`);
  ok(!OLD.includes(t.route), `${t.id}：不應放舊模組 ${t.route}`);
  ok(N.CATS.some(c => c[0] === t.cat), `${t.id}：類別 ${t.cat} 不存在`);
});
const ids = N.TOOLS.map(t => t.id); ok(new Set(ids).size === ids.length, 'id 重複');
N.TOOLS.filter(t => t.need === 'pack').forEach(t => {
  const have = N.packs().filter(([k]) => ctx.PathExtra.list('travel', 'tr-' + k).some(x => [].concat(t.pre).some(p => x.id.startsWith(p))));
  ok(have.length >= 10, `${t.id}：只有 ${have.length} 個包有項目`);
});

// 2) 分類
ok(N.SECTIONS.map(x => x.id).join() === 'home,course,dict,drill,media,me', '側邊樹應＝底部 5 鈕＋我的（V3.52.0 首頁／課程／辭典／練習／影音）：' + N.SECTIONS.map(x => x.id).join());
ok(N.TOOLS.length <= 16, `工具應 ≤16 個，現在 ${N.TOOLS.length}`);
const homes = {};
N.SECTIONS.forEach(sec => (sec.tools || []).concat(...(sec.goals || []).map(g => g.tools)).forEach(id => { homes[id] = (homes[id] || 0) + 1; }));
// 不放側邊樹的工具：今日課（首頁大按鈕）、對話／情境任務（場景單元的練習）、御朱印帳（冒險地圖）
// 跟唱、文章・新聞：由「學習 › 歌曲／閱讀」分頁本身代表，不在樹裡重複列
const OFF_TREE = ['today', 'goshuin', 'read', 'dict', 'videos', 'songs'];   // V3.47.0 影片由「學習 › 影片」分頁本身代表   // V3.47.0 辭典由「學習 › 辭典」分頁本身代表   // V3.45.0 歌曲移到「遊戲」底下，側邊樹要出現 1 次；   // 紅隊 v2：聽力特訓在旅遊底下有固定入口
N.TOOLS.forEach(t => ok(homes[t.id] === (OFF_TREE.includes(t.id) ? undefined : 1), `${t.id}：側邊樹裡出現 ${homes[t.id] || 0} 次（應${OFF_TREE.includes(t.id) ? '不出現' : '剛好 1 次'}）`));
const names = N.TOOLS.concat(N.PLACES).map(t => t.name), icons = N.TOOLS.concat(N.PLACES).map(t => t.icon);
ok(new Set(names).size === names.length, '名稱重複：' + names.filter((x, i) => names.indexOf(x) !== i).join());
ok(new Set(icons).size === icons.length, '圖示重複：' + icons.filter((x, i) => icons.indexOf(x) !== i).join());
// 路由標題＝工具名稱（index.html 的 r(路由, 標題, 圖示) 與 App.register 的 title）
const titles = {};
for (const m of rd('index.html').matchAll(/r\('([a-z0-9-]+)', '([^']+)', '([^']+)'/g)) titles[m[1]] = [m[2], m[3]];
for (const f of fs.readdirSync(path.join(ROOT, 'js')).filter(f => f.endsWith('.js'))) for (const m of rd('js/' + f).matchAll(/App\.register\('([a-z0-9-]+)', \{\s*title: '([^']+)', icon: '([^']+)'/g)) { if (titles[m[1]] && titles[m[1]].join() !== [m[2], m[3]].join()) ok(false, `${m[1]}：index.html「${titles[m[1]].join(' ')}」與 ${f}「${m[2]} ${m[3]}」不一致`); titles[m[1]] = titles[m[1]] || [m[2], m[3]]; }
N.TOOLS.filter(t => t.route && !/^(lookup|path|me|home)$/.test(t.route)).forEach(t => { const r = titles[t.route]; if (r) ok(r[0] === t.name && r[1] === t.icon, `${t.id}：路由 ${t.route} 標題「${r.join(' ')}」≠ 工具「${t.name} ${t.icon}」`); });
// 舊 id（釘選、上次用的）仍找得到
['kana-drill', 'kana-table', 'emer', 'gram', 'keigo', 'kb', 'mind3d', 'news', 'url', 'menu', 'event', 'speak', 'review', 'biz', 'biz-read'].forEach(id => ok(!!N.byId(id), `舊 id ${id} 找不到`));
// 位置：每個工具的路由都定位到它所在的分類
N.SECTIONS.forEach(sec => [[sec, null, sec.tools || []]].concat((sec.goals || []).map(g => [sec, g, g.tools])).forEach(([s0, g, list]) => list.forEach(id => {
  const t = N.byId(id); if (!t.route || /^(lookup|me|home)$/.test(t.route)) return;
  const L = N.locate(t.route, t.params || {}); ok(L && L.sec === s0 && (!g || L.goal === g), `${id}：路由 ${t.route} 定位到 ${L && L.sec && L.sec.id}/${L && L.goal && L.goal.id}，應在 ${s0.id}/${g ? g.id : ''}`);
})));

ok(N.byId('mind3d')?.route === 'mind3d', '舊 mind3d 識別碼必須開啟立體圖');
ok(N.byId('tree')?.route === 'tree', '舊 tree 識別碼仍開啟相依樹');
// 4) 搜尋：第一筆
const Q = [
  ['五十音', 'kana'], ['假名表', 'kana'], ['あいうえお', 'kana'], ['aiueo', 'kana'], ['hiragana', 'kana'], ['katakana', 'kana'],
  ['kana', 'kana'], ['50音', 'kana'], ['五十音图', 'kana'], ['點菜', 'travel'], ['點餐', 'phrasebook'], ['口說', 'travel'], ['拉麵', 'travel~2'], ['狀況題', 'travel'], ['救命', 'phrasebook~0'], ['警察', 'phrasebook~0'],
  ['醫院', 'phrasebook~0'], ['翻唱', 'songs'], ['cover', 'songs'], ['歌詞', 'songs'], ['卡拉OK', 'songs'], ['YouTube', 'songs'], ['影片', 'video'], ['動畫', 'video'], ['日劇', 'video'], ['アニメ', 'videos'], ['ドラマ', 'videos'], ['動漫', 'videos'], ['字幕', 'videos'], ['JLPT', 'exam'], ['N2', 'exam'],
  ['模擬考', 'chal'], ['文法', 'grammar'], ['句型', 'dict~1'], ['语法', 'dict~1'], ['單字', 'dict~0'], ['字典', 'dict~0'], ['敬語', 'dict~2'], ['email', 'work'], ['開會', 'work'], ['字太小', 'settings~0'], ['字太大', 'settings~0'],
  ['深色', 'settings~0'], ['夜間', 'settings~0'], ['備份', 'backup'], ['換手機', 'backup'], ['心智圖', 'dict~4'], ['3D 心智圖', 'dict~4'], ['相依', 'dict~3'], ['關聯圖', 'dict~3'], ['網址', 'read~1'], ['新聞', 'read~0'], ['每日新聞','read~0'], ['今日新聞','read~0'], ['新聞助理','read~0'],
  ['複習', 'today~0'], ['忘記了', 'today~0'], ['我想看五十音表', 'kana'], ['御朱印', 'goshuin'], ['特訓', 'boot'], ['講義', 'kana-guide'], ['零基礎', 'kana-guide'], ['訓練表', 'kana-guide~0'], ['書寫', 'kana-guide~0'], ['列印', 'kana-guide~0'],
  ['小考', 'kana-test'], ['戰鬥', 'kana-test'], ['字卡', 'cards'], ['冒險', 'play'], ['商務閱讀', 'read~2']
];
Q.forEach(([q, want]) => { const s = N.search(q), first = (s.top[0] || s.more[0] || {}).id; ok(first === want, `搜「${q}」第一筆 ${first}，預期 ${want}`); });
ok(N.search('Lemon').top.length === 0, '「Lemon」不該有置頂功能（歌名先出）');

// 紅隊 v2 P0-1：首頁功能格依目的排序（零基礎五十音第一、其他人最後）
{
  const ordOf = (lv, goals) => N.goalOrder({ lv, goals });
  ok(ordOf('zero', ['travel'])[0] === 'kana', '零基礎：五十音第一');
  ok(ordOf('n1', ['work'])[0] === 'work' && ordOf('n1', ['work']).slice(-1)[0] === 'kana', 'N1 商務：商務第一、五十音最後：' + ordOf('n1', ['work']).join(','));
  ok(ordOf('n4', ['song', 'fun'])[0] === 'song', '動漫迷：歌曲第一：' + ordOf('n4', ['song', 'fun']).join(','));
  ok(ordOf('n4', ['fun']).slice(0, 2).join() === 'song,fun', '只選歌曲・閱讀：前兩格是歌曲、閱讀：' + ordOf('n4', ['fun']).join(','));
  ['超商', '小七', '全家'].forEach(q => { const r = N.search(q); ok((r.top[0] || {}).route === 'path-unit' && (r.top[0].params || {}).id === 'tr-konbini', '搜「' + q + '」直接到便利商店（對抗補測 10）：' + JSON.stringify((r.top[0] || {}).params)); });
  { const r = N.search('拉麵'); ok((r.top[0] || {}).route === 'path-unit' && (r.top[0].params || {}).id === 'tr-ramen', '搜「拉麵」直接到拉麵包：' + JSON.stringify((r.top[0] || {}).params)); }
  ok(!!N.byId('travel~2') && N.byId('travel~2').params.id === 'tr-ramen', 'byId 找得到分頁的子入口（travel~2）');
  { const r = N.search('居酒屋'); ok((r.top[0] || {}).params && r.top[0].params.id === 'tr-izakaya', '搜「居酒屋」直接到居酒屋包'); }
}
// 7) 緊急求助：每一頁的右上角都有，點一下就到（使用者 12-23 決定；改版時不能再拿掉）
{
  class El {
    constructor(id) { this.id = id || ''; this.kids = []; this.dataset = {}; this.hidden = false; this.attrs = {}; this.set = new Set(); this.classList = { toggle: (c, on) => on ? this.set.add(c) : this.set.delete(c), contains: c => this.set.has(c), add: c => this.set.add(c), remove: c => this.set.delete(c) }; }
    set innerHTML(h) { this._h = h; this.kids = [...String(h).matchAll(/<button[^>]*\bid="([^"]+)"[^>]*>/g)].map(m => { const e = new El(m[1]); e.tag = m[0]; return e; }); }
    get innerHTML() { return this._h || ''; }
    get firstChild() { return this.kids[0] || null; }
    setAttribute(k, v) { this.attrs[k] = v; }
    appendChild(c) { this.kids.push(c); return c; }
    insertBefore(c) { this.kids.unshift(c); return c; }
    after() { }
    find(id) { for (const k of this.kids) { if (k.id === id) return k; const x = k.find(id); if (x) return x; } return null; }
    querySelector(q) { return q[0] === '#' ? this.find(q.slice(1)) : null; }
  }
  const top = new El('in'), body = new El('body'), on = {}, went = [];
  const doc = { body, documentElement: { dataset: {} }, createElement: () => new El(), addEventListener: (n, f) => { on[n] = f; }, getElementById: id => top.find(id), querySelector: q => q === '#top .in' ? top : null };
  const c2 = { console, setTimeout: () => 0, clearTimeout() { }, document: doc, matchMedia: () => ({ matches: false, addEventListener() { } }), App: Object.assign({}, App, { ico: n => `<svg data-i="${n}"></svg>`, go: (r, p) => went.push([r, p]), routeTitle: () => '' }) };
  c2.window = c2; vm.createContext(c2);
  vm.runInContext(rd('js/classic.js'), c2, { filename: 'classic.js' }); vm.runInContext(rd('js/nav.js'), c2, { filename: 'nav.js' });
  const miss = [];
  for (const r of routes) { on.routechange({ detail: { name: r, params: {} } }); const b = top.find('nvSos'); if (!b || b.hidden) miss.push(r); }
  ok(!miss.length, '這些頁的右上沒有緊急求助：' + miss.join('、'));
  const b = top.find('nvSos'), box = top.kids.find(k => k.kids.includes(b));
  ok(b && box.kids[box.kids.length - 1] === b, '緊急求助要在最右邊（每頁同一個位置）');
  ok(b && /aria-label="緊急求助"/.test(b.tag) && /data-i="sos"/.test(box.innerHTML) && !/🆘/.test(box.innerHTML), '緊急求助用線條圖示，報讀唸得出名稱');
  if (b) b.onclick();
  ok(went.length === 1 && went[0][0] === 'phrasebook' && went[0][1].cat === 'emer', '點一下要直接到緊急求助：' + JSON.stringify(went));
  ok(/params\.fresh\) \{[^\n]*App\.replaceEntry\('challenge-play', \{ lv: L, t \}\)/.test(rd('js/challenge.js')), '「再考一次」的考卷做到一半去看緊急求助，返回後要接著做，不能重開一份');
  // 樣式不能把它藏起來（只有列印和第一次使用的畫面收起整條頂列；後者頁內另有緊急求助）
  const css = fs.readdirSync(path.join(ROOT, 'css')).filter(f => f.endsWith('.css')).map(f => rd('css/' + f)).join('\n').replace(/\/\*[\s\S]*?\*\//g, '').replace(/@media print\{(?:[^{}]*\{[^{}]*\})*\s*\}/g, '');
  const hide = [...css.matchAll(/([^{}]+)\{[^{}]*(?:display:none|visibility:hidden)[^{}]*\}/g)].flatMap(m => m[1].split(',')).map(x => x.trim()).filter(x => /(#nvSos|\.nv-sos|\.nv-fix|#top|#top \.in|\.nv-fb|\.icon-btn)$/.test(x));
  ok(hide.every(x => x === 'body.ob-mode:has(.welcome) #top'), '有樣式把緊急求助藏起來：' + hide.join('；'));
  ok(/data-ob-help="emergency"/.test(rd('js/home.js')), '第一次使用的畫面也要有緊急求助');
}

console.log(fail ? `✗ test-nav：${pass} 通過，${fail} 失敗` : `✓ test-nav：${pass} 通過，0 失敗（搜尋 ${Q.length} 條）`);
process.exit(fail ? 1 : 0);
