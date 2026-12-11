// 歌詞翻譯系統測試：全部用模擬供應者與「測試用句子」（非歌詞），預設不連網（連網冒煙測試加 --net）。
//   node tools/test-lyric-translate.mjs [--net]
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { loadAll, PKG } from './lib.mjs';
const LT = createRequire(import.meta.url)(path.join(PKG, 'js', 'lyric-translate.js'));
const { sys } = loadAll();
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL ' + m); } };
const sec = t => console.log('\n■ ' + t);
const sleep = () => Promise.resolve();

// 測試用句子（自編短句，非歌詞）
const SONG = ['今日は天気がいいね', '手を洗ってから行こう', '', '今日は天気がいいね', '♪ la la la', 'Hello world', '雨が降ったら帰ろう'];
const Z = { '今日は天気がいいね': '今天天氣真好呢', '手を洗ってから行こう': '先洗手再走吧', '雨が降ったら帰ろう': '要是下雨就回去吧' };

sec('A. 分段與去重');
const seg = LT.segment(SONG);
ok(seg.units.length === 3, `不重複的日文行應為 3，實得 ${seg.units.length}`);
ok(seg.units[0].idx.join() === '0,3', '重複行（副歌）應合併成同一單位');
ok(seg.skip[2] === 'blank' && seg.skip[4] === 'non-ja' && seg.skip[5] === 'non-ja', '空行與非日文行應略過');
ok(seg.stanzas.length === 2, '空行應分段');
ok(seg.units[1].prev === '今日は天気がいいね' && seg.units[1].next === '', '前後文（同段內）');

sec('B. 整首翻譯：重複行只送一次、順序與行號對應');
let sent = [];
const pv = LT.providers.mock((it) => { sent.push(it.jp); return Z[it.jp] || ''; });
const r = await LT.translateSong(SONG, { provider: pv, sleep });
ok(sent.length === 3, `重複行只應送出一次，實送 ${sent.length}`);
ok(r.lines[0].zh === r.lines[3].zh && r.lines[0].zh === '今天天氣真好呢', '副歌兩行應有相同譯文');
ok(r.lines[2].zh === '' && r.lines[4].zh === '' && r.lines[5].zh === '', '空行／非日文行不翻');
ok(r.lines.length === SONG.length && r.lines.every((x, i) => x.index === i), '結果行數與行號');

sec('C. 快取：第二次不再呼叫供應者');
const cache = new Map(); sent = [];
await LT.translateSong(SONG, { provider: pv, cache, sleep });
const n1 = sent.length; sent = [];
await LT.translateSong(SONG, { provider: pv, cache, sleep });
ok(n1 === 3 && sent.length === 0, `第二次應全數命中快取，實送 ${sent.length}`);

sec('D. 不覆蓋使用者自己填的中文，也不送出');
sent = [];
const mixed = [{ jp: '今日は天気がいいね', zh: '我自己譯的' }, { jp: '手を洗ってから行こう', zh: '' }];
const r2 = await LT.translateSong(mixed, { provider: pv, sleep });
ok(r2.lines[0].zh === '我自己譯的' && r2.lines[0].zs === 'user', '使用者譯文應保留並標 user');
ok(sent.join() === '手を洗ってから行こう', '使用者已填的行不應送出');
const mg = LT.merge([{ jp: 'a', zh: '保留', t: 1 }, { jp: '手を洗ってから行こう', zh: '', t: 2 }], { lines: [{ zh: '機翻甲' }, { zh: '先洗手再走吧' }] });
ok(mg[0].zh === '保留' && mg[0].t === 1 && mg[1].zh === '先洗手再走吧' && mg[1].zs === 'mt' && mg[1].t === 2, 'merge 只填空的 zh、保留 t');

sec('E. 失敗處理：批次失敗→重試→降級逐句；單句失敗標 failed');
const flaky = { name: 'flaky', translate: async (items) => { if (items.length > 1) throw new Error('boom'); if (items[0].jp === '雨が降ったら帰ろう') throw new Error('bad'); return [Z[items[0].jp]]; } };
const r3 = await LT.translateSong(SONG, { provider: flaky, sleep, retries: 1 });
ok(r3.lines[0].zh && r3.lines[1].zh, '批次失敗後應降級成逐句並成功');
ok(r3.lines[6].zh === '' && r3.lines[6].flags.includes('failed') && r3.stats.failed === 1, '逐句仍失敗應標 failed');
const short = { name: 'short', translate: async () => ['只回一個'] };
const r4 = await LT.translateSong(SONG, { provider: short, sleep, retries: 0, batch: 5 });
ok(r4.lines.filter(x => x.zh).length >= 1, '回傳數量不符時降級逐句仍能取得部分結果');

sec('F. 可中止、進度回報');
const ab = { aborted: false }; const prog = [];
const slow = LT.providers.mock(() => { ab.aborted = true; return 'x譯'; });
const r5 = await LT.translateSong(SONG, { provider: slow, sleep, batch: 1, signal: ab, onProgress: p => prog.push(p.done) });
ok(r5.stats.aborted === true && r5.lines[0].zh && r5.lines[1].zh === '' && r5.lines[6].zh === '', '中止後應停止並保留已完成（副歌兩行同譯，其餘未翻）');
ok(prog.length >= 1 && prog[0] === 1, '進度回報');

sec('G. 品質檢查旗標');
ok(LT.check('今日は天気がいい', '').includes('empty'), 'empty');
ok(LT.check('今日は天気がいいね', '今日は天気がいいね').includes('same'), 'same');
ok(LT.check('今日は天気がいいね', 'きょうはてんきがいいねえ').includes('kana'), 'kana');
ok(LT.check('今日は天気がいいね', '今天天气真好').includes('simplified'), 'simplified');
ok(LT.check('今日は天気がいいね', '今天天氣真好').length === 0, '正常譯文不應有旗標');
ok(LT.check('とてもとてもとても長い歌詞の一行です', '嗯').includes('length'), 'length');
ok(LT.check('君は僕のヒーロー', '你是我的英雄', { glossary: [['ヒーロー', '英雄']] }).length === 0, '術語表相符無旗標');
ok(LT.check('君は僕のヒーロー', '你是我的勇者', { glossary: [['ヒーロー', '英雄']] }).includes('glossary:ヒーロー'), '術語表不符');
ok(LT.fixSimplified('这是我们说的') === '這是我們說的', '簡轉繁（無歧義字）');
const rs = await LT.translateSong(['今日は天気がいいね'], { provider: LT.providers.mock(() => '今天天气真好'), sleep });
ok(rs.lines[0].zh === '今天天氣真好' && rs.lines[0].flags.includes('fixed-simplified'), '簡體應自動修正並標記');

sec('H. LLM 提示與回傳解析');
const items = [{ jp: '手を洗ってから行こう', prev: '', next: '', hint: [{ text: 'てから', pat: '〜てから', zh: '～之後再～' }] }];
const pr = LT.buildPrompt(items, { title: 'T', glossary: [['ヒーロー', '英雄']] });
ok(/信/.test(pr.system) && /達/.test(pr.system) && /雅/.test(pr.system), '提示須含信達雅準則');
ok(/JSON/.test(pr.system) && pr.user.includes('〜てから') && pr.user.includes('ヒーロー＝英雄'), '提示須含 JSON 要求、文法提示與術語表');
ok(JSON.stringify(LT.parseJsonArray('好的：\n["甲","乙"]\n以上', 2)) === '["甲","乙"]', '應能從夾雜文字中取出陣列');
ok(LT.parseJsonArray('["甲"]', 2) === null && LT.parseJsonArray('不是陣列', 1) === null && LT.parseJsonArray('[1,', 1) === null, '長度不符／非陣列／壞 JSON 應回 null');
let reqBody = null;
const fakeFetch = async (url, init) => { reqBody = JSON.parse(init.body); return { ok: true, json: async () => ({ content: [{ type: 'text', text: JSON.stringify(['先洗手再走吧']) }] }) }; };
const an = LT.providers.anthropic({ apiKey: 'test-key', fetch: fakeFetch });
const r6 = await LT.translateSong(['手を洗ってから行こう'], { provider: an, sleep, sys, title: 'T' });
ok(r6.lines[0].zh === '先洗手再走吧', 'anthropic 供應者應解析回傳');
ok(reqBody && reqBody.messages[0].content.includes('てから'), '送出的內容應含文法提示（來自 grammar-sys）');
ok(reqBody.model.startsWith('claude-'), '預設模型');
const noKey = await LT.translateSong(['手を洗ってから行こう'], { provider: LT.providers.anthropic({ fetch: fakeFetch }), sleep, retries: 0 });
ok(noKey.lines[0].flags.includes('failed'), '缺金鑰應標 failed 而非丟例外');

sec('I. 免金鑰供應者的回應解析（以假 fetch）');
const mm = LT.providers.myMemory({ fetch: async () => ({ ok: true, json: async () => ({ responseData: { translatedText: '先洗手再走吧' }, responseStatus: 200 }) }) });
ok((await mm.translate([{ jp: 'x' }], { to: 'zh-TW' }))[0] === '先洗手再走吧', 'myMemory 解析');
const mmQuota = LT.providers.myMemory({ fetch: async () => ({ ok: true, json: async () => ({ responseData: { translatedText: 'MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS' }, responseStatus: 429 }) }) });
let qerr = null; try { await mmQuota.translate([{ jp: 'x' }], {}); } catch (e) { qerr = e; }
ok(qerr, 'myMemory 額度用完應丟錯而不是把警告當譯文');
const gt = LT.providers.gtx({ fetch: async u => ({ ok: true, json: async () => (u.includes('clients5.google.com') && (u.match(/&q=/g) || []).length === 2 ? ['先洗手再走吧', ['再一次', 'ja']] : []) }) });
ok(JSON.stringify(await gt.translate([{ jp: 'x' }, { jp: 'y' }], {})) === JSON.stringify(['先洗手再走吧', '再一次']), 'gtx：clients5 端點整批一個請求、兩種回傳格式');
const au = LT.providers.auto({ fetch: async u => u.includes('google') ? Promise.reject(new Error('CORS')) : ({ ok: true, json: async () => ({ responseData: { translatedText: '備援' }, responseStatus: 200 }) }) });
ok((await au.translate([{ jp: 'x' }], {}))[0] === '備援', 'auto：Google 失敗改用 MyMemory');

sec('L. 文法反查譯文（用主站已審例句驗證線索表）');
const EXPECT = createRequire(import.meta.url)(path.join(PKG, 'data', 'grammar-expect.js')).EXPECT;
const bad = Object.keys(EXPECT).filter(p => !sys.byId('gram:' + p));
ok(bad.length === 0, '線索表有不存在的文法：' + bad.join('、'));
let tot = 0, miss = 0; const missL = [];
sys.rules.forEach(rl => rl.ids.forEach(id => { const p = id.replace('gram:', ''); if (!EXPECT[p]) return; const g = sys.byId(id); [[g.ex && g.ex[0], g.ex && g.ex[1]]].concat((loadAll().MIND.GEX[id] || [])).forEach(([jp, zh]) => { if (!jp || !zh) return; if (!sys.annotate(jp).some(h => h.ids.includes(id))) return; tot++; if (!new RegExp(EXPECT[p]).test(zh)) { miss++; missL.push(p + '｜' + zh); } }); }));
console.log(`  線索表 ${Object.keys(EXPECT).length} 條；主站已審例句 ${tot} 句，中文含線索 ${tot - miss} 句（${((tot - miss) / tot * 100).toFixed(1)}%）`);
missL.slice(0, 8).forEach(x => console.log('   漏：' + x));
ok(tot >= 80 && (tot - miss) / tot >= 0.97, '線索表對主站例句涵蓋率 <95%，會產生過多誤報');
const gf = LT.grammarFlags('手を洗ってから、ごはんを食べます', '吃飯前要洗手', sys, EXPECT);
ok(gf.join() === 'grammar:〜てから', '「てから」被譯成「…前」應被抓到');
ok(LT.grammarFlags('手を洗ってから、ごはんを食べます', '洗完手後再吃飯', sys, EXPECT).length === 0, '正確譯文不應誤報');
// V3.38.2 誤報修正：參考級命中（〜たい／〜みたいだ、〜まま）不反查；さながら（宛如）不是〜ながら
ok(LT.grammarFlags('この手に掴みたい', '我想用這雙手抓住', sys, EXPECT).length === 0, '掴みたい 不應標〜みたいだ');
ok(LT.grammarFlags('思うがままに進む', '隨心所欲地前進', sys, EXPECT).length === 0, '思うがまま 不應標〜まま');
ok(LT.grammarFlags('さながら正義の味方', '宛如正義的夥伴', sys, EXPECT).length === 0, 'さながら 不應標〜ながら');
ok(LT.grammarFlags('歩きながら話す', '走路說話', sys, EXPECT).some(f => f === 'grammar:〜ながら'), '真正的〜ながら 漏譯仍要標');
const rg = await LT.translateSong(['手を洗ってから、ごはんを食べます'], { provider: LT.providers.mock(() => '吃飯前要洗手'), sys, expect: EXPECT, sleep });
ok(rg.lines[0].flags.includes('grammar:〜てから') && rg.stats.flagged === 1, '整首流程應帶出文法旗標並計入 flagged');

sec('J. 通用性：不含任何曲目／歌詞資料');
const src = fs.readFileSync(path.join(PKG, 'js', 'lyric-translate.js'), 'utf8');
ok(!/localStorage|indexedDB|sessionStorage/.test(src.replace(/\/\*[\s\S]*?\*\//g, '')), '不得使用瀏覽器儲存（金鑰與結果由呼叫端處理）');
ok(!/apiKey\s*=\s*['"][A-Za-z0-9_-]{10,}/.test(src), '不得內嵌金鑰');

if (process.argv.includes('--net')) {
  sec('K. 連網冒煙（單一中性短句；不傳任何歌詞）');
  try { const t = await LT.providers.myMemory().translate([{ jp: '今日は天気がいいですね' }], { to: 'zh-TW' }); console.log('  myMemory →', t[0]); ok(!!t[0], 'myMemory 有回應'); } catch (e) { console.log('  myMemory 無法連線：' + e.message); }
  try { const t = await LT.providers.gtx().translate([{ jp: '今日は天気がいいですね' }], { to: 'zh-TW' }); console.log('  gtx →', t[0]); ok(!!t[0], 'gtx 有回應'); } catch (e) { console.log('  gtx 無法連線：' + e.message); }
}
console.log(`\n結果：${pass} 通過，${fail} 失敗`);
process.exit(fail ? 1 : 0);
