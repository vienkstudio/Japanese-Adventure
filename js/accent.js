/* =========================================================
   口音（店員說話的方式）accent.js：window.Accent
   使用者自選：方言（標準／京都／大阪／北海道／沖縄）× 店員（年輕／中年／年長／外籍）× 聲音（女／男，真的語音）× 語速
   存檔：App.state.sim = { dial, who, g, rate, timer }（timer＝情境任務的限時挑戰，預設關）
   Accent.line({jp, kana, zh}, prof?) -> {jp, kana, zh, note}：先套店員類型、再套方言；note＝中文說明（只在 💡 裡顯示）
   Accent.say(line, prof?)：用店員的聲音念（App.speak 的 {g, pitch}，語速＝店員倍率 × 使用者語速）
   規則只做「確定的」詞句替換（店員常用句），不臆測文法；外籍店員＝教科書式簡單丁寧語，不刻意寫錯
   ========================================================= */
(function () {
  'use strict';
  const DIAL = [
    { id: 'std', name: '標準', area: '東京', icon: '🗼' },
    { id: 'kyoto', name: '京都腔', area: '京都', icon: '⛩️' },
    { id: 'osaka', name: '大阪腔', area: '大阪', icon: '🐙' },
    { id: 'hokkaido', name: '北海道腔', area: '北海道', icon: '⛄' },
    { id: 'okinawa', name: '沖繩腔', area: '沖繩', icon: '🌺' }
  ];
  const WHO = [
    { id: 'young', name: '年輕店員', icon: '🧑', rate: 1.1, pitch: 1.04 },
    { id: 'mid', name: '中年店員', icon: '🧑‍💼', rate: 1, pitch: 1 },
    { id: 'old', name: '年長店員', icon: '🧓', rate: 0.85, pitch: 0.95 },
    { id: 'foreign', name: '外籍店員', icon: '🧑‍🔧', rate: 0.9, pitch: 1 }
  ];
  // 規則：[日文原文, 日文替換, 讀音原文, 讀音替換, 中文說明, 只用於哪些店員（省略＝全部）]
  // 讀音欄省略＝和日文相同（全假名的片段）
  const R = (jp, to, kana, kto, note, who) => ({ jp, to, kana: kana == null ? jp : kana, kto: kto == null ? to : kto, note, who });
  // 店員類型（先套）
  const WHO_RULES = {
    young: [
      R('いかがなさいますか', 'どうされますか', 'いかがなさいますか', 'どうされますか', '年輕店員：「どうされますか」比「いかがなさいますか」口語'),
      R('よろしいでしょうか', 'よろしかったでしょうか', null, null, '年輕店員常說「よろしかったでしょうか」（打工敬語，用過去式表客氣）'),
      R('円です。', '円になります。', 'えんです', 'えんになります', '「〜円になります」是店員常用的打工敬語，意思同「〜円です」'),
      R('でございます', 'です', null, null, '年輕店員常把「でございます」說成「です」')
    ],
    old: [
      R('袋はいりますか', '袋はご入用ですか', 'ふくろはいりますか', 'ふくろはごいりようですか', '年長店員用較正式的「ご入用ですか」（需要嗎）'),
      R('ここで食べますか', 'こちらで召し上がりますか', 'ここでたべますか', 'こちらでめしあがりますか', '年長店員用尊敬語「召し上がる」（吃）')
    ],
    foreign: [
      R('恐れ入りますが、', 'すみません、', 'おそれいりますが、', 'すみません、', '外籍店員：用字較簡單（恐れ入りますが→すみません）'),
      R('いかがなさいますか', 'どうしますか', null, null, '外籍店員：用簡單的「どうしますか」（要怎麼做）'),
      R('でいらっしゃいますか', 'ですか', null, null, '外籍店員：敬語簡化成「ですか」'),
      R('でございます', 'です', null, null, '外籍店員：「でございます」說成「です」'),
      R(/(ます|ません|ました)でしょうか/g, '$1か', /(ます|ません|ました)でしょうか/g, '$1か', '外籍店員：「〜ます／ません／ましたでしょうか」說成「〜ますか／ませんか／ましたか」'),
      R('でしょうか', 'ですか', null, null, '外籍店員：「でしょうか」說成「ですか」'),
      R('よろしいですか', 'いいですか', null, null, '外籍店員：「よろしいですか」說成「いいですか」'),
      R('はご利用ですか', 'は使いますか', 'はごりようですか', 'はつかいますか', '外籍店員：「ご利用ですか」說成「使いますか」'),
      R('はお持ちですか', 'はありますか', 'はおもちですか', 'はありますか', '外籍店員：「お持ちですか」說成「ありますか」'),
      R('はご入用ですか', 'はいりますか', 'はごいりようですか', 'はいりますか', '外籍店員：「ご入用ですか」說成「いりますか」'),
      R('お願いいたします', 'お願いします', 'おねがいいたします', 'おねがいします', '外籍店員：「いたします」說成「します」')
    ]
  };
  // 方言（後套）
  const DIAL_RULES = {
    kyoto: [
      R('いらっしゃいませ', 'おいでやす', null, null, '京都腔：「おいでやす」＝歡迎光臨'),
      R('ありがとうございました', 'おおきに、ありがとうございました', null, 'おおきに、ありがとうございました', '京都腔：「おおきに」＝謝謝'),
      R('ありがとうございます', 'おおきに', null, null, '京都腔：「おおきに」＝謝謝'),
      R('なさいますか', 'しはりますか', null, null, '京都腔：「〜しはる」是京都話的敬語（＝なさる）'),
      R('されますか', 'しはりますか', null, null, '京都腔：「〜しはる」是京都話的敬語（＝される）'),
      // 「どす」只接名詞／な形容詞（い形容詞＋どす不自然，京都說「高おす」，這裡不改）；判斷看漢字句，讀音跟著換（讀音端不看前一字：何歳＝なんさい）
      R(/(?<!い)ですか(?=[。？?]|$)/g, 'どすか', /ですか(?=[。？?]|$)/g, 'どすか', '京都腔（年長）：「どす」＝です', ['old']),
      R(/(?<!い)です(?=[。！!]|$)/g, 'どす', /です(?=[。！!]|$)/g, 'どす', '京都腔（年長）：「どす」＝です', ['old']),
      // 「おくれやす」＝請：只換句尾的「ください」（〜てください→〜ておくれやす；お越しください→お越しやす），「くださいました／くださいませ」不換
      R(/てください(?!まし|ませ)/g, 'ておくれやす', /てください(?!まし|ませ)/g, 'ておくれやす', '京都腔（年長）：「〜ておくれやす」＝請〜', ['old']),
      R(/(お[一-龥ぁ-ん]{1,4}?)ください(?!まし|ませ)/g, '$1やす', /(お[ぁ-ん]{1,6}?)ください(?!まし|ませ)/g, '$1やす', '京都腔（年長）：「お〜やす」＝請〜（お越しやす、お待ちやす）', ['old'])
    ],
    osaka: [
      R('いらっしゃいませ', 'まいど、いらっしゃい', null, null, '大阪腔：「まいど」＝歡迎（常來的招呼）'),
      R('ありがとうございました', 'まいどおおきに', null, null, '大阪腔：「まいどおおきに」＝謝謝惠顧'),
      R('ありがとうございます', 'おおきに', null, null, '大阪腔：「おおきに」＝謝謝'),
      R('いかがなさいますか', 'どないしはります？', null, null, '大阪腔：「どないしはります？」＝要怎麼做呢'),
      R('どうされますか', 'どないしはります？', null, null, '大阪腔：「どないしはります？」＝要怎麼做呢'),
      R('どうしますか', 'どないします？', null, null, '大阪腔：「どない」＝怎麼'),
      R('いりますか。', 'いります？', 'いりますか', 'いります？', '大阪腔：問句常省略「か」，語尾上揚'),
      R('いいですか', 'ええですか', null, null, '大阪腔：「ええ」＝いい（好）'),
      R('本当に', 'ほんまに', 'ほんとうに', 'ほんまに', '大阪腔：「ほんま」＝本当（真的）'),
      R('ちょっと待って', 'ちょっと待っといて', 'ちょっとまって', 'ちょっとまっといて', '大阪腔：「〜といて」＝〜ておいて')
    ],
    hokkaido: [
      R('お持ちですか', 'お持ちでしたか', 'おもちですか', 'おもちでしたか', '北海道腔：店員常用過去式「〜でしたか」表客氣（不是問過去）'),
      R('ご利用ですか', 'ご利用でしたか', 'ごりようですか', 'ごりようでしたか', '北海道腔：店員常用過去式「〜でしたか」表客氣（不是問過去）'),
      R('よろしいですか', 'よろしかったですか', null, null, '北海道腔：「よろしかったですか」＝よろしいですか'),
      R('捨てて', '投げて', 'すてて', 'なげて', '北海道腔：「投げる」＝丟掉（捨てる）'),
      R('とても', 'なまら', null, null, '北海道腔：「なまら」＝非常', ['young']),
      R('寒いですね', 'しばれますね', 'さむいですね', 'しばれますね', '北海道腔：「しばれる」＝冷得刺骨')
    ],
    okinawa: [
      R('いらっしゃいませ', 'めんそーれ', null, null, '沖繩腔：「めんそーれ」＝歡迎光臨'),
      R('こんにちは', 'はいさい', null, null, '沖繩腔：「はいさい」＝你好（男性用；女性說「はいたい」）'),
      // 只換單獨一句的「ありがとうございます」；「ご注文ありがとうございます」不硬換（避免「ご注文にふぇーでーびる」）
      R(/(^|[。、！!？?\s])ありがとうございま(す|した)/g, '$1にふぇーでーびる', /(^|[。、！!？?\s])ありがとうございま(す|した)/g, '$1にふぇーでーびる', '沖繩腔：「にふぇーでーびる」＝謝謝'),
      R('大丈夫ですよ', 'なんくるないさー', 'だいじょうぶですよ', 'なんくるないさー', '沖繩腔：「なんくるないさー」＝沒問題、總會有辦法', ['young', 'old'])
    ]
  };
  const st = () => { const S = App.state; if (!S.sim || typeof S.sim !== 'object') S.sim = {}; return S.sim; };
  function profile(p) {
    const s = Object.assign({}, st(), p || {});
    return { dial: DIAL.some(d => d.id === s.dial) ? s.dial : 'std', who: WHO.some(w => w.id === s.who) ? s.who : 'mid', g: s.g === 'm' ? 'm' : 'f', rate: Math.min(1.3, Math.max(0.6, +s.rate || 1)), timer: !!s.timer };
  }
  function set(patch) { Object.assign(st(), patch || {}); App.save(); return profile(); }
  const okFor = (r, who) => !r.who || r.who.includes(who);
  function line(x, p) {
    if (!x || !x.jp) return x;
    const P = profile(p), notes = [];
    let jp = String(x.jp), kana = String(x.kana || x.jp);
    const has = (str, pat) => pat instanceof RegExp ? (pat.lastIndex = 0, pat.test(str)) : str.includes(pat);
    const sub = (str, pat, to) => pat instanceof RegExp ? (pat.lastIndex = 0, str.replace(pat, to)) : str.split(pat).join(to);
    const run = rules => (rules || []).forEach(r => {
      if (!okFor(r, P.who) || !has(jp, r.jp)) return;
      jp = sub(jp, r.jp, r.to);
      if (has(kana, r.kana)) kana = sub(kana, r.kana, r.kto);
      if (r.note && !notes.includes(r.note)) notes.push(r.note);
    });
    run(WHO_RULES[P.who]);
    run(DIAL_RULES[P.dial]);
    const tidy = s => s.replace(/([？?])。/g, '$1');   // 「どないしはります？。」→「？」
    return Object.assign({}, x, { jp: tidy(jp), kana: tidy(kana), note: notes.join('；') });
  }
  const who = p => WHO.find(w => w.id === profile(p).who);
  const dial = p => DIAL.find(d => d.id === profile(p).dial);
  // 用店員的聲音念：真的男聲／女聲（App.speak {g}），語速＝基準 × 店員 × 使用者
  function say(x, p, base) {
    const P = profile(p), w = who(P), t = typeof x === 'string' ? x : (x.kana || x.jp);
    App.speak(t, (base || 0.85) * w.rate * P.rate, { g: P.g, pitch: w.pitch });
  }
  // 沒有男聲時的說明（不調音調冒充）
  const voiceNote = p => profile(p).g === 'm' && App.hasGender && App.jaVoices && App.jaVoices().length && !App.hasGender('m') ? '男聲為模擬（女聲降低音調；這台裝置沒有真的日文男聲）' : '';
  const label = p => { const P = profile(p), w = who(P), d = dial(P); return `${w.icon} ${w.name}・${d.name}・${P.g === 'm' ? '男聲' : '女聲'}`; };
  // 店員設定選單（場景頁、店內、情境任務共用）：onChange(prof)
  function pickerHTML(p) {
    const P = profile(p), vn = voiceNote(P);
    const row = (k, list, cur) => `<div class="ac-pk" role="group">${list.map(o => `<button type="button" class="ac-pkb${o.id === cur ? ' on' : ''}" data-ak="${k}" data-av="${o.id}" aria-pressed="${o.id === cur}">${o.icon} ${o.name}</button>`).join('')}</div>`;
    return `<div class="ac-picker">
      <p class="ac-pl">🗣️ 方言</p>${row('dial', DIAL, P.dial)}
      <p class="ac-pl">👤 店員</p>${row('who', WHO, P.who)}
      <p class="ac-pl">🔊 聲音</p>${row('g', [{ id: 'f', icon: '👩', name: '女聲' }, { id: 'm', icon: '👨', name: '男聲' }], P.g)}
      ${vn ? `<p class="ac-warn">⚠️ ${vn}。${App.MALE_TIP ? App.MALE_TIP.replace(/^這台裝置沒有日文男聲。/, '') : ''}</p>` : ''}
      <label class="ac-rate"><span>🐢 語速 <b>×${P.rate.toFixed(1)}</b> 🐇</span><input type="range" min="0.6" max="1.3" step="0.1" value="${P.rate}" data-ak="rate"></label>
      <button type="button" class="btn sm" data-atry>▶️ 試聽</button></div>`;
  }
  function bindPicker(host, onChange) {
    const re = () => { const box = host.querySelector('.ac-picker'); if (box) { box.outerHTML = pickerHTML(); bindPicker(host, onChange); } if (onChange) onChange(profile()); };
    host.querySelectorAll('.ac-picker [data-ak]').forEach(b => {
      if (b.tagName === 'INPUT') b.oninput = () => { set({ rate: +b.value }); const v = b.closest('.ac-rate').querySelector('b'); if (v) v.textContent = '×' + (+b.value).toFixed(1); };
      else b.onclick = () => { set({ [b.dataset.ak]: b.dataset.av }); re(); };
    });
    const t = host.querySelector('.ac-picker [data-atry]');
    if (t) t.onclick = () => say(line({ jp: 'いらっしゃいませ。ありがとうございます。', kana: 'いらっしゃいませ。ありがとうございます' }));
  }
  window.Accent = { DIAL, WHO, profile, set, line, say, label, voiceNote, pickerHTML, bindPicker, RULES: { WHO_RULES, DIAL_RULES } };
})();
