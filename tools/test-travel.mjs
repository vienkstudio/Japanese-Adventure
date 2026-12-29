// 旅遊模式回歸（紅隊 v4：不以課呈現、角色互動不只店員、歌曲不整首機械朗讀）：node tools/test-travel.mjs
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let fail = 0, pass = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };

// 1) 課程›旅遊：只上課，常用句和店員對話各一條路，地點清單不帶課程字樣
const P = rd('js/path.js');
const trav = P.slice(P.indexOf("if (tab === 'travel') {   // 紅隊 v4"), P.indexOf("if (tab === 'kana') html ="));
ok(/travelHome\(\)/.test(trav) && /data-pbc="must"/.test(P) && /data-go="counter"/.test(P) && /data-play-now="play"/.test(P), '旅遊分頁通到常用句和店員對話，地圖在練習頁');
['已學', '建議下一個', '顯示更多', '下一個：'].forEach(w => ok(!trav.includes(w), '旅遊分頁不該有「' + w + '」'));
ok(/return \[first\];/.test(P), '場景不再拆「單字：」「更多說法：」子課');
ok(/'🚶 走進店裡'/.test(P), '場景頁主按鈕是「🚶 走進店裡」');
ok(/u\.kind === 'travel' \? tipsHTML\(u\)/.test(P), '場景頁不顯示「已學 d／n」，詞句收進「💡 這裡會用到的話」');
ok(/nxt && u\.kind !== 'travel'/.test(P), '場景頁沒有「下一個：」');
const st0 = P.indexOf("title: p.name + '：和店員對話'"), steps = P.slice(st0 - 400, st0 + 900);
ok(!/type: 'wordbank'/.test(steps), '場景主流程沒有「排句子」');
ok(/people: \[p\.id\.slice\(3\)\]/.test(steps), '場景主流程有店員以外的角色對話');
ok(/walk: true/.test(steps) && /World\.walkTo/.test(P), '進店前先在街區地圖走過去');
ok(!/店家完整對話/.test(rd('js/classic.js').replace(/\/\/.*$/gm, '')), '「店家完整對話」不再另列在更多練習（已併進主流程）');

// 2) scene 活動：第一個畫面不先秀劇本（不出現「你」的答案）、聽力在對話當下、最後才看全文
const S = rd('js/activities/scene.js');
ok(!/開始練習/.test(S) && !/先聽一遍/.test(S), 'scene 不再先秀整段劇本');
ok(/listenAt/.test(S) && /說了什麼？/.test(S), 'scene 聽力題放在對話當下');
ok(/📜 看整段對話/.test(S), 'scene 結束才看整段對話');

// 3) 非店員角色資料：14 個場景都有，每句剛好 1 個正確回應
const ctx = {}; ctx.window = ctx; vm.createContext(ctx); vm.runInContext(rd('data/travel-people.js'), ctx);
const TP = ctx.TRAVEL_PEOPLE || {};
const packs = [...P.matchAll(/\['([a-z]+)', '[^']+', '[^']+', \[[^\]]*\], \[/g)].map(m => m[1]);
ok(packs.length === 14, '找到 14 個場景包：' + packs.length);
packs.forEach(k => {
  const d = TP[k]; ok(d && d.dialogues && d.dialogues.length, k + '：有非店員角色對話');
  (d ? d.dialogues : []).forEach(x => x.steps.forEach((s, i) => {
    ok(s.speaker && !/店員/.test(s.speaker), k + ' 第' + (i + 1) + '句：說話的不是店員（' + s.speaker + '）');
    ok(s.choices.filter(c => c.correct).length === 1, k + ' 第' + (i + 1) + '句：剛好 1 個正確回應');
  }));
});

ok(/noVoice \? 'zh' : true/.test(S), '沒有日文語音時，聽力題不先秀中文答案');
ok(/Home\.need\('play'\)/.test(P.slice(P.indexOf('function shopWrap'))), '走進店裡前先載入冒險地圖（world.js），不會跳過走路');
ok(/opt\.list/.test(P) && /list: true/.test(P), '日檢分頁清單先畫（例句斷詞背景載入，對抗補測 11）');

ok(/shops: shop \? \[shop\]\.concat\(arr\(p\.shops\)\.filter\(x => x !== shop && REGION\(x\) === REGION\(shop\)\)\)/.test(P) && /only: shop/.test(P), '和店員對話只用目前選的店與同地區的店（複測 T8：不跨區抽到沖繩）');
ok(/x\.id === 'w:' \+ p\.only/.test(S), 'scene 先用目前選的店的對話');
// 4) 歌曲：不用機械語音整首念
const G = rd('js/songs.js');
ok(!/🗣️ 語音朗讀/.test(G), '歌曲沒有「🗣️ 語音朗讀」');
ok(!/\['yt', 'url', 'file', 'tts'\]/.test(G), '新增歌曲的音源選項沒有 tts');
ok(!/用語音朗讀/.test(G) && /找歌詞影片或翻唱/.test(G), '嵌入失敗不提示語音朗讀，改給「找歌詞影片或翻唱」（對抗補測 8）');
console.log(fail ? `✗ test-travel：${pass} 通過，${fail} 失敗` : `✓ test-travel：${pass} 通過，0 失敗`);
process.exit(fail ? 1 : 0);
