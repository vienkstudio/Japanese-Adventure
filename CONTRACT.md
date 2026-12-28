# 日語冒險網站 — 模組介面契約（2026-11-16 重寫）

網站根目錄：`D:\Coding\日文講義\`，入口 `index.html`。純前端、無建置工具；外部只有 PWA service worker，不載入 CDN。
定位：**零基礎台灣學習者＋日本自由行（N5–N4 為主）**。說明文字用繁體中文；日文附讀音、中文，入門字附中文諧音。

## 載入順序（index.html，2026-11-18 起只同步載入外殼）
| 順序 | 檔案 | 內容 |
|---|---|---|
| 0 | `<head>` inline＋`css/tokens.css` → `css/app.css` → `css/theme.css` | 先讀 localStorage `jpQuest.ui` 設 `data-theme/data-palette/data-fs`（避免閃爍）；其他 CSS 都隨路由載入 |
| 1 | `js/core.js` → `js/art.js` → `js/learn.js` → `js/game.js` → `js/partner.js` → `js/home.js` → `js/kana-guide.js` → `js/nav.js` → `js/swipe.js` | 共用介面、圖像、學習記錄、每日獎勵、富士爪、首頁與延遲載入、五十音講義、導覽、滑動 |
| 2 | inline | `Home.lazy(...)` 登記全部其他路由 → `App.start()` → 註冊 `sw.js` |

首次載入（清空存檔）：9 個請求、約 173KB（未壓縮）。**不要再把模組或資料加回同步清單**；新功能一律用 `Home.lazy`。

### 延遲載入 `Home.lazy`
```js
Home.lazy([[route, {title, icon, nav?, navOrder?, navParent?, transient?}], …], [js 依序載入…], [css 並行載入…])
Home.need(route) -> Promise        // 先載入某路由需要的 js／css（例如今日課結算要拿 World.next()）
Home.needSrc([js…], [css…]) -> Promise / Home.loadCSS(href) -> Promise
```
- 先登記路由外殼（顯示「載入中…」）；第一次進入才載入，載完重畫。模組之後自己 `App.register` 同名路由時，home.js 會包一層：**render 前一定先確認該路由清單上的 js／css 都載完**（所以 `event` 由 world-quest.js 註冊，但清單另含 TravelData，進入時才補載）。
- 同一個 js 只載一次（`App.loadScript` 快取）；`kana-data.js` 用 `const` 宣告，不能重複載入。
- 依賴群組（index.html）：`K` kana-data、`SC` scenes-1/2＋scene-ext、`PH` phrase.js、`LO` loan.js、`TD` data/travel*.js。

| 路由 | js（依序） | css |
|---|---|---|
| `play`（nav 2） | PH、LO、SC、data/world/index.js、world-art、world、world-quest | world.css |
| `event` | 同 play ＋ TD | world.css |
| `review`（nav 5） | K、SC、PH、review.js | — |
| `cards` | K、SC、data/cards.js、PH、LO、practice.js | world.css |
| `phrasebook` | K、SC、PH、data/world/index.js、kana-lesson、data/phrasebook-data.js、phrasebook | kana.css |
| `boot`、`boot-play` | SC、data/drills.js、drill.js | — |
| `challenge`、`challenge-play` | data/mind/grammar.js、challenge.js | challenge.css |
| `kb`（nav 4）、`kb-page`、`mind` | PH、LO、data/mind/{taxonomy,conj,grammar}、data/mind/grammar-ex.js、kb.js | kb.css |
| `tree`、`mind3d` | data/mind/{conj,grammar}、mind-tree.js、mind-space.js | kb.css、mind-space.css |
| `read`（nav 3）、`read-article`、`songs`、`song` | PH、LO、SC、data/reading/daily.js、data/reading/biz.js、jp-text、link-import、reader、songs | reader.css |
| `song-practice` | 同上＋song-practice | reader.css、activity.css |
| `biz`、`biz-unit`、`biz-read` | PH、data/biz/units-1..4、data/reading/biz.js、biz.js | biz.css（biz.js 也會自行插入） |
| `menu` | SC、data/cards.js、data/menus.js、PH、LO、town.js、practice.js | world.css |

## core.js API
```js
App.register(name, { title, icon, nav, navOrder?, navParent?, transient?, render(el, params) })
//  nav:true 顯示在底部導覽（依 navOrder 排）；navParent：子頁點亮哪個導覽；transient:true：只負責轉址，不留歷史紀錄
App.go(name, params) / App.back()   // 路由狀態存 history.state（不改網址），手機返回鍵＝上一頁
App.state / App.save()              // 存檔；改完要 save()
App.level / App.levelOf(xp) / App.LEVELS / App.TITLES
App.addXP(n, reason)                // 拿到 XP 才記連勝（本地日期，每週 1 次斷一天自動保護）
App.streakInfo() -> {days, done, risk}
App.today() -> 'YYYY-MM-DD'（本地）
App.addUnlock(fn(lv) -> ['解鎖項目'])   // 升級彈窗列出真的解鎖的內容
App.completeQuest(id, stars, baseXP) / App.noteClear()
App.reward(id, stars, reason) -> {stars, prevStars, gained, levelUp, firstClear}   // 依 XP 規則給獎勵，星數存 S.cleared[id]
App.showResult({title, stars, correct, total, gained, wrong, note, ok, retry, back:{label,route?,params}, next:{label,route,params}})
//  note：額外說明 HTML；ok：確定鈕文字（只關閉）；back 不給 route ＝ App.back()
App.modal(html, [{label, cls, onClick}]) / App.toast(html, 'xp'|'ok'|'')
App.speak(jp, rate?) / App.esc / App.shuffle / App.sample
App.kanaItem(KANA列) / App.wordItem(word, sceneName, 'word'|'phrase')
App.trackBtn(item, small?)          // 單字與假名存字卡，句子開選詞，文法保留複習按鈕
App.backup()                        // 備份／還原彈窗
App.resetAll()                      // 清除全部（只在設定「清除全部進度」使用）
App.lazy([[route, def], ...], [scripts])   // 延遲載入：先登記路由外殼，第一次進入才依序載入 scripts
App.loadScript(src) -> Promise
App.idb.get(key) / set(key, value) / del(key)   // IndexedDB key-value（大型資料、存檔備援）
App.loadState(o)                    // 還原時會經過 migrate()
// 單一程度（取代 world.lv、trip.level、L1–L4；程度不當鎖、不讓進度歸零）
App.profile() -> { lv:'zero'|'n5'|'n4'|'n3'|'n2'|'n1', goals:['travel'], assist:'full'|'some'|'none', placed }
App.setProfile(patch)               // 存檔＋ document 事件 'profilechange'（detail＝新 profile）；改 lv 會帶預設 assist
App.LV_IDS / App.LV_NAMES / App.LV_DESC   // 名稱以core.js為準；n1＝已過N2、準備N1。JLPT級數不等同母語能力或口說／辦事能力。
// 外觀
App.setTheme(theme?, palette?, fs?) // theme 'system'|'light'|'dark'；palette 見 App.PALETTES；fs 'm'|'l'|'xl'；傳 null 表示不改
                                    // 存 App.state.ui、寫 localStorage 'jpQuest.ui'、更新 <meta theme-color>、發 document 事件 'themechange'
App.applyTheme()                    // 依 App.state.ui 套到 <html>（start／還原時自動呼叫）
```

## 學習進度 Learn（js/learn.js，2026-11-18 起唯一一份進度）
所有活動只呼叫 `Learn.record`；字卡、挑戰、知識庫、複習、冒險句卡讀同一份狀態，**不要再寫模組間的橋接**。
```js
// Item id（以內容為鍵，不用陣列索引）
'kana:<平假名>'  'v:<辭書形 jp>'  'p:<句子正規化：去空白與句尾。！？>'  'g:<句型 pat>'   // num:、cnt:、cj: 等其他前綴原樣保留
Learn.idOf(x, type?)        // 舊 id／來源物件 → 新 id：word:/adj: → v:；phrase:/idiom:/proverb: → p:；gram:（含 GALIAS）→ g:；
                            // 知識庫 'w:N5:12' 用「當下載入的」詞庫查回 jp（未載入回 null）；挑戰索引 idOf({L,kind:'w'|'g',i}, 'chal')
                            // 物件 {jp} 依 type 'kana'|'vocab'|'phrase'|'grammar'
Learn.kbIdOf(id)            // 反查知識庫 id（g:→gram:；v:→w:Lv:i，需詞庫已載入）
Learn.record(id, grade, ctx)   // grade 0 忘了／答錯、1 困難、2 答對、3 簡單；ctx {src:'chal'|'card'|'kb'|'world'|'review'…, item:{jp,kana,romaji,zh,hint,emoji,source,lv}, lv, nosave}
                            // FSRS-lite：答對 stab×(1.2/2.5/3.5)，due＝now+stab 天；答錯 lapses+1、stab×0.3、due=0。stab≥2＝review、≥6＝mastered（約連對 3 次）
Learn.setStatus(id, 'new'|'learning'|'review'|'mastered', ctx)   // 手動設定（知識庫三態）
Learn.get(id) -> entry|null  /  Learn.status(id) -> 'new'|'learning'|'review'|'mastered'  /  Learn.atLeast(id, s)
Learn.star(id, on, ctx)     // 加入／移出不會清單（移出時 ack＝lapses）；Learn.fav(id, on) 知識庫收藏；Learn.inList(id)
Learn.due(n?) -> [id]       // 到期（s≠new、due≤now），最早到期在前
Learn.queue(goal?) -> { goal, due:[view ≤15], fresh:[item 5–8], apply:{route, params, label} }   // goal 預設 profile.goals[0]
                            // fresh 依目的與程度：travel→zero 先五十音，否則 SCENES 單字／會話句（n4 以上句子優先）＋已載入的世界品項；
                            // exam→當級 MIND 文法 ≤3＋詞庫（core 字優先）；fun→歌曲／閱讀收進來但還沒練過的；work→window.BIZ（未載入＝[]）
Learn.prepare(goal?) -> Promise<queue>   // 先載入需要的內容（exam：grammar.js＋當級 lex）再回傳 queue；首頁「今日課」請用這個
Learn.stats({lv?, type?:'v'|'g'|'p'|'kana'}) -> { total, new, learning, review, mastered, due, list, known(≥review) }
Learn.view(id) / Learn.views(filter(e,id)) // Tracker 相容的顯示物件 {id, jp, kana, romaji, zh, hint, emoji, source, lv, added, seen, right, wrong, streak, mastered, due, s, inList, star}
Learn.mindST()              // 知識庫／3D 舊 ST 形狀：learned／ing／fav 由 Learn 計算；done／best／toured／recent 存 App.state.mind
document 事件 'learnchange'（detail {id, e, answered, self}）。實際評分在存檔前發送，夥伴一起入檔。收藏、手動標記及自評不算獨立答對。
```
- 存檔 `App.state.learn = {<id>: {s, due, stab, diff, reps, lapses, last, src, star?, fav?, ack?, str?, g?, m?}}`（`g` 最後評分＝字卡自評；`m` 顯示用資料），跟著備份、雲端、IndexedDB。
- **遷移（一次，`App.state.learnV`=1）**：`tracked`（star＋排程）、`cardDiff`（3→答錯、2→答對、1→簡單）、`world.cards`（句卡保留當收藏冊，另建 p: 進度）→ `learn`，舊欄位 `tracked`、`cardDiff`、`chal.m` 刪除；`chal.m` 與 `jpq.mind.v1` 的 `w:Lv:i` 是索引，先放 `learnPend`，閒置時載入詞庫再轉（`Learn.resolvePending()`）。localStorage `jpq.mind.v1` 只讀不刪；`App.store.set('jpq.mind.v1', …)` 改為 `App.save()`。XP、星星（cleared）不動。還原舊備份（無 learnV）會再跑一次遷移。
- 狀態對應：知識庫 ○未學＝new、◐學習中＝learning、●已掌握＝review 以上；挑戰「已掌握 %」＝該級 v:＋g: 中 known 的數量（依 entry.m.lv）；字卡自評篩選讀 `g`。

## Tracker（不會清單＝Learn 的檢視）
```js
Tracker.add(item, silent?) / remove(id) / has(id) / get(id) / list(includeMastered?) / count()
Tracker.mark(id, correct)   // ＝ Learn.record(id, correct ? 2 : 0, {src:'review'})
Tracker.dueList() / dueCount()   // 今日該複習：所有到期的學習項目（不限不會清單）
```
介面不變，舊 id 照用（內部轉成新 id；`list()`／`get()` 回傳的 `id` 是新 id）。清單＝`star` 或 `lapses>ack`；`has` 不含已掌握；`get` 任何有進度的項目都回傳。
作答記錄使用 `Learn.record(id, grade, {item})`，錯題傳入 0。手動存詞用 `Learn.saveCard(item)`，文章整批存詞用 `Learn.saveCards(items)`。透過 `Learn.savedCards()` 讀取，用 `Learn.removeCard(id)` 移除收藏。儲存或移除都不重排熟度與複習日，不算作答。
教室的例句、詞形、讀音與上課提示由 `data/course-practice.js` 供應，使用 `db/japanese.sqlite` 的原樣匯出。此檔為自編教學內容，待人工審校。單字以寫法和讀音一起比對，不靠題目順序或字串猜測。教學畫面和作答回饋傳入 `focus` 指定詞的位置與原形。作答前只顯示日文和畫線的詞。從圖中直接問店員不計入答對、過關或印章，自選組句的答錯提示留在現場。

句子用 `WordCards.line({jp,kana,zh}, source)` 產生內容，插入 DOM 後呼叫 `WordCards.bind(root)`。按詞開啟單字卡。閱讀和影音的詞表共用 `Reader.termButton`、`Reader.bindTerms` 與 `Reader.saveWords`。批次收藏只存單字，不以試題作答或待複習項目登記。詞形轉換、讀音、詞義、原句和出處均來自本地資料。保留舊句卡和真正的測驗記錄。讀詞引擎由 `js/study-worker.js` 執行，不支援 Worker 時回到主執行緒分批處理。對話索引由 `node tools/build-counter-words.mjs` 產生，改台詞或分詞後執行 `node tools/build-counter-words.mjs --check`。

### 每日新聞

首頁和搜尋開啟 `App.go('read',{sec:'news',news:'wp',mode:'daily'})`。一般「影音 → 文章 → 新聞」共用同一頁，保留短文、舊報導和原有匯入方式。已選課的首頁在空閒時更新，節省流量模式等點入才讀取。App 關閉時沒有排程。新聞不算作答或每日進度。

- `js/daily-news.js` 只透過 `LinkImport.newsList('wp',7,true)` 取日文維基百科。以最新消息的日期為準，從三天內優先挑短、不同主題的三則，不足時照實顯示。原清單仍在「更多新聞」。不把今日日期蓋在舊消息上。
- `jpq.daily-news.v1` 只放公開消息、日期與來源。六小時內且當天可沿用，同時開啟只送一次。換日或逾時會更新，慢網先讀存檔，有新報導由讀者切換。離線未存新聞可改讀短文。新聞和詞典分開下載。裝好離線版之後，斷網看詳情只讀已存詞典分片。
- `js/news-lesson.js` 擷取原文完整首句。匹配到的中文短語是提示，未推測人物和日期。詞語沿用 `Reader.vocabList`、`JPText`、`WordCards`，與新聞詳情共用 `NewsLesson.segment`。保留出處、原句、實際詞形。文法使用已收錄的教材或 `data/news-practice.js` 的口語用例，無法直接對應的標為延伸練習。新聞教材為自編，待人工審校，由資料庫原樣匯出。新增報導只在本機儲存，無須修改資料庫。
- 以 `node tools/test-daily-news.mjs`、`node tools/test-news-flow.mjs`、`node tools/test-offline.mjs` 驗收。手機標準字遵循 1rem 內文、1.25rem 首頁標題，日文不再重複放大，大字和特大仍依使用者設定縮放。切換字級後，等瀏覽器套用樣式再量測。

### id 前綴（Tracker 舊格式，仍可傳入）
| 前綴 | 來源 | Learn id |
|---|---|---|
| `kana:<平假名>` | 五十音 | 同 |
| `word:<jp>`、`phrase:<jp>` | 場景單字、句子、狀況題、店員問句、看板 | `v:`、`p:` |
| `gram:<句型>` | 文法 | `g:` |
| `num:<類型>:<答案>` | 數字快打 | 同 |
| `cnt:<品項>:<數量>` | 量詞 | 同 |

## 存檔（localStorage `jpQuest.v1`，可同步雲端）
`v`（schemaVersion，目前 2；舊檔由 `migrate()` 補齊欄位）。每次 `save()` 也會寫一份到 IndexedDB（`jpQuest/kv/save`）；localStorage 被清掉時開啟會自動還原。欄位擁有者：

| 欄位 | 擁有者 |
|---|---|
| `xp`、`cleared`、`log`、`streak`、`trackHelp`、`clearN`、`v` | core.js |
| `learn`、`learnV`、`learnPend`、`mind`（`done best toured recent`） | learn.js（Learn）；`mind` 由知識庫／3D 透過 `Learn.mindST()` 讀寫 |
| `daily`（`date ok quests clear review claimed`；`quests`＝冒險世界店內完成目標，由 world 組呼叫 `Game.bump('quests')`；`clear`＝其他模組過關，game.js 自動計；每日任務「完成 1 個關卡或任務」＝兩者合計，見 `Game.prog(id)`） | game.js |
| `avatar`、`avatarAuto`、`avatarsOwned` | 僅為舊存檔相容保留，無換頭像或掉落入口 |
| `trip`（`level`、`runs[難度]`、`stamps`）、`kanaL`、`kanaDay`（最後完成一組五十音的日期，首頁用） | travel.js |
| `read`（`done`、`pref`、`lastDay`）、`readLast`（`lv`、`daily` 或 `doc`、`paragraph`、顯示標題） | reader.js，首頁只在同程度且未讀完時提供續讀。匯入內容及自訂標題留在 IndexedDB，刪文也移除接續位置 |
| `world`（`lv`、`stamps`、`dex`、`zones`、`pos`、`spots`、`last`、`at`） | world.js／world-quest.js（`lv` 由 core 從 profile 同步，請改讀 `App.profile()`） |
| `profile`（`lv`、`goals`、`assist`、`placed`） | core.js（`App.setProfile`）；舊檔 migrate：冒險世界有進度用 `world.lv`，否則 `trip.level`（K0→zero）；`xp>0` 的舊玩家一律 `placed:true` |
| `ui`（`theme`、`palette`、`fs`） | core.js（`App.setTheme`） |
| `sit`、`sceneDone`、`guide`、`cardDay` | practice.js（town.js 也寫 `sceneDone`；字卡自評改走 Learn） |
| `drill`、`drillOpt` | drill.js |
| `home.mode`、`home.lay3` | home.js 管理八種首頁模式和自訂排列。共用課程目的只寫入 `profile.goals`，回訪保留使用者最近一次選擇 |
| `today.date`、`today.tracks['程度:課程']` | home.js 保留每日各程度和課程的題序、已完成步數、實戰和結算。只計實際作答，收藏與預覽不推進。實戰完成須核對對應的活動 |
| `gameDifficulty[lv]`、`games.free`、`games.quiet`、`games.best` | games.js 按程度保存難度。不限時與限時分開記最高分，活動星數沿用原識別碼 |
| `chain.round`、`chain.completed`、`chain.best` | 接龍保存這一輪的程度、起始字、已接單字、輸入與答題狀態，重開檢查合法性。複習用既有單字 ID，過關用 `chain:<程度>` |
| `crossword.round` | 只保留目前一局的程度、詞庫讀音鍵、方向、起點、格子、提示、假名草稿及判分。進入檢查詞庫、交叉合法性與作答一致性。首次完整作答用既有 `Learn.record`，同題重試不重記。提示後答對列自評，過關只領一次 `crossword:<程度>` |
| `counter.runs[情境]`、`counter.last[情境]` | 保留目前選擇與上一輪完整的三句回答及時間。可重聽並點詞加卡，過關用 `counter:<情境>` |
| `learn[id].card` | 儲存時間和單字快照，沿用既有 Learn ID。句子作為例句 `ex`，中文用 `exz`，原文寫法用 `exw`。移除只刪除這個欄位 |
| `lessons.progress[id]`、`lessons.live`、`lessons.last`、`lessons.next` | 各課的教學或練習位置、錯題、作答選項、假名類型與最近課程。過關用 `lesson:<id>`，完成後才移除這課的暫存進度 |
| `lessons.match` | 記住最近一局本課配對的題目、右欄順序和已配對位置。只給首次完成的活動獎勵 `lesson-match:<id>`，不推進課程、熟度或到期複習 |
| `growth` | 今日答對題數及完成活動分開統計。`total` 累計，`day`、`keys` 依本機日期去重。舊存檔的造型欄位不再使用，不清除舊資料 |
| `cleared['biz:<單元id>']`（單元星數）、`cleared['biz:r:<文章id>']`（商務閱讀星數） | biz.js（C） |

`trip.level` 也由 profile 同步（zero→K0）；舊旅程不再有「新開始／切換難度」。
migrate 也會修正型別：`xp` 非有限數字→0（負數→0）、`cleared` 是陣列→`{}`。

## 返回鍵
頂列 `#backBtn` 是全站**唯一**返回鍵（首頁不顯示、不佔位）；各頁內容區不要再放 ← 按鈕。

## 路由一覽
底部五個入口依序為首頁、課程、辭典、練習、影音。首頁可直接放大字，其他主頁右上可查字，已設程度時可開「我的」。求助固定在最右邊。課程含五十音、文法、日檢、旅遊和商務。影音含影片、歌曲和文章。接龍和店員對話可從練習進入，旅遊也能直接對話。首頁與練習都有五十音、地圖、遊戲、工具，連續切換常用功能會保留回到原頁的途徑。捷徑傳入 `quick`，載入和失敗畫面保留其他捷徑。換頁前的舊請求完成時，不得重畫當前頁。進五十音後按「假名表」會定位到標題，跨科可回到原來的上課位置。離線下載在設定，3D 心智圖在辭典的「顯示」。

| 路由 | 模組 | 說明 |
|---|---|---|
| `home`（nav 1） | home.js、encounter.js | 首頁可直接學「あ、い、う」、試玩日語遊戲、查單字或找旅行常用句。自選課程才需挑目標與程度。已設定時先顯示今日下一步與複習入口，其他功能可展開 |
| `today` | home.js | `Learn.prepare(goal, size)` 產生新學與到期題組。接續時沿用當日該程度與課程的題序。`Learn.dueCount()` 為全部到期數，每輪最多 15。學習量可另在設定調整 |
| `settings` | home.js | 設定頁：學習目標（最上面）、程度、目的、外觀、語音、其他、清除 |
| `path`（nav 4）、`path-unit` | path.js、lessons.js | 五科課表、推薦下一課、選其他課、原有單元練習。文法和日檢可用 `{tab,lv}` 瀏覽 N5 到 N1，不更改個人程度 |
| `lesson` | lessons.js、data/course-practice.js、lesson-notes.js、lesson-room.js、lesson-match.js、lessons.css | `{tab,id,lv}` 從原課程教材組成分段教學、試題與解說。88 個 N5 填空依原始文法例句選字。同一單元的配對遊戲使用 `match:true`。課程可選擇切換至對話、手寫、字卡、講義與地圖 |
| `act` | activity.js | 活動框架 `{steps, title, back, next, lv}`；結算 `Activity.endScreen`。`App.showResult` 用同一套版面 |
| `play`、`event` | world.js、world-quest.js | `{map:1}` 選地區，`{studyShop:旅遊課ID}` 顯示同類店家，`{r,d}` 走進街區，`{r,d,s}` 直接進店。可點路面，或讓地圖取得焦點後用方向鍵行走。`world.pos` 記住各街區位置 |
| `games`（nav 3）、`game` | games.js | 可直接開啟日語接龍、日語填字、和店員對話，也可用本課或我的字卡配對。點餐、收銀、聽寫支援不限時與靜音看題。遊戲中顯示題目文字不重置輸入或付款金額 |
| `chain` | chain.js、chain-play.js、play.css | 按程度與已學狀態從詞庫挑選可接續的名詞，每題列出 2–4 個中文提示。一局 3–7 題。接受平假名、片假名與半形片假名。看答案或首次答錯只記一次，聽提示答對列為練習 |
| `crossword` | word-cards.js、chain.js、crossword.js、crossword-play.js、crossword.css | 共用分級名詞與假名正規化，填字可用「ん」結尾。入門至 N1 依序為 3、4、5、5、6、6 詞。點格或題目可切換，答對的交叉格固定。支援平假名、片假名、半形片假名與 IME。可從練習、遊戲、功能搜尋進入 |
| `counter` | shop-scene.js、counter-scenes.js、counter.js、shop-scene.css、play.css | 14 個情境各有 3 次選擇，兩個回答都成立，後續問句與結果依選擇而變。今日旅遊優先續上次沒說完的情境。可開啟「我說過的話」與地圖商店的句子 |
| `partner` | partner.js、theme.css | 從首頁、我的或練習結果開啟。顯示今天答對、完成活動、累計成果和每日目標 |
| `songs`、`song` | songs.js、link-import.js | 網址匯入在匹配不明時顯示歌手、曲長和時間軸狀態供選擇。也可匯入音檔、純歌詞或 LRC。純歌詞可逐句讀，沒有播放不計聽過 |
| `read`、`read-article` | reader.js、daily-news.js、news-lesson.js、data/news-practice.js | 每日短文、新聞導讀、網址和貼文，支援段落接續、查詞與收藏 |
| `lookup`（nav 2） | lookup.js | 查：先出單字（含變化形還原，例：食べました→食べる；常用詞補充），再地名、文法、句子、外來語、歌曲 |
| `kb`、`kb-page`、`tree`、`mind3d` | kb.js、mind-tree.js、mind-space.js | 辭典、相依樹與 3D 圖共用文法及變化資料。同一關係以先修或後續優先，再列相關。圖和清單切換保留焦點。`#mind3d` 可直接開圖，舊 `mind` 入口仍保留 |
| `phrasebook` | phrasebook.js | 旅遊手冊：常用句、緊急、大字給店員看 |
| `review`、`cards` | review.js、practice.js | 到期複習沿用既有 SRS。字卡牌組含「我的字卡」`{deck:"saved"}`，可翻面、滑動、移除與用自己的字出題 |
| `challenge`、`challenge-play` | challenge.js | 日檢挑戰：JLPT 題型（漢字讀音題放進句子並畫線） |
| `biz`、`biz-unit`、`biz-read` | biz.js | 商務閱讀（學習 › 商務或職場首頁）；單元流程 `{id}` |
| `boot`、`boot-play` | drill.js | 聽力特訓（入口在旅遊分頁） |
| `menu` | practice.js（＋town.js 的 TownAPI 元件） | 情境任務小遊戲 `menu {id, m}`（入口：場景單元的練習卡）；舊 `drill` 路由已刪 |
| `kana-guide`、`kana-drill`、`kana-quiz` | kana-guide.js、kana-lesson.js | 入門講義、50 音訓練表、假名測驗 |
| `me`（nav 5） | me.js | 分開顯示日語程度、冒險等級、今天練過與已學會數。直接開啟不會清單、一般字卡、設定與備份 |
練習答錯一律 `Learn.record(item.id, 0, {src:'town'|'menu'|'boot'|'world', item})`（會進不會清單，與 `Tracker.add` 效果相同）。舊模組 trip、practice-map、stage、scene、town、quest、3D 心智圖已於 V3.11.0 刪除；存檔的 `trip`、`sit`、`sceneDone`、`mind` 欄位保留不讀。

## 狀況題格式（data/travel*.js）
`stop.events[難度]` 每題可用物件 `{ scene, prompt, translation, answers:[正解, ...干擾], explanation, reading? }`，或舊的位置陣列 `[scene, prompt, translation, answers, explanation, reading?]`（travel.js 的 `evObj()` 會轉換）。新資料請用物件格式。

## 句型分級（情境小遊戲 practice.js `reg()`）
N5／N4：〜ください・〜お願いします；N3：請求（〜お願いできますか、〜か教えてもらえますか）；N2：敬語（〜いただけますか、恐れ入りますが〜でしょうか），並加入失禮說法當干擾；N1：委婉（差し支えなければ〜お願いできますでしょうか、〜いただけますでしょうか）。

## XP 規則（全站統一）
首次過關依星數 10／15／20，首次三星再 +10；重玩刷新最佳星數只補差額；重玩沒進步給 3 XP（仍算當天有練）。
- 達成答題、過關、複習目標時立刻記錄與發放每日獎勵。重開不重發，三項完成另得 30 XP。
- 正分過關發出 `questcomplete`（`{id, stars}`）。同一天同一項作答或活動只計一次。收藏、看答案或自評不算獨立答對。保留每日任務、經驗、稱號和既有學習成果。

## CSS 與主題
- **外觀層 `css/theme.css`（V3.52.0）**：全站的樣子都寫在這一份，`<link id="themeCss">` 永遠排在最後（延遲載入的 css 會插在它前面）。改外觀先改這裡，不要再回頭改各頁的 css。規則：白底黑字、清單不加外框和陰影、每頁一顆黑色主按鈕（`.cta`）、分頁 `.tabl`、篩選 `.flt`、清單列 `.row`／`.wr`。
- **級數直線 `Learn.bar(lv, id, {k, pct, label})`**：單字、文法、影片、文章左邊的直線。顏色＝級數，塗滿的高度＝熟度（沒學過 0、還不會 1/3、還不熟 2/3、記住了全滿），`aria-label` 會寫出級數和熟度。清單不再放星等和 N 標籤；直線不拿來做別的用途。
- **封面 `App.pic(名稱)`（js/art.js）**：自製 SVG 插圖，不用表情符號，也不用別的 APP 的圖。
- **漢字讀音 `App.ruby(字, 讀音, 換行點)`**：讀音一律標在字的上方，任何頁面都不要再另外列一行、一欄或放進括號（題目本身就是在考讀音的除外）。只標漢字、數字、英文字母；標不準的長句只顯示原文；輸出已做跳脫。要先藏起讀音，在外層加 `.no-rt` 或 `.t-noaid`。`App.showRoma()`：羅馬字只給零基礎或開「全部提示」的人看。由 `tools/test-ruby.mjs` 檢查。
- **辭典不左右滑（V3.52.1）**：`kb`、`kb-page`、`lookup`、`cards`、`phrasebook` 五頁的分類、篩選、表格都要排進手機寬度或換行，不准用 `overflow-x:auto`。
- 色票、字級、間距全在 `css/tokens.css`：`<html data-theme="light|dark"(未設＝跟隨系統) data-palette="coral|sakura|matcha|ocean|lavender|mono" data-fs="l|xl">`。
- 變數：`--bg --card --chip --text --muted --line --line2 --pri --pri-d --pri-t --acc --acc-d --acc-t --gold --on-gold --on-pri --on-acc --on-pri-2 --ok --warn --err --ok-t --err-t --warn-t --r --r-s/m/l/pill --shadow --shadow2 --shade --scrim --font --n5..--n1 --nx --on-n`；字級 `--fs-xs/sm/md/lg/xl/2xl`（13/14/16/18/22/28px，隨 data-fs 縮放）；間距 `--sp-1..6`（4/8/12/16/24/32）。
- 場景插畫：`--sc-sky --sc-ground --sc-water --sc-grass --sc-tree --sc-road --sc-bld…`（分淺深）；看板 `--sg-*`、彩帶 `--fx1..6`（固定色）。
- **CSS 與 JS 內 HTML 不得寫死色碼**（插畫 SVG 內部例外，底色／文字／框線仍用變數）。答對用 `--ok`、答錯用 `--err`，不要用主色當錯誤色；主色底上的字用 `--on-pri`。
- 舊別名（`--ink --shu --ai --matcha --paper`…）在 app.css 指向新變數，新程式請直接用上面的名稱。
- 需要 JS 取色：`getComputedStyle(document.documentElement).getPropertyValue('--pri')`，並監聽 `themechange` 重繪。
- class 前綴：`hm-`（首頁）、`td-`（今日課）、`cl-`（經典練習）、`st-`（設定）、`ob-`（程度選擇）、`trip-`、`kn-`、`tg-`、`dr-`、`pb-`、`pc-`、`rv-`、`q-`、`t-`、`m-`、`g-`、`h-`。
- 觸控目標 ≥44px（pill、切換鈕、分頁鈕 min-height 44px）；最小字級 13px（`--fs-xs`，含底部導覽標籤、頂列 🔥/Lv、`.lv-b`、`.track-btn`）。
- 開關型按鈕（`aria-pressed`）：開＝實心主色 `--pri`＋「✓」，關＝外框（虛線），兩者要一眼分得出。

## sw.js 快取規則
網路優先（4 秒逾時）、失敗才用快取；只快取同網域且 `r.ok` 的回應。**安裝（3.29.0 起）**：外殼 `FILES` 必須全部存好才算安裝成功；手冊＋緊急句 `TRAVEL` 盡量存；舊版快取裡已下載的檔案依 `offline-manifest.json` 雜湊「沒變就複製、變了就重抓」搬到新版，必要檔案失敗時只移除本次新建的快取。同一版號的本機試用更新也保留原有快取。成功後才啟用並刪舊快取。`FIRST` 另外預存課程、地圖、分詞與遊戲，安裝時選用檔案失敗不擋主程式。標頭 `x-jpq-cache-only` 只讀快取（📥 離線準備逐檔核對用）。**改了 js／css／data 要跑 `node tools/build-offline-manifest.mjs`**（`tools/test-offline.mjs` 檢查清單最新、外殼與 index.html 用到的檔都在清單內）。改版請依下方「版本編號」更新 `VERSION`。

## 版本編號（2026-11-22 起，格式 VX.X.X）
- 唯一來源：`js/core.js` 的 `APP_VERSION`（例 `'3.2.3'`，`App.VERSION` 讀取）；`sw.js` 的 `VERSION` 寫成 `'jpq-v' + 同一版本`。`node tools/check-version.mjs` 檢查兩邊一致、格式正確。
- 顯示：設定頁最下方「日語冒險・版本 V3.2.3」。
- 每次**發布（推送上線）**才升版，同一次發布只升一次：
  - **主版號 X.0.0**：導覽或整體架構大改（V1＝第一階段，V2＝第二階段 4 鈕導覽，V3＝樹狀導覽）。
  - **次版號 X.Y.0**：新功能、新頁面、整批評審修正（P0／P1）。
  - **修訂號 X.Y.Z**：小修、文字、樣式、複測小問題（P2）。
- 舊快取名稱 `jpq-v54` 以前的流水號對照：v48＝V3.0.0、v49＝V3.0.1、v50＝V3.1.0、v51＝V3.1.1、v52＝V3.2.0、v53＝V3.2.1、v54＝V3.2.2。

## 資料來源（2026-11-24 起，必守）
- **只用開放資料**：內建資料與執行時連線只能用開放授權（CC0、公有領域、CC BY、CC BY-SA、MIT、Apache-2.0、BSD、Unlicense）或本站自編的來源。禁止任何需另外授權、付費、金鑰、會員登入的資料來源（新聞網站、歌詞網站、平台 API、代讀服務）。
- **多管道**：同一種知識至少給兩條開放管道（例：詞卡附維基詞典、維基百科、Tatoeba 連結；新聞有維基百科「最近の出来事」與維基新聞）。本站自編內容以 CC BY-SA 4.0 釋出。
- 新來源先登記在 `docs/資料來源.md`，並通過 `node tools/check-sources.mjs`（網域白名單、資料檔登記、vendor 授權檔、CC BY-SA 檔頭）。
- 使用者自己貼的文字、歌詞、影片網址只存在使用者裝置，不上傳、不散布。
- 唯一例外（使用者指定保留）：YouTube 嵌入播放與 oEmbed 取標題。

## 內容資料庫（2026-11-26 起，V3.7.1）
- **唯一來源**：`db/japanese.sqlite`（schema `db/schema.sql`）。`data/mind/lex-n*.js`、`grammar.js`、`data/reading/dict-news.js`、`dict-fill.js`、`dict-big-*.js`、`senses.js`、`kanji.js`、`data/loan.js`、`data/reading/lyric-lex.js`（另讀 `tools/src/lyric/`）由 `tools/db-export.mjs` 產生，**不要手改**（檔頭寫「自動產生（db/japanese.sqlite → tools/db-export.mjs）」）；手改的檔，套用時會被擋下不覆蓋。
- 改內容：管理後台 `node tools/admin/server.mjs`（只綁 127.0.0.1:8790，不進網站、不進 sw.js）→「套用到 data/」→ 升版。後台可編輯、新增詞彙／文法、加入／移出／換詞表（＝換 JLPT 等級）、停用、審核，所有修改寫進 `change_log`。
- 前端格式不變：檔名、全域變數、欄位順序、Learn ID 都和以前相同；後台新增的列接在檔案最後。改詞彙字面會改到 Learn ID（後台會提醒）；文法 Learn ID 凍結。
- 場景、旅程、商務、部分閱讀教材、字卡、五十音與 world/index.js 等原樣輸出。新增教材 JS 時，先在 `tools/db-import.mjs` 的 `dataFiles` 登記來源。匯出會對照 `data/**/*.js` 和 `kana-data.js`，漏檔、多檔、內容不同都會使驗證失敗。
- 更新原樣教材前，先備份完整資料庫與教材。`node tools/db-import.mjs --db <全新路徑>` 可建立對照庫。空白對照庫沒有既有的延伸詞典、修改歷程和審核資料，不能拿來取代正本。不要用 `--force` 消除未套用變更。
- V3.56 舊庫的活用、手冊、店員特訓和缺少的教材可用 `node tools/db-sync-materials.mjs --db <既有庫副本> --source <對照庫>` 演練。預設回滾，核對後加 `--apply` 在副本增量合併。原始批次保留在 `history/<sha256>/`，舊 ID 和非空讀音不改。此工具只處理已知的相容擴充，遇到改寫或衝突先核實差異。
- 先在隔離目錄用 `node tools/db-export.mjs --db <既有庫副本> --out <驗收目錄> --verify --test` 比對。若有差異，逐項核對原件並在副本完成同步、重驗，再更新正本。`--out .` 完整套用成功才更新 `last_apply_at`。`--only` 只更新指定檔案的雜湊，不能清掉整批待辦。
- 審核清單：`node tools/db-check.mjs` → `db/reviews.csv`（人工決定寫回 CSV，重建後自動套回）。
- 舊的 `tools/src`、`tools/annot/out`、`tools/loan-src` 與原建置程式已封存（`tools/legacy/`，見 README），不要再改。
- 發布前跑 `node tools/test-db-materials.mjs` 核對來源、活用與句子關聯，再跑 `node tools/db-export.mjs --verify --test` 比對資料物件、檔案位元組及延伸詞典，並用實際匯出的教材執行 3 支 check 和 10 支測試。教材變更後重建並檢查離線清單。
- 第 6、7 階段（V3.8.0）新增的資料檔（格式不得改成破壞性）：
  - `data/mind/grammar-ex.js`（知識庫文法頁「更多例句」「易混淆比較」、日檢挑戰替代例句優先用本條的其他例句；缺檔照常運作）：`MIND.GEX = {文法 id: [[日文, 中文], …]}`（每條文法 ex 之外的例句，現在每條共 3 句）、`MIND.GCMP = [[文法 id A, 文法 id B, 差別說明], …]`（易混淆比較）。
  - `data/quiz-bank.js`：`window.QUIZ_BANK = [{id, lv, k, ask, q|say, zh?, opts, ans, ref?, exp?}]`，由 `node tools/quiz-freeze.mjs` 用 `js/challenge.js` 產生後固定（固定亂數種子），供逐題審核；前端不載入。
  - `data/learn-alias.js`：`window.LEARN_ALIAS = {舊 Learn ID: 新 Learn ID}`。後台改詞彙字面／讀音時自動寫入；`js/learn.js` 啟動 3 秒後載入，把存檔裡舊 ID 的進度搬到新 ID（`Learn.migrateAlias()`），`Learn.idOf` 也會把舊 ID 換成新的。文法別名照舊放 `grammar.js` 的 `GALIAS`。
  - `data/phrasebook-data.js`：`window.PHRASEBOOK_DATA = {MUST, EMER, SYN}`（旅遊手冊必備句、緊急句、同義詞，從 js/phrasebook.js 移出；`Phrasebook.MUST／SYN` 對外不變）。
  - `data/reading/dict-big-1..4.js`：大詞庫分 4 片（完整模式依序載入，每片載完就先建好斷詞），4 片依序合起來＝原本的 dict-big.js。
- 備份（V3.8.0）：檔案／分享備份格式 `{app, v:2, t, state, idb}`，`idb` 是 IndexedDB 裡除存檔備援以外的全部資料（自己匯入的文章、歌曲）；還原時一併寫回。備份碼仍只含 state。
- 整批加內容：`node tools/db-batch.mjs <檔.jsonl>`（op：gex 文法例句、gcmp 易混淆比較、kanji 漢字字義），寫 change_log，新內容一律待審核；`db-check` 規則 Q26 列出第 6 階段新增、待人工審核的內容。

## 自我檢核
1. `node -e "new Function(require('fs').readFileSync(檔案,'utf8'))"` 檢查語法；`node tools/check-sources.mjs` 檢查資料來源。
2. node 載入資料檔確認筆數與欄位。
3. 瀏覽器跑（375px，6 主題×淺深色）：首頁 → 入門一局 → 地圖一站 → 結果 → 不會清單 → 手冊。

## 知識庫 kb ＋ 相依樹 tree（C）
- 主介面 `kb`（js/kb.js、css/kb.css，前綴 `kb-`）；`App.go('kb-page', {id})`，id 可為 `w:N5:12`／`gram:〜ます`／`cj:te`。舊 `mind` 路由＝轉址（帶 focus → `tree`，其餘 → `kb`）。
- 相依樹 `tree`（js/mind-tree.js，樣式在 kb.css，前綴 `mt-`）：只需 data/mind/{conj,grammar}.js；子節點第一次展開才產生。
- 狀態改走 Learn（見「學習進度 Learn」）：`M.ST = Learn.mindST()`；`jpq.mind.v1` 不再寫入。視圖設定 `jpq.kb.v1`；lex 列新增第 8 欄 core。
- 全域 `MIND`：`LEVELS`、`WH`（人事時地物＋狀、虛）、`SCENES`（18 個生活場景）、`SUB`（旅遊場景 → 生活場景）、`POS`、`GRP`、`GCAT`、`CONJ`／`conjugate(動詞, 類別)`／`adjForms`、`gram[]`、`GROUPS`、`lex.N5…`。
- 詞彙列：`[jp, kana(同 jp 時空字串), zh, pos, grp, wh, 'sc1,sc2,…']`，第一個場景是主場景。加入不會清單用 `word:<jp>`。
- 文法：`{id:'gram:<句型>', pat, lv, ord, zh, conn, ex:[日,中], cat, wh, sc[], conj[], pre[], rel[], note?}`；`pre` 只指向 `ord` 較小的文法。
- 資料來源與修改方式：`docs/資料來源.md`、本檔「內容資料庫」（lex／grammar 由資料庫產生，勿手改）。

## 冒險世界（路由 `play`、`event`；首頁改由 home.js，`World.home` 不再使用）
可直接從「和店員對話」選情境。日本地圖另供自由探索，五個地區、街區與店家沿用原本的資料。
- 資料：`data/world/index.js`（`WORLD.LEVELS`、`WORLD.regions[{id,x,y,need,files,order}]`、`WORLD.pack(region,{districts,shops})`）；各地區檔 `data/world/*.js`。格式見 `docs/世界資料格式.md`，改完跑 `node tools/check-world.mjs`（0 錯誤才算完成）。
- **第 8 階段起（V3.8.0）**：`data/world/` 的各地區資料包（index.js 以外）由內容資料庫產生，**不要手改**；在管理後台「冒險世界」改店家與街區（名稱、說明、小提示、商品），再「套用到 data/」，套用時會自動跑 `check-world`，0 錯誤才算完成。匯出只重寫真正改過的值，其餘原文（註解、排版）照舊。新增或刪除店家、街區，以及 `index.js`（地區、等級）目前仍要手改後執行 `node tools/db-import.mjs` 收回資料庫。
- 引擎：`js/world.js`（地圖、店內流程：store 拿商品→收銀台；eat 入座→菜單→叫店員→上菜→櫃台結帳；service 櫃台辦手續；自由對話組句）、`js/phrase.js`（`Phrase.make/check/count/yen/spoken/INTENTS`，依程度 N5–N1 換禮貌層級）、`js/world-quest.js`（委託板、問路、狀況題、日本地圖 `World.japan(el)`、首頁 `World.home(el)`、御朱印 `World.goshuin()`）。
- 對外：`window.World = { st, lv, li, showKana, showZh, loadRegion, loadEvents, regionOf, pickLevel, Q, tx, item, X, japan, goshuin, home, stampCount, missionsOf, progress }`。
- 存檔 `App.state.world`：`lv` 程度（N5–N1）、`stamps[店id]={r,i,n,t}` 御朱印、`dex[店id]=[商品索引]` 圖鑑、`zones[店id]='A,B'` 走過的區域、`pos[街區id]=[x,y]`、`spots['街區:key']=1` 打卡、`last[地區]=街區id`、`at={r,d,s,label}` 繼續冒險位置。
- 委託星數用 `App.state.cleared['w:<店>:<委託>']`，問路用 `w:<街區>:route`。完成購物、用餐或辦好手續即留旅程印章，首次獎勵 10 XP。選取已取得的章可按店家篩選 `world.cards`、複習句子及重訪。
- 樣式 `css/world.css`：前綴 `wd-`（地圖、面板）、`jp-`（首頁、日本地圖）、`ev-`（狀況題）。
- 舊旅程 `travel.js` 的路由改名為 `trip`，不再是入口。


## 第二階段：路線、活動框架、查／我的（2026-11-19）
完整規格見 `docs/評審v10/00-第二階段契約.md`。
- `js/activity.js`＋`js/activities/{flashcard,choice,wordbank,listen}.js`：`Activity.run/session/register`，活動只呼叫 `ctx.mark(item, grade)`，由 runner 統一 `Learn.record(id, grade, {src, item, type})`；路由 `act`（參數 `{type, ids|items, params}` 或 `{steps, title, back, next, lv}`）。shop 步驟用 `World.shopSim`。
- `js/path.js`：`Path.units(goal,{lv})`、`Path.unit(id)`、`Path.loadUnit(id)`、`Path.nextUnit(goal)`、`Path.prepare(goal)`；路由 `path`（參數 `{tab}` 或 `{goal}`）、`path-unit`。旅遊 14 場景包、日檢 N5–N3 單元＋模擬考、五十音 12 單元（唯一五十音入口）、商務 8 單元、歌曲新聞入口卡。
- `Learn.queue`：非歌曲／五十音目的的新學優先取 `Path.nextUnit(goal)`；`Learn.prepare` 先 `Path.prepare`。
- `js/lookup.js` 負責工具搜尋、查詞、文法、敬語及字卡入口。`js/me.js` 負責學習統計、成就、複習及備份入口。
- `World.shopSim(el,{shop,goal,items})`、`World.shopsByType()`、`World.shopPhrases(id)`、`World.loadShop(id)`。
- 回歸測試：`node tools/test-romaji.mjs`、`node tools/test-jptext.mjs`、`node tools/test-activity.mjs`、`node tools/check-world.mjs`。

## 歌詞翻譯系統（V3.37.0 起）
- `data/reading/lyric-lex.js`（`window.LYRIC_LEX`）由 `node tools/export-lyric-lex.mjs` 從 `db/japanese.sqlite`＋`tools/src/lyric/`（`words.txt` 補充詞、`colloquial.tsv` 口語縮寫、`sense-rules.tsv` 上下文挑義項）產生，不要手改；`--check` 檢查是否過期。歌曲頁延遲載入。
- `JPText.lyricLex()`：載入並登記補充詞（含讀音鍵，片假名寫法 ジャマモノ→邪魔者 也查得到）、口語縮寫（やな＝嫌な、とこ＝ところ）、規則（寿命の通りに＝按照、君は抜けてる＝迷糊）；規則結果寫在 token 的 `glx`／`ctx`。`JPText.senses` 先用 `LYRIC_LEX.senses`（資料庫全部義項）。
- `js/lyric-zh.js`（`window.LyricZh.line(jp, tokens)` → `{zh, src}`）：整句中文。`src`：`pair` 與站內雙語例句相同、`mix` 部分分句相同、`auto` 依上下文拼句。**不連外部翻譯服務**。畫面標「自動」，手填 `zh` 一律優先、標「手填」。
- `reader.js` 文法詞（`part|aux|cop`）顯示灰色短中文 `.rd-gram`；閱讀與歌曲顯示列新增「文法詞」開關（偏好鍵 `g`，預設開）。
- 回歸測試：`node --max-old-space-size=2048 tools/test-lyric.mjs`。
