// 3D 心智圖：動詞變化形／時態體貌網路 ＋ 變化產生器
(function () {
  const M = window.MIND = window.MIND || { lex: {}, gram: [] };
  // kind: form 變化形、tense 時態、aspect 體貌；from: 由哪一形變來（圖上的邊）
  M.CONJ = [
    { id: 'dict', name: '辭書形', kind: 'form', ex: '書く', rule: '字典上的原形；普通體非過去' },
    { id: 'masu', name: 'ます形', kind: 'form', from: 'dict', ex: '書きます', rule: '一類：う段→い段＋ます；二類：去る＋ます；する→します、来る→来ます' },
    { id: 'te', name: 'て形', kind: 'form', from: 'dict', ex: '書いて', rule: '一類音便：う・つ・る→って、む・ぶ・ぬ→んで、く→いて、ぐ→いで、す→して（行く→行って）；二類：去る＋て' },
    { id: 'ta', name: 'た形', kind: 'form', from: 'te', ex: '書いた', rule: 'て形的て→た、で→だ' },
    { id: 'nai', name: 'ない形', kind: 'form', from: 'dict', ex: '書かない', rule: '一類：う段→あ段＋ない（う→わ）；二類：去る＋ない；ある→ない' },
    { id: 'pot', name: '可能形', kind: 'form', from: 'dict', ex: '書ける', rule: '一類：う段→え段＋る；二類：去る＋られる；する→できる' },
    { id: 'pass', name: '被動形', kind: 'form', from: 'nai', ex: '書かれる', rule: '一類：あ段＋れる；二類：去る＋られる；する→される' },
    { id: 'caus', name: '使役形', kind: 'form', from: 'nai', ex: '書かせる', rule: '一類：あ段＋せる；二類：去る＋させる；する→させる' },
    { id: 'cpass', name: '使役被動形', kind: 'form', from: 'caus', ex: '書かされる', rule: '一類：あ段＋される（す結尾用させられる）；二類：させられる' },
    { id: 'vol', name: '意向形', kind: 'form', from: 'dict', ex: '書こう', rule: '一類：う段→お段＋う；二類：去る＋よう；する→しよう' },
    { id: 'imp', name: '命令形', kind: 'form', from: 'dict', ex: '書け', rule: '一類：う段→え段；二類：去る＋ろ；する→しろ、来る→来い' },
    { id: 'proh', name: '禁止形', kind: 'form', from: 'dict', ex: '書くな', rule: '辭書形＋な' },
    { id: 'ba', name: 'ば形', kind: 'form', from: 'dict', ex: '書けば', rule: '一類：う段→え段＋ば；二類：去る＋れば' },
    { id: 'tara', name: 'たら形', kind: 'form', from: 'ta', ex: '書いたら', rule: 'た形＋ら' },
    { id: 't-npast', name: '非過去（現在・未來）', kind: 'tense', from: 'dict', ex: '書く／書きます', rule: '辭書形或ます形；表習慣、未來、真理' },
    { id: 't-past', name: '過去', kind: 'tense', from: 'ta', ex: '書いた／書きました', rule: 'た形或ました' },
    { id: 'a-prog', name: '進行・狀態（ている）', kind: 'aspect', from: 'te', ex: '書いている', rule: 'て形＋いる；動作進行或結果持續' },
    { id: 'a-res', name: '結果狀態（てある）', kind: 'aspect', from: 'te', ex: '書いてある', rule: '他動詞て形＋ある；有人刻意做好的狀態' },
    { id: 'a-perf', name: '完了・遺憾（てしまう）', kind: 'aspect', from: 'te', ex: '書いてしまう', rule: 'て形＋しまう（口語ちゃう）' },
    { id: 'a-prep', name: '準備・放置（ておく）', kind: 'aspect', from: 'te', ex: '書いておく', rule: 'て形＋おく（口語とく）' },
    { id: 'a-chg', name: '變化・趨向（ていく／てくる）', kind: 'aspect', from: 'te', ex: '増えていく', rule: 'て形＋いく（往後）／くる（至今）' },
    { id: 'a-exp', name: '經驗（たことがある）', kind: 'aspect', from: 'ta', ex: '書いたことがある', rule: 'た形＋ことがある' },
    { id: 'a-just', name: '剛剛（たばかり）', kind: 'aspect', from: 'ta', ex: '書いたばかり', rule: 'た形＋ばかり' },
    { id: 'a-about', name: '時間點（ところ）', kind: 'aspect', from: 'dict', ex: '書くところ／書いているところ／書いたところ', rule: '辭書形＋ところ＝正要；ている＋ところ＝正在；た＋ところ＝剛' }
  ];
  M.CONJ_BY = Object.fromEntries(M.CONJ.map(c => [c.id, c]));

  // 五段：う段 → 各段
  const ROW = {
    'う': 'わいうえお', 'く': 'かきくけこ', 'ぐ': 'がぎぐげご', 'す': 'さしすせそ', 'つ': 'たちつてと',
    'ぬ': 'なにぬねの', 'ぶ': 'ばびぶべぼ', 'む': 'まみむめも', 'る': 'らりるれろ'
  };
  const TE1 = { 'う': 'って', 'つ': 'って', 'る': 'って', 'む': 'んで', 'ぶ': 'んで', 'ぬ': 'んで', 'く': 'いて', 'ぐ': 'いで', 'す': 'して' };
  const HON = /(いらっしゃ|おっしゃ|くださ|なさ|ござ)る$/;
  function g1(w) {
    const st = w.slice(0, -1), u = w.slice(-1), r = ROW[u];
    if (!r) return null;
    const a = st + r[0], i = st + r[1], e = st + r[3], o = st + r[4];
    let te = st + TE1[u];
    if (/(行|い|往)く$/.test(w) && !/(歩|置|書|聞|引|開|解|弾|焼|吹|拭|好)く$/.test(w) && (w.endsWith('行く') || /^(いく|ゆく)$/.test(w) || /[てで](いく|ゆく)$/.test(w))) te = st + 'って';
    const isAru = w === 'ある' || w.endsWith('在る');
    const masuStem = HON.test(w) ? st + 'い' : i;
    return {
      dict: w, masu: masuStem + 'ます', te, nai: isAru ? 'ない' : a + 'ない', pot: e + 'る',
      pass: a + 'れる', caus: a + 'せる', cpass: u === 'す' ? a + 'せられる' : a + 'される',
      vol: o + 'う', imp: HON.test(w) ? st + 'い' : e, ba: e + 'ば'
    };
  }
  function g2(w) {
    const s = w.slice(0, -1);
    return { dict: w, masu: s + 'ます', te: s + 'て', nai: s + 'ない', pot: s + 'られる', pass: s + 'られる', caus: s + 'させる', cpass: s + 'させられる', vol: s + 'よう', imp: s + 'ろ', ba: s + 'れば' };
  }
  function g3(w) {
    let m;
    if ((m = w.match(/^(.*)(来る|くる)$/))) {
      const p = m[1], k = m[2] === '来る';
      const K = (kana, kanji) => p + (k ? kanji : kana);
      return { dict: w, masu: K('きます', '来ます'), te: K('きて', '来て'), nai: K('こない', '来ない'), pot: K('こられる', '来られる'), pass: K('こられる', '来られる'), caus: K('こさせる', '来させる'), cpass: K('こさせられる', '来させられる'), vol: K('こよう', '来よう'), imp: K('こい', '来い'), ba: K('くれば', '来れば') };
    }
    const p = w.replace(/(する|ずる)$/, '');
    if (/ずる$/.test(w)) return { dict: w, masu: p + 'じます', te: p + 'じて', nai: p + 'じない', pot: p + 'じられる', pass: p + 'じられる', caus: p + 'じさせる', cpass: p + 'じさせられる', vol: p + 'じよう', imp: p + 'じろ', ba: p + 'ずれば' };
    return { dict: p + 'する', masu: p + 'します', te: p + 'して', nai: p + 'しない', pot: p + 'できる', pass: p + 'される', caus: p + 'させる', cpass: p + 'させられる', vol: p + 'しよう', imp: p + 'しろ', ba: p + 'すれば' };
  }
  function addDerived(f) {
    if (!f) return null;
    f.ta = f.te.replace(/て$/, 'た').replace(/で$/, 'だ');
    f.tara = f.ta + 'ら';
    f.proh = f.dict + 'な';
    f['t-npast'] = f.dict + '／' + f.masu;
    f['t-past'] = f.ta + '／' + f.masu.replace(/ます$/, 'ました');
    f['a-prog'] = f.te + 'いる';
    f['a-res'] = f.te + 'ある';
    f['a-perf'] = f.te + 'しまう';
    f['a-prep'] = f.te + 'おく';
    f['a-chg'] = f.te + 'いく／' + f.te + 'くる';
    f['a-exp'] = f.ta + 'ことがある';
    f['a-just'] = f.ta + 'ばかり';
    f['a-about'] = f.dict + 'ところ';
    return f;
  }
  // 動詞變化：w＝辭書形（漢字或假名皆可）、grp＝1/2/3/s
  M.conjugate = function (w, grp) {
    if (!w) return null;
    w = String(w).split(/[;；、,]/)[0].trim();
    if (grp === 's') return addDerived(g3(w + 'する'));
    if (grp == 3 || /(する|来る|くる|ずる)$/.test(w) && grp != 1 && grp != 2) return addDerived(g3(w));
    if (grp == 2) return addDerived(g2(w));
    return addDerived(g1(w));
  };
  // 形容詞變化
  M.adjForms = function (w, pos) {
    w = String(w).split(/[;；、,]/)[0].trim();
    if (pos === 'i') {
      const s = /(いい|良い)$/.test(w) ? w.slice(0, -2) + (w.endsWith('良い') ? '良' : 'よ') : w.slice(0, -1);
      return { '現在': w, '否定': s + 'くない', '過去': s + 'かった', '過去否定': s + 'くなかった', 'て形': s + 'くて', '條件': s + 'ければ', '副詞': s + 'く', '變成': s + 'くなる' };
    }
    if (pos === 'na') return { '現在': w + 'だ', '否定': w + 'じゃない', '過去': w + 'だった', '過去否定': w + 'じゃなかった', 'て形': w + 'で', '條件': w + 'なら', '副詞': w + 'に', '連體': w + 'な', '變成': w + 'になる' };
    return null;
  };
  // 一個動詞的所有表層形：[表層形, 讀音, 變化種類]（文章斷詞 js/jp-text.js 和查詞 js/deinflect.js 共用）
  const hasKanji = s => /[㐀-鿿々]/.test(s || '');
  M.verbForms = function (w, grp, rd) {
    const f = M.conjugate(w, grp), fr = rd && rd !== w ? M.conjugate(rd, grp) : f;
    if (!f || !fr) return [];
    const out = [];
    // ある的否定形是「ない」（助動詞），不登記成「有」
    const P = (k, s, r) => { if (s && s !== w && !(/^(ある|有る|在る)$/.test(w) && /^な/.test(s))) out.push([s, r || s, k]); };
    ['masu', 'te', 'ta', 'nai', 'pot', 'pass', 'caus', 'cpass', 'vol', 'imp', 'ba', 'tara'].forEach(k => P(k, f[k], fr[k]));
    const st = f.masu.slice(0, -2), sr = fr.masu.slice(0, -2);
    if (st.length > 1 || hasKanji(st)) P('stem', st, sr);
    [['masen', 'ません'], ['mashita', 'ました'], ['maseNdeshita', 'ませんでした'], ['mashou', 'ましょう'], ['tai', 'たい'], ['tai', 'たく'], ['tai', 'たかった'], ['tai', 'たくない'], ['tai', 'たくて'], ['stem', 'ながら'], ['stem', 'すぎる'], ['stem', 'すぎ'], ['stem', 'やすい'], ['stem', 'にくい'], ['stem', 'なさい'], ['stem', 'かた'], ['stem', '方']]
      .forEach(([k, x]) => P(k, st + x, sr + (x === '方' ? 'かた' : x)));
    const nb = f.nai.slice(0, -1), nr = fr.nai.slice(0, -1);
    const zb = f.nai.slice(0, -2), zr = fr.nai.slice(0, -2);
    if (f.nai !== 'ない') { P('nai', zb + 'ず', zr + 'ず'); P('nai', zb + 'ずに', zr + 'ずに'); }
    // V3.36.2 歌詞常見口語否定：止まらん、知らねえ、分かんねー（只限五段：未然形接 ん／ねえ）
    if (String(grp) === '1' && /[あかがさたなばまらわ]$/.test(zb)) ['ん', 'ねえ', 'ねぇ', 'ねー', 'んかった'].forEach(x => P(x === 'んかった' ? 'nakatta' : 'nai', zb + x, zr + x));
    [['nakatta', 'かった'], ['nakute', 'くて'], ['naide', 'いで'], ['nakereba', 'ければ'], ['nakereba', 'きゃ'], ['nakereba', 'くちゃ'], ['nai', 'くても']].forEach(([k, x]) => P(k, nb + x, nr + x));
    [['teru', 'る'], ['teru', 'た'], ['teru', 'ます'], ['te', 'も'], ['te', 'は'], ['teru', 'て'], ['teru', 'ても'], ['teru', 'たら'], ['teru', 'ない'], ['teru', 'なかった'], ['teru', 'たって']].forEach(([k, x]) => P(k, f.te + x, fr.te + x));
    // 〜なくなる（不再…）：見えなくなる、会えなくなった
    [['nakunaru', 'くなる'], ['nakunaru', 'くなった'], ['nakunaru', 'くなって'], ['nakunaru', 'くなっちゃう'], ['nakunaru', 'くなっちゃった']].forEach(([k, x]) => P(k, nb + x, nr + x));
    P('tari', f.ta + 'り', fr.ta + 'り');
    // 〜たって（泣いたって＝就算哭）；〜てく（〜ていく 口語：消えてく、置いてかないで）
    P('teru', f.ta + 'って', fr.ta + 'って');
    ['く', 'かない', 'かないで', 'った', 'って', 'こう'].forEach(x => P('teku', f.te + x, fr.te + x));
    // 口語縮約：〜ちゃう／〜ちゃ（てしまう、ては）、〜とく（ておく）、〜らんない（られない）
    const tb = f.te.slice(0, -1), trb = fr.te.slice(0, -1), dz = /で$/.test(f.te);
    const CH = dz ? 'じゃ' : 'ちゃ', TO = dz ? 'ど' : 'と';
    ['う', 'った', 'って', 'います', 'いました', ''].forEach(x => P(x ? 'chau' : 'cha', tb + CH + x, trb + CH + x));
    ['く', 'いて', 'いた', 'きます'].forEach(x => P('toku', tb + TO + x, trb + TO + x));
    if (String(grp) === '2') { P('pot', st + 'らんない', sr + 'らんない'); P('pot', st + 'らんねえ', sr + 'らんねえ'); }
    if (String(grp) === '2' && st.length >= 1 && (hasKanji(st) || st.length >= 2)) ['れる', 'れない', 'れなかった', 'れなくて', 'れた', 'れて', 'れます', 'れません'].forEach(x => P('pot', st + x, sr + x));   // V3.36.2 ら抜き（信じれない、見れる）
    // 可能／被動／使役／使役被動形本身是二類動詞，再展開常用形（使役被動：させられた、食べさせられた — 詞彙涵蓋對抗 R2）
    ['pot', 'pass', 'caus', 'cpass'].forEach(k => {
      const g = M.conjugate(f[k], 2), gr = M.conjugate(fr[k], 2); if (!g || !gr) return;
      // 使役被動只展開最常用的形（させられた／させられて／させられない／させられます），省記憶體
      if (k === 'cpass') { ['masu', 'te', 'ta', 'nai'].forEach(x => P(k, g[x], gr[x])); return; }
      ['masu', 'te', 'ta', 'nai', 'vol'].forEach(x => P(k, g[x], gr[x]));
      // 使役形再加被動＝長形使役被動（待たせられた、行かせられて）
      if (k === 'caus' && g.pass) { const gp = M.conjugate(g.pass, 2), gpr = M.conjugate(gr.pass, 2); P('cpass', g.pass, gr.pass); if (gp && gpr) ['te', 'ta', 'nai'].forEach(x => P('cpass', gp[x], gpr[x])); }
      P(k, g.masu.replace(/ます$/, 'ません'), gr.masu.replace(/ます$/, 'ません'));
      P(k, g.masu.replace(/ます$/, 'ました'), gr.masu.replace(/ます$/, 'ました'));
      P(k, g.nai.replace(/い$/, 'かった'), gr.nai.replace(/い$/, 'かった'));
      // 会えなくて、忘れられなければ、言われなくても
      ['くて', 'ければ', 'くても', 'くなる', 'くなった', 'くなっちゃう', 'くなっちゃった'].forEach(x => P(k, g.nai.replace(/い$/, x), gr.nai.replace(/い$/, x)));
      // 愛されたい、飛べたら、飛べれば、知れず
      const gs = g.masu.slice(0, -2), grs = gr.masu.slice(0, -2);
      ['たい', 'たくない', 'たかった', 'たくて'].forEach(x => P(k, gs + x, grs + x));
      P(k, g.tara, gr.tara); P(k, g.ba, gr.ba);
      P(k, g.nai.slice(0, -2) + 'ず', gr.nai.slice(0, -2) + 'ず');
    });
    return out;
  };
  // い形容詞的所有表層形
  M.adjSurface = function (w, rd) {
    const st = /(いい|良い)$/.test(w) ? w.slice(0, -2) + (w.endsWith('良い') ? '良' : 'よ') : w.slice(0, -1);
    const sr = /(いい|よい)$/.test(rd) ? rd.slice(0, -2) + 'よ' : rd.slice(0, -1);
    return ['くない', 'かった', 'くなかった', 'くて', 'ければ', 'く', 'くなる', 'くなった', 'くなります', 'くなりました', 'くありません', 'くても', 'さ', 'そう', 'すぎる', 'すぎ', 'すぎて', 'すぎた', 'くないです', 'かったです']
      .map(x => [st + x, sr + x, 'adj']);
  };
})();
