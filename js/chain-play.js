/* 日語接龍。選一個中文意思，再用螢幕按鍵或自己的鍵盤輸入日文讀音。 */
(function () {
  'use strict';
  const C = window.KanaChain, esc = App.esc;
  const native = s => /[ァ-ヶ]/.test(s) ? 'kata' : 'hira';
  const as = (s, script) => script === 'kata' ? C.kata(s) : C.norm(s);
  const say = w => App.speak(w.kana);
  const study = w => WordCards.show({...w,type:'vocab',source:'日語接龍'});
  const reading = w => `<span lang="ja">${App.ruby(w.jp, w.kana)}</span>`;
  const correct = r => r.grades.filter(g => g === 2).length;

  function render(el) {
    const lv = App.profile().lv;
    el.innerHTML = '<section class="chain play-box"><p role="status">正在挑適合你的單字…</p></section>';
    const root = el.firstElementChild;
    Promise.all(C.forLevel(lv).map(s => App.loadScript('data/mind/lex-' + s.toLowerCase() + '.js'))).then(() => {
      if (!root.isConnected) return;
      play(root, C.build(lv, MIND.lex, Learn, Learn.kanaLearned().length));
    }).catch(e => {
      if (!root.isConnected) return;
      console.error(e);
      root.innerHTML = '<p role="alert">暫時讀不到單字。請確認網路，或先下載離線資料。</p><button type="button" class="btn primary block">再試一次</button>';
      root.querySelector('button').onclick = () => render(el);
    });
  }

  function play(root, bank) {
    const state = App.state;
    if (!state.chain || typeof state.chain !== 'object' || Array.isArray(state.chain)) state.chain = {};
    const store = state.chain;
    const $ = sel => root.querySelector(sel);
    const word = key => bank.by.get(key);
    const prev = () => word(round.played.at(-1) || round.seed);
    let round = store.round;
    if (!C.valid(bank, round)) return restart();
    if (round.played.length === round.goal && !round.reveal) return result();
    if (round.reveal && round.played.length) return feedback();
    choose();

    function restart() {
      round = C.begin(bank, state.learn, store.completed || 0);
      if (!round) throw new Error('接龍可用的單字不足');
      store.round = round;
      choose();
    }
    function page(body) {
      const n = round.played.length + (round.reveal ? 0 : 1);
      root.innerHTML = `<div class="play-progress"><span>${App.LV_NAMES[bank.lv]} · 第 ${n} 個，共 ${round.goal} 個</span>
        <progress aria-label="已接單字" max="${round.goal}" value="${round.played.length}"></progress></div><p class="ac-voice" hidden role="status"></p>${body}`;
      window.scrollTo(0, 0);
      const h = $('h1'); if (h) h.focus({ preventScroll: true });
    }
    function choose() {
      const head = C.tail(prev().key);
      let choices = round.options;
      if (!Array.isArray(choices) || choices.length < 2 || choices.length > 4 ||
          choices.some(k => !word(k) || k[0] !== head || k === round.seed || round.played.includes(k))) {
        choices = round.options = C.options(bank, round, state.learn).map(w => w.key);
        App.save();
      }
      if (choices.length < 2) throw new Error('找不到下一個接龍字詞');
      if (choices.includes(round.selected)) return typeWord(word(round.selected));
      const last = prev(), long = last.key.endsWith('ー'), small = head !== last.key.replace(/ー+$/, '').slice(-1);
      const hint = long || small ? `<p class="easy-hint">${long ? '長音符號「ー」跳過不算。' : ''}${small ? '小字改用大字來接。' : ''}</p>` : '';
      page(`<div class="chain-link"><span><small>上一個字</small>
        <button class="chain-previous" type="button" aria-label="聽上一個字的發音"><b lang="ja">${esc(last.kana)}</b>${App.ico('speaker')}</button>
        <span>${esc(last.zh)}</span></span>${App.ico('arrow')}
        <span><small>接這個音</small><b class="chain-head" lang="ja">${head}</b><span lang="ja">片假名 ${C.kata(head)}</span></span></div>
        ${hint}<h1 tabindex="-1">選一個中文意思</h1>
        <p class="easy-hint">下面的日文都以「${head}」開頭。選好後，試著拼出讀音。</p>
        <div class="chain-picks">${choices.map((k,i) => `<button type="button" data-pick="${i}"><b>${esc(word(k).zh)}</b><small>${k.length} 個假名</small>${App.ico('go')}</button>`).join('')}</div>
        <details class="easy-more"><summary>接龍怎麼玩？</summary>
        <p>例如「ねこ」（貓）的最後一個音是「こ」，可以接「こえ」（聲音）。每個字只能用一次。以「ん」結尾的字接不下去，所以不會列出來。</p>
        <p>平假名、片假名都可以。不會打日文就用畫面上的按鍵。</p></details>`);
      $('.chain-previous').onclick = () => say(last);
      root.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => {
        const w = word(choices[+b.dataset.pick]);
        Object.assign(round, { selected:w.key, script:native(w.kana), typed:'', miss:false, hint:false, shown:false });
        App.save(); typeWord(w);
      });
    }
    function typeWord(w) {
      const need = C.tail(prev().key), hint = w.key.length, example = w.zh !== w.jp && /[㐀-鿿]/.test(w.jp) ? `<span lang="ja">「${esc(w.jp)}」</span>` : '';
      const keys = [...new Set(w.key)];
      const distractors = App.shuffle([...'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわ']);
      const target = Math.max(5, keys.length + (bank.lv === 'zero' ? 2 : 4));
      while (keys.length < target && distractors.length) {
        const k = distractors.pop(); if (!keys.includes(k)) keys.push(k);
      }
      const pad = App.shuffle(keys);
      page(`<div class="chain-task"><span>從「${need}」開始</span><h1 tabindex="-1">${esc(w.zh)}${example}</h1></div>
        <label class="chain-label" for="chain-field">填入 ${hint} 個假名</label>
        <div class="chain-field"><input class="chain-input" id="chain-field" lang="ja" type="text" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" maxlength="24" aria-describedby="chain-note">
          <button type="button" id="chain-erase" aria-label="刪掉最後一個字">刪一字</button></div>
        <div id="chain-note" class="chain-note" role="status"></div>
        <div class="chain-switch" role="group" aria-label="畫面按鍵">
          <button type="button" data-script="hira">平假名</button><button type="button" data-script="kata">片假名</button></div>
        <div class="chain-pad" lang="ja"></div>
        <button type="button" class="btn block primary" id="chain-check">確認答案</button>
        <div class="chain-tools"><button type="button" id="chain-hear">${App.ico('speaker')}聽發音</button>
          <button type="button" id="chain-answer">看答案</button>
          <button type="button" id="chain-change">換一個詞</button></div>`);
      const input = $('.chain-input'), note = $('#chain-note');
      const saveText = () => { round.typed = input.value; App.save(); };
      input.value = typeof round.typed === 'string' ? round.typed.slice(0,24) : '';
      function explain() {
        note.classList.toggle('chain-help', !!round.shown);
        note.innerHTML = round.shown
          ? `跟著填一次 <strong lang="ja">${esc(as(w.key,round.script))}</strong>`
          : round.miss ? `再試一次。開頭是「${esc(as(w.key.slice(0,Math.min(2,hint-1)),round.script))}」。`
          : '可點下面的字，也可以直接打字。';
        $('#chain-change').hidden = !!round.miss;
        $('#chain-answer').hidden = !!round.shown;
      }
      function drawPad() {
        root.querySelectorAll('[data-script]').forEach(b => b.setAttribute('aria-pressed', String(round.script === b.dataset.script)));
        $('.chain-pad').innerHTML = pad.map(k => `<button type="button">${as(k,round.script)}</button>`).join('');
        explain();
      }
      drawPad();
      $('.chain-pad').onclick = e => {
        const b = e.target.closest('button'); if (!b || input.value.length >= 24) return;
        input.value += b.textContent; saveText(); explain();
      };
      root.querySelectorAll('[data-script]').forEach(b => b.onclick = () => {
        round.script = b.dataset.script; input.value = as(input.value, round.script); saveText(); drawPad();
      });
      input.oninput = e => { if (!e.isComposing) { saveText(); explain(); } };
      input.oncompositionend = () => { saveText(); explain(); };
      input.onkeydown = e => {
        if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); check(); }
      };
      $('#chain-erase').onclick = () => { input.value = input.value.slice(0,-1); saveText(); explain(); };
      $('#chain-change').onclick = () => { round.selected = ''; App.save(); choose(); };
      $('#chain-hear').onclick = () => {
        App.speak(w.kana,.85,{ onEnd:ok => {
          if (ok && input.isConnected && !round.hint) { round.hint = true; App.save(); }
        } });
      };
      const record = grade => Learn.record(w.id, grade, { src:'chain', lv:w.lv, self:grade === 1,
        item:{ id:w.id, type:'vocab', jp:w.jp, kana:w.kana, zh:w.zh, lv:w.lv, source:'日語接龍' } });
      function miss(show) {
        const first = !round.miss;
        round.miss = true; round.shown = show || round.shown || !first;
        if (first) record(0);
        input.value = '';
        saveText(); explain();
      }
      $('#chain-answer').onclick = () => miss(true);
      $('#chain-check').onclick = check;
      function check() {
        if (round.reveal || !root.isConnected) return;
        const k = C.norm(input.value);
        if (!k || !/^[ぁ-ゖー]+$/.test(k)) { note.textContent = '請用平假名或片假名作答。'; return; }
        if (k.length < hint) { note.textContent = '還差 ' + (hint-k.length) + ' 個假名，填完再確認。'; return; }
        if (k !== w.key) return miss(false);
        const grade = round.miss ? 0 : round.hint ? 1 : 2;
        round.reveal = true; round.selected = ''; round.options = [];
        round.played.push(w.key); round.grades.push(grade);
        if (grade) record(grade);
        if (grade === 2) window.Game?.bump('ok');
        App.save(); feedback();
      }
    }
    function feedback() {
      const w = prev(), done = round.played.length === round.goal;
      page(`<div class="play-finish">${App.mascot('cheer',64)}
        <h1 tabindex="-1">${round.grades.at(-1) === 2 ? '答對了！' : '接上了！'}</h1>
        <div class="chain-found"><button class="chain-word" type="button" aria-label="${esc(w.jp)}，看單字">${reading(w)}</button>
          <button type="button" id="chain-repeat">${App.ico('speaker')}聽發音</button></div>
        <p>${esc(w.zh)}</p>
        ${App.trackBtn({...w,type:'vocab',source:'日語接龍'},true)}
        ${round.miss ? '<p class="easy-hint">這個字已經放進複習清單。</p>' : ''}
        ${done ? '' : `<p>下一個字要用「<b lang="ja">${C.tail(w.key)}</b>」開頭。</p>`}
        <button class="btn primary block" id="chain-next" type="button">${done ? '看這一局的結果' : '接下一個字'}</button>
      </div>`);
      $('.chain-word').onclick = () => study(w);
      $('#chain-repeat').onclick = () => say(w);
      $('#chain-next').onclick = () => {
        round.reveal = false;
        if (done) {
          const score = correct(round);
          store.completed = (Number(store.completed) || 0) + 1;
          store.best = Math.max(score, Number(store.best) || 0);
          round.finished = true;
          App.reward('chain:' + bank.lv, score === round.goal ? 3 : score >= round.goal / 2 ? 2 : 1, '日語接龍');
          result();
        } else { App.save(); choose(); }
      };
    }
    function result() {
      root.innerHTML = `<section class="chain-result"><p class="ac-voice" hidden role="status"></p>
        <h1 tabindex="-1">成功接了 ${round.goal} 個字！</h1>
        <p class="easy-hint">自己答對 ${correct(round)}／${round.goal} 個。點單字可以聽發音、加入字卡。</p>
        ${window.Partner?.ribbon() || ''}
        <div class="chain-list">${round.played.map((k,i) => {
          const w = word(k);
          return `<button type="button" data-i="${i}">${reading(w)}<span>${esc(w.zh)}${!round.grades[i] ? '<small>已加入複習</small>' : ''}</span></button>`;
        }).join('')}</div>
        <button type="button" class="btn primary block" id="chain-again">再玩一局</button>
        ${window.NAV?.resume?.()||''}<button type="button" class="btn block" data-open-saved>我的字卡</button>
        <button type="button" class="btn block" id="chain-home">回首頁</button>
      </section>`;
      window.scrollTo(0, 0); $('h1').focus({preventScroll:true});
      root.querySelectorAll('[data-i]').forEach(b => b.onclick = () => study(word(round.played[+b.dataset.i])));
      $('#chain-again').onclick = restart; $('#chain-home').onclick = () => App.go('home');
    }
  }
  App.register('chain', { title:'日語接龍', icon:'🔤', nav:false, navParent:'games', render });
})();
