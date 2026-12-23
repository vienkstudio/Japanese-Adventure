// 歌曲與影片頁測試：播放清單網址、播放清單訊息、影片的單字文法跟著字幕捲
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}\n   得到 ${JSON.stringify(a)}\n   應為 ${JSON.stringify(b)}`);

const c = { console, URL, URLSearchParams, AbortController, setTimeout, clearTimeout, localStorage: { getItem: () => null, setItem() { } }, navigator: { onLine: true }, App: { esc: x => String(x), toast() { }, register() { }, state: {}, idb: {} } };
c.window = c; vm.createContext(c);
['js/link-import.js', 'js/songs.js'].forEach(f => vm.runInContext(rd(f), c));
const { LinkImport: L, Songs: S } = c;

/* 1) 播放清單網址 */
const PL = 'PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI';
eq(L.playlistID('https://www.youtube.com/playlist?list=' + PL), PL, '播放清單頁');
eq(L.playlistID('https://youtube.com/playlist?list=' + PL + '&si=abc'), PL, '手機分享的網址');
eq(L.playlistID('https://music.youtube.com/playlist?list=OLAK5uy_kabcdefghijklmnopqrstuvwxyz12345'), 'OLAK5uy_kabcdefghijklmnopqrstuvwxyz12345', 'YouTube Music 專輯');
eq(L.playlistID('https://music.youtube.com/browse/VL' + PL), PL, 'YouTube Music browse/VL…');
eq(L.playlistID('https://www.youtube.com/watch?v=ZRtdQ81jPUQ&list=RDZRtdQ81jPUQ&start_radio=1'), 'RDZRtdQ81jPUQ', '合輯');
eq(L.playlistID('https://youtu.be/ZRtdQ81jPUQ?list=' + PL), PL, 'youtu.be');
eq(L.playlistID('https://www.youtube.com/watch?v=ZRtdQ81jPUQ'), '', '單曲不是清單');
eq(L.playlistID('https://example.com/playlist?list=' + PL), '', '別的網站');
eq(L.playlistID('https://www.youtube.com/playlist?list=a%22%3E%3Cscript%3E'), '', '怪字元');
eq(L.playlistID(''), '', '空白');
ok(L.privateList('WL') && L.privateList('LL') && L.privateList('LM') && !L.privateList(PL), '稍後觀看、喜歡的影片是私人清單');
eq(L.youtubeID('https://www.youtube.com/watch?v=ZRtdQ81jPUQ&list=' + PL), 'ZRtdQ81jPUQ', '同時有單曲');

/* 2) 播放器回報的清單 */
eq(L.playlistIDs({ info: { playlist: ['ZRtdQ81jPUQ', 'x', null, 'dy90tA3TT1c', 'ZRtdQ81jPUQ'] } }), ['ZRtdQ81jPUQ', 'dy90tA3TT1c'], '去掉壞的和重複的');
eq(L.playlistIDs({ info: { playlist: null } }), null, '還沒有清單');
eq(L.playlistIDs({ event: 'onError', info: 150 }), null, '錯誤訊息');

/* 歌詞配錯歌手：英文歌名撞名時不直接套 */
ok(!L.artistIn('Chilli Beans.', "ILLIT (아일릿) ‘It’s Me’ Official MV HYBE LABELS"), "ILLIT「It's Me」不能套到 Chilli Beans.");
ok(L.artistIn('米津玄師', '米津玄師  Kenshi Yonezu - IRIS OUT 米津玄師') && L.artistIn('Kenshi Yonezu (米津玄師)', '米津玄師 - IRIS OUT'), '標題有歌手，羅馬字和漢字並列也算');
ok(L.artistIn('KANA-BOON', 'KANA-BOON - Silhouette KANABOONVEVO'), '歌手有符號');
ok(!L.artistIn('', 'IRIS OUT') && !L.artistIn('A', 'IRIS OUT A'), '空白、單一字母不算');
ok(L.coverParse('【推しの子】STAR☆T☆RAIN/新生B小町【第十一話「アイドル」挿入歌】', '', []).cands.slice(0, 2).every(c => c.track !== 'アイドル'), '集數標題「第十一話「…」」不是歌名');
eq(L.coverParse('YOASOBI「アイドル」 Official Music Video', 'YOASOBI', []).cands[0].track, 'アイドル', '一般的「歌名」照舊');
ok(!/V\.auto\s*=\s*!!/.test(rd('js/songs.js')), 'V.auto 是逐句中文的暫存，不能拿來記自動播放');

/* 3) 影片的單字文法跟著字幕：這一句沒有單字時停在前一組 */
eq([-1, 0, 1, 2, 5, 9].map(i => S.nearIndex([0, 2, 5], i)), [-1, 0, 0, 1, 2, 2], 'nearIndex');
eq(S.nearIndex([3, 4], 1), -1, '還沒唱到第一組');
const src = rd('js/songs.js');
ok(!/data-sgtab|sg-next|sg-pos|V\.next\b|V\.list\b/.test(src + rd('css/reader.css')), '歌曲頁維持 3.49.0：沒有分頁、沒有下一首');
ok(/sg-vdet/.test(src) && /sg-gsum/.test(src), '歌曲頁維持 3.49.0：本曲單字在歌詞下面、用到的文法在上面');
ok(/value="add">＋ 讀取播放清單/.test(src) && /id="sgList"/.test(src), '選單和「＋」都能讀播放清單');

/* 4) 練這首：聽力填空、跟著念、成效（句子為自擬，不收歌詞） */
{
  vm.runInContext(rd('js/song-practice.js'), c);
  const P = c.SongPractice, T = (...a) => a.map(([s, kana, sym]) => ({ s, kana: kana || '', sym: !!sym }));
  eq(P.kanaKey('カタカナー、づつ を！'), 'かたかなずつお', '讀音：片假名、長音、同音字');
  const row = T(['今日', 'きょう'], ['は', ''], ['、', '', 1], ['空', 'そら'], ['が', ''], ['青い', 'あおい'], ['Hello', '']);
  eq(P.compare(row, [T(['今日', 'きょう'], ['は'], ['空', 'そら'], ['が'], ['青い', 'あおい'])]).pct, 100, '全部念對');
  { const r = P.compare(row, [T(['今日', 'きょう'], ['は'], ['空', 'そら'], ['が'])]); ok(r.pct < 100 && r.pct > 60 && r.ok[5] === false && r.ok[0] === true, '漏念一個字：扣分並標出來 ' + JSON.stringify(r)); ok(r.ok[2] === null && r.ok[6] === null, '符號、英文不列入'); }
  eq(P.compare(row, [T(['京', 'きょう'], ['葉', 'は'], ['空', 'そら'], ['が'], ['青い', 'あおい'])]).pct, 100, '寫法不同、讀音相同算對');
  ok(P.compare(row, [T(['猫', 'ねこ'], ['好き', 'すき'])]).pct < 40, '念別的句子分數要低');
  eq([P.compare(row, []).pct, P.compare(row, [[]]).pct, P.compare([], [row]).pct], [0, 0, 0], '沒聽到、空白');
  ok(P.compare(row, [T(['猫', 'ねこ']), T(['今日', 'きょう'], ['は'], ['空', 'そら'], ['が'], ['青い', 'あおい'])]).k === 1, '幾種辨識結果取最像的');

  const L = [{ jp: '朝の空', t: 1 }, { jp: '夜の海', t: 4 }, { jp: '', t: 6 }, { jp: '朝の空', t: 40 }, { jp: '山の風', t: null }, { jp: '花と花', t: 44 }, { jp: '白い雪', t: 47 }];
  eq([P.lineEnd(L, 0, 0, 5), P.lineEnd(L, 1, 0, 5), P.lineEnd(L, 6, 100, 5), P.lineEnd(L, 4, 0, 5)], [4, 6, 52, null], '每句的結束時間：下一句、最後一句不放整段間奏、沒時間');
  ok(P.lineEnd([{ jp: 'x', t: 10 }, { jp: 'y', t: 60 }], 0, 0, 6) <= 15, '後面是長間奏時不一直放');
  eq(P.lineEnd([{ jp: 'x', t: 10, e: 12 }], 0, 0, 6), 12, '有寫結束時間就用它');
  const W = { 朝: 'あさ', 空: 'そら', 夜: 'よる', 海: 'うみ', 山: 'やま', 風: 'かぜ', 花: 'はな', 雪: 'ゆき' };
  const words = i => Object.keys(W).filter(k => L[i].jp.includes(k)).map(k => ({ it: { id: 'v:' + k }, s: k, kana: W[k], pos: 'n' }));
  for (let r = 0; r < 30; r++) {
    const qs = P.cloze(L, words, it => (it.id === 'v:海' ? 0 : 1), 10);
    ok(qs.length >= 3 && new Set(qs.map(q => q.it.id)).size === qs.length, '同一個字只考一次');
    ok(new Set(qs.map(q => L[q.i].jp)).size === qs.length, '重複的句子只出一次');
    ok(qs.every(q => L[q.i].t != null && q.before + q.s + q.after === L[q.i].jp && !(q.before + q.after).includes(q.s)), '挖一個整字、沒時間的句子不出、同句出現兩次的字不挖');
    ok(qs.every(q => q.opts.length >= 3 && q.opts.length <= 4 && q.opts.filter(o => o.s === q.s).length === 1 && new Set(q.opts.map(o => o.kana)).size === q.opts.length && q.opts.every(o => o.s === q.s || !L[q.i].jp.includes(o.s))), '選項：一個對、讀音不重複、句子裡看不到');
  }
  ok(Array.from({ length: 20 }, () => P.cloze(L, words, it => (it.id === 'v:海' ? 0 : 1), 1)[0].s).every(s => s === '海'), '還不會的字先考');
  const song = { pr: { c: [[1, 5, 10], [2, 8, 10]], miss: { 'v:海': [2, '海', 'うみ', '海'] }, say: { a: [90, 1], b: [40, 1] } } };
  const st = P.stats(song, [{ id: 'v:海' }, { id: 'v:空' }], [{ id: 'g:x' }], id => (id === 'v:空' ? 'ok' : 'no'));
  eq([st.hear, st.hears, st.say, st.word, st.gram, st.miss[0].jp, st.weak], [80, [50, 80], 65, [1, 2], [0, 1], '海', [{ key: 'b', pct: 40 }]], '學習成效摘要');
  eq([P.stats({}, [], [], () => 'no').hear, P.stats({}, [], [], () => 'no').say], [null, null], '沒練過不顯示 0%');
  const sp = rd('js/song-practice.js');
  ok(/song-practice/.test(rd('index.html')) && /sg-prac/.test(src) && (src.match(/sg-prac/g) || []).length === 3, '歌曲頁只多一個「練習」按鈕');
  ok(/Learn\.record\(id, 0,/.test(sp) && !/Learn\.record\(id, [12]/.test(sp), '聽錯放回複習；聽對不算會了');
  ok(/不存錄音/.test(sp), '畫面講明聲音怎麼處理');
}

console.log(`歌曲頁：${pass} 過、${fail} 失敗`);
process.exit(fail ? 1 : 0);
