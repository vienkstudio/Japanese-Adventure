// 內容資料庫共用：由正規化資料表「推導」前端資料列，以及「差異覆蓋」（推導不出原樣的部分）。
// db-import 匯入時算出覆蓋（content_items.extra.o），db-export 匯出時：前端資料列 ＝ 推導 ＋ 覆蓋。
// 覆蓋越少代表正規化越完整；有覆蓋的欄位，後台改資料表不會反映到前端（後台要標示）。
import { isDeepStrictEqual } from 'node:util';

export const isObj = x => x !== null && typeof x === 'object' && !Array.isArray(x);
export function diff(raw, der) {
  raw = JSON.parse(JSON.stringify(raw)); der = JSON.parse(JSON.stringify(der));   // vm 沙盒的陣列原型不同，先轉成一般物件
  if (isDeepStrictEqual(raw, der)) return null;
  if (isObj(raw) && isObj(der)) {
    const set = {}, del = [];
    for (const k of Object.keys(raw)) if (!(k in der) || !isDeepStrictEqual(raw[k], der[k])) set[k] = raw[k];
    for (const k of Object.keys(der)) if (!(k in raw)) del.push(k);
    return del.length ? { set, del } : { set };
  }
  if (Array.isArray(raw) && Array.isArray(der) && raw.length === der.length) {   // 等長陣列：只記不同的欄位
    const a = {}; raw.forEach((x, i) => { if (!isDeepStrictEqual(x, der[i])) a[i] = x; }); return { a };
  }
  return { v: raw };
}
export function apply(der, o) {
  if (!o) return der;
  if ('v' in o) return o.v;
  if (o.a) { const r = [...der]; for (const i in o.a) r[i] = o.a[i]; return r; }
  const r = { ...der }; (o.del || []).forEach(k => delete r[k]); return Object.assign(r, o.set || {});
}

export function makeDerive(db) {
  const q = sql => db.prepare(sql);
  const V = q(`SELECT v.headword, v.reading, v.verb_group, v.is_core, p.code pos FROM vocabulary v LEFT JOIN categories p ON p.id=v.pos_id WHERE v.id=?`);
  const SENSE1 = q(`SELECT zh FROM vocabulary_senses WHERE vocabulary_id=? AND sense_set='site' ORDER BY ord LIMIT 1`);
  const SENSES = q(`SELECT zh FROM vocabulary_senses WHERE vocabulary_id=? AND sense_set=? ORDER BY ord`);
  const SENSES_R = q(`SELECT zh FROM vocabulary_senses WHERE vocabulary_id=? AND sense_set='jmdict' AND ord BETWEEN ? AND ? ORDER BY ord`);
  const CATS = q(`SELECT c.code FROM vocabulary_categories vc JOIN categories c ON c.id=vc.category_id WHERE vc.vocabulary_id=? AND c.scheme=? ORDER BY vc.sort, c.id`);
  const LREF = q(`SELECT r.jlpt FROM vocabulary_level_refs r JOIN sources s ON s.id=r.source_id WHERE r.vocabulary_id=? AND s.code=?`);
  const KJ = q(`SELECT onyomi, kunyomi, zh, grade FROM kanji WHERE id=?`);
  const LOAN = q(`SELECT l.origin, l.note, c.code lang FROM loanwords l LEFT JOIN categories c ON c.id=l.lang_id WHERE l.id=?`);
  const G = q(`SELECT g.*, c.code cat, w.code wh FROM grammar g LEFT JOIN categories c ON c.id=g.category_id LEFT JOIN categories w ON w.id=g.wh_id WHERE g.id=?`);
  const GEX = q(`SELECT s.jp, s.zh FROM sentence_grammar sg JOIN sentences s ON s.id=sg.sentence_id WHERE sg.grammar_id=? AND sg.role='example' AND sg.sort=0`);
  const GSC = q(`SELECT c.code FROM grammar_categories gc JOIN categories c ON c.id=gc.category_id WHERE gc.grammar_id=? ORDER BY gc.sort`);
  const GCJ = q(`SELECT c.code FROM grammar_conjugations gc JOIN conjugations c ON c.id=gc.conjugation_id WHERE gc.grammar_id=? ORDER BY gc.sort`);
  const GREL = q(`SELECT g.learn_id, r.auto FROM grammar_relations r JOIN grammar g ON g.id=r.to_id WHERE r.from_id=? AND r.kind=? ORDER BY r.sort`);
  const gid = l => 'gram:' + l.slice(2);
  return {
    lex(id) {
      const v = V.get(id), s = SENSE1.get(id);
      return [v.headword, v.reading === v.headword ? '' : v.reading, s ? s.zh : '', v.pos || '', v.verb_group || '', (CATS.all(id, 'wh')[0] || {}).code || '', CATS.all(id, 'scene').map(r => r.code).join(','), v.is_core];
    },
    // 回傳欄位陣列；匯出時以 '|' 串接。x.rk：讀音與表層相同也照寫
    dict(id, set, src, x = {}) {
      const v = V.get(id), lv = LREF.get(id, src);
      const a = [v.headword, v.reading === v.headword && !x.rk ? '' : v.reading, SENSES.all(id, set).map(r => r.zh).join('｜'), v.pos || '', v.verb_group || '', lv ? lv.jlpt : ''];
      if (x.f) a.push(x.f);
      return a;
    },
    sense(id, x) {
      const v = V.get(id);
      return (x.p ? (x.r || v.reading) + '：' : '') + SENSES_R.all(id, x.a, x.b).map(r => r.zh).join('｜');
    },
    kanji(id) { const k = KJ.get(id); return [k.onyomi || '', k.kunyomi || '', k.zh || '', k.grade]; },
    loan(id) { const l = LOAN.get(id); const a = [l.lang || '', l.origin || '']; if (l.note != null) a.push(l.note); return a; },
    gram(id) {
      const g = G.get(id), pre = GREL.all(id, 'pre');
      const o = {
        id: gid(g.learn_id), pat: g.pattern, lv: g.jlpt, ord: g.ord, zh: g.zh, conn: g.connection,
        ex: (GEX.all(id)[0] && [GEX.all(id)[0].jp, GEX.all(id)[0].zh]) || [], cat: g.cat || '', wh: g.wh || '',
        sc: GSC.all(id).map(r => r.code), conj: GCJ.all(id).map(r => r.code), pre: pre.map(r => gid(r.learn_id)), rel: GREL.all(id, 'rel').map(r => gid(r.learn_id)),
      };
      if (g.note != null) o.note = g.note;
      if (pre.some(r => r.auto)) o.preAuto = 1;
      return o;
    },
  };
}

// ───── 審核清單 CSV（db/reviews.csv）：db-check 與後台共用 ─────
export const REVIEW_COLS = ['審核鍵', '規則', '規則說明', '類別', '對象類型', '對象', '欄位', '說明', '建議', '狀態', '審核人', '備註', '處理日期'];
export const REVIEW_STATUS = ['待審核', '已修正', '維持原樣', '不處理'];
export function parseCSV(text) {
  const rows = []; let row = [], f = '', q = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; continue; }
    if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; } else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows;
}
const csvQ = s => /[",\n\r]/.test(String(s ?? '')) ? '"' + String(s).replace(/"/g, '""') + '"' : String(s ?? '');
export const toCSV = rows => '\uFEFF' + rows.map(r => r.map(csvQ).join(',')).join('\r\n') + '\r\n';

// ───── 冒險世界資料檔（data/world/*.js，第 8 階段）：找出 WORLD.pack 裡每個街區／店家的物件字面位置，改過的才重寫 ─────
// 掃描 JS 原始碼（處理字串、樣板字串、註解），回傳 WORLD.pack(…, { … }) 這一層的 districts／shops 陣列裡每個元素的 [start, end)
export function worldSpans(src) {
  const out = []; const st = []; let i = 0; const n = src.length;
  const skipStr = q => { i++; while (i < n && src[i] !== q) { if (src[i] === '\\') i++; i++; } i++; };
  const skipWs = () => { for (;;) { while (i < n && /\s|,/.test(src[i])) i++; if (src.startsWith('//', i)) { while (i < n && src[i] !== '\n') i++; } else if (src.startsWith('/*', i)) { i = src.indexOf('*/', i) + 2; } else return; } };
  const matchEnd = () => { const open = src[i], close = open === '{' ? '}' : ']'; let d = 0; for (; i < n; i++) { const c = src[i];
    if (c === "'" || c === '"' || c === '`') { skipStr(c); i--; continue; }
    if (src.startsWith('//', i)) { while (i < n && src[i] !== '\n') i++; continue; } if (src.startsWith('/*', i)) { i = src.indexOf('*/', i) + 1; continue; }
    if (c === '{' || c === '[' || c === '(') d++; else if (c === '}' || c === ']' || c === ')') { d--; if (d === 0) { i++; return; } } } };
  while (i < n) {
    const c = src[i];
    if (c === "'" || c === '"' || c === '`') { skipStr(c); continue; }
    if (src.startsWith('//', i)) { while (i < n && src[i] !== '\n') i++; continue; }
    if (src.startsWith('/*', i)) { i = src.indexOf('*/', i) + 2; continue; }
    if (st.join("") === "({") { const m = /^(districts|shops)\s*:\s*\[/.exec(src.slice(i, i + 20));
      if (m) { const key = m[1]; i += m[0].length;
        for (;;) { skipWs(); if (src[i] === ']') { i++; break; } if (src[i] !== '{') throw new Error('世界資料：' + key + ' 陣列裡有非物件元素'); const a = i; matchEnd(); out.push({ key, start: a, end: i }); }
        continue; } }
    if (c === '{' || c === '[' || c === '(') st.push(c); else if (c === '}' || c === ']' || c === ')') st.pop();
    i++;
  }
  return out;
}
// 物件 → 世界資料檔風格的 JS 字面（鍵不加引號、單引號字串；短的放一行）
export function toJS(v, ind = '') {
  const q = s => "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n') + "'";
  const key = k => /^[A-Za-z_$][\w$]*$/.test(k) ? k : q(k);
  const inl = x => x === null ? 'null' : typeof x === 'string' ? q(x) : typeof x !== 'object' ? String(x)
    : Array.isArray(x) ? '[' + x.map(inl).join(', ') + ']' : '{ ' + Object.entries(x).filter(([, y]) => y !== undefined).map(([k, y]) => key(k) + ': ' + inl(y)).join(', ') + ' }';
  if (v === null || typeof v !== 'object') return inl(v);
  const one = inl(v); if (one.length + ind.length <= 150) return one;
  const In = ind + '  ';
  if (Array.isArray(v)) return '[\n' + v.map(x => In + toJS(x, In)).join(',\n') + '\n' + ind + ']';
  return '{\n' + Object.entries(v).filter(([, y]) => y !== undefined).map(([k, y]) => In + key(k) + ': ' + toJS(y, In)).join(',\n') + '\n' + ind + '}';
}

// 只改動有變的部分：同結構（物件鍵相同、陣列長度相同）就往下逐層比對，只重寫真正不同的值，保留原檔的註解與排版
function skipGap(src, i) { for (;;) { while (i < src.length && /[\s,]/.test(src[i])) i++; if (src.startsWith('//', i)) { while (i < src.length && src[i] !== '\n') i++; } else if (src.startsWith('/*', i)) i = src.indexOf('*/', i) + 2; else return i; } }
function valueEnd(src, i) {
  const c = src[i];
  if (c === "'" || c === '"' || c === '`') { i++; while (i < src.length && src[i] !== c) { if (src[i] === '\\') i++; i++; } return i + 1; }
  if (c === '{' || c === '[') { let d = 0; for (; i < src.length; i++) { const x = src[i];
    if (x === "'" || x === '"' || x === '`') { i = valueEnd(src, i) - 1; continue; }
    if (src.startsWith('//', i)) { while (i < src.length && src[i] !== '\n') i++; continue; } if (src.startsWith('/*', i)) { i = src.indexOf('*/', i) + 1; continue; }
    if (x === '{' || x === '[') d++; else if (x === '}' || x === ']') { d--; if (d === 0) return i + 1; } } return i; }
  const m = /^[^,}\]\s]+/.exec(src.slice(i)); return i + (m ? m[0].length : 0);
}
// src[a] 是 { 或 [；回傳子項 [{key, start, end}]
function kids(src, a) {
  const out = [], obj = src[a] === '{'; let i = a + 1;
  for (;;) {
    i = skipGap(src, i); if (src[i] === '}' || src[i] === ']') return out;
    let key = null;
    if (obj) { const m = /^(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|([A-Za-z_$][\w$]*))\s*:\s*/.exec(src.slice(i)); if (!m) return null; key = m[1] ?? m[2] ?? m[3]; i += m[0].length; }
    const e = valueEnd(src, i); out.push({ key, start: i, end: e }); i = e;
  }
}
const lineInd = (src, i) => (src.slice(src.lastIndexOf('\n', i) + 1, i).match(/^\s*/) || [''])[0];
// 把 src[start,end) 這個值（舊值 oldV）改成 newV，回傳 [{start, end, text}] 取代清單
export function patchValue(src, start, end, oldV, newV) {
  if (isDeepStrictEqual(oldV, newV)) return [];
  const whole = [{ start, end, text: toJS(newV, lineInd(src, start)) }];
  const isO = x => x && typeof x === 'object' && !Array.isArray(x);
  if (Array.isArray(oldV) && Array.isArray(newV) && oldV.length === newV.length && src[start] === '[') {
    const ks = kids(src, start); if (!ks || ks.length !== oldV.length) return whole;
    return ks.flatMap((k, j) => patchValue(src, k.start, k.end, oldV[j], newV[j]));
  }
  if (isO(oldV) && isO(newV) && src[start] === '{') {
    const ok = Object.keys(oldV), nk = Object.keys(newV);
    if (ok.length !== nk.length || ok.some((k, j) => k !== nk[j])) return whole;
    const ks = kids(src, start); if (!ks || ks.length !== ok.length || ks.some((k, j) => k.key !== ok[j])) return whole;
    return ks.flatMap(k => patchValue(src, k.start, k.end, oldV[k.key], newV[k.key]));
  }
  return whole;
}
