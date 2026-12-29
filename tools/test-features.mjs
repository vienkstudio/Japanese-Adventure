// 功能點驗（V3.47.0 改版）：舊位置的每個功能在新位置都還找得到、做得到。node tools/test-features.mjs
// 依 docs/意見加權總表-20261222.md 第七節；改版搬動功能時先改這張表，再改程式。
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
const J = Object.fromEntries(fs.readdirSync(path.join(ROOT, 'js')).filter(f => f.endsWith('.js')).map(f => [f.slice(0, -3), rd('js/' + f)])), H = rd('index.html');
const A = { flash: rd('js/activities/flashcard.js'), choice: rd('js/activities/choice.js'), wb: rd('js/activities/wordbank.js') };
// 學習紀錄實驗室：真的 learn.js＋可以快轉的時鐘
function learnLab(state) {
  const T = { now: new Date(2026, 11, 1, 9).getTime() }, st = Object.assign({ learnV: 1, learnFix: 99 }, state), D0 = Date; class FD extends D0 { constructor(...a) { a.length ? super(...a) : super(T.now); } static now() { return T.now; } }
  const c = { Date: FD, console, setTimeout() { }, localStorage: { getItem: () => null }, document: { dispatchEvent() { } }, CustomEvent: class { }, App: { state: st, save() { }, onChange() { }, onMigrate(f) { f(st); }, profile: () => ({ lv: 'n5' }), loadScript: () => Promise.resolve() } };
  c.window = c; vm.createContext(c); vm.runInContext(J.learn, c); return { L: c.Learn, T, st, c, D: 864e5 };
}
const routes = new Set([...H.matchAll(/r\('([a-z0-9-]+)'/g)].map(m => m[1]));
for (const s of Object.values(J)) for (const m of s.matchAll(/App\.register\('([a-z0-9-]+)'/g)) routes.add(m[1]);

// 1) 路由都在；延遲載入的新路由有登記在 index.html
['home', 'today', 'lookup', 'phrasebook', 'offline', 'games', 'game', 'songs', 'song', 'play', 'path', 'path-unit', 'kana-guide', 'kana-drill', 'kana-quiz', 'kb', 'kb-page', 'kb-run', 'tree', 'mind3d', 'cards', 'review', 'boot', 'boot-play', 'drill-run', 'menu', 'challenge', 'challenge-play', 'biz', 'biz-read', 'read', 'read-article', 'me', 'settings', 'act'].forEach(r => ok(routes.has(r), '路由不見：' + r));
['kb-run', 'drill-run', 'boot', 'cards', 'review'].forEach(r => ok(H.includes(`r('${r}'`), 'index.html 沒登記：' + r));

// 2) 舊功能 → 新入口
[['辭典：種類只放內容；收藏、最近看過在「只看」，關聯圖、心智圖在「顯示」', J.kb, ["'word', '單字'", "'gram', '文法'", "'keigo', '敬語'", "'conj', '動詞變化'", "['fav', '收藏'], ['recent', '最近看過']];", "['tree', '關聯圖'], ['mind3d', '3D 心智圖']];"]],
['辭典、字卡、歌曲文章：背＋馬上考同一批', J.kb + J.practice + J.reader + J.learn, ['data-a="mem"', 'data-a="quiz"', "Learn.memSteps('kb:'", "Learn.memSteps('card:'", "Learn.memSteps('text'", "type: 'swipe'"]],
['辭典篩選：熟度・收藏、場景、詞類、類別、顯示（V3.48.0 級數也收進篩選）', J.kb, ["sel('only', '記得多少'", 'data-lvsel', "sel('sc', '場景'", "sel('pos', '詞類'", "sel('cat', '類別'", "sel('view', '顯示'"]],
['字卡：五十音、情境牌組', J.practice, ["'hira'", "'kata'", "'daku'", "'sent'", "'word'", "'phrase'"]],
['字卡：日檢牌組轉到辭典', J.practice, ["req.deck === 'jlpt'"]],
['複習：程度三格、昨天答錯、級數、來源、搜尋、匯出匯入列印', J.review, ['data-k=', "'昨天答錯'", "sel('lv'", "sel('src'", 'id="rvQ"', 'data-act="export"', 'data-act="import"', 'data-act="print"']],
['練習：複習、字卡、聽力、排句子、看圖選字、跟著念、看標示、情境任務、遊戲', J.path, ['data-rv', "'字卡'", "'排句子'", "'聽力'", "'看標示'", "'看圖選字'", "'跟著念'", "'情境任務'", "'遊戲'"]],
['五十音：表、講義、訓練表、小考、字卡', J.path, ['X.kanaTable', 'data-go="kana-guide"', 'data-go="kana-drill"', 'data-go="kana-quiz"', 'data-deck="hira"']],
['旅遊：必備句、店員對話；冒險地圖在練習', J.path, ['data-pbc="must"', 'data-go="counter"', 'data-play-now="play"']],
['日檢：課程最下面「考題」→ 小卷、分科、整套（V3.48.0 今天這批＝首頁「開始」）', J.path + J.challenge, ['data-go="challenge"', "id: 'mock'", "id: 'full'", "id: 'listen'"]],
['日檢：成績、雷達圖、列印', J.challenge, ['c.hist', 'Radar.html', 'window.print()']],
['我的：弱項圖、日曆、每週天數、單字本、備註、成就、設定、備份', J.me, ['weakHTML', 'calHTML', 'my-wk', 'WLists', '"notes"', '成就', 'data-go="settings"', 'data-a="bk"']],
['設定：每日提醒行事曆檔', J.home, ['BEGIN:VCALENDAR', 'RRULE:FREQ=DAILY']],
['查詢：查字、辭典、旅遊手冊三個分頁，另有文法、敬語、離線下載', J.lookup + J.nav, ["phrasebook: ['旅遊手冊'", "tool('gram'", "tool('keigo'", "tool('offline'"]],
['遊戲：接龍、填字、點餐、收銀、聽寫', J.games, ['gm-chain', 'gm-crossword', "id: 'order'", "id: 'cash'", "id: 'dict'"]],
['文章逐句朗讀', J.reader, ['readAll', "classList.add('now')"]],
['跟讀', J.drill, ['askShadow', 'SpeechRecognition']],
['首頁捷徑可自訂', J.home, ['data-fav', 'hst().fav']],
['筆順：五十音表、假名卡、辭典、文章詞卡、搜尋小卡', J.stroke + J.core + J.classic + J.kb + J.reader + J.lookup, ["data/stroke/", 'function stroke(root)', 'App.stroke(st)', 'more += App.strokeFold(it.jp)', 'App.strokeFold(P.map', 'App.strokeFold(jp)']],
['相關詞：相反、自他動詞、意思相近、同漢字、同場景', J.kb, ["rl('相反'", "'對應的他動詞", "'意思相近'", '同漢字', '同場景']],
['歌曲、文章的生字可直接背＋考', J.songs + J.reader, ['Reader.study(V.vItems', 'Reader.study(study', 'study(S.vItems', 'Learn.memSteps']],
['首次問卷：目的、程度、每天多久、每日計畫', J.home, ["'mode')", 'data-min=', 'ob-plan']],
['左右滑卡、看圖題、排句子錯因', A.flash + A.choice + A.wb, ["register('swipe'", "'pic'", 'why(q.c']]
].forEach(([n, s, keys]) => keys.forEach(k => ok(s.includes(k), `${n}：找不到 ${k}`)));

// 3) 自己說會不算：自評最多排到隔天；答對、答錯都進同一份紀錄
{ const { L, T, st, D } = learnLab(), H = 36e5, mk = (jp, o) => Object.assign({ type: 'vocab', item: { jp, zh: 'x', lv: 'N5' } }, o), lv = id => L.level(id), dd = id => (st.learn[id].due - T.now) / D;
  const rec = (jp, g, o) => L.record('v:' + jp, g, mk(jp, o)), go = h => { T.now += h * H; };
  // 只自評：每天說會，永遠不會變成記住了，也不會排超過隔天
  for (let i = 0; i < 5; i++) { rec('甲', 3, { self: true }); ok(dd('v:甲') <= 1.01, '自評把到期排到 ' + dd('v:甲') + ' 天後'); go(24); } ok(lv('v:甲') === 'mid', '只自評 5 天應是還不熟：' + lv('v:甲'));
  rec('甲', 2); ok(lv('v:甲') === 'ok', '隔天答題答對應是記住了：' + lv('v:甲'));
  // 同一天答對 5 次：只算第一次
  rec('乙', 2); const d1 = st.learn['v:乙'].due; for (let i = 0; i < 5; i++) { go(.2); rec('乙', 2); } ok(st.learn['v:乙'].due === d1 && lv('v:乙') === 'mid', '同一天連續答對不能一直往後排');
  go(24); rec('乙', 2); ok(lv('v:乙') === 'ok' && dd('v:乙') > 1 && dd('v:乙') < 4, '隔天答對：記住了、2 天多後再考：' + dd('v:乙'));
  // 沒到期就天天考：間隔不能一路暴增
  for (let i = 0; i < 5; i++) { go(24); rec('乙', 2); } ok(dd('v:乙') < 8, '每天提早考，間隔不該暴增：' + dd('v:乙'));
  // 剛看過答案（背完馬上考）不算；答錯 11 分鐘後重做對也不算
  go(24 * 9); rec('乙', 2, { self: true }); const s0 = st.learn['v:乙'].stab; go(.05); rec('乙', 2); ok(st.learn['v:乙'].stab === s0, '剛看過答案才答對，間隔不能變長');
  go(24); rec('乙', 0, { retryAt: T.now + 20 * H }); ok(lv('v:乙') === 'no', '答錯＝還不會'); go(.19); rec('乙', 2); ok(lv('v:乙') === 'mid' && dd('v:乙') < 1.1, '答錯 11 分鐘後答對只算還不熟、隔天再考：' + lv('v:乙') + dd('v:乙'));
  go(24); rec('乙', 2); ok(lv('v:乙') === 'ok' && dd('v:乙') < 3, '答錯後隔天答對才回到記住了，間隔重來：' + dd('v:乙'));
  // 自己加入複習：記住了 → 還不會；移出 → 還原；加入後答對 → 還不熟 → 隔天記住了
  const snap = JSON.stringify([st.learn['v:乙'].s, st.learn['v:乙'].stab, st.learn['v:乙'].due]); L.star('v:乙', true); ok(lv('v:乙') === 'no' && st.learn['v:乙'].due <= T.now, '加入複習要變還不會、馬上排進複習：' + lv('v:乙'));
  L.star('v:乙', false); ok(lv('v:乙') === 'ok' && JSON.stringify([st.learn['v:乙'].s, st.learn['v:乙'].stab, st.learn['v:乙'].due]) === snap, '移出要還原');
  L.star('v:乙', true); go(1); rec('乙', 2); ok(lv('v:乙') === 'mid', '加入後答對：還不熟'); go(24); rec('乙', 2); ok(lv('v:乙') === 'ok', '再隔天答對：記住了');
  L.star('v:丙', true, mk('丙')); ok(lv('v:丙') === 'no'); L.star('v:丙', false); ok(lv('v:丙') === 'new', '沒學過的加入再移出＝沒學過');
  // 辭典自己標：標什麼就顯示什麼；答錯會蓋掉，答對不會變低
  for (const k of ['new', 'no', 'mid', 'ok', 'no', 'ok', 'new']) { L.setLevel('v:乙', k); ok(lv('v:乙') === k, '標「' + k + '」顯示成 ' + lv('v:乙')); }
  rec('丁', 0); L.setLevel('v:丁', 'ok'); ok(lv('v:丁') === 'ok', '答錯後自己標記住了'); go(1); rec('丁', 2); ok(lv('v:丁') === 'ok', '自己標記住了、又答對，不能變低'); go(24); rec('丁', 0); ok(lv('v:丁') === 'no', '自己標記住了、答錯＝還不會');
  // 舊存檔（沒有 c、sa）：記住了的不能因為升級變掉
  st.learn['v:戊'] = { s: 'review', due: T.now + D, stab: 3, diff: 5, reps: 4, lapses: 1, last: T.now - 2 * D, f: T.now - 9 * D, g: 2 }; st.learn['v:己'] = { s: 'mastered', due: 0, stab: 7, reps: 3, lapses: 0, last: T.now - 5 * D };
  ok(lv('v:戊') === 'ok' && lv('v:己') === 'ok', '舊存檔記住了的要保留'); rec('戊', 2); rec('己', 2, { self: true }); ok(lv('v:戊') === 'ok' && lv('v:己') === 'ok', '舊存檔再答對仍是記住了'); }
// 背一批：中途離開先補考；篩選換掉就換新的一批
{ const { L, T, st } = learnLab(), items = [...'一二三四五六七八九十'].map(c => ({ id: 'v:' + c, type: 'vocab', jp: c, zh: c })), mem = () => L.memSteps('t', items), ids = s => s.items.map(x => x.id).join(), rec = (id, src, self) => { T.now += 6e4; L.record(id, 2, { src, self, type: 'vocab' }); };
  const a = mem(); ok(a.length === 2 && a[0].type === 'swipe' && a[1].title === '馬上考' && ids(a[0]) === ids(a[1]), '背＋考同一批');
  a[0].items.slice(0, 4).forEach(x => rec(x.id, a[0].title, true)); const b = mem(); ok(b.length === 2 && b[0].items.length === 2 && ids(b[1]) === ids(a[1]), '滑到一半離開：剩 2 張＋考原來那 6 個');
  b[0].items.forEach(x => rec(x.id, b[0].title, true)); b[1].items.slice(0, 5).forEach(x => rec(x.id, '馬上考')); const c = mem(); ok(c.length === 1 && c[0].type === 'choice' && c[0].items.length === 1, '只剩 1 題沒考就只考那題'); rec(c[0].items[0].id, '馬上考');
  const d = mem(); ok(d[0].items.length === 6 && d[0].items.slice(0, 4).every(x => !st.learn[x.id]), '都考完才換下一批，沒學過的先'); }
{ const { L, T } = learnLab(), all = [...'一二三四五六七八'].map(c => ({ id: 'v:' + c, type: 'vocab', jp: c, zh: c })), open = sig => L.memSteps('k', all.filter(x => L.level(x.id) === 'new'), { sig });
  const a = open('N5'); a[0].items.slice(0, 4).forEach(x => { T.now += 6e4; L.record(x.id, 2, { src: a[0].title, self: true, type: 'vocab' }); }); const b = open('N5');
  ok(b.length === 2 && b[1].items.map(x => x.jp).join('') === '一二三四五六', '篩「沒學過」背到一半：滑過的也要考到'); const c = open('N4'); ok(c[0].items.length === 4 && !c[0].items.some(x => '一二三四'.includes(x.jp)), '換範圍就不接上一批'); }
// 弱項圖：我的、日檢同一套；資料不夠是 null
{ const { L, st } = learnLab({ chal: { ans: { 'N5:reading': '1100110', 'N5:listen': '11' } } }); const ax = () => Object.fromEntries(L.axes('N5').map(a => [a[0], a[1]]));
  ok(ax().單字 === null && ax().讀解 === 57 && ax().聽解 === null, '不到 5 筆要說沒有資料'); [...'一二三四五'].forEach((c, i) => L.setLevel('v:' + c, i < 3 ? 'ok' : 'no', { type: 'vocab', item: { jp: c, zh: c, lv: 'N5' } })); ok(ax().單字 === 60, '單字＝記住 3／5：' + ax().單字);
  ok(/axes = L => Learn\.axes\(L\)/.test(J.challenge) && /Learn\.axes\(exam/.test(J.me), '兩頁要用同一個函式'); }
// 舊存檔：單字本、備註字卡的紀錄併到同一筆，留比較差的程度
{ const now = new Date(2026, 11, 1, 9).getTime(), D = 864e5, good = { s: 'review', stab: 5, due: now, reps: 5, lapses: 0, last: now - D, f: now - 9 * D, g: 2 }, bad = { s: 'learning', stab: .2, due: 0, reps: 2, lapses: 2, last: now - D, f: now - 9 * D, w: now - D, g: 0, fav: 1 };
  const { L, st } = learnLab({ learn: { 'ul:猫': { ...bad }, 'v:猫': { ...good }, 'note:犬': { ...good }, 'v:鳥': { ...bad }, 'ul:鳥': { ...good } } });
  ok(!Object.keys(st.learn).some(k => /^(ul|note):/.test(k)), '舊 id 要搬光'); ok(L.level('v:猫') === 'no' && st.learn['v:猫'].fav === 1 && L.level('v:犬') === 'ok' && L.level('v:鳥') === 'no', '合併後的程度不對'); }
// 詞條改成標準寫法：舊進度要跟著走，舊寫法不能再出現在詞表
{ const e = (n) => ({ s: 'review', stab: 3, due: 0, reps: n, lapses: 0, last: 1, f: 1, g: 2 }), { L, st, c } = learnLab({ learn: { 'v:下る': e(3), 'v:下る|くだる': e(7), 'v:終る': e(4), 'v:落る': e(5) } });
  c.window.LEARN_ALIAS = null; vm.runInContext(rd('data/learn-alias.js'), c); L.migrateAlias(); const r = k => (st.learn[k] || {}).reps;
  ok(r('v:下がる') === 3 && r('v:下る') === 7 && r('v:終わる') === 4 && r('v:落ちる') === 5 && !st.learn['v:終る'], '改寫法後進度沒跟上：' + JSON.stringify(Object.keys(st.learn)));
  const old = [5, 4, 3, 2, 1].flatMap(n => [...rd(`data/mind/lex-n${n}.js`).matchAll(/\["(落る|終る|曲る|浮ぶ|落着く|捕える|打合せ)"/g)].map(m => m[1])).concat(/\["下る","さがる"/.test(rd('data/mind/lex-n4.js')) ? ['下る（さがる）'] : []);
  ok(!old.length, '詞表還有不標準的寫法：' + old); }
// 舊的辭典篩選值（多選、狀態排序、看板…）要換成現在有的
{ const f = J.kb.slice(J.kb.indexOf("  // 「只看」：程度"), J.kb.indexOf('  function profLv()')); ok(f.length > 500, '找不到篩選正規化');
  const run = (kind, v) => { const c = { PR: { v: { [kind]: v } }, Learn: { LEVELS: [['no', ''], ['mid', ''], ['ok', ''], ['new', '']] }, SCc: { food: 1 }, M: { POS: { v: 1, n: 1 }, GCAT: ['時間'] }, LV: ['N5', 'N4', 'N3', 'N2', 'N1'], profLvs: () => ['N5', 'N4'], kind }; vm.createContext(c); return vm.runInContext('(() => {' + f + '\nreturn VS(kind); })()', c); };
  const w = run('word', { view: 'board', sort: 'st', group: 'st', f: { pos: ['v', 'n'], st: [1], q: 'x', core: true, travel: true, fav: true, lv: ['N3', 'N2'] } });
  ok(w.view === 'list' && w.sort === 'ord' && w.group === 'sc' && !w.f.pos.length && w.f.only === 'fav' && w.f.sc[0] === '*tr' && w.f.lv.join() === 'N5,N4' && !('st' in w.f) && !('q' in w.f), '單字舊篩選沒清乾淨：' + JSON.stringify(w));
  const g = run('gram', { f: { cat: ['不存在'], k: 'no', core: true, lv: ['N4'] } }); ok(g.f.only === 'no' && !g.f.cat.length && g.f.lv[0] === 'N4', '文法舊篩選：' + JSON.stringify(g)); }
ok(J.drill.includes('Learn.right(') && J.games.includes('Learn.right(') && J['kana-lesson'].includes('Learn.record('), '聽力、遊戲、假名小考答對也要記');

// 4) 場景練習一項都不能少：情境任務頁＝PathExtra.list 的全部
{ const c = { console, App: { esc: String, go() { }, register() { }, loadScript: () => Promise.resolve(), state: {} }, document: { addEventListener() { } } }; c.window = c; vm.createContext(c); vm.runInContext(J.classic, c);
  const n = ['konbini', 'eat', 'ramen', 'station', 'hotel', 'airport', 'cafe', 'drug', 'shop', 'izakaya', 'sight', 'market', 'rental', 'emer'].map(k => c.PathExtra.list('travel', 'tr-' + k));
  ok(n.every(l => l.length >= 1), '有場景沒有練習'); ok(n.flat().length >= 80, '場景練習變少：' + n.flat().length);
  ok(['menu:', 'clerk:', 'sign:', 'num:', 'build:', 'cnt'].every(k => n.flat().some(x => x.id.startsWith('x:' + k))), '場景練習少了一類'); }

// 5) 排句子錯因：純函式
{ const c = { window: {}, App: { loadScript: () => Promise.resolve() } }; let def; c.window = c; c.Activity = { register: (n, d) => { def = d; } }; vm.createContext(c); vm.runInContext(A.wb, c);
  const w = def.why(['私は', '駅で', '友だちに', '会いました'], ['会いました', '私は', '駅で', '友だちに']);
  ok(w[0].includes('句尾'), '動詞沒放最後要說明'); ok(def.why(['a', 'b'], ['a', 'b']).length === 0, '排對不該有錯因');
  ok(def.why(['日本の', '本を', '読む'], ['本を', '日本の', '読む']).join().includes('修飾'), '「の」要說修飾後面'); }
// 6) 筆順資料：假名 46×2 都有、N5–N1 單字的漢字收錄 95% 以上、每一筆都是可畫的路徑
{ const g = f => JSON.parse(rd('data/stroke/' + f)), ka = g('kana.json'), all = {}; fs.readdirSync(path.join(ROOT, 'data/stroke')).filter(f => /^k-/.test(f)).forEach(f => { const s = g(f); Object.keys(s).forEach(c => { ok((c.codePointAt(0) % 64).toString(16).padStart(2, '0') === f.slice(2, 4), '筆順放錯分片：' + c); }); Object.assign(all, s); });
  const miss = [...'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをんアイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲンがぱゃっ'].filter(c => !ka[c]); ok(!miss.length, '假名缺筆順：' + miss.join(''));
  ok(ka['あ'].split('|').length === 3 && all['学'].split('|').length === 8, '筆畫數不對'); ok(Object.values(ka).concat(Object.values(all)).every(d => d.split('|').every(p => /^[Mm]/.test(p))), '有不是路徑的筆畫');
  const kj = new Set(fs.readdirSync(path.join(ROOT, 'data/mind')).filter(f => /^lex-n\d/.test(f)).flatMap(f => [...rd('data/mind/' + f).matchAll(/\["([^"]+)"/g)].flatMap(m => m[1].match(/[一-鿿]/g) || []))), no = [...kj].filter(c => !all[c]);
  ok(no.length / kj.size < .05, `單字漢字缺筆順 ${no.length}／${kj.size}`); console.log(`  單字漢字 ${kj.size}，缺筆順 ${no.length} ${no.join('')}`); }
// 7) 相反詞、自他動詞：至少 90% 的組合有一邊在辭典裡
{ const c = { window: {} }; vm.createContext(c); vm.runInContext(rd('data/word-pairs.js'), c); const P = c.window.WORD_PAIRS, lex = new Set(fs.readdirSync(path.join(ROOT, 'data/mind')).filter(f => /^lex-n\d/.test(f)).flatMap(f => [...rd('data/mind/' + f).matchAll(/\["([^"]+)"/g)].map(m => m[1].split(/[;；]/)[0].replace(/[（(].*?[)）]/g, '').trim())));
  for (const k of ['anti', 'vt']) { const L = P[k].split('|').map(s => s.split(',')); ok(L.every(p => p.length === 2 && p[0] && p[1] && p[0] !== p[1]), k + ' 格式錯'); const n = L.filter(p => p.some(x => lex.has(x))).length; ok(n / L.length >= .9, `${k} 只有 ${n}／${L.length} 組在辭典`); } }
// ---- 4. 全題庫掃描：送分題、選項重複、★ 位置、詞塊切壞、歌曲文章的干擾項 ----
{
  const App = { state: { learn: {}, chal: {} }, esc: String, ruby: (jp, kana) => String(jp) + (kana && kana !== jp ? '（' + kana + '）' : ''), register() { }, save() { }, onChange() { }, onMigrate() { }, profile: () => ({ lv: 'n3', goals: ['exam'] }), shuffle: a => a.slice(), today: () => 'x', voiceOK: () => true, wordItem: w => ({ id: 'v:' + w.jp, ...w }) };
  const c = { console, App, setTimeout() { }, clearTimeout() { }, localStorage: { getItem: () => null, setItem() { } }, document: { addEventListener() { }, dispatchEvent() { } }, CustomEvent: class { }, matchMedia: () => ({ matches: false }) }; c.window = c; vm.createContext(c);
  const done = new Set(), load = f => { if (!done.has(f) && fs.existsSync(path.join(ROOT, f))) { done.add(f); vm.runInContext(rd(f), c, { filename: f }); } };
  App.loadScript = f => { load(f); return Promise.resolve(); };
  ['js/learn.js', 'data/mind/taxonomy.js', 'data/mind/conj.js', 'data/mind/grammar.js', 'data/mind/grammar-ex.js', ...[5, 4, 3, 2, 1].map(n => `data/mind/lex-n${n}.js`), 'js/jp-text.js', 'js/phrase.js', 'js/challenge.js'].forEach(load);
  await c.JPText.ready(true);
  const act = {}; c.Activity = { register: (n, d) => { act[n] = d; }, romaji: x => x.romaji || 'x', isKanaStr: () => false }; load('js/activities/choice.js'); load('js/activities/wordbank.js');
  const { Learn: L, MIND, Challenge: Ch } = c, C = act.choice, W = act.wordbank;
  const HEAD = /^([をへ、んっ]|が(?!ん|く|いこく|ぞう|っ)|に(?!く|ほ|わ|ち|も|ぎ)|は(?!い|じ|な|し|や|こ|た|ず|る|れ|っ|が)|って|る$|も$|か$|か[一-鿿])/;
  for (const lv of ['N5', 'N4', 'N3', 'N2', 'N1']) {
    const pool = MIND.lex[lv].filter(r => r[0] && r[2]).map(r => { const f = L.lexForm(r); return { id: L.rowId(r), type: 'vocab', jp: f.jp, kana: f.kana || f.jp, zh: String(r[2]), lv, pos: r[3] }; });
    ok(new RegExp(`LV_N = \\{[^}]*\\b${lv}: ${MIND.lex[lv].length}\\b`).test(J.me), `我的：${lv} 單字總數要等於辭典的 ${MIND.lex[lv].length} 個`);
    let give = [], bad = [];
    pool.forEach((it, i) => { const m = C.pickMode(it, i, 'mix', true), q = C.question(it, m, pool); if (m !== 'read' && Ch.sameForm(it)) give.push(it.jp); if (!q || q.opts.length < 3 || new Set(q.opts).size !== q.opts.length || q.opts[q.ansI] !== q.ans) bad.push(it.jp); });
    ok(!give.length, lv + ' 還有中日同形的送分題：' + give.slice(0, 5)); ok(!bad.length, lv + ' 出不了題或選項重複：' + bad.slice(0, 5));
    const O = Ch.bank(lv).gorder, no = O.filter(o => !Ch.starAt(o.parts).length || o.parts.some((x, i) => (i || o.pre) && /^[、を]/.test(x)));
    ok(O.length >= 10, lv + ' 重組題太少：' + O.length); ok(!no.length, lv + ' 重組題切壞或沒有唯一的 ★：' + no.slice(0, 3).map(o => o.parts.join('｜')));
    const cut = MIND.gram.filter(g => g.lv === lv && g.ex && g.ex[0] && g.ex[0].length <= 32).map(g => W.chunks(g.ex[0], 6)), brk = cut.filter(x => x.some((s, i) => i && HEAD.test(s)));
    ok(!brk.length, lv + ' 排句子的詞塊切壞：' + brk.slice(0, 4).map(x => x.join('｜')).join('　'));
  }
  const od = jp => { const x = W.chunks(jp, 6); return s => W.judge(s.split('/'), W.orders(x)); };
  ok(od('毎朝公園を散歩します')('公園を/毎朝/散歩します'), '時間詞換位置要算對'); ok(!od('毎朝公園を散歩します')('散歩します/毎朝/公園を'), '述語不在句尾要算錯');
  ok(Ch.starAt(['今日は', '涼しい', 'というより', '寒い']).join() === '3', '會動的段不能當 ★');
}

console.log(fail ? `✗ test-features：${pass} 通過，${fail} 失敗` : `✓ test-features：${pass} 通過，0 失敗`); process.exit(fail ? 1 : 0);
