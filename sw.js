// 離線快取：每次發布把 VERSION 改成新版本（'jpq-v' + V主.次.修，和 js/core.js 的 APP_VERSION 一致；tools/check-version.mjs 檢查）。只快取同網域、成功（r.ok）的回應；只清掉本站舊版（jpq-v 開頭）快取。
const VERSION = 'jpq-v3.57.0';
// 首頁、第一課、五科課表、遊戲入口與假名遊戲要一起安裝，任何一檔下載失敗都保留舊版和原進度。
const FILES = [
  './', './index.html', './css/tokens.css', './css/app.css',
  './css/theme.css', './js/core.js', './js/art.js', './js/learn.js',
  './js/game.js', './js/partner.js', './js/home.js', './js/encounter.js',
  './js/kana-guide.js', './js/nav.js', './js/swipe.js', './js/wash.js',
  './js/offline.js', './日文講義.html', './50音訓練表.html', './kana-data.js',
  './manifest.webmanifest', './icons/icon-192.png', './icons/logo.svg', './icons/icon-512.png',
  './offline-manifest.json', './js/word-cards.js', './js/classic.js', './js/path.js',
  './js/counter-scenes.js', './js/counter-words.js', './data/course-practice.js', './js/lesson-notes.js',
  './js/lessons.js', './js/lesson-match.js', './js/lesson-room.js', './css/path.css',
  './css/kana.css', './css/lessons.css', './data/mind/grammar.js', './data/mind/grammar-ex.js',
  './data/grammar-course.js', './js/grammar-course.js', './js/phrase.js', './js/activity.js',
  './js/activities/flashcard.js', './js/activities/choice.js', './js/activities/wordbank.js', './js/activities/listen.js',
  './js/study-worker.js', './js/jp-text.js', './js/kana-lesson.js', './css/activity.css',
  './js/stroke.js', './data/stroke/kana.json', './data/mind/lex-n5.js', './data/mind/lex-n4.js',
  './data/mind/lex-n3.js', './data/mind/lex-n2.js', './data/mind/lex-n1.js', './data/mind/taxonomy.js',
  './data/scenes-1.js', './data/scenes-2.js', './data/scene-ext.js', './data/world/index.js',
  './js/biz.js', './css/biz.css', './data/reading/biz.js', './data/biz/units-1.js',
  './data/biz/units-2.js', './data/biz/units-3.js', './data/biz/units-4.js',
  './js/games.js', './css/games.css', './data/drills.js', './data/phrasebook-data.js',
  './js/chain.js', './js/chain-play.js', './css/play.css',
  './js/crossword.js', './js/crossword-play.js', './css/crossword.css',
  // 新聞導讀與閱讀工具要一起更新。新聞摘要由本機按日期保存。
  './data/news-practice.js', './js/daily-news.js', './js/news-lesson.js', './js/reader.js', './js/link-import.js',
  './css/reader.css', './data/reading/daily.js', './data/reading/dict-fill.js', './data/reading/dict-news.js',
  './js/grammar-ui.js', './css/grammar-sys.css', './data/loan.js', './data/mind/conj.js'
];
// 旅遊手冊＋查（必備句、🆘 緊急句、各情境句）加上查詞用的五級單字和外來語，第一次安裝就預快取（盡量存、失敗不擋安裝）：沒進過手冊、到日本才開飛航也能看緊急句。
// 和 js/phrasebook.js 的 OFFLINE_BASE 同一份；完整的「旅遊必備包」「完整詞典」由使用者在首頁「📥 離線準備」下載並逐檔核對（js/offline.js）
const TRAVEL = ['./js/phrase.js', './data/phrasebook-data.js', './js/phrasebook.js', './data/world/index.js', './data/scenes-1.js', './data/scenes-2.js', './data/scene-ext.js', './data/vocab-families.js', './data/grammar-match.js', './data/grammar-lookup.js', './data/grammar-expect.js', './data/grammar-extra.js', './data/grammar-core.js', './js/grammar-sys.js', './js/lyric-translate.js', './css/grammar-sys.css', './js/vocab-overlay.js', './data/mind/conj.js', './js/deinflect.js', './js/lookup.js', './css/lookup.css', './js/grammar-ui.js', './js/dict-catalog.js', './data/mind/lex-n5.js', './data/mind/lex-n4.js', './data/mind/lex-n3.js', './data/mind/lex-n2.js', './data/mind/lex-n1.js', './data/loan.js', './data/travel-dict.js'];
// 地圖場景、補充字典與其他選用檔案分批加入，不阻擋核心課程。
const FIRST = [
  './js/review.js', './js/challenge.js', './css/challenge.css', './js/world-art.js',
  './js/world.js', './js/world-quest.js', './data/reading/dict-big-1.js', './data/reading/dict-big-2.js',
  './data/reading/dict-big-3.js', './data/reading/dict-big-4.js', './data/world/hokkaido-2.js', './data/world/hokkaido-3.js',
  './data/world/hokkaido.js', './data/world/kyoto-2.js', './data/world/kyoto-3.js', './data/world/kyoto.js',
  './data/world/okinawa-2.js', './data/world/okinawa.js', './data/world/osaka-2.js', './data/world/osaka-3.js',
  './data/world/osaka.js', './data/world/tokyo-1.js', './data/world/tokyo-2.js', './data/world/tokyo-3.js',
  './data/world/tokyo-3b.js', './data/world/tokyo-4.js', './data/world/tokyo-4b.js', './data/world/tokyo-5.js',
  './data/world/tokyo-6.js', './data/world/tokyo-7.js', './data/world/tokyo-8.js',
  './js/practice.js', './data/cards.js',
  './css/world.css', './js/shop-scene.js', './js/counter.js',
  './css/shop-scene.css', './data/learn-alias.js', './data/voice/voices.json',
  './data/voice/alias.json', './data/voice/vv-ryusei.json', './data/voice/vv-takehiro.json', './data/voice/vv-sorin.json'
];
const MAN = 'offline-manifest.json';
const SCOPE = new URL(self.registration.scope).pathname;
const rel = u => { try { const p = decodeURI(new URL(u).pathname); return p.startsWith(SCOPE) ? (p.slice(SCOPE.length) || './') : null; } catch (e) { return null; } };
const absOf = f => new URL(f === './' ? './' : encodeURI(f), self.registration.scope).href;
const manMap = m => { const o = new Map(); if (m && m.packs) for (const k in m.packs) for (const [f, , h] of m.packs[k]) o.set(f, h); return o; };
// 版本更新：舊快取裡已下載的檔案（離線包、用過的功能）要全部搬到新版快取才算安裝完成。
// 新舊 offline-manifest 雜湊相同＝內容沒變，直接複製；變了或舊版沒有清單＝重新下載。任何一個下載失敗＝安裝失敗，舊版快取保留不刪（不會更新到一半變成不能離線）。
async function carry(cache) {
  const olds = (await caches.keys()).filter(k => k.startsWith('jpq-v') && k !== VERSION);
  if (!olds.length) return;
  const nm = await (await cache.match(absOf(MAN))).json(), NEW = manMap(nm);
  for (const name of olds) {
    const oc = await caches.open(name), om = await oc.match(absOf(MAN)), OLD = om ? manMap(await om.json().catch(() => null)) : new Map();
    const reqs = await oc.keys(), todo = [];
    for (const req of reqs) {
      const f = rel(req.url);
      if (!f || !NEW.has(f) || f === MAN) continue;   // 已不在新版的檔案不搬
      if (await cache.match(absOf(f))) continue;
      todo.push(f);
    }
    let i = 0;
    const worker = async () => {
      while (i < todo.length) {
        const f = todo[i++], url = absOf(f);
        if (OLD.get(f) && OLD.get(f) === NEW.get(f)) { const r = await oc.match(url, { ignoreSearch: true }); if (r) { await cache.put(url, r); continue; } }
        const r = await fetch(url, { cache: 'no-cache' });
        if (!r.ok) throw new Error('update fetch ' + f);
        await cache.put(url, r);
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
  }
}
self.addEventListener('install', e => {
  e.waitUntil((async()=>{
    // 同版本的本機試用也會更新。只清除本次建立的快取，原有的離線教材留給上一版。
    const existing=(await caches.keys()).includes(VERSION);
    try {
      const c=await caches.open(VERSION);
      await c.addAll(FILES.map(f => absOf(f.replace(/^\.\//, '') || './')));
      // 旅遊選用包與課程部分共用檔案。避免同一檔案重抓，也避免大批請求同時擠住第一個畫面。
      const optional=[...new Set([...TRAVEL,...FIRST])].filter(f=>!FILES.includes(f));
      let at=0;
      const fill=async()=>{
        while(at<optional.length){
          const f=optional[at++];
          try { await c.add(absOf(f.slice(2))); } catch { /* 完整包可從離線準備重試。 */ }
        }
      };
      await Promise.all(Array.from({length:6},fill));
      await carry(c);
      await self.skipWaiting();
    } catch(err) {
      if(!existing)await caches.delete(VERSION);
      throw err;
    }
  })());
});
// 頁面問目前版本的快取名稱（js/offline.js 下載時要放進同一個快取）
self.addEventListener('message', e => { if (e.data === 'jpq-cache' && e.ports && e.ports[0]) e.ports[0].postMessage(VERSION); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('jpq-v') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
// 網路優先（4 秒逾時），失敗才用快取；no-cache＝每次向伺服器確認（ETag），避免瀏覽器 HTTP 快取給舊版
// 標頭 x-jpq-cache-only：只看快取、不連網（js/offline.js 逐檔核對用，等於斷網重新讀取）；沒有就回 504
const timeout = (p, ms) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('timeout')), ms))]);
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  if (req.headers.get('x-jpq-cache-only')) {
    e.respondWith(caches.open(VERSION).then(c => c.match(req.url, { ignoreSearch: true })).then(m => m || new Response('', { status: 504, statusText: 'not cached' })));
    return;
  }
  e.respondWith(timeout(fetch(req.mode === 'navigate' ? req.url : req, { cache: 'no-cache' }), 4000).then(r => {
    if (r && r.ok) { const cp = r.clone(); caches.open(VERSION).then(c => c.put(req, cp)); }
    return r;
  }).catch(() => caches.match(req, { ignoreSearch: true }).then(m => m || fetch(req))));
});
