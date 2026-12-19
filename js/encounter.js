/* 首頁的一句練習。沿用課程資料和字卡 ID，聽、翻面、收藏都不算作答。 */
(function () {
  'use strict';
  const { esc, ico } = App;
  async function examples(mode, lv) {
    const level = lv.toUpperCase();
    if (mode === 'trip') {
      await Home.needSrc(['data/phrasebook-data.js']);
      return PHRASEBOOK_DATA.MUST.map(([, jp, kana, romaji, zh, hint]) =>
        ({ jp, kana, romaji, zh, hint, type: 'phrase', source: '旅遊必備句' }));
    }
    if (mode === 'kana' || lv === 'zero') {
      await Home.needSrc(['kana-data.js']);
      return KANA.slice(0, 46).map(([kana, katakana, romaji, , , hint]) =>
        ({ jp: kana + '・' + katakana, kana, romaji, zh: '讀音 ' + romaji, hint, type: 'kana', source: '五十音' }));
    }
    if (mode === 'exam') {
      await Home.needSrc(['data/mind/grammar.js']);
      return MIND.gram.filter(g => g.lv === level && g.ex?.[0] && g.ex[1]).map(g =>
        ({ jp: g.pat, id: 'g:' + g.id.replace(/^gram:/, ''), zh: g.zh, ex: g.ex, hint: g.conn,
          type: 'grammar', lv: level, source: level + ' 文法' }));
    }
    if (mode === 'work' && lv !== 'n5') {
      await Home.needSrc(['data/reading/biz.js']);
      const items = BIZ_READING.filter(a => a.lv === lv).flatMap(a =>
        a.w.map(([jp, kana, zh]) => ({ jp, kana, zh, hint: a.zh, type: 'vocab', lv: level, source: '職場單字' })));
      if (items.length) return items;
    }
    if (mode === 'work') return [
      ['おはようございます。', 'おはようございます', '早安。', '早上見到同事時'],
      ['お先に失礼します。', 'おさきにしつれいします', '我先走了。', '比同事早下班時'],
      ['お疲れさまです。', 'おつかれさまです', '辛苦了。', '工作時向同事打招呼'],
      ['よろしくお願いします。', 'よろしくおねがいします', '請多多指教。', '第一次自我介紹時']
    ].map(([jp, kana, zh, hint]) => ({ jp, kana, zh, hint, type: 'phrase', source: '職場招呼' }));
    if (mode === 'read' || mode === 'song') {
      if (mode === 'song') {
        const words = Learn.views(e => e.src === 'song' || e.src === 'songs' || /歌曲|歌詞/.test(e.m?.source || ''))
          .filter(w => w.jp && w.zh && !w.mastered);
        if (words.length) return words;
      }
      await Home.needSrc(['data/reading/daily.js']);
      const a = READING.pick(lv, App.today());
      return a.p.map(([jp, zh]) => ({ jp, zh, type: 'phrase', hint: a.zh, lv: level,
        source: mode === 'read' ? '今日短文' : '短句跟讀' }));
    }
    await Home.needSrc(['data/travel.js']);
    return TravelData.stops.flatMap(st => st.events[level].map(([, jp, zh, , , kana]) =>
      ({ jp, kana, zh, hint: st.name, type: 'phrase', lv: level, source: level + ' 旅遊會話' })));
  }
  async function show(el, mode, profile) {
    const items = await examples(mode, profile.lv);
    if (!el.isConnected) return;
    if (!items.length) { el.parentElement.remove(); return; }
    let i = Math.floor(Date.parse(App.today()) / 86400000) % items.length;
    if (items[0].type === 'kana') {
      const seen = new Set(Learn.kanaLearned());
      const first = items.findIndex(w => !seen.has(w.kana));
      if (first >= 0) i = first;
    }
    function draw() {
      const w = items[i], jp = w.ex?.[0] && Array.isArray(w.ex) ? w.ex[0] : w.jp;
      const gloss = jp === w.jp ? w.zh : w.ex[1] + '　' + w.jp + ' ・ ' + w.zh;
      const reading = [w.kana !== jp && w.kana, w.romaji && w.type !== 'kana' && w.romaji].filter(Boolean).join('　');
      el.innerHTML = `<section class="enc" aria-label="隨手練習">
        <div class="enc-head"><h2>${esc(w.source)}</h2>${items.length > 1 ? `<button type="button" data-next>${ico('swap')}換一個</button>` : ''}</div>
        <div class="enc-line"><p lang="ja" aria-live="polite">${esc(jp)}</p>
          <button type="button" data-listen aria-label="聽日文">${ico('speaker')}</button></div>
        <div id="enc-meaning" hidden>${reading ? `<small lang="ja">${esc(reading)}</small>` : ''}<p>${esc(gloss)}</p>${w.hint ? `<small>${esc(w.hint)}</small>` : ''}</div>
        <div class="enc-foot"><button type="button" data-reveal aria-expanded="false" aria-controls="enc-meaning">看解答</button>${App.trackBtn({ ...w, id: Learn.idOf(w, w.type) }, true)}</div>
      </section>`;
      el.querySelector('[data-listen]').onclick = () => App.speak(w.type === 'kana' ? w.kana : jp);
      el.querySelector('[data-reveal]').onclick = e => {
        const answer = el.querySelector('#enc-meaning');
        answer.hidden = !answer.hidden;
        e.currentTarget.setAttribute('aria-expanded', String(!answer.hidden));
        e.currentTarget.textContent = answer.hidden ? '看解答' : '收起解答';
      };
      const next = el.querySelector('[data-next]');
      if (next) next.onclick = () => {
        i = (i + 1) % items.length;
        draw();
        el.querySelector('[data-next]').focus({ preventScroll: true });
      };
    }
    draw();
  }
  window.Encounter = { show };
})();
