// 歌詞整句中文（站內自建，不連外部翻譯服務）：
//   1. 語句配對：整句或分句（、／空格）和雙語例句庫（LYRIC_LEX.corpus，來自 db/japanese.sqlite）相同 → 用例句的中文
//   2. 上下文拼句：依斷詞結果的語法角色（主題、受詞、地點、修飾、條件、讓步、目的…）重排成中文語序
// 結果只是參考（畫面標「自動」），使用者可按 ✏️ 改成自己的翻譯。依賴 JPText（tokenize、gloss）。
(function () {
  'use strict';
  const norm = s => String(s || '').normalize('NFKC').replace(/[\s　。．、，,！？!?「」『』（）()…～〜~ー―\-・♪☆★]/g, '');
  let IDX = null;
  function index() {
    if (IDX) return IDX;
    IDX = new Map();
    for (const [jp, zh] of (window.LYRIC_LEX && LYRIC_LEX.corpus) || []) { const k = norm(jp); if (k && !IDX.has(k)) IDX.set(k, String(zh).replace(/[。．]$/, '')); }
    return IDX;
  }
  const NOUN = /^(n|pron|name|num|unk|suf|ctr|na)$/;
  const PRED = /^(v|i)$/;
  const MOVE = /^(行く|来る|帰る|戻る|届く|走る|飛ぶ|着く|入る|出る|落ちる|消える|逃げる|進む|渡る|上がる|下がる|集まる|連れる|運ぶ|歩く|急ぐ)$/;
  const TALK = /^(言う|話す|伝える|聞く|あげる|くれる|やる|見せる|教える|答える|叫ぶ|告げる|返す|渡す|送る|書く|祈る|誓う|笑う|謝る|頼む)$/;
  const QUOTE = /^(思う|言う|いう|感じる|信じる|願う|祈る|叫ぶ|知る|気づく|分かる|わかる|聞く|誓う)$/;
  const TIME = /(時|時間|日|日子|夜|夜晚|朝|早上|年|月|頃|季節|春|夏|秋|冬|現在|以前|未來|明天|昨天|今天|瞬間|最後|最初|每天|那天|這天)$/;
  // 逐詞中文 → 句中用字：去掉註記括號（我（男生）→我）、驚嘆號、結尾的「的」由呼叫端決定
  const clean = z => { z = String(z || '').replace(/[！!]$/, ''); const n = z.replace(/（[^）]*）|\([^)]*\)/g, '').trim(); return n || z.replace(/[（）()]/g, ''); };
  const word = t => clean((window.JPText && JPText.gloss ? JPText.gloss(t) : '') || (t.known ? '' : t.s));
  const DEM = { そんな: '那種事', こんな: '這種事', あんな: '那種事', どんな: '什麼樣的事' };

  // 一個分句 → 中文。g＝目前的述語群組（主語、副詞、介詞片語、受詞、述語、和下一群組的連接）
  function compose(tokens) {
    const T = tokens.filter(t => !t.sym);
    const G = [];
    const fresh = () => ({ subj: [], adv: [], pre: [], obj: [], pred: '', join: '，', head: '', mo: false });
    let g = fresh(), np = [], ga = false, frame = '', post = '', hold = '', even = false;
    const de = () => { if (np.length && !/的$/.test(np[np.length - 1])) np.push('的'); };
    const take = () => { const x = np.join(''); np = []; return x; };
    const close = (pred, join) => { g.pred = pred; if (join != null) g.join = join; G.push(g); g = fresh(); ga = false; };
    for (let k = 0; k < T.length; k++) {
      const t = T[k], nx = T[k + 1] || {}, n2 = T[k + 2] || {};
      const s = t.s, pos = t.pos;
      if (pos === 'part' || pos === 'aux' || pos === 'cop' || (t.gram && !PRED.test(pos))) {
        const last = G[G.length - 1];
        if (s === 'の') { if (NOUN.test(nx.pos || '') || nx.pos === 'pre' || nx.ctx) de(); continue; }
        if (s === 'な' && NOUN.test(nx.pos || '')) { de(); continue; }   // 綺麗な空＝漂亮的天空
        if (/^(は|が|って)$/.test(s)) { const x = take(); if (x) { g.subj.push(x); ga = s === 'が'; } continue; }
        if (s === 'も') { const x = take(); if (x) { g.subj.push(x); g.mo = true; } continue; }
        if (s === 'を') { const x = take(); if (x) g.obj.push(x); continue; }
        if (/^(に|へ)$/.test(s)) {
          const x = take(); if (!x) continue;
          const v = T.slice(k + 1).find(y => PRED.test(y.pos || ''));
          if (x.startsWith('按照')) g.pre.push(x);
          else if (!v) g.pre.push('在' + x);
          else if (/^(なる|変わる)$/.test(v.base)) g.tail = '成' + x;
          else if (v.base === '会う' || (v === nx && !MOVE.test(v.base) && !TALK.test(v.base) && !/^(いる|ある)$/.test(v.base))) hold = x;   // 君に会いたい＝想見你；空に向かって＝朝向天空
          else if (TIME.test(x)) g.adv.push(x);
          else if (MOVE.test(v.base)) g.pre.push('到' + x);
          else if (TALK.test(v.base)) g.pre.push('對' + x);
          else g.pre.push('在' + x);
          continue;
        }
        if (s === 'で') { const x = take(); if (x) g.pre.push(TIME.test(x) ? x : '在' + x); continue; }
        if (s === 'と') {
          const x = take();
          if (QUOTE.test(nx.base || '')) { if (x) g.obj.push(x); else if (last) { G.pop(); g.obj.push(text(last)); } }   // 〜だと知る＝知道是〜
          else if (x) g.pre.push('和' + x);
          continue;
        }
        if (s === 'から') { const x = take(); if (x) g.pre.push('從' + x); else if (last) { last.head = '因為'; last.join = '，所以'; } continue; }
        if (s === 'ので' && last) { last.head = '因為'; last.join = '，所以'; continue; }
        if (s === 'まで') { const x = take(); if (x) g.pre.push('到' + x); continue; }
        if (/^(だけ|しか|ばかり)$/.test(s) && np.length && PRED.test(nx.pos || '')) { g.obj.push(take()); g.adv.push(s === 'ばかり' ? '一直' : '只'); continue; }   // いいとこだけ見て＝只看好的地方
        if (s === 'だけ' || s === 'しか') { np.unshift('只有'); continue; }
        if (s === 'ばかり') { if (np.length) np.unshift('全是'); else g.adv.push('一直'); continue; }
        if (s === 'さえ') { const x = take(); if (x) { g.subj.push(x); even = true; } continue; }
        if (s === 'なんて') { if (np.length) np.push('之類的'); else frame = 'exclaim'; continue; }
        if (s === 'のに' && last) { last.head = '明明'; last.join = '，卻'; continue; }
        if (/^(けど|けれど|けれども|が)$/.test(s) && last) { last.join = '，但是'; continue; }
        if (/^よう/.test(s) && last) { if (/^ような$/.test(s) && NOUN.test(nx.pos || '')) { G.pop(); np.push('像' + text(last) + '一樣的'); } else { last.head = '為了讓'; } continue; }
        if (/^(だ|です|でした|だった)$/.test(s)) { if (np.length) close('是' + take()); continue; }
        if (/^(じゃない|ではない|じゃなかった)$/.test(s)) { if (np.length) close('不是' + take()); else post = '不是嗎'; continue; }
        if (s === 'か' && k === T.length - 1) { post = '嗎'; continue; }
        continue;   // 其他助詞（ね、よ、な、さ…）：中文不需要
      }
      let w = word(t);
      if (DEM[s] && nx.s === 'の') { g.subj.push(DEM[s]); k++; continue; }   // そんなの＝那種事
      if (s === 'この' && nx.s === 'まま') { g.adv.push('就這樣'); k++; continue; }
      if (t.ctx === '按照') { np = ['按照' + np.join('').replace(/的$/, '')]; continue; }
      // て形＋いる／しまう：吹いている＝吹著、見ていなかった＝沒有做夢
      if (/^(いる|しまう|おく)$/.test(t.base) && G.length && G[G.length - 1].te) {
        const p = G.pop(); g = Object.assign(p, { te: false, join: '，' });
        if (t.base === 'いる') g.pred = t.neg ? '沒有' + g.pred : g.pred + '著';
        else if (t.base === 'しまう') g.pred += '了';
        G.push(g); g = fresh(); continue;
      }
      if (PRED.test(pos)) {
        if (t.form === 'imp' && pos === 'v') w = '給我' + w;   // 命令形：消えろ＝給我消失
        // 動詞／形容詞＋名詞＝修飾（限りある数字＝有限度的數字、君と見た景色＝和你看的景色）
        if ((NOUN.test(nx.pos || '') || nx.pos === 'pre') && nx.pos !== 'na' && !/^(ba|tara|te|teru)$/.test(t.form || '')) {
          const sub = ga ? g.subj.pop() : '', pre = g.pre.splice(0).join(''), obj = g.obj.splice(0).join(''), np0 = take();
          ga = false;
          const v0 = w.replace(/的$/, '');
          np.push((sub || '') + pre + (/^(ある|ない|いる)$/.test(t.base) ? v0 + np0 : np0 + v0) + obj + '的'); continue;   // 限りある＝有限度
        }
        if (pos === 'i') w = w.replace(/的$/, '');
        if (t.form === 'teru' && /^在/.test(w) && /^(愛する|想う|思う|信じる|待つ|覚える|願う|祈る|見つめる|抱く|抱える|抱きしめる)$/.test(t.base)) w = w.slice(1) + '著';   // 愛してる＝愛著   // 述語形容詞：いい＝好
        const pend = take(); if (pend) g.obj.unshift(pend);
        if (hold) { w = t.base === '会う' ? w.replace('見面', '見' + hold) : w + hold; hold = ''; }
        if (g.obj.length && g.obj.every(o => w.includes(o))) g.obj = [];   // 夢を見て＝做夢（不要「做夢夢」）
        const join = /^(ba|tara)$/.test(t.form || '') ? (even ? '' : '，就') : /^te$/.test(t.form || '') && !/^(ても|でも)/.test(s.slice(-2)) && k < T.length - 1 ? '' : /ても$|でも$|たって$|だって$/.test(s) ? '，' : '，';
        const also = /ても$|でも$|たって$|だって$/.test(s);
        if (/^(ba|tara)$/.test(t.form || '') && even) { w = w.replace(/^要是/, ''); g.head = '只要'; g.join = '就'; even = false; close(w, '就'); continue; }
        const te = t.form === 'te' && /^(いる|しまう|おく)$/.test(nx.base || '');
        close(w, join); if (te) G[G.length - 1].te = true;
        if (also) g.ye = true;   // 即使…，（主語）也…
        continue;
      }
      if (pos === 'adv' || pos === 'int' || pos === 'conj') { if (np.length) g.subj.push(take()); g.adv.push(w); continue; }
      if (pos === 'pre') { np.push(w); continue; }
      if (pos === 'na' && /^(だ|です)?$/.test(nx.s || '') && !NOUN.test(n2.pos || '')) { close((take() ? '' : '') + w); continue; }
      np.push(w);
    }
    if (np.length || g.subj.length || g.pre.length || g.obj.length) close(take());
    // 條件句後面是「いい」：止まればいい＝要是停止就好了
    for (let i = 0; i < G.length - 1; i++) if (G[i].join === '，就' && G[i + 1].pred === '好' && i + 1 === G.length - 1) { G[i].join = '就好了'; G.pop(); break; }
    let out = G.map((x, i) => text(x) + (i < G.length - 1 || x.join === '就好了' ? x.join : '')).join('');
    if (frame === 'exclaim') out = '多麼' + out + '啊';
    if (post) out += post;
    return out.replace(/，+/g, '，').replace(/^，|，$/g, '');
  }
  function text(x) {
    let subj = x.subj.join('，'); if ((x.mo || x.ye) && subj) subj += '也';
    let pred = x.pred;
    // いる／ある＋地點：君のそばにいたかった＝好想在你的旁邊
    if (x.pre.length === 1 && /^在/.test(x.pre[0]) && /在$/.test(pred)) { pred += x.pre[0].slice(1); x = Object.assign({}, x, { pre: [] }); }
    if (/^要是/.test(pred)) { pred = pred.slice(2); return '要是' + [subj, x.adv.join(''), x.pre.join(''), pred, x.obj.join('、'), x.tail].join(''); }
    if (/^(即使|就算)/.test(pred)) { const h = pred.match(/^(即使|就算)/)[0]; return h + [subj, x.adv.join(''), x.pre.join(''), pred.slice(h.length), x.obj.join('、'), x.tail].join(''); }
    if (x.ye && !subj) pred = '也' + pred;
    return x.head + [subj, x.adv.join(''), x.pre.join(''), pred, x.obj.join('、'), x.tail].join('');
  }

  // 一句歌詞 → { zh, src: 'pair'（例句配對）| 'mix'（部分配對）| 'auto'（拼句）}
  function line(jp, tokens) {
    const idx = index(), key = norm(jp);
    if (!key) return { zh: '', src: '' };
    if (idx.has(key)) return { zh: idx.get(key), src: 'pair' };
    const toks = tokens || (window.JPText ? JPText.tokenize(jp) : []);
    // 依「、」「空格」切分句；每個分句先配對，配不到才拼句
    const parts = []; let cur = [];
    for (const t of toks) { if (t.sym && /[、，,\s　。！？!?]/.test(t.s)) { if (cur.length) parts.push(cur); cur = []; } else cur.push(t); }
    if (cur.length) parts.push(cur);
    let paired = 0;
    const zh = parts.map(p => {
      const k = norm(p.map(t => t.s).join(''));
      if (idx.has(k)) { paired++; return idx.get(k); }
      return compose(p);
    }).filter(Boolean);
    const out = zh.join('，').replace(/，，+/g, '，').replace(/，$/, '');
    return { zh: out, src: paired ? (paired === parts.length ? 'pair' : 'mix') : 'auto' };
  }

  window.LyricZh = { line, compose, norm, _reset() { IDX = null; } };
})();
