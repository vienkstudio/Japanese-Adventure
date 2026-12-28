/* 日語接龍規則。詞條只取自已載入的分級詞庫，學習 ID 與辭典共用。 */
(function () {
  'use strict';
  const levels = ['N5', 'N4', 'N3', 'N2', 'N1'];
  const norm = s => String(s ?? '').normalize('NFKC').replace(/\s/g, '').replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96));
  const kata = s => norm(s).replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 96));
  const big = { ぁ:'あ', ぃ:'い', ぅ:'う', ぇ:'え', ぉ:'お', ゃ:'や', ゅ:'ゆ', ょ:'よ', っ:'つ', ゎ:'わ' };
  function tail(s) {
    const ch = norm(s).replace(/ー+$/, '').slice(-1);
    return big[ch] || ch;
  }
  const forLevel = lv => levels.slice(0, Math.max(0, levels.indexOf(String(lv).toUpperCase())) + 1);
  function build(lv, lex, learn, known, mode = 'chain') {
    const by = new Map(), groups = new Map(), list = forLevel(lv);
    const maxLen = lv === 'zero' && known < 20 ? 4 : list.length === 1 ? 5 : 8;
    for (const level of list) for (const row of lex[level] || []) {
      if (row[3] !== 'n' || !row[2] || /[;；、,～〜]/.test(row[1] || '')) continue;
      const { jp, kana:read } = learn.lexForm(row), kana = read || jp, key = norm(kana);
      if (!/^[ぁ-ん][ぁ-んー]+$/.test(key) || key.length > maxLen || (mode !== 'crossword' && tail(key) === 'ん') || by.has(key)) continue;
      const zh = String(row[2]).split(/[；;／]/)[0].trim();
      if (!zh || zh.length > 14 || !/[㐀-鿿]/.test(zh) || /[ぁ-ヿ]/.test(zh)) continue;
      const item = { key, id: learn.rowId(row), jp, kana, zh, lv:level, core:!!row[7] };
      by.set(key, item);
      if (!groups.has(key[0])) groups.set(key[0], []);
      groups.get(key[0]).push(item);
    }
    return { lv, by, groups, target:list.at(-1), known:known || 0 };
  }
  // 每個可選答案都要能接到最後一回合，且每一步至少兩個不同中文提示。
  function canContinue(bank, key, remaining, used) {
    if (remaining <= 0) return true;
    const meanings = new Set();
    for (const w of bank.groups.get(tail(key)) || []) {
      if (used.has(w.key) || meanings.has(w.zh)) continue;
      used.add(w.key);
      const ok = canContinue(bank, w.key, remaining - 1, used);
      used.delete(w.key);
      if (ok) meanings.add(w.zh);
      if (meanings.size >= 2) return true;
    }
    return false;
  }
  function rank(bank, w, learned) {
    const e = learned[w.id];
    if (e?.reps && (e.g === 0 || (e.due > 0 && e.due <= Date.now()))) return 20;
    if (e?.reps && e.s === 'learning') return 14;
    return (w.lv === bank.target ? 5 : 0) + (w.core ? 1 : 0) + (e?.reps ? 1 : 0) + (bank.lv === 'zero' && w.key.length === 2 ? 2 : 0);
  }
  function begin(bank, learned, completed = 0, random = Math.random) {
    const goal = bank.lv === 'zero' ? (bank.known >= 20 ? 4 : 3) : Math.min(7, 4 + levels.indexOf(bank.target));
    let seed = !completed && bank.lv === 'zero' ? 'ねこ' : '';
    const all = [...bank.by.values()];
    if (!seed || !bank.by.has(seed) || !canContinue(bank, seed, goal, new Set([seed]))) {
      const start = Math.floor(random() * all.length);
      const weak = all.filter(w => rank(bank, w, learned) >= 14);
      const heads = new Set(weak.map(w => w.key[0]));
      const rotate = all.slice(start).concat(all.slice(0, start));
      const candidates = heads.size ? rotate.filter(w => heads.has(tail(w.key))).concat(rotate) : rotate;
      seed = candidates.find(w => canContinue(bank, w.key, goal, new Set([w.key])))?.key;
    }
    if (!seed) return null;
    return { lv:bank.lv, goal, seed, played:[], grades:[] };
  }
  function options(bank, r, learned, random = Math.random) {
    const left = r.goal - r.played.length;
    if (left <= 0) return [];
    const need = tail(r.played.at(-1) || r.seed), used = new Set([r.seed, ...r.played]);
    const pool = (bank.groups.get(need) || []).filter(w => !used.has(w.key))
      .map(w => ({ w, rank:rank(bank, w, learned) + random() * 2 })).sort((a,b) => b.rank - a.rank);
    const result = [], count = bank.lv === 'zero' ? 2 : bank.target === 'N5' || bank.target === 'N4' ? 3 : 4;
    for (const { w } of pool) {
      if (result.some(v => v.zh === w.zh)) continue;
      used.add(w.key);
      const ok = canContinue(bank, w.key, left - 1, used);
      used.delete(w.key);
      if (ok) result.push(w);
      if (result.length === count) break;
    }
    return result;
  }
  function valid(bank, r) {
    if (!r || r.lv !== bank.lv || !bank.by.has(r.seed) || !Array.isArray(r.played) || !Array.isArray(r.grades)) return false;
    if (!Number.isInteger(r.goal) || r.goal < 3 || r.goal > 7 || r.played.length > r.goal ||
        r.grades.length !== r.played.length || !r.grades.every(g => [0,1,2].includes(g))) return false;
    const used = new Set([r.seed]);
    let prev = r.seed;
    for (const key of r.played) {
      if (!bank.by.has(key) || key[0] !== tail(prev) || used.has(key)) return false;
      used.add(key); prev = key;
    }
    return true;
  }
  window.KanaChain = { norm, kata, tail, forLevel, build, begin, options, valid };
})();
