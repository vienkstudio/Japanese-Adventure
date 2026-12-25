/* 活動 scene：場景角色對話（旅遊場景的主流程；不以課呈現）
   資料：SCENES[].dialogues[].steps[{speaker, emoji, jp, kana, romaji, zh, choices:[{jp, kana, zh, correct, feedback}]}]
         冒險世界店家 WORLD.shops[id].dialogues（同格式）；店員以外的角色 TRAVEL_PEOPLE[場景 key]（data/travel-people.js，同格式）
   流程（紅隊 v4：不先秀劇本、聽力放在對話當下）：
     對方開口（有聲音）→ 前 n 句先問「他說了什麼？」（4 選 1，答完才顯示原文）→ 你從選項挑回應；選錯顯示原因，再選一次
     全部說完 → 「📜 看整段對話」（這時才看全文，每句可聽、可加字卡）
   params：{ scenes?:[場景 id], shops?:[店家 id], people?:[場景 key], shopFirst?: 有店家對話就用店家的, n?: 聽力題數（預設 2）, dialogs?: 用幾段對話（預設 1） }
   計分：每句（聽力、回應）各記一次：一次答對 2、答錯 0（Learn 進不會清單） */
(function () {
  'use strict';
  const shuf = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const arr = a => Array.isArray(a) ? a : [];
  const SC = ['data/scenes-1.js', 'data/scenes-2.js', 'data/scene-ext.js'];
  const loadSC = () => window.SCENES ? Promise.resolve() : SC.reduce((p, s) => p.then(() => App.loadScript(s).catch(() => { })), Promise.resolve());
  const loadScene = () => window.ShopScene ? Promise.resolve() : App.loadScript('js/shop-scene.js');   // 店內插畫與店員
  const bgOfScene = id => { const W = window.WORLD, w = /^w:/.test(id) && W && W.shops && W.shops[id.slice(2)]; return w ? ShopScene.bgOf(w) : ShopScene.bgFor(String(id).replace(/^p:/, '')); };
  const loadPeople = keys => !keys.length || window.TRAVEL_PEOPLE ? Promise.resolve() : App.loadScript('data/travel-people.js').catch(() => { });
  // 冒險世界店家的多輪對話：載入店家所在地區的資料檔
  const loadShops = ids => !ids.length ? Promise.resolve() : App.loadScript('data/world/index.js').catch(() => { }).then(() => {
    const W = window.WORLD, files = new Set();
    ids.forEach(id => { if (W && W.shops && W.shops[id]) return; arr(W && W.regions).forEach(r => { if (arr(r.shops).some(x => x[1] === id)) arr(r.files).forEach(f => files.add('data/world/' + f + '.js')); }); });
    return [...files].reduce((p, f) => p.then(() => App.loadScript(f).catch(() => { })), Promise.resolve());
  });
  const shopScenes = ids => { const W = window.WORLD; return ids.map(id => W && W.shops && W.shops[id]).filter(x => x && arr(x.dialogues).length).map(x => ({ id: 'w:' + x.id, name: x.name || '店家', icon: x.icon || '🏪', dialogues: x.dialogues })); };
  const peopleScenes = keys => { const P = window.TRAVEL_PEOPLE || {}; return keys.map(k => P[k]).filter(x => x && arr(x.dialogues).length).map((x, i) => ({ id: 'p:' + keys[i], name: x.name || '路上', icon: x.icon || '🚶', dialogues: x.dialogues })); };
  const goodOf = st => arr(st.choices).find(c => c.correct) || null;

  Activity.register('scene', {
    needItems: false,
    available: st => ['scenes', 'shops', 'people'].some(k => arr(st.params && st.params[k]).length > 0),
    start(el, ctx) {
      const p = ctx.params, esc = ctx.esc, noVoice = ctx.voice === false;
      return Promise.all([loadSC(), loadScene()]).then(() => loadShops(arr(p.shops))).then(() => loadPeople(arr(p.people))).then(() => new Promise(resolve => {
        const ws = shopScenes(arr(p.shops)), ps = peopleScenes(arr(p.people)), all = arr(window.SCENES).concat(ws, ps);
        let scs = arr(p.scenes).map(id => all.find(s => s.id === id)).filter(Boolean).concat(ws, ps);
        if (p.shopFirst && ws.length) {   // 場景主流程第 1 步：用店家完整對話（不和「更多練習」重複）
          const mine = ws.filter(x => x.id === 'w:' + p.only);   // 複測 T8：先用目前選的店；沒有對話才用同地區的店，不跨區（不會選家系拉麵卻抽到沖繩）
          scs = mine.length ? mine : ws;
        }
        const ds = shuf(scs.flatMap(sc => arr(sc.dialogues).filter(d => arr(d.steps).some(goodOf)).map(d => ({ sc, d })))).slice(0, p.dialogs || 1);
        if (!ds.length) return resolve({ results: [] });
        const steps0 = ds.flatMap(({ sc, d }) => d.steps.filter(goodOf).map(s => { const np = [s].concat(arr(d.steps)).find(x => x.speaker !== '你') || {}; return Object.assign({ sc: sc.name, icon: sc.icon, title: d.title, bg: bgOfScene(sc.id), npc: { who: np.speaker || '店員', emoji: np.emoji || '' } }, s); }));
        // V3.36.5 鑑別度：萬用應答不出題（auto）、兩個正解定一個目標（goal）、不相干寒暄換成同場景別句的回答
        const replyPool = ds.flatMap(({ sc }) => arr(sc.dialogues).flatMap(d => arr(d.steps).flatMap(x => arr(x.choices).filter(c => c.correct))));
        const steps = steps0.map(s => { const t = App.tuneChoices ? App.tuneChoices(s, replyPool) : { opts: arr(s.choices), goal: '', auto: null }; return Object.assign({}, s, { choices: t.opts, goal: t.goal, auto: t.auto }); });
        const it = (x, src) => ctx.item({ jp: x.jp, kana: x.kana, zh: x.zh, romaji: x.romaji, source: src }, 'phrase');
        const AS = ctx.assist(), aid = AS.kana, ro = AS.ro;   // aid 只管假名，中文一律藏在 💡（D8）   // 零基礎、全提示：另加羅馬字
        const roOf = x => x.romaji || (ctx.romaji ? ctx.romaji({ jp: x.jp, kana: x.kana || x.jp, type: 'phrase' }) : '');
        const line = (who, ic, x, me, hide) => `<div class="sc-l${me ? ' me' : ''}"><span class="sc-who" aria-hidden="true">${esc(ic)}</span><div class="sc-b"><small>${esc(who)}</small>
          ${hide === true ? '<b class="sc-hid">（先聽，看不到字）</b>' : `<b class="jp" lang="ja">${App.ruby(x.jp, aid && x.kana)}</b>${ro && roOf(x) ? `<i class="sc-ro">${esc(roOf(x))}</i>` : ''}${hide !== 'zh' && x.zh ? `<button type="button" class="sc-hint" aria-label="看中文" title="看中文">💡</button><span class="sc-z" hidden>${esc(x.zh)}</span>` : ''}`}</div>
          <button type="button" class="sc-say" data-say="${esc(x.kana || x.jp)}" aria-label="聽">🔊</button></div>`;
        // V3.38.0 D8 全日文：中文預設隱藏，按 💡 才顯示
        const bindSay = host => { host.querySelectorAll('[data-say]').forEach(b => b.onclick = () => ctx.say(b.dataset.say)); host.querySelectorAll('.sc-hint').forEach(b => b.onclick = () => { const z = b.nextElementSibling; if (z) { z.hidden = !z.hidden; b.setAttribute('aria-pressed', !z.hidden); } }); };
        const who = s => s.speaker || '店員', ico = s => s.emoji || '🧑‍💼';
        const heardOk = s => s.speaker !== '你' && s.jp && !/^（/.test(s.jp);
        // 聽力：對方說完先問「他說了什麼？」，只考前 n 句（其他句直接回應）
        // 不出回應題的句子（萬用應答）優先考聽力：要聽懂對方問什麼
        const nL = p.n == null ? 2 : p.n, autoI = steps.map((s, i) => s.auto && heardOk(s) ? i : -1).filter(i => i >= 0);
        const listenAt = noVoice ? new Set() : new Set(shuf(autoI).slice(0, Math.max(nL, Math.min(autoI.length, 4))).concat(shuf(steps.map((s, i) => heardOk(s) && !s.auto ? i : -1).filter(i => i >= 0))).slice(0, Math.max(nL, Math.min(autoI.length, 4))));
        // 聽力選項用日文；干擾項取同場景（同店家／同場景其他對話）對方說的話，不夠才用同一段對話的其他句
        const theirs = d => arr(d.steps).filter(heardOk).map(x => x.jp);
        const curD = new Set(ds.map(x => x.d));
        const jpSame = [...new Set(ds.flatMap(({ sc }) => arr(sc.dialogues).filter(d => !curD.has(d)).flatMap(theirs)))];
        const jpCur = [...new Set(ds.flatMap(({ d }) => theirs(d)))];
        const total = steps.filter(s => !s.auto).length + listenAt.size;
        const said = [];
        let k = 0, done = 0;
        // 對話發生在店裡：店員站在櫃台後面說話，你的回答出現在同一個場景；說過的句子留到最後「看整段對話」
        const say1 = (x, hide) => `<div class="ss-b${/^（/.test(x.jp || '') ? ' note' : ''}"><div class="sc-b">${hide === true ? '<b class="sc-hid">（先聽，看不到字）</b>' : `<b class="jp" lang="ja">${App.ruby(x.jp, aid && x.kana)}</b>${ro && roOf(x) ? `<i class="sc-ro">${esc(roOf(x))}</i>` : ''}${hide !== 'zh' && x.zh ? `<button type="button" class="sc-hint" aria-label="看中文" title="看中文">💡</button><span class="sc-z" hidden>${esc(x.zh)}</span>` : ''}`}</div>
          <button type="button" class="sc-say" data-say="${esc(x.kana || x.jp)}" aria-label="聽">🔊</button></div>`;
        const me1 = o => `<p class="ss-me" lang="ja">${App.ruby(o.jp, aid && o.kana)}</p>`;
        const scene = (s, hide, me) => ShopScene.html({ bg: s.bg, seed: s.sc + s.npc.who, npc: s.npc, talk: say1(s, hide) + (me ? me1(me) : ''), front: `<span class="ss-cap">${esc(s.sc || '')}${s.title ? '・' + esc(s.title) : ''}</span>` });
        const mood = m => { const c = el.querySelector('.ss-clerk'); if (!c) return; c.classList.remove('mood-happy', 'mood-puzzled', 'talking'); void c.offsetWidth; c.classList.add(m); };

        // 對方開口：要考聽力的句子先藏字
        const turn = () => {
          if (!ctx.alive()) return resolve({ results: ctx.results });
          const s = steps[k];
          if (!s) return review();
          if (listenAt.has(k)) return listen(s);
          if (s.auto) return autoReply(s);
          respond(s);
        };
        const listen = s => {
          ctx.progress(done, total);
          const core = z => String(z).replace(/[（(][^）)]*[）)]|[。、！？!?，\s　]/g, ''), sj = core(s.jp);   // 去掉互相包含的近似句
          const okD = z => z !== s.jp && core(z) && !core(z).includes(sj) && !sj.includes(core(z));
          const dis = shuf(jpSame.filter(okD)).concat(shuf(jpCur.filter(okD))).filter((z, i, a) => a.findIndex(y => core(y).includes(core(z)) || core(z).includes(core(y))) === i).slice(0, 3);
          const opts = shuf([s.jp].concat(dis));
          el.innerHTML = `${scene(s, noVoice ? 'zh' : true)}
            <p class="ac-ask">${esc(who(s))}說了什麼？</p>
            <div class="ac-opts">${opts.map((o, i) => `<button type="button" class="btn block jp" lang="ja" data-o="${i}">${esc(o)}</button>`).join('')}</div><div class="ac-fb" aria-live="polite"></div>`;
          bindSay(el);
          if (!noVoice) ctx.say(s.kana || s.jp);
          mood('talking');
          el.querySelectorAll('[data-o]').forEach(b => b.onclick = () => {
            const ok = opts[+b.dataset.o] === s.jp;
            el.querySelectorAll('[data-o]').forEach(x => { x.disabled = true; if (opts[+x.dataset.o] === s.jp) x.classList.add('ok'); });
            if (!ok) b.classList.add('ng');
            ctx.sfx(ok, b); mood(ok ? 'mood-happy' : 'mood-puzzled'); ctx.mark(it(s, s.sc), ok ? 2 : 0); done++;
            const fb = el.querySelector('.ac-fb');
            fb.className = 'ac-fb ' + (ok ? 'ok' : 'ng');
            fb.innerHTML = `<p>${ok ? '答對了' : '答案是綠色那句'}</p>${s.zh ? `<div class="ac-exp"><button type="button" class="sc-hint" aria-label="看中文">💡</button><span class="sc-z" hidden>${esc(s.zh)}</span></div>` : ''}`;
            bindSay(fb);
            ctx.advance(ok, el, () => (s.auto ? autoReply(s) : respond(s)), 900);
          });
        };
        // 萬用應答（謝謝、好的、麻煩你）：不出選擇題，直接帶過
        const autoReply = s => {
          if (!ctx.alive()) return resolve({ results: ctx.results });
          const o = s.auto;
          if (!noVoice && !listenAt.has(k)) ctx.say(s.kana || s.jp);
          said.push(line(who(s), ico(s), s) + line('你', '🙋', o, true));
          el.innerHTML = `${scene(s, false, o)}<p class="ac-ask sc-auto">這句只要客氣回應就好 👍</p>
            <div class="ac-act"><button type="button" class="btn primary block" id="sc-next">繼續 ▶</button></div>`;
          bindSay(el);
          mood('talking');
          el.querySelector('#sc-next').onclick = () => { k++; turn(); };
        };
        // 你回應：從選項挑一句
        const respond = s => {
          if (!ctx.alive()) return resolve({ results: ctx.results });
          ctx.progress(done, total);
          const opts = shuf(arr(s.choices));
          let miss = false;
          el.innerHTML = `${scene(s)}
            <p class="ac-ask">你要怎麼回？</p>${s.goal ? `<p class="sc-goal">🎯 你想說：${esc(s.goal)}</p>` : ''}
            <div class="ac-opts">${opts.map((o, i) => `<button type="button" class="btn block jp" lang="ja" data-o="${i}">${esc(o.jp)}</button>`).join('')}</div><div class="ac-fb" aria-live="polite"></div>`;
          bindSay(el);
          if (!noVoice && !listenAt.has(k)) ctx.say(s.kana || s.jp);
          mood('talking');
          el.querySelectorAll('[data-o]').forEach(b => b.onclick = () => {
            const o = opts[+b.dataset.o], fb = el.querySelector('.ac-fb');
            if (!o.correct) {
              miss = true; b.disabled = true; b.classList.add('ng'); ctx.sfx(false, b); mood('mood-puzzled');
              fb.className = 'ac-fb ng'; fb.innerHTML = `<p>${esc(o.feedback || '這樣回不太對，再選一次')}</p>`;
              return;
            }
            el.querySelectorAll('[data-o]').forEach(x => { x.disabled = true; });
            b.classList.add('ok'); ctx.sfx(true, b); mood('mood-happy');
            el.querySelector('.ss-talk').insertAdjacentHTML('beforeend', me1(o));
            ctx.mark(it(o, s.sc), miss ? 0 : 2); done++;
            if (!noVoice) ctx.say(o.kana || o.jp);
            fb.className = 'ac-fb ok'; fb.innerHTML = `<p>${esc(o.feedback || '說得好！')}</p>`;
            said.push(line(who(s), ico(s), s) + line('你', '🙋', o, true));
            ctx.advance(false, el, () => { k++; turn(); });
          });
        };
        // 說完了：這時才看整段對話
        const review = () => {
          ctx.progress(total, total);
          el.innerHTML = `<p class="ac-ask">📜 看整段對話<small>（每句都能再聽）</small></p>
            <div class="sc-chat sc-full">${said.join('')}</div>
            <div class="ac-act"><button type="button" class="btn primary block" id="sc-end">繼續 ▶</button></div>`;
          bindSay(el);
          el.querySelector('#sc-end').onclick = () => resolve({ results: ctx.results, meta: { dialogs: ds.length, lines: steps.length } });
        };
        turn();
      }));
    }
  });
})();
