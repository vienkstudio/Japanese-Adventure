/* =========================================================
   五十音講義與訓練（V3.56.0 改成 App 自己的頁面；以前是把 日文講義.html、50音訓練表.html 塞進來，和字卡、小考重複）
   路由 kana-guide（講義）{s?:0-7, then?:'today'|unit id}：8 節，一次一節；每節有「練這一節」
        kana-drill（訓練）{m?:'write'|'print', then?}：先選文字和範圍，再選認字卡、小考、手寫、練習紙
   單字插圖用 js/wash.js；資料是 kana-data.js；手寫的底字用 data/stroke/（KanjiVG，js/stroke.js）
   初學者引導 window.KanaPrep：
     done() -> 講義與訓練都看過（App.state.kanaPrep = {guide, drill, skip, read, pos}）
     need() -> 初學者且講義、訓練沒看完（V3.38.0 C4）；gate() -> 分行單元的先行提示；mini() -> 兩張小卡；bind(el, then) 綁定按鈕
   日文講義.html、50音訓練表.html 留著給以前存的連結用，App 內的連結都改到這裡。
   ========================================================= */
(function () {
  'use strict';
  const esc = App.esc;
  const st = () => { const S = App.state; if (!S.kanaPrep || typeof S.kanaPrep !== 'object') S.kanaPrep = {}; return S.kanaPrep; };
  const KanaPrep = {
    state: st,
    done: () => { const s = st(); return !!(s.skip || (s.guide && s.drill)); },
    // V3.38.0 C4 使用者決定：初學者（還沒學過任何假名、也沒看完講義與訓練）先看講義、訓練才進分行練習；可按「我已經會了」跳過
    need: () => { if (KanaPrep.done()) return false; const L = window.Learn; return !(L && L.kanaLearned && L.kanaLearned().length); },
    gate() { return `<div class="kp-gate panel"><p><b>第一次學五十音：先看講義，再做訓練</b></p><p class="muted">講義用圖和諧音帶你認字，訓練練筆順與發音，看完再進分行練習。</p><div class="kp-mini"><button type="button" class="btn primary" data-kp="guide">先看講義</button><button type="button" class="btn" data-kp="drill">五十音訓練</button></div><button type="button" class="btn ghost sm" data-kp="skip">我已經會了，直接練習</button></div>`; },
    mark(k) { st()[k] = Date.now(); App.save(); },
    mini() { return `<div class="kp-mini"><button type="button" data-kp="guide">講義</button><button type="button" data-kp="drill">訓練</button></div>`; },
    bind(el, then, onSkip) {
      el.querySelectorAll('[data-kp]').forEach(b => b.onclick = () => {
        const k = b.dataset.kp;
        if (k === 'skip') { KanaPrep.mark('skip'); return onSkip ? onSkip() : App.render(); }
        App.go(k === 'guide' ? 'kana-guide' : 'kana-drill', then ? { then } : {});
      });
    }
  };
  window.KanaPrep = KanaPrep;
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a[href]'); if (!a) return;
    const h = decodeURIComponent(a.getAttribute('href') || '');
    const to = h === '日文講義.html' ? 'kana-guide' : h === '50音訓練表.html' ? 'kana-drill' : '';
    if (to) { e.preventDefault(); App.go(to); }
  });

  /* ---------------- 內容 ---------------- */
  // 每個假名一個例子（詞, 念法, 中文, 圖）：平假名用日本原有的詞，片假名用外來語
  const W = s => Object.fromEntries(s.trim().split('\n').map(l => { const a = l.trim().split(/\s+/); return [a[0], a.slice(1)]; }));
  const EX = W(`あ あめ 雨 rain
い いぬ 狗 dog
う うみ 海 sea
え えき 車站 train
お おかね 錢 money
か かさ 傘 umbrella
き き 樹 tree
く くつ 鞋子 shoe
け けむり 煙 fire
こ こども 小孩 child
さ さかな 魚 fish
し しお 鹽 salt
す すし 壽司 sushi
せ せんせい 老師 man
そ そら 天空 cloud
た たまご 蛋 egg
ち ちず 地圖 map
つ つき 月亮 moon
て て 手 hand
と とり 鳥 bird
な なつ 夏天 sun
に にく 肉 meat
ぬ ぬの 布 towel
ね ねこ 貓 cat
の のみもの 飲料 bottle
は はな 花 flower
ひ ひ 火 fire
ふ ふね 船 ship
へ へや 房間 bed
ほ ほん 書 book
ま まど 窗戶 window
み みず 水 water
む むし 蟲 bug
め め 眼睛 eye
も もみじ 紅葉 leaf
や やま 山 mountain
ゆ ゆき 雪 snow
よ よる 夜晚 moon
ら さくら 櫻花 sakura
り りんご 蘋果 apple
る くるま 車 car
れ れきし 歷史 castle
ろ おふろ 浴缸 bath
わ わふく 和服 kimono
を みずをのむ 喝水 water
ん でんしゃ 電車 train
ア アイス 冰淇淋 ice
イ イヤリング 耳環 ring
ウ ウイスキー 威士忌 beer
エ エアコン 空調 fan
オ オレンジ 柳橙 fruit
カ カメラ 相機 camera
キ キー 鑰匙 key
ク クリスマス 聖誕節 gift
ケ ケーキ 蛋糕 cake
コ コーヒー 咖啡 cup
サ サッカー 足球 ball
シ シャツ 襯衫 shirt
ス スカート 裙子 dress
セ セーター 毛衣 coat
ソ ソース 醬汁 salt
タ タクシー 計程車 taxi
チ チケット 票 ticket
ツ ツアー 旅行團 luggage
テ テレビ 電視 tv
ト トイレ 廁所 toilet
ナ ナイフ 刀子 knife
ニ ニュース 新聞 news
ヌ ヌードル 麵 noodle
ネ ネット 網路 pc
ノ ノート 筆記本 book
ハ ハム 火腿 meat
ヒ ヒーター 暖爐 fire
フ フルーツ 水果 apple
ヘ ヘッドホン 耳機 music
ホ ホテル 飯店 building
マ マスク 口罩 ill
ミ ミルク 牛奶 milk
ム ゲーム 遊戲 game
メ メール 郵件 mail
モ メモ 便條 paper
ヤ タイヤ 輪胎 car
ユ ユニフォーム 制服 shirt
ヨ ヨット 帆船 ship
ラ ラーメン 拉麵 noodle
リ リボン 緞帶 gift
ル ルール 規則 law
レ レシート 收據 receipt
ロ ロッカー 置物櫃 box
ワ ワイン 葡萄酒 beer
ン パン 麵包 bread`);
  const LIKE = [
    ['シツ', 'シ shi 的短筆畫由下往上排，最後一筆往上挑；ツ tsu 的短筆畫橫著排，最後一筆往下撇。'],
    ['ソン', 'ソ so 最後一筆由上往下撇；ン n 最後一筆由下往上挑。'],
    ['ぬめ', 'ぬ nu 尾巴有一個圈；め me 沒有圈。'],
    ['ねれわ', 'ね ne 尾巴打圈；れ re 尾巴往外翹；わ wa 尾巴往內收。'],
    ['るろ', 'る ru 尾巴有圈；ろ ro 沒有圈。'],
    ['さち', 'さ sa 上面有一橫一斜，肚子開口朝左；ち chi 像數字 5，肚子朝右。'],
    ['はほ', 'は ha 右邊一橫；ほ ho 右邊兩橫，而且直線不超出上面那一橫。'],
    ['クタケ', 'ク ku 最簡單；タ ta 中間多一點；ケ ke 右邊的橫線往外伸。'],
    ['ウワフ', 'ウ u 頭上有一點；ワ wa 左邊有一短豎；フ fu 只有一筆。']
  ];
  const LIFE = [['こんにちは', 'konnichiwa', '摳你雞哇', '你好（白天）'], ['おはよう', 'ohayō', '歐哈腰', '早安'], ['こんばんは', 'konbanwa', '摳棒哇', '晚安（見面時）'], ['おやすみ', 'oyasumi', '歐呀斯咪', '晚安（睡前）'], ['ありがとう', 'arigatō', '阿哩嘎多', '謝謝'], ['すみません', 'sumimasen', '斯咪媽線', '不好意思、對不起'], ['はじめまして', 'hajimemashite', '哈基妹媽西貼', '初次見面'], ['よろしく', 'yoroshiku', '喲囉西哭', '請多指教'], ['さようなら', 'sayōnara', '撒喲娜拉', '再見'], ['いただきます', 'itadakimasu', '衣塔搭 ki 媽斯', '我開動了'], ['おいしい', 'oishii', '歐衣西～', '好吃'], ['かわいい', 'kawaii', '卡哇伊～', '可愛'], ['だいじょうぶ', 'daijōbu', '呆久～不', '沒問題'], ['はい', 'hai', '嗨', '是'], ['いいえ', 'iie', '衣～欸', '不是'], ['いくらですか', 'ikura desu ka', '衣哭拉爹斯卡', '多少錢？'], ['トイレはどこですか', 'toire wa doko desu ka', '偷衣勒哇兜摳爹斯卡', '廁所在哪裡？']];
  const NUMS = [['いち', '1', '衣七'], ['に', '2', '你'], ['さん', '3', '桑'], ['よん', '4', '用'], ['ご', '5', '勾'], ['ろく', '6', '摟哭'], ['なな', '7', '那那'], ['はち', '8', '哈七'], ['きゅう', '9', 'Q'], ['じゅう', '10', '啾～']];
  const PLAN = [['第 1 天', 'あ・か・さ行', '15 個字，看圖念，每字手寫 3 次'], ['第 2 天', 'た・な・は行', '先複習昨天的，再學 15 個'], ['第 3 天', 'ま・や・ら・わ行・ん', '平假名學完，做一次小考'], ['第 4 天', '濁音、半濁音、拗音', '記規則，不用重背字形'], ['第 5 天', '片假名 ア～ノ', '對照平假名學'], ['第 6 天', '片假名 ハ～ン', '特別看長得像的字'], ['第 7 天', '總複習', '平假名、片假名混合小考，念生活用語']];

  const ja = (t, say, cls) => `<button type="button" class="ls-ja${cls ? ' ' + cls : ''}" lang="ja" data-say="${esc(say || t)}">${esc(t)}</button>`;
  const pic = k => `<span class="ls-pic">${App.wash ? App.wash(k) : ''}</span>`;
  const key = t => `<p class="ls-key">${t}</p>`;
  const words = L => `<div class="ls-words">${L.map(([j, z, k]) => `<button type="button" class="ls-word" data-say="${esc(j)}">${pic(k)}<b lang="ja">${esc(j)}</b><small>${esc(z)}</small></button>`).join('')}</div>`;
  const table = (head, rows, i0) => `<table class="ls-tb">${head ? `<tr>${head.map(h => `<th scope="col">${h}</th>`).join('')}</tr>` : ''}${rows.map(r => `<tr>${r.map((c, i) => i < (i0 || 0) ? `<th scope="row">${c}</th>` : `<td>${c}</td>`).join('')}</tr>`).join('')}</table>`;
  const eq = (...a) => `<p class="ls-eq" lang="ja">${a.map(x => /^[＋→＝]$/.test(x) ? `<i>${x}</i>` : `<b>${esc(x)}</b>`).join('')}</p>`;
  let ROW = { h: 0, k: 0 };
  function kanaRows(k) {   // 平假名、片假名：一次看一行，一個字一列（字、念法、聯想、例子的圖）
    const i = ROW[k], c = k === 'k' ? 1 : 0;
    return `<nav class="tabl" aria-label="選一行">${ROW_NAMES.map((n, x) => `<button type="button" data-row="${x}"${x === i ? ' class="on" aria-current="true"' : ''}>${n}</button>`).join('')}</nav>
      <ul class="ls-kl">${GRID[i].filter(Boolean).map(h => { const d = BY_HIRA[h], ch = d[c], e = EX[ch]; return `<li><button type="button" class="ls-k" data-say="${h}" aria-label="${ch}，${d[2]}，聽發音"><b lang="ja">${ch}</b><small>${esc(d[2])}</small></button>
        <span class="ls-kt"><b>念「${esc(d[3])}」</b><small>${esc(d[5 + c])}</small></span>${e ? `<button type="button" class="ls-ke" data-say="${esc(e[0])}">${pic(e[2])}<span lang="ja">${esc(e[0]).replace(ch, '<u>' + ch + '</u>')}</span><small>${esc(e[1])}</small></button>` : '<span class="ls-ke"><small>現在很少用</small></span>'}</li>`; }).join('')}</ul>
      <p class="ls-more">${i < GRID.length - 1 ? `<button type="button" class="btn sm" data-row="${i + 1}">看${ROW_NAMES[i + 1]}</button>` : ''}</p>`;
  }
  const allOf = L => [].concat(...L).filter(Boolean);
  // [標題, 內容, 練習要用的字（平假名）或特別項目]
  const SEC = [
    ['三種文字', () => `<p>一句日文裡，常常三種文字一起出現：</p><p class="ls-big" lang="ja">${ja('私はコーヒーを飲む', '私はコーヒーを飲む')}</p><p class="ls-sub">我喝咖啡。</p>
      ${table(['文字', '樣子', '用在哪裡'], [['平假名', ja('は・を・む', 'は、を、む'), '日本原有的詞、句子裡的助詞和詞尾'], ['片假名', ja('コーヒー'), '外來語、外國的人名和地名'], ['漢字', ja('私・飲む', '私、飲む'), '和中文很像，意思多半猜得到']], 1)}
      ${key('假名像注音符號，一個假名就是一個音。先學平假名，再學片假名。')}
      <p>「五十音」現在實際使用的清音是 46 個，每個音都有平假名、片假名兩種寫法。</p>
      <details class="ls-d"><summary>7 天學完的進度表</summary>${table(null, PLAN.map(r => [r[0], `<b>${r[1]}</b><br><small>${r[2]}</small>`]), 1)}<p class="ls-sub">每天 20 分鐘就好。照 App 每天 5 個字學，大約 10 天學完平假名，也可以。</p></details>`, () => GRID[0]],
    ['母音和拼法', () => `<p>日文只有 5 個母音，其他的音幾乎都是「子音＋母音」。</p>
      ${table(['字', '念法', '嘴形'], [['あ', 'a「啊」', '嘴巴張大'], ['い', 'i「衣」', '嘴角往兩邊拉'], ['う', 'u「屋」', '嘴唇放鬆，不要嘟起來'], ['え', 'e「欸」', '嘴巴半開'], ['お', 'o「喔」', '嘴唇收圓']].map(r => [ja(r[0]), r[1], r[2]]), 1)}
      <h3>子音加母音</h3>${table(['', 'a', 'i', 'u', 'e', 'o'], [['k', ...GRID[1]], ['s', ...GRID[2]], ['t', ...GRID[3]]].map(r => r.map((c, i) => i ? ja(c) : c)), 1)}
      ${key(`有五個字不照規則：${['し shi', 'ち chi', 'つ tsu', 'ふ fu', 'ん n'].map(x => `<span lang="ja">${x}</span>`).join('、')}。`)}`, () => GRID[0].concat(GRID[1])],
    ['平假名', () => `<p>點字聽發音，看聯想記字形，再看一個用到它的詞。</p><div data-kr="h">${kanaRows('h')}</div>`, () => GRID[ROW.h]],
    ['片假名', () => `<p>念法和平假名完全一樣，只是寫法比較直、比較硬。例子都是外來語，念念看像哪個英文字。</p><div data-kr="k">${kanaRows('k')}</div>`, () => ({ k: GRID[ROW.k] })],
    ['濁音・半濁音', () => `<p>加兩點，聲音變「濁」；は行加小圈，變成 p 的音。不用背新的字形。</p>
      ${eq('か', '＋', '゛', '＝', 'が')}${eq('は', '＋', '゜', '＝', 'ぱ')}
      ${table(['原本', '加了之後', '念法'], [['か行 k', 'がぎぐげご', 'g'], ['さ行 s', 'ざじずぜぞ', 'z（じ是 ji）'], ['た行 t', 'だぢづでど', 'd（ぢ ji、づ zu）'], ['は行 h', 'ばびぶべぼ', 'b'], ['は行 h', 'ぱぴぷぺぽ', 'p']].map(r => [r[0], `<span class="ls-run">${[...r[1]].map(c => ja(c)).join('')}</span>`, r[2]]), 1)}
      ${key('只有這四行會變。ぢ・づ 的發音和 じ・ず 一樣，平常多半寫 じ・ず。')}
      <h3>念念看</h3>${words([['たまご', '蛋', 'egg'], ['でんわ', '電話', 'phone'], ['かばん', '包包', 'bag'], ['てがみ', '信', 'mail'], ['ぼうし', '帽子', 'hat'], ['えんぴつ', '鉛筆', 'pencil']])}`, () => DAKU.map(k => k[0])],
    ['拗音・促音・長音', () => `<h3>拗音：兩個字念成一拍</h3><p>「い段」的字加上小寫的 ゃ・ゅ・ょ。</p>${eq('き', '＋', 'ゃ', '＝', 'きゃ')}
      ${table(null, [['大字', ja('きよう'), 'ki-yo-u，三拍（器用，手巧）'], ['小字', ja('きょう'), 'kyo-u，兩拍（今日，今天）']], 1)}
      <h3>促音：小 っ 停一拍</h3><p>小 っ 不發音，嘴巴先擺好下一個音的樣子，停一拍再念。</p>${table(null, [['沒有 っ', ja('きて'), 'ki-te，來'], ['有 っ', ja('きって'), 'ki-(停)-te，郵票']], 1)}
      <h3>長音：母音拉長一拍</h3>${table(null, [['短', ja('おばさん'), '阿姨'], ['長', ja('おばあさん'), '奶奶'], ['片假名', ja('コーヒー'), '用「ー」表示拉長']], 1)}
      <p>平假名的 えい 多半念成「欸～」，おう 念成「喔～」，例如 ${ja('せんせい')}、${ja('ありがとう')}。</p>
      ${key('多一拍、少一拍，意思就不一樣。念的時候可以一拍打一下手。')}
      <h3>念念看</h3>${words([['きっぷ', '車票', 'ticket'], ['おちゃ', '茶', 'tea'], ['りょこう', '旅行', 'luggage'], ['がっこう', '學校', 'school'], ['ぎゅうにゅう', '牛奶', 'milk'], ['びょういん', '醫院', 'hospital']])}`, () => YOON.map(k => k[0])],
    ['長得像的字', () => `<p>這幾組最容易看錯。先看差在哪裡，再做練習。</p><ul class="ls-like">${LIKE.map(([c, t]) => `<li><span class="ls-run">${[...c].map(x => ja(x)).join('')}</span><p>${esc(t)}</p></li>`).join('')}</ul>`, () => ({ like: 1 })],
    ['馬上用得到的話', () => `<p>先跟著念。諧音只幫你想起來，實際的音以播放的為準。</p><ul class="ls-say">${LIFE.map(p => `<li><button type="button" data-say="${esc(p[0])}"><b lang="ja">${esc(p[0])}</b><small>${esc(p[1])}・${esc(p[2])}</small><span>${esc(p[3])}</span></button></li>`).join('')}</ul>
      <h3>三個助詞念法不同</h3>${table(['寫', '念', '例子'], [['は', 'wa', ja('わたしは') + ' 我'], ['へ', 'e', ja('えきへ') + ' 往車站'], ['を', 'o', ja('みずを') + ' 水（受詞）']], 1)}<p class="ls-sub">只有當助詞時才這樣念；在一般的詞裡，は 還是 ha、へ 還是 he。</p>
      <h3>數字 1 到 10</h3><div class="ls-num">${NUMS.map(n => `<button type="button" data-say="${n[0]}"><b>${n[1]}</b><span lang="ja">${n[0]}</span><small>${n[2]}</small></button>`).join('')}</div>`, () => ({ life: 1 })]
  ];

  /* ---------------- 練習：認字卡 → 小考，和其他練習同一套（route act） ---------------- */
  const need = () => Promise.all([typeof KANA === 'undefined' ? App.loadScript('kana-data.js') : 0, App.wash ? 0 : App.loadScript('js/wash.js')]);
  const rowOf = h => BY_HIRA[h] || DAKU.concat(YOON).find(k => k[0] === h);
  const kItem = (h, kata) => { const k = rowOf(h); return Object.assign(k.length >= 9 ? App.kanaItem(k) : { id: 'kana:' + k[0], romaji: k[2], zh: '讀音 ' + k[2] + '（諧音：' + k[3] + '）', hint: '', source: '五十音' }, { type: 'kana', jp: kata ? k[1] : k[0], kana: kata ? k[1] : k[0] }); };
  const toH = c => (KANA.find(k => k[1] === c || k[0] === c) || [c])[0];
  function drill(what, title, back) {
    let items, pool, mode = 'kana';
    if (what.life) { items = LIFE.map(p => ({ id: 'p:' + p[0], type: 'phrase', jp: p[0], kana: p[0], zh: p[3], source: '五十音講義' })); pool = items; mode = 'mix'; }
    else if (what.like) items = App.shuffle(LIKE.slice()).slice(0, 4).flatMap(([c]) => [...c].map(x => kItem(toH(x), /[ァ-ヺ]/.test(x))));
    else if (what.mix) items = what.mix.flatMap(h => [kItem(h), kItem(h, true)]);
    else items = (what.k || what).filter(Boolean).map(h => kItem(h, !!what.k));
    if (!pool) pool = items.length >= 8 ? items : KANA.map(k => kItem(k[0], !!what.k));
    items = App.shuffle(items.slice()).slice(0, 10);
    App.go('act', { title, steps: [{ type: 'swipe', items, title: '認字' }, { type: 'choice', items, params: { mode, retry: true, pool }, title: '小考' }], back });
  }
  const bindSay = el => el.addEventListener('click', e => { const b = e.target.closest('[data-say]'); if (b && el.contains(b)) { el.querySelectorAll('.say').forEach(x => x.classList.remove('say')); b.classList.add('say'); App.speak(b.dataset.say); } });
  const load = (el, f) => { el.innerHTML = '<p class="center muted" style="margin:48px 0">載入中…</p>'; need().then(() => { if (el.isConnected) f(); }).catch(() => { if (el.isConnected) el.innerHTML = App.failHTML(); }); };
  const top = () => { try { window.scrollTo(0, 0); } catch (e) { } };

  /* ---------------- 講義 ---------------- */
  function guide(el, params) {
    params = params || {};
    const s = st(), n = SEC.length; s.read = (Array.isArray(s.read) ? s.read : []).filter(x => x < n);
    let i = Math.min(n - 1, Math.max(0, params.s != null ? +params.s || 0 : +s.pos || 0));
    const then = params.then ? { then: params.then } : {};
    const show = () => {
      if (!s.read.includes(i)) s.read.push(i);
      s.pos = i; if (i === n - 1) s.guide = s.guide || Date.now(); App.save();
      const last = i === n - 1;
      el.innerHTML = `<article class="kg ls"><div class="kg-prog" role="progressbar" aria-label="講義進度" aria-valuemin="1" aria-valuemax="${n}" aria-valuenow="${i + 1}"><i style="width:${Math.round((i + 1) / n * 100)}%"></i></div>
        <details class="kg-toc"><summary>第 ${i + 1} 節，共 ${n} 節</summary><ol>${SEC.map((x, k) => `<li><button type="button" data-k="${k}"${k === i ? ' class="on" aria-current="true"' : ''}>${esc(x[0])}${s.read.includes(k) ? '<small>看過</small>' : ''}</button></li>`).join('')}</ol></details>
        <h1>${esc(SEC[i][0])}</h1><div class="ls-b">${SEC[i][1]()}</div>
        <button type="button" class="btn block ls-try" data-try>練這一節</button></article>
        <div class="kg-next"><button type="button" class="btn" data-d="-1"${i ? '' : ' disabled'}>上一節</button><button type="button" class="btn primary block" data-d="1">${last ? '去做五十音訓練' : '下一節'}</button></div>`;
      el.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { i = +b.dataset.k; show(); top(); });
      el.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { if (last && b.dataset.d === '1') return App.go('kana-drill', then); i = Math.min(n - 1, Math.max(0, i + +b.dataset.d)); show(); top(); });
      el.querySelector('[data-try]').onclick = () => drill(SEC[i][2](), SEC[i][0], { route: 'kana-guide', params: Object.assign({ s: i }, then), label: '回講義' });
      const kr = el.querySelector('[data-kr]'); if (kr) kr.onclick = e => { const b = e.target.closest('[data-row]'); if (!b) return; ROW[kr.dataset.kr] = +b.dataset.row; kr.innerHTML = kanaRows(kr.dataset.kr); const on = kr.querySelector('.on'); if (on) on.scrollIntoView({ block: 'nearest', inline: 'center' }); if (b.classList.contains('btn')) kr.scrollIntoView({ block: 'start' }); };
      App.replaceEntry('kana-guide', Object.assign({ s: i }, then));
    };
    load(el, () => { bindSay(el); show(); });
  }

  /* ---------------- 訓練 ---------------- */
  const SET = { t: 'h', rows: [0] };   // t：h 平假名、k 片假名、m 兩種；rows：0–10 清音各行、11 濁音、12 拗音
  const RN = () => ROW_NAMES.concat(['濁音', '拗音']);
  const setRow = i => i === 11 ? DAKU.map(k => k[0]) : i === 12 ? YOON.map(k => k[0]) : GRID[i].filter(Boolean);
  const chosen = () => allOf(SET.rows.slice().sort((a, b) => a - b).map(setRow));
  const glyphs = () => chosen().flatMap(h => { const k = rowOf(h); return SET.t === 'm' ? [k[0], k[1]] : [SET.t === 'k' ? k[1] : k[0]]; });
  function train(el, params) {
    const saved=App.state?.kanaTraining;
    SET.t=['h','k','m'].includes(saved?.t)?saved.t:'h';
    SET.rows=Array.isArray(saved?.rows)?saved.rows.filter(r=>Number.isInteger(r)&&r>=0&&r<=12):[0];
    if(!SET.rows.length)SET.rows=[0];
    const keep=()=>{App.state.kanaTraining={t:SET.t,rows:[...SET.rows]};App.save();};
    params = params || {};
    if (params.m === 'write') return load(el, () => write(el, params));
    if (params.m === 'print') return load(el, () => sheet(el, params));
    const then = params.then || '';
    load(el, () => {
      const L = window.Learn && Learn.kanaLearned ? Learn.kanaLearned() : [];
      const nx = (() => { try { return window.Path && Path.nextUnit ? Path.nextUnit('kana') : null; } catch (e) { return null; } })();
      const startTxt = then === 'today' ? '開始今日練習' : then ? '回到這一行' : nx ? '開始 ' + String(nx.title).split('：')[0] : '開始あ行';
      const back = { route: 'kana-drill', params: then ? { then } : {}, label: '回訓練' };
      const draw = () => {
        const n = glyphs().length;
        el.innerHTML = `<section class="kg ls"><h1>五十音訓練</h1><p class="ls-sub">先選要練的範圍。平假名已學 ${L.length}／46。</p>
          <nav class="tabl" aria-label="文字">${[['h', '平假名'], ['k', '片假名'], ['m', '兩種都練']].map(([v, t]) => `<button type="button" data-t="${v}" aria-pressed="${v === SET.t}"${v === SET.t ? ' class="on"' : ''}>${t}</button>`).join('')}</nav>
          <div class="ls-chips" role="group" aria-label="範圍">${RN().map((r, i) => `<button type="button" data-r="${i}" aria-pressed="${SET.rows.includes(i)}"${SET.rows.includes(i) ? ' class="on"' : ''}>${r}</button>`).join('')}<button type="button" data-all>${SET.rows.length === 13 ? '只留あ行' : '全選'}</button></div>
          <h2 class="sh">怎麼練<small>選了 ${n} 個字</small></h2><div class="rows">
          ${[['cards', '認字卡＋小考', '看字想念法，左右滑；接著考同一批', 'card'], ['speaker', '聽音小考', '聽發音選字、看字選念法', 'quiz'], ['pen', '手寫', '照著底字寫，可以看筆順', 'write'], ['paste', '列印練習紙', '描紅格和空白格', 'print']].map(x => `<button type="button" class="row" data-m="${x[3]}">${App.ico(x[0])}<span><b>${x[1]}</b><small>${x[2]}</small></span>${App.ico('go', 'wr-go')}</button>`).join('')}</div></section>
          <div class="kg-next"><button type="button" class="btn primary block" data-n="go">${esc(startTxt)}</button></div>`;
        el.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { SET.t = b.dataset.t; keep();draw(); });
        el.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { const r = +b.dataset.r; SET.rows = SET.rows.includes(r) ? SET.rows.filter(x => x !== r) : SET.rows.concat(r); if (!SET.rows.length) SET.rows = [r]; keep();draw(); });
        el.querySelector('[data-all]').onclick = () => { SET.rows = SET.rows.length === 13 ? [0] : RN().map((x, i) => i); keep();draw(); };
        el.querySelectorAll('[data-m]').forEach(b => b.onclick = () => {
          const m = b.dataset.m; KanaPrep.mark('drill');
          if (m === 'quiz') return App.go('kana-quiz', { sc: SET.t, qp: SET.rows.length === 1 && SET.rows[0] === 11 ? 'daku' : SET.rows.length === 1 && SET.rows[0] === 12 ? 'yoon' : 'set', rows: SET.rows.slice() });
          if (m !== 'card') return App.go('kana-drill', Object.assign({ m }, then ? { then } : {}));
          const c = chosen(); drill(SET.t === 'k' ? { k: c } : SET.t === 'm' ? { mix: c } : c, '認字卡', back);
        });
        el.querySelector('[data-n=go]').onclick = () => { KanaPrep.mark('drill'); then && then !== 'today' ? App.go('path-unit', { id: then }) : then === 'today' ? App.go('today') : App.go('path-unit', { id: nx ? nx.id : 'kana-k1' }); };
      };
      draw();
    });
  }
  // 手寫：描在底字上；不打分數，寫完自己和底字比
  function write(el, params) {
    const letters=Array.isArray(params.letters)?params.letters.filter(c=>typeof c==='string'&&/^[ぁ-んァ-ン]{1,2}$/.test(c)):[];
    const L = letters.length?letters:glyphs(); let i = 0, ink = [], base = true, seen = false;
    el.innerHTML = `<section class="kg ls ls-wr"><div class="kg-prog"><i></i></div><h1 class="vh">手寫</h1><div class="ls-wh"><b lang="ja"></b><span></span><button type="button" class="ac-say" data-hear aria-label="播放發音">${App.ico('speaker')}</button></div>
      <div class="ls-pad"><div class="ls-under" aria-hidden="true"></div><canvas aria-label="在這裡寫字"></canvas></div>
      <div class="ls-tools"><button type="button" class="btn sm" data-undo>退一筆</button><button type="button" class="btn sm" data-clear>清掉</button><button type="button" class="btn sm" data-base aria-pressed="true">藏底字</button><button type="button" class="btn sm" data-order>看筆順</button></div><div class="ls-order"></div></section>
      <div class="kg-next"><button type="button" class="btn" data-p>上一個</button><button type="button" class="btn primary block" data-nx></button></div>`;
    const q = x => el.querySelector(x), cv = q('canvas'), pad = q('.ls-pad'), g = cv.getContext('2d');
    const paint = () => {
      const w = pad.clientWidth, d = Math.min(3, window.devicePixelRatio || 1); if (cv.width !== Math.round(w * d)) { cv.width = cv.height = Math.round(w * d); }
      g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, w); g.lineCap = g.lineJoin = 'round'; g.lineWidth = w * .045; g.strokeStyle = getComputedStyle(el).color;
      ink.forEach(s => { g.beginPath(); s.forEach((p, k) => k ? g.lineTo(p[0] * w, p[1] * w) : g.moveTo(p[0] * w, p[1] * w)); if (s.length === 1) g.lineTo(s[0][0] * w + .1, s[0][1] * w); g.stroke(); });
    };
    const show = () => {
      const c = L[i], k = rowOf(toH(c)) || DAKU.concat(YOON).find(x => x[1] === c) || [c, c, '', '']; ink = []; seen = false;
      q('.kg-prog i').style.width = Math.round((i + 1) / L.length * 100) + '%'; q('.ls-wh b').textContent = c; q('.ls-wh span').textContent = `${k[2]}　${i + 1}／${L.length}`;
      q('[data-p]').disabled = !i; q('[data-nx]').textContent = i === L.length - 1 ? (params.lesson?'回到這一課':params.table?'回五十音表':'寫完了') : '下一個'; q('.ls-order').innerHTML = '';
      const under = q('.ls-under'); under.innerHTML = `<span lang="ja">${esc(c)}</span>`;
      if ([...c].length === 1) App.loadScript('js/stroke.js').then(() => Stroke.get(c)).then(P => { if (P.length && L[i] === c && under.isConnected) under.innerHTML = `<svg viewBox="0 0 109 109">${P.map(d => `<path d="${esc(d)}"/>`).join('')}</svg>`; }).catch(() => { });   // 和筆順動畫同一套字形；載不到就用字型
      paint(); App.speak(k[0]);
    };
    let cur = null; const at = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
    cv.addEventListener('pointerdown', e => { if (e.button > 0) return; e.preventDefault(); cur = [at(e)]; ink.push(cur); try { cv.setPointerCapture(e.pointerId); } catch (er) { } paint(); });
    cv.addEventListener('pointermove', e => { if (cur) { cur.push(at(e)); paint(); } });
    ['pointerup', 'pointercancel'].forEach(n => cv.addEventListener(n, () => { cur = null; }));
    q('[data-undo]').onclick = () => { ink.pop(); paint(); }; q('[data-clear]').onclick = () => { ink = []; paint(); };
    q('[data-base]').onclick = e => { base = !base; q('.ls-under').hidden = !base; e.target.textContent = base ? '藏底字' : '顯示底字'; e.target.setAttribute('aria-pressed', String(base)); };
    q('[data-order]').onclick = () => { seen = !seen; q('.ls-order').innerHTML = seen ? `<div data-stk="${esc(L[i])}"></div>` : ''; if (seen) { App.stroke(el); setTimeout(() => q('.ls-order').scrollIntoView({ block: 'nearest' }), 300); } };
    q('[data-hear]').onclick = () => App.speak((rowOf(toH(L[i])) || DAKU.concat(YOON).find(x => x[1] === L[i]) || [L[i]])[0]);
    q('[data-p]').onclick = () => { i = Math.max(0, i - 1); show(); };
    q('[data-nx]').onclick = () => { if (i === L.length - 1 && (params.lesson||params.table)) return App.back(); if (i === L.length - 1) return App.go('kana-drill', params.then ? { then: params.then } : {}); i++; show(); top(); };
    const rs = () => { if (!cv.isConnected) return removeEventListener('resize', rs); paint(); }; addEventListener('resize', rs);
    show();
  }
  function sheet(el) {
    el.innerHTML = `<section class="kg ls"><div class="noprint"><h1>練習紙</h1><p class="ls-sub">每列：範字、三格描紅、空白格。要換範圍，回上一頁選。</p><button type="button" class="btn primary block" data-print>列印</button></div>
      <div class="ls-sheet" lang="ja">${glyphs().map(c => { const k = rowOf(toH(c)) || DAKU.concat(YOON).find(x => x[1] === c) || [c, c, '']; return `<div class="ls-line"><small>${esc(k[2])}</small><b>${esc(c)}</b><i>${esc(c)}</i><i>${esc(c)}</i><i>${esc(c)}</i>${'<span></span>'.repeat(5)}</div>`; }).join('')}</div></section>`;
    el.querySelector('[data-print]').onclick = () => window.print();
  }
  KanaPrep._test = { SEC, EX, LIKE, LIFE };
  App.register('kana-guide', { title: '五十音講義', icon: '🎓', nav: false, navParent: 'path', render: guide });
  App.register('kana-drill', { title: '五十音訓練', icon: '🎯', nav: false, navParent: 'path', render: train });
})();
