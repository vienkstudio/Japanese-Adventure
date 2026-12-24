/* 變化還原：把「使えます」「食べられなかった」找回原形，並用中文寫出是什麼變化。
   變化表和文章裡點字用的是同一份（data/mind/conj.js 的 MIND.verbForms、MIND.adjSurface），
   但只對「開頭和輸入相同」的詞算，不必先建整本字典（建一次在手機上要十幾秒，打字會卡住）。
   用法：Deinflect.find(輸入, 詞列表) → [{ w, form, s, rest, zh }]；詞＝{ jp, kana, pos, grp, zh }。 */
(function () {
  'use strict';
  const toHira = s => String(s || '').replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
  const kanaOnly = s => /^[ぁ-ゖー]+$/.test(s);
  const M = () => window.MIND || {}, LV = ['N5', 'N4', 'N3', 'N2', 'N1'];

  /* ---------- 一個詞的所有變化：表層形 → [變化種類] ---------- */
  const CACHE = new Map();
  function table(w, pos, grp) {
    const k = w + '|' + pos + '|' + grp;
    if (CACHE.has(k)) return CACHE.get(k);
    const T = new Map(), add = (s, f) => { const a = T.get(s); if (!a) T.set(s, [f]); else if (!a.includes(f)) a.push(f); };
    if (pos === 'v' && M().verbForms) M().verbForms(w, grp, w).forEach(([s, , f]) => add(s, f));
    else if (pos === 'i' && M().adjSurface) M().adjSurface(w, w).forEach(([s]) => add(s, 'adj'));
    else if (pos === 'na') ['じゃない', 'ではない', 'じゃなかった', 'ではなかった', 'じゃありません', 'ではありません', 'だった', 'でした', 'なら', 'に', 'な'].forEach(x => add(w + x, 'na'));
    if (CACHE.size > 400) CACHE.clear();
    CACHE.set(k, T); return T;
  }
  // 變化後不會動的開頭；輸入不是這個開頭就不用算
  function head(w, pos, grp) {
    if (pos === 'na') return w;
    if (/(する|ずる)$/.test(w) && String(grp) === '3') return w.slice(0, -2);
    if (w === 'くる') return '';
    if (/いい$/.test(w)) return w.slice(0, -2);
    return w.slice(0, -1);
  }

  /* ---------- 變化後面還接著的字 ---------- */
  // 句尾：です、か、ね、から…不改變是哪個字
  const END = /^(です|でした|でしょう|だろう|んです|のです|んだ)?(か|かな|ね|よ|よね|の|けど|から|ので|のに|し|と)?$/;
  // 接在て形後面的詞（〜ている、〜てしまった…）：[詞, 類, 變化, 中文]
  const AUX = [['いる', 'v', 2, '正在…'], ['おる', 'v', 1, '正在…'], ['しまう', 'v', 1, '…掉'], ['おく', 'v', 1, '先…好'], ['みる', 'v', 2, '…看看'], ['ある', 'v', 1, '已經…好'], ['いく', 'v', 1, '…下去'], ['くる', 'v', 3, '…來'],
    ['あげる', 'v', 2, '幫別人…'], ['くれる', 'v', 2, '別人幫我…'], ['もらう', 'v', 1, '請人幫忙…'], ['いただく', 'v', 1, '請人幫忙…'], ['ほしい', 'i', '', '希望對方…']];
  function tail(f, s, rest) {
    if (!rest) return { zh: '' };
    if (END.test(rest)) return { zh: '', end: rest };
    if (f === 'naide' && /^(ください|下さい)(ね|よ|ませんか)?$/.test(rest)) return { zh: '請不要…' };
    if (f === 'nakereba' && /^(なりません|ならない|いけません|いけない|だめ(です)?)(か|ね|よ)?$/.test(rest)) return { zh: '必須…' };
    if (/[てで]も$/.test(s) && /^(いい|よい|良い|かまいません|大丈夫)(です)?(か|ね|よ)?$/.test(rest)) return { zh: /なくても$/.test(s) ? '不…也可以' : '可以…', end: rest };
    if (/[てで]は$/.test(s) && /^(いけません|いけない|なりません|ならない|だめ(です)?)(か|ね|よ)?$/.test(rest)) return { zh: '不可以…' };
    if (/[てで]$/.test(s) && f !== 'naide' && f !== 'adj') {
      const pot = f === 'pot' && !/られて$/.test(s);   // つけてください 是 つける，不是「可以抵達」
      if (!pot && /^(ください|下さい)(ね|よ|ませんか)?$/.test(rest)) return { zh: '請…' };
      for (const [a, p, g, zh] of AUX) { if (pot) break; const m = one(a, p, g, rest, 1); if (m) return { zh, sub: m, aux: a }; }
    }
    if (/^(stem|adj)$/.test(f) && /すぎ$/.test(s) && /^(た|て|ない|ます|ました|ません|ている|てる|てます|ています|ちゃった)(か|ね|よ)?$/.test(rest)) return { zh: f === 'adj' ? '太…' : '…太多', end: rest };
    if (f === 'stem' && /^そう(です|だ|な|に)?(か|ね|よ)?$/.test(rest)) return { zh: '好像快要…' };
    if (f === 'stem' && rest[0] === 'に') { const r = rest.slice(1), m = one('行く', 'v', 1, r, 1) || one('いく', 'v', 1, r, 1); if (m) return { zh: '去…', sub: m }; }
    if (f === 'adj' && /く$/.test(s)) { const m = one('する', 'v', 3, rest, 1); if (m) return { zh: '弄…一點', sub: m }; }   // 安くしてください
    if (/^(ta|mashita|nakatta|dict|nai)$/.test(f) && /^(こと(が|も|は)|ほうが|方が|ばかり|ところ|とき|時|つもり|はず|かも|ために|ように|らしい|みたい|そう(です|だ)|と(思|き))/.test(rest)) return { zh: '' };
    return null;
  }
  // 這個輸入是不是這個詞的變化？取最長的那一段（plain＝原形本身也算）
  function one(w, pos, grp, q, plain) {
    const h = head(w, pos, grp);
    if (h && !q.startsWith(h) && !/いい$/.test(w)) return null;
    const T = table(w, pos, grp);
    for (let n = Math.min(q.length, w.length + 14); n >= Math.max(1, h.length); n--) {
      const s = q.slice(0, n), fs = s === w ? ['dict'] : T.get(s); if (!fs) continue;
      for (const f of fs) {
        // できない 是 できる，不當成 する；「能力」沒有「想…」「…吧」的說法（開けたい 是 開ける）
        if (f === 'pot' && (/^(する|為る)$/.test(w) || /(たい|たく|たくない|たくて|たかった|よう)$/.test(s))) continue;
        const t = tail(f, s, q.slice(n)); if (t && (plain || !(f === 'dict' && n === q.length))) return { w, form: f, forms: fs, s, rest: q.slice(n), tail: t };
      }
    }
    return null;
  }

  /* ---------- 中文說明 ---------- */
  // 取第一個中文意思來組句；太長就不組，只寫「…」
  function core(zh, pos) {
    let z = String(zh || '').replace(/（[^）]*）|\([^)]*\)/g, '').split(/[；;｜、，,／/]/)[0].trim();
    if (pos === 'i' || pos === 'na') z = z.replace(/的$/, '');
    return z && z.length <= 6 ? z : '';
  }
  // 「～ている」表示結果或狀態、不是「正在…」的詞：原形:中文|否定（沒寫就用「沒有…」）。
  // 閉まっています＝關著（不是「正在關閉」）、知っています＝知道、結婚しています＝已婚
  const STATE = new Map(`
開く:開著 閉まる:關著 閉じる:關著 空く:空著|不空 込む:很擠|不擠 混む:很擠|不擠 止まる:停著 留まる:停在那裡 立ち止まる:停著 売り切れる:賣完了 壊れる:壞了 落ちる:掉在那裡 割れる:破了 破れる:破了 折れる:斷了 切れる:斷了或用完了 裂ける:裂開了 欠ける:缺了 砕ける:碎了 崩れる:塌了 潰れる:壓壞了 倒れる:倒在那裡 引っ繰り返る:翻倒了 外れる:脫落了 取れる:脫落了 抜ける:脫落了 腐る:腐壞了 枯れる:枯了 焦げる:焦了 錆びる:生鏽了 凍る:結冰了 凍える:凍僵了 溶ける:融化了 固まる:凝固了 汚れる:髒了|不髒 濡れる:濕了 湿る:潮濕 しめる:潮濕 乾く:乾了|還沒乾 沸く:燒開了 冷える:冰好了 焼ける:烤好了 煮える:煮好了 こぼれる:灑出來了 あふれる:滿出來了 詰まる:塞住了 塞がる:塞住了 挟まる:夾在中間 引っ掛かる:卡住了 凹む:凹陷了 膨らむ:鼓著 傾く:歪著 反る:翹起來了 曲がる:彎著 ずれる:偏了 尖る:尖尖的 縮む:縮水了 縮れる:捲捲的 散らかる:很亂 荒れる:很亂 しぼむ:凋謝了 萎む:凋謝了 散る:凋謝了 咲く:開著花 茂る:長得很茂盛 生える:長著 実る:結著果實
点く:亮著 付く:附著 くっつく:黏著 消える:熄了或不見了 無くなる:不見了 残る:還剩著 余る:有剩 足りる:夠|不夠 揃う:齊了 溜まる:累積著 積もる:積著 重なる:重疊著 繋がる:連著 混ざる:混在一起 交ざる:混在一起 混じる:混在一起 交じる:混在一起 まざる:混在一起 まじる:混在一起 分かれる:分開著 離れる:離得遠 埋まる:埋著 沈む:沉在下面 浮く:浮著 浮かぶ:浮著 満ちる:充滿 含む:含有 含む・被:包含在內|沒有包含 隠れる:躲著 刺さる:刺在上面 映る:映在上面 写る:有拍到 載る:刊在上面 建つ:立在那裡 向く:朝著 透き通る:透明 澄む:很清澈 清む:很清澈 濁る:很混濁 晴れる:天氣晴 曇る:陰天 暮れる:天黑了 止む:停了
生まれる:已經出生 生きる:活著 死ぬ:已經死了 亡くなる:已經過世 起きる:醒著|還沒起床 覚める:醒著 座る:坐著 立つ:站著 しゃがむ:蹲著 腰掛ける:坐著 着る:穿著 はく:穿著 かぶる:戴著 被る:戴著 掛ける:戴著 締める:繫著 黙る:不說話 酔う:喝醉了 疲れる:很累|不累 くたびれる:很累|不累 太る:很胖|不胖 痩せる:很瘦|不瘦 しびれる:麻掉了 渇く:很渴|不渴 飢える:很餓 治る:已經好了|還沒好 直る:已經修好|還沒修好
着く:已經到了|還沒到 届く:已經送到|還沒送到 来る:已經來了|還沒來 行く:去了，人在那裡|沒有去 帰る:已經回去了|還沒回去 戻る:已經回來了|還沒回來 出かける:出門了 出る:已經出去了 入る:在裡面 乗る:搭著 集まる:聚在一起 逃げる:逃走了 引っ越す:已經搬家 移る:已經搬走了 別れる:已經分開 捕まる:被抓到了 加わる:已經加入 住む:住在那裡|不住在那裡 泊まる:住在那裡（過夜） 勤める:在那裡上班 通う:固定去 属する:屬於
始まる:已經開始|還沒開始 終わる:已經結束|還沒結束 決まる:已經決定|還沒決定 済む:已經完成|還沒完成 出来上がる:完成了|還沒完成 仕上がる:做好了|還沒做好 片付く:收拾好了 かたづく:收拾好了 整う:準備好了 見つかる:已經找到了|還沒找到 なる:變成了 変わる:已經變了 過ぎる:已經過了 経つ:已經過了 超える:超過了 越える:超過了 達する:已經達到 間に合う:來得及|來不及 遅れる:誤點了或遲到了 増える:變多了 減る:變少了 上がる:已經上升 下がる:已經下降 伸びる:變長了 延びる:延長了 広がる:已經擴大 間違える:弄錯了 間違う:錯了|沒有錯 続く:持續著 限る:有限定
知る:知道|不知道 存じる:知道|不知道 存ずる:知道|不知道 覚える:記得|不記得 忘れる:忘記了 分かる:懂了|不懂 気付く:已經注意到|沒有注意到 持つ:有，或拿著|沒有 似る:很像|不像 違う:不一樣 異なる:不同 合う:合適|不合適 似合う:很適合|不適合 適する:適合 優れる:很優秀 劣る:比較差 当てはまる:適用|不適用 釣り合う:平衡|不平衡 効く:有效 売れる:賣得很好 流行る:正流行 目立つ:很顯眼 儲かる:有賺錢 恵まれる:條件很好 当たる:中了 できる:做好了，或會|還沒做好，或不會 聞こえる:聽得見|聽不見 見える:看得見|看不見
愛する:愛著|不愛 好む:喜歡|不喜歡 嫌う:討厭|不討厭 気に入る:喜歡|不喜歡 困る:很困擾 迷う:很猶豫，或迷路了 飽きる:膩了 慣れる:習慣了|還不習慣 驚く:很驚訝 喜ぶ:很高興 怒る:在生氣|沒有生氣 恐れる:很害怕 慌てる:很慌張 呆れる:很傻眼 憧れる:很嚮往 落ち着く:很冷靜 頼る:依賴著 付合う:在交往 勝つ:目前領先 負ける:目前落後 向かう:正往那裡去
結婚:已婚|還沒結婚 離婚:已經離婚 妊娠:懷孕中 入院:住院中 卒業:已經畢業|還沒畢業 到着:已經到了|還沒到 完成:完成了|還沒完成 終了:已經結束|還沒結束 閉店:已經打烊 営業:營業中|沒有營業 故障:故障了 停車:停著 停止:停著 混雑:很擠|不擠 不足:不夠 満足:很滿意|不滿意 緊張:很緊張|不緊張 安心:很放心 心配:很擔心|不擔心 存在:存在|不存在 予約:已經預約|沒有預約 乾燥:很乾燥
売る:有在賣|沒有賣 やる:正在做，或營業中|沒有做，或沒營業 置く:放著 貼る:貼著 飾る:擺飾著 敷く:鋪著 包む:包著 積む:堆著 囲む:圍著 覆う:覆蓋著 占める:佔著 差す:撐著 さす:撐著 着ける:穿戴著 抱える:抱著 担ぐ:扛著 背負う:揹著 咥える:叼著 握る:握著 掴む:抓著 連れる:帶著 飼う:養著 預かる:代為保管著 もたれる:靠著 凭れる:靠著 引っ込む:縮在裡面 沿う:沿著
無くす:弄丟了 失う:失去了 亡くす:失去了 去る:已經離開 辞める:已經辭職|還沒辭職 諦める:已經放棄|還沒放棄 申し込む:已經申請|還沒申請 受け取る:已經收到|還沒收到 現れる:已經出現 生じる:已經發生 生ずる:已經發生 助かる:得救了 まとまる:已經整理好 広まる:已經傳開 冷める:涼了 暖まる:已經暖了 温まる:已經暖了 更ける:夜深了 長引く:拖很久了 放れる:脫離了 逸れる:偏了 片寄る:偏了 狂う:不準了，或失控了 溶け込む:融入了 静まる:安靜下來了 参る:已經來了 いらっしゃる:已經來了
信じる:相信|不相信 信ずる:相信|不相信 思い込む:深信 疑う:懷疑|不懷疑 望む:希望|不希望 悩む:很煩惱 恨む:很怨恨 敬う:很尊敬 羨む:很羨慕 嫌がる:很討厭 心得る:懂得 足る:足夠|不夠 馴れる:習慣了|還不習慣 係わる:有關|無關 基づく:以此為根據 兼ねる:同時也是 含める:包含在內 匂う:有味道|沒有味道 張り切る:幹勁十足
`.trim().split(/\s+/).map(x => { const [k, v] = x.split(':'), [yes, no] = v.split('|'); return [k, { yes, no }]; }));
  const VOICE = { pot: ['可以…', '不能…'], pass: ['被…', '不會被…'], caus: ['讓人…', '不讓人…'], cpass: ['被迫…', '不會被迫…'] };
  function shape(m, pos) {
    const s = m.s, f = m.form, t = m.tail, end = t.end || '';
    const ask = /か$/.test(end), body = s.replace(/です$/, ''), notes = [];
    const neg = /(ない|なかった|なくて|なければ|なきゃ|なくちゃ|ないで|ません|ませんでした|ずに?|んかった|らんない|らんねえ|ねえ|ねー|ねぇ)$/.test(body) || (f === 'nai' && /ん$/.test(body));
    const polite = /(ます|ました|ません|ませんでした|ましょう|です)$/.test(s) || /^(です|でした|でしょう|んです|のです)/.test(end) || /(です|ます|ました|ません)(か|ね|よ)?$/.test(end) || /ください|下さい|です|ません/.test(t.sub ? '' : m.rest);
    let past = f !== 'dict' && f !== 'na' && /(た|だ)$/.test(body) || /(だった|でした)$/.test(body) || /^でした|た(か|ね|よ)?$/.test(end), z = '…';
    // 後面接著別的詞：〜ている、〜てもらえますか
    if (t.sub) {
      const inner = VOICE[f] ? (f === 'pot' && m.forms.includes('pass') ? '被…' : VOICE[f][0]) : '…', u = shape(t.sub, 'v'), un = /^(不|沒有)/.test(u.z), uq = /嗎$|^要不要/.test(u.z);
      if (/^(くれる|もらう|いただく)$/.test(t.aux || '') && uq) z = '可以幫我…嗎';
      else if (/^(いる|おる)$/.test(t.aux || '') && un) z = '沒有…' + (uq ? '嗎' : '');
      else if (t.aux === 'しまう' && u.z === '…了') z = '…了';
      else if (/^請/.test(u.z)) z = '請' + t.zh;
      else if (t.aux === 'くる' && /^(行く|いく)$/.test(m.w)) z = '…一下再回來';
      else z = u.z === '…了' ? t.zh + '了' : u.z.replace('…', t.zh);
      if (/^正在.*了$/.test(z)) { z = z.slice(0, -1); u.notes.unshift('過去'); }
      return { z: z.replace('…', inner), notes: u.notes, teru: /^(いる|おる)$/.test(t.aux || '') };
    }
    if (t.zh) z = t.zh;
    else if (pos === 'na') z = neg ? '不…' : /なら$/.test(s) ? '如果…' : '…';
    else if (f === 'adj') z = neg ? '不…' : /くても$/.test(s) ? '就算…' : /ければ$/.test(s) ? '如果…' : /くな(る|った|ります|りました)$/.test(s) ? '變…' : /すぎ/.test(s) ? '太…' : /そう$/.test(s) ? '看起來…' : /くて$/.test(s) ? '…，而且' : /さ$/.test(s) ? '…的程度' : '…';
    else if (VOICE[f]) {
      z = VOICE[f][neg ? 1 : 0];
      if (/たく|たい$|たかった$/.test(s)) z = (neg ? '不想' : '想') + { pot: '能', pass: '被', caus: '讓人', cpass: '被迫' }[f] + '…';
      else if (/(たら|れば|ければ)$/.test(s)) z = '如果' + z;
      else if (/ても$/.test(s)) z = '就算' + z;
      else if (/なくな/.test(s)) z = '變得' + z;
      if (f === 'pot' && !neg && z === '可以…' && m.forms.includes('pass')) z = '可以…／被…';   // 食べられる：「可以吃」和「被吃」寫法一樣
    }
    else if (f === 'tai') z = neg ? '不想…' : '想…';
    else if (f === 'nai' || f === 'masen') z = ask && f === 'masen' ? '要不要…' : /くても$/.test(s) ? '就算不…' : /ずに?$/.test(s) ? '沒有…就' : '不…';
    else if (f === 'nakatta' || f === 'maseNdeshita') { z = '沒有…'; past = false; }
    else if (f === 'nakute') z = '因為不…';
    else if (f === 'naide') z = '不要…';
    else if (f === 'nakereba') z = /(きゃ|くちゃ)$/.test(s) ? '必須…' : '如果不…';
    else if (f === 'nakunaru') z = '不再…';
    else if (f === 'teru') z = neg ? '沒有…' : /たって$|ても$/.test(s) ? '就算…' : /たら$/.test(s) ? '如果正在…' : '正在…';
    else if (f === 'te') { if (/も$/.test(s)) z = '就算…'; else if (/は$/.test(s)) z = '如果…'; else notes.push('接著說，或請對方做'); }
    else if (f === 'vol' || f === 'mashou') z = ask ? '要不要一起…' : '…吧';
    else if (f === 'imp') notes.push('命令');
    else if (f === 'ba' || f === 'tara' || f === 'cha') z = '如果…';
    else if (f === 'chau') { z = /った$|ました$/.test(s) ? '…了' : '…掉'; past = false; }
    else if (f === 'toku') z = '先…好';
    else if (f === 'teku') z = neg ? '不要…走' : '…下去';
    else if (f === 'tari') z = '…之類的';
    else if (f === 'stem') { z = /ながら$/.test(s) ? '一邊…' : /すぎ/.test(s) ? '…太多' : /やすい$/.test(s) ? '容易…' : /にくい$/.test(s) ? '不容易…' : /(かた|方)$/.test(s) ? '…的方法' : '…'; if (/なさい$/.test(s)) notes.push('命令'); }
    if (past && z === '…' && pos === 'v') { z = '…了'; past = false; }
    if (ask && !/^要不要/.test(z)) z += '嗎';
    if (past) notes.push('過去'); if (/^(chau|cha|toku|teku)$/.test(f)) notes.push('口語'); if (polite) notes.push('禮貌');
    return { z, notes, teru: f === 'teru' };
  }
  // 例：使えます → 可以使用（禮貌）
  function explain(m, w) {
    const r = shape(m, /^(n|exp)$/.test(w.pos) ? 'v' : w.pos), c = core(w.zh, w.pos), st = r.teru && STATE.get((w.name || w.jp) + (m.form === 'pass' ? '・被' : VOICE[m.form] ? '・' : ''));   // 含まれています＝包含在內
    const out = z => z === '…' && !r.notes.length ? '' : z + (r.notes.length ? `（${r.notes.join('，')}）` : '');
    if (r.teru) {
      const z = r.z.replace('正在被…', '被…著');   // 書かれている＝被寫著
      if (st) return out(r.z.replace('正在被…', '正在…').replace('沒有被…', '沒有…').replace('沒有…', st.no || '沒有…').replace(/正在…|^就算…/, x => (x[0] === '就' ? '就算' : '') + st.yes).replace(/…/g, c || '…'));
      // 沒整理過的詞（N1、延伸詞典）分不出是動作還是狀態，兩種都寫
      if (z === '正在…' && c && !/^N[2-5]$/.test(w.lv || '')) return out(`正在${c}，或已經${c}`);
      return out(z.replace(/…/g, c || '…'));
    }
    // 看得見 → 看不見（不是「不看得見」）
    let z = r.z;
    // 沒有「沒有知道」「不沒問題」這種說法
    if (z.startsWith('沒有…') && /^(知る|分かる|わかる|要る|違う|できる|出来る|似る|合う|足りる)$/.test(w.jp)) { z = z.replace('沒有…', '不…'); if (!r.notes.includes('過去')) r.notes.unshift('過去'); }
    const cant = /^[看聽記買拿做說找].?得/.test(c) && /^(不|沒有)…/.test(z);
    if (cant && z.startsWith('沒') && !r.notes.includes('過去')) r.notes.unshift('過去');
    z = cant ? z.replace(/^(不|沒有)…/, c.replace('得', '不')) : z.startsWith('不…') && /^[不沒無]/.test(c) ? z.replace('不…', `不是「${c}」`) : z.replace(/…/g, c || '…');
    return out(z);
  }

  /* ---------- 找原形 ---------- */
  const clean = q => String(q || '').normalize('NFC').replace(/[\s　。．.！!？?、，,「」『』]/g, '');
  // 只看詞尾是平假名的日文；純漢字、中文、羅馬字不處理
  const usable = q => q.length >= 2 && q.length <= 40 && /[ぁ-ゖー]$/.test(q);
  // 詞庫收的是舊寫法，路上看到的多半是這個寫法
  const ALT = { 落す: '落とす', 込む: '混む' };
  const list = w => w.pos === 'v' || w.pos === 'i' || w.pos === 'na' ? [w.jp].concat(ALT[w.jp] || []).map(j => [j, w.pos, w.grp]) : w.grp === 's' ? [[w.jp + 'する', 'v', 3]]
    : w.pos === 'exp' && /[がをに].*[うくぐすつぬぶむる]$/.test(w.jp) && !/する$/.test(w.jp) ? [[w.jp, 'v', 1], [w.jp, 'v', 2]] : [];   // 気に入る：慣用說法沒標變化類別，兩種都試
  const kanaOf = w => toHira(String(w.kana || w.jp).split(/[;；]/)[0].trim());   // 行く的讀音寫「いく; ゆく」
  function match(q, w) {
    let best = null;
    for (const [jp, pos, grp] of list(w)) {
      const kn = w.kana && w.kana !== w.jp ? kanaOf(w) + (w.grp === 's' && pos === 'v' && w.pos !== 'v' ? 'する' : '') : '';
      for (const b of [jp, kn]) {
        if (!b) continue;
        const m = one(b, pos, grp, q); if (!m) continue;
        // 短的純假名：よみ、かえ 這種像名詞的不當成動詞
        if (kanaOnly(q) && q.length <= 3 && (m.form === 'stem' && m.s === q || m.form === 'imp' || m.form === 'nai' && /ん$/.test(q))) continue;
        if (kanaOnly(m.s) && m.s.length <= 2 && m.rest && !/^(ta|te)$/.test(m.form)) continue;
        if (!best || m.s.length > best.s.length) { best = m; if (jp === ALT[w.jp]) best.alt = jp; }
      }
    }
    return best;
  }
  // 依開頭的字分組，一次只看可能的幾個詞
  const IDX = new WeakMap();
  function index(words) {
    if (IDX.has(words)) return IDX.get(words);
    const by = new Map(), names = new Map(), put = (c, i) => { const a = by.get(c); if (!a) by.set(c, [i]); else if (a[a.length - 1] !== i) a.push(i); };
    words.forEach((w, i) => {
      const kn = kanaOf(w);
      for (const [jp, pos, grp] of list(w)) [jp, w.kana && w.kana !== w.jp ? kn : ''].forEach(b => { if (!b) return; if (/いい$/.test(b)) ['い', 'よ', '良'].forEach(c => put(c, i)); else put(head(b, pos, grp)[0] || '*', i); });
      if (/^(v|i|part|suf|conj|int)$/.test(w.pos)) return;
      if (!names.has(w.jp)) names.set(w.jp, w);
      if (kn.length >= 2 && kanaOnly(kn) && !names.has(kn)) names.set(kn, w);
    });
    const r = { by, names }; IDX.set(words, r); return r;
  }
  function find(raw, words) {
    const q = clean(raw); if (!usable(q)) return [];
    const { by } = index(words), out = [];
    for (const i of [...new Set((by.get(q[0]) || []).concat(by.get('*') || []))].sort((a, b) => a - b)) {
      const w = words[i], m = match(q, w); if (!m) continue;
      const state = STATE.has((w.name || w.jp) + (m.form === 'pass' ? '・被' : VOICE[m.form] ? '・' : '')) && (m.form === 'teru' || /^(いる|おる)$/.test(m.tail.aux || ''));   // 表示狀態的「～ている」
      out.push({ w: m.alt ? Object.assign({}, w, { jp: m.alt }) : w, form: m.form, s: m.s, rest: m.rest, zh: explain(m, w), state });
    }
    // 解釋到越長的越前面，再來是淺的詞；「可以…」要多拐一個彎，往後兩級（開けます 先 開ける 再 開く；つかえます 先 使う 再 仕える）
    const deep = x => { const l = LV.indexOf(x.w.lv); return (l < 0 ? 5 : l) + (x.form === 'pot' || x.form === 'imp' ? 2 : 0); };
    return out.map((x, i) => [x, i]).sort((a, b) => b[0].s.length - a[0].s.length || deep(a[0]) - deep(b[0]) || a[1] - b[1]).map(x => x[0]);
  }
  // 名詞（＋助詞）＋變化後的動詞：おなかすいた、薬を飲んだ → { noun, seg, hits }
  function split(raw, words) {
    const q = clean(raw); if (!usable(q) || q.length < 4) return null;
    const { names } = index(words);
    for (let i = 1; i <= q.length - 2; i++) {
      const L = q.slice(0, i), R = q.slice(i), noun = names.get(L) || (L.length > 1 && /[がをはもにでと]$/.test(L) ? names.get(L.slice(0, -1)) : null);
      if (!noun) continue;
      const hits = find(R, words).filter(x => x.form !== 'dict' && (x.s.length > 2 || !kanaOnly(x.s)));
      if (hits.length) return { noun, seg: R, hits };
    }
    return null;
  }
  // 延伸詞典用：這個輸入可能是哪些詞的變化（只看開頭），再由詞類確認
  const starts = (raw, key) => { const q = toHira(clean(raw)); return usable(q) && key.length >= 2 && q.length > key.length - 1 && (q.startsWith(key.slice(0, -1)) && /[うくぐすつぬぶむるい]$/.test(key) || q.startsWith(key) && /^[しさすで]/.test(q.slice(key.length))); };

  window.Deinflect = { find, split, match, explain, starts, clean };
})();
