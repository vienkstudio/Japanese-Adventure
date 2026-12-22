// Codex R10／R11 對抗修正回歸（3.24.3 已證項目）：node tools/test-r11.mjs
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let fail = 0, pass = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
const C = rd('js/core.js'), L = rd('js/learn.js'), K = rd('js/kb.js'), LK = rd('js/lookup.js'), LI = rd('js/link-import.js'), R = rd('js/reader.js'), MT = rd('js/mind-tree.js'), PR = rd('js/practice.js'), SG = rd('js/songs.js'), NV = rd('js/nav.js');
// data-review 1／daily-life R10-03：IDB 讀失敗不能當成功空庫
ok(/\.catch\(\(\) => null\);   \/\/ 讀取失敗回 null/.test(C) && /x == null\) return 'fail'/.test(C) && /讀取自己匯入的文章／歌曲失敗/.test(C), '備份：IDB 讀取失敗要警示，不當成空庫');
// import-review 3／content-import R10-04：音檔 ArrayBuffer 可還原
ok(/__bin/.test(C) && /idb: IDBALL \}, binOut\)/.test(C) && /JSON\.parse\(txt, binIn\)/.test(C), '備份：音檔用 base64 存、還原時解回 ArrayBuffer');
{ // 實際編解碼
  const binOut = eval('(' + C.match(/const binOut = (\(k, v\) => \{[\s\S]*?\n  \});/)[1] + ')'), binIn = eval('(' + C.match(/const binIn = (\(k, v\) => \{[\s\S]*?\n  \});/)[1] + ')');
  const u = new Uint8Array([0, 1, 2, 250, 255, 128]), j = JSON.stringify({ a: u.buffer }, binOut), back = JSON.parse(j, binIn).a;
  ok(back instanceof ArrayBuffer && [...new Uint8Array(back)].join() === [...u].join(), '音檔位元組還原一致');
}
ok(/s\.src\.buf instanceof ArrayBuffer/.test(SG), '舊備份還原的音檔 {} 當成沒有音源');
// employment C2：帶句點的舊 p: 鍵也要修讀音
ok(/'p:' \+ normP\(k\.slice\(2\)\) === id/.test(L) && (L.match(/確認いたしますので、少々お時間をいただけますでしょうか。'\), \{ kana/g) || []).length === 2, '商務舊句卡：句點鍵也套讀音修正，learnFix=1 的再套一次');
// language L3／colloquial P1：自填、閱讀、歌曲引用不被污染遷移改寫
ok(/const own = e =>/.test(L) && /!own\(LL\[k\]\)/.test(L), '自填／閱讀／歌曲引用的句卡不被 ますですか 修正改寫');
// data-review 3／daily-life R10-02：最近開啟存穩定 ID
ok(/'vs:' \+ it\.lv \+ ':' \+ Learn\.rowId\(it\.raw\)/.test(K) && /x\.startsWith\('w:'\) \? null/.test(K) && /舊版紀錄無法確認是哪個詞/.test(K), '最近開啟：新紀錄存穩定 ID，舊位置 ID 不猜詞');
// native-testing C2：找不到的收藏可取消
ok(/function extras/.test(K) && /data-unfav/.test(K) && /Learn\.fav\(x\.dataset\.unfav, false\)/.test(K), '收藏頁：辭典找不到的收藏列出來並可取消');
// import-review 1：自填詞義同步到同 ID 的加卡項目
ok(/if \(App\.trackBtn\) App\.trackBtn\(item\);/.test(R), '自填中文存好後，同一詞的「＋不會清單」指向新中文');
// import-review 2：三行同步 LRC＋plain=null 不清空
{
  const src = LI.match(/function lrcResult\(r, score\) \{[\s\S]*?\n  \}/)[0];
  const parseLRC = t => t.split('\n').map(l => { const m = l.match(/^\[(\d+):(\d+(?:\.\d+)?)\](.*)$/); return m ? { jp: m[3].trim(), zh: '', t: +m[1] * 60 + +m[2] } : null; }).filter(Boolean);
  const tidy = s => String(s || ''), dropTrans = a => a;
  const f = new Function('parseLRC', 'tidy', 'dropTrans', src + '; return lrcResult;')(parseLRC, tidy, dropTrans);
  const r3 = f({ syncedLyrics: '[00:01.00]あいう\n[00:03.00]かきく\n[00:06.00]さしす', plainLyrics: null, trackName: 't', artistName: 'a' }, 1);
  ok(r3.lines.length === 3 && r3.timed && r3.lines[1].t === 3, '三行同步歌詞、沒有純文字：保留三行與時間');
  const r3p = f({ syncedLyrics: '[00:01.00]あ\n[00:03.00]か', plainLyrics: 'あいうえお\nかきくけこ\nさしすせそ', trackName: 't', artistName: 'a' }, 1);
  ok(!r3p.timed && r3p.lines.length === 3, '同步太短但有純文字：用純文字');
  const r4 = f({ syncedLyrics: '[00:00.00]a\n[00:03.00]b\n[00:06.00]c\n[00:09.00]d', plainLyrics: null, trackName: 't', artistName: 'a' }, 1);
  ok(r4.timed && r4.lines.length === 4, '四行同步維持');
  const r0 = f({ syncedLyrics: '', plainLyrics: '', trackName: 't', artistName: 'a' }, 1);
  ok(r0.lines.length === 0, '真正空內容仍是空');
}
// language L5：長音符號羅馬字
ok(/const demac = /.test(LK) && /norm = s => demac\(/.test(LK) && /pb\.search\(demac\(raw\)\)/.test(LK), '查詢：kōhī、tōkyō 展開成 koohii、toukyou');
// flow-review／learning-map C5：波浪號
ok(/\[〜～~\]/.test(MT) && /〜~～/.test(LK.match(/const norm = .*/)[0]), '文法樹與辭典搜尋：〜／～／~ 視為同一個');
// learning-map C4：排序錯題可複習
ok(/missed\.add\(k\); addWrong\(App\.wordItem\(\{ jp: steps\[k\]\.jp/.test(PR), '到店流程排錯的步驟記進不會清單（同 ID 不重複）');
// guides T10-03：119 逐位讀法
ok(/'いちいちきゅう'/.test(NV) && /いちいちきゅう\|ひゃくじゅうきゅう/.test(LK), '119 逐位讀法找得到緊急求助');
// daily-life R10-04：正式全名導到不在票
ok(/\[\/不在\.\*\(連絡\|通知\)\?票\|ご不在\/, '不在票'/.test(LK) && /data-aliasq/.test(LK), '郵便物等ご不在等連絡票 → 提示不在票');
// data 6：db-import 全量重建要保留延伸詞典、改紀錄串流、KEYQ 有 world
{ const I = rd('tools/db-import.mjs');
  ok(/function carryCatalog\(db\)/.test(I) && /--no-catalog/.test(I) && /--carry/.test(I), '匯入：延伸詞典從舊 DB 搬回（--carry／--no-catalog）');
  ok(/byRaw = db\.prepare/.test(I) && /bySame = db\.prepare/.test(I) && !/byKey\.get\(r\.headword, r\.reading\)/.test(I), '匯入：舊詞列用原始紀錄或詞性全同對應，不只用詞形讀音');
  ok(/world: 'SELECT id FROM learning_contents WHERE code=\?'/.test(I) && /instr\(\?1,'\|'\)/.test(I), '匯入：KEYQ 有 world、詞彙鍵可用索引');
  ok(/--force/.test(I) && /\.prev/.test(I), '匯入：有未套用修改時拒跑，舊 DB 改名保留'); }
console.log(fail ? `✗ test-r11：${pass} 通過，${fail} 失敗` : `✓ test-r11：${pass} 通過，0 失敗`);
process.exit(fail ? 1 : 0);
