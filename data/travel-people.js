/* 旅遊場景：店員以外的角色多輪對話（路人、排隊的客人、隔壁的客人、旅伴）
   window.TRAVEL_PEOPLE[場景 key] = { name, icon, dialogues:[{ title, steps:[{ speaker, emoji, jp, kana, zh, choices:[{ jp, kana, zh, correct, feedback }] }] }] }
   格式同 SCENES 的 dialogues；js/activities/scene.js 以 params.people 讀取（學習›旅遊各場景「🚶 走進店裡」的第 2 步）。
   本站自編（CC BY-SA 4.0），2026-12-04 依紅隊 v4「角色互動不只店員」新增，待人工審核。 */
window.TRAVEL_PEOPLE = {
  konbini: { name: '便利商店門口', icon: '🏪', dialogues: [{ title: '排隊的客人', steps: [
    { speaker: '排隊的客人', emoji: '🧑', jp: 'すみません、並んでいますか。', kana: 'すみません、ならんでいますか', zh: '不好意思，你在排隊嗎？', choices: [
      { jp: 'はい、並んでいます。', kana: 'はい、ならんでいます', zh: '是的，我在排隊。', correct: true, feedback: '「並んでいます」＝正在排隊。' },
      { jp: 'はい、並びます。', kana: 'はい、ならびます', zh: '是的，我要排。', correct: false, feedback: '對方問的是「現在是不是在排」，要用〜ています。' },
      { jp: 'いいえ、大丈夫です。', kana: 'いいえ、だいじょうぶです', zh: '不，沒關係。', correct: false, feedback: '這樣對方會以為你沒在排隊，插到你前面。' }] },
    { speaker: '排隊的客人', emoji: '🧑', jp: 'レジはこちらが最後ですか。', kana: 'レジはこちらがさいごですか', zh: '收銀台是排這邊最後面嗎？', choices: [
      { jp: 'はい、ここが最後です。', kana: 'はい、ここがさいごです', zh: '對，這裡是最後面。', correct: true, feedback: '告訴對方隊伍的尾巴在這裡。' },
      { jp: 'はい、最初です。', kana: 'はい、さいしょです', zh: '對，是第一個。', correct: false, feedback: '「最初」是最前面，意思相反。' },
      { jp: 'レジ袋をください。', kana: 'レジぶくろをください', zh: '請給我塑膠袋。', correct: false, feedback: '這是對店員說的話，答非所問。' }] },
    { speaker: '排隊的客人', emoji: '🧑', jp: 'ありがとうございます。', kana: 'ありがとうございます', zh: '謝謝。', choices: [
      { jp: 'いいえ。', kana: 'いいえ', zh: '不客氣。', correct: true, feedback: '輕輕回一句「いいえ」就很自然。' },
      { jp: 'ごめんなさい。', kana: 'ごめんなさい', zh: '對不起。', correct: false, feedback: '對方在道謝，不用道歉。' },
      { jp: 'いただきます。', kana: 'いただきます', zh: '我開動了。', correct: false, feedback: '這是吃飯前說的。' }] }] }] },
  eat: { name: '餐廳門口', icon: '🍱', dialogues: [{ title: '旅伴：決定吃什麼', steps: [
    { speaker: '旅伴', emoji: '🧑‍🤝‍🧑', jp: 'お腹すいたね。何食べたい？', kana: 'おなかすいたね。なにたべたい', zh: '肚子餓了耶。想吃什麼？', choices: [
      { jp: '焼肉が食べたい！', kana: 'やきにくがたべたい', zh: '我想吃燒肉！', correct: true, feedback: '「〜が食べたい」＝想吃〜。' },
      { jp: '焼肉を食べました。', kana: 'やきにくをたべました', zh: '我吃過燒肉了。', correct: false, feedback: '對方問想吃什麼，不是吃過什麼。' },
      { jp: 'お腹が痛いです。', kana: 'おなかがいたいです', zh: '我肚子痛。', correct: false, feedback: '這是身體不舒服時說的。' }] },
    { speaker: '旅伴', emoji: '🧑‍🤝‍🧑', jp: 'じゃあ、あの店にしようか。', kana: 'じゃあ、あのみせにしようか', zh: '那就去那家店吧？', choices: [
      { jp: 'うん、そうしよう。', kana: 'うん、そうしよう', zh: '嗯，就這麼辦。', correct: true, feedback: '朋友之間用普通體回答。' },
      { jp: 'はい、かしこまりました。', kana: 'はい、かしこまりました', zh: '是的，遵命。', correct: false, feedback: '這是店員對客人的說法，對朋友太正式。' },
      { jp: 'お会計お願いします。', kana: 'おかいけいおねがいします', zh: '麻煩結帳。', correct: false, feedback: '還沒進店，不用結帳。' }] },
    { speaker: '旅伴', emoji: '🧑‍🤝‍🧑', jp: '結構並んでるね。待てる？', kana: 'けっこうならんでるね。まてる', zh: '排了不少人耶。等得了嗎？', choices: [
      { jp: 'うん、待てるよ。', kana: 'うん、まてるよ', zh: '嗯，等得了。', correct: true, feedback: '「待てる」＝能等。' },
      { jp: 'うん、待っていました。', kana: 'うん、まっていました', zh: '嗯，我剛才在等。', correct: false, feedback: '時態不對，對方問的是現在能不能等。' },
      { jp: '二名です。', kana: 'にめいです', zh: '兩位。', correct: false, feedback: '這是回答店員「幾位」的話。' }] }] }] },
  ramen: { name: '拉麵店門口', icon: '🍜', dialogues: [{ title: '隔壁的客人：券売機', steps: [
    { speaker: '隔壁的客人', emoji: '🧔', jp: '食券を先に買うんですよ。', kana: 'しょっけんをさきにかうんですよ', zh: '要先買餐券喔。', choices: [
      { jp: 'あ、そうなんですね。ありがとうございます。', kana: 'あ、そうなんですね。ありがとうございます', zh: '啊，原來如此。謝謝。', correct: true, feedback: '被提醒時先說「そうなんですね」再道謝。' },
      { jp: '食券はいりません。', kana: 'しょっけんはいりません', zh: '我不需要餐券。', correct: false, feedback: '這家店一定要先買餐券。' },
      { jp: 'いただきます。', kana: 'いただきます', zh: '我開動了。', correct: false, feedback: '還沒點餐呢。' }] },
    { speaker: '隔壁的客人', emoji: '🧔', jp: 'おすすめは味噌ラーメンですよ。', kana: 'おすすめはみそラーメンですよ', zh: '推薦味噌拉麵喔。', choices: [
      { jp: 'じゃあ、それにします。', kana: 'じゃあ、それにします', zh: '那我就點那個。', correct: true, feedback: '「〜にします」＝決定要〜。' },
      { jp: 'それは何ですか。お箸です。', kana: 'それはなんですか。おはしです', zh: '那是什麼？是筷子。', correct: false, feedback: '前後兜不起來。' },
      { jp: '辛いのが好きでした。', kana: 'からいのがすきでした', zh: '我以前喜歡辣的。', correct: false, feedback: '時態奇怪，也沒回應推薦。' }] },
    { speaker: '隔壁的客人', emoji: '🧔', jp: '麺の硬さも選べますよ。', kana: 'めんのかたさもえらべますよ', zh: '麵的軟硬也可以選喔。', choices: [
      { jp: '硬めが好きです。', kana: 'かためがすきです', zh: '我喜歡硬一點的。', correct: true, feedback: '「硬め」＝偏硬。' },
      { jp: '硬いです。', kana: 'かたいです', zh: '很硬。', correct: false, feedback: '這是在描述，不是說出自己的喜好。' },
      { jp: '選びません。食べません。', kana: 'えらびません。たべません', zh: '不選。不吃。', correct: false, feedback: '太生硬，也不禮貌。' }] }] }] },
  station: { name: '車站', icon: '🚉', dialogues: [{ title: '路人：問路', steps: [
    { speaker: '路人', emoji: '👩', jp: 'どうしましたか。', kana: 'どうしましたか', zh: '怎麼了嗎？', choices: [
      { jp: '新宿駅へ行きたいんですが…', kana: 'しんじゅくえきへいきたいんですが', zh: '我想去新宿車站…', correct: true, feedback: '「〜へ行きたいんですが」是請人幫忙的開頭。' },
      { jp: '新宿駅です。', kana: 'しんじゅくえきです', zh: '是新宿車站。', correct: false, feedback: '只說地名，對方聽不出你要幹嘛。' },
      { jp: 'どういたしまして。', kana: 'どういたしまして', zh: '不客氣。', correct: false, feedback: '對方還沒幫你，不能先說不客氣。' }] },
    { speaker: '路人', emoji: '👩', jp: '三番線の電車に乗ってください。', kana: 'さんばんせんのでんしゃにのってください', zh: '請搭 3 號月台的電車。', choices: [
      { jp: '三番線ですね。', kana: 'さんばんせんですね', zh: '3 號月台對吧。', correct: true, feedback: '重複一次重點，確認沒聽錯。' },
      { jp: '三時ですね。', kana: 'さんじですね', zh: '3 點對吧。', correct: false, feedback: '「番線」是月台，不是時間。' },
      { jp: '三枚ください。', kana: 'さんまいください', zh: '請給我 3 張。', correct: false, feedback: '答非所問。' }] },
    { speaker: '路人', emoji: '👩', jp: '乗り換えはありませんよ。', kana: 'のりかえはありませんよ', zh: '不用轉車喔。', choices: [
      { jp: '助かりました。ありがとうございます。', kana: 'たすかりました。ありがとうございます', zh: '幫了大忙，謝謝。', correct: true, feedback: '「助かりました」＝幫了我大忙。' },
      { jp: '乗り換えます。', kana: 'のりかえます', zh: '我要轉車。', correct: false, feedback: '對方剛說不用轉車。' },
      { jp: 'すみません、わかりません。', kana: 'すみません、わかりません', zh: '不好意思，我不知道。', correct: false, feedback: '對方已經說明清楚了，該道謝。' }] }] }] },
  hotel: { name: '飯店大廳', icon: '🏨', dialogues: [{ title: '旅伴：明天的計畫', steps: [
    { speaker: '旅伴', emoji: '🧑‍🤝‍🧑', jp: '朝ごはんは何時から？', kana: 'あさごはんはなんじから', zh: '早餐幾點開始？', choices: [
      { jp: '七時からだって。', kana: 'しちじからだって', zh: '聽說七點開始。', correct: true, feedback: '「〜だって」＝聽說〜（轉述）。' },
      { jp: '七時に起きました。', kana: 'しちじにおきました', zh: '我七點起床了。', correct: false, feedback: '對方問早餐時間。' },
      { jp: 'チェックアウトです。', kana: 'チェックアウトです', zh: '是退房。', correct: false, feedback: '答非所問。' }] },
    { speaker: '旅伴', emoji: '🧑‍🤝‍🧑', jp: '荷物、フロントに預けておく？', kana: 'にもつ、フロントにあずけておく', zh: '行李要先寄放在櫃台嗎？', choices: [
      { jp: 'うん、預けておこう。', kana: 'うん、あずけておこう', zh: '嗯，先寄放吧。', correct: true, feedback: '「〜ておこう」＝先做好〜。' },
      { jp: '荷物を買いましょう。', kana: 'にもつをかいましょう', zh: '我們買行李吧。', correct: false, feedback: '對方說的是寄放行李。' },
      { jp: 'フロントはどこにもありません。', kana: 'フロントはどこにもありません', zh: '哪裡都沒有櫃台。', correct: false, feedback: '不合情境。' }] },
    { speaker: '旅伴', emoji: '🧑‍🤝‍🧑', jp: '鍵、持った？', kana: 'かぎ、もった', zh: '鑰匙帶了嗎？', choices: [
      { jp: 'うん、持ったよ。', kana: 'うん、もったよ', zh: '嗯，帶了。', correct: true, feedback: '用對方的動詞「持った」回答。' },
      { jp: 'うん、待ったよ。', kana: 'うん、まったよ', zh: '嗯，等過了。', correct: false, feedback: '「待った（等）」和「持った（拿）」發音很像，別聽錯。' },
      { jp: '鍵をかけてください。', kana: 'かぎをかけてください', zh: '請鎖門。', correct: false, feedback: '答非所問。' }] }] }] },
  airport: { name: '機場', icon: '✈️', dialogues: [{ title: '隔壁的乘客', steps: [
    { speaker: '隔壁的乘客', emoji: '👨‍💼', jp: 'この便、遅れているみたいですね。', kana: 'このびん、おくれているみたいですね', zh: '這班飛機好像誤點了呢。', choices: [
      { jp: 'そうですね。どのくらいでしょうか。', kana: 'そうですね。どのくらいでしょうか', zh: '是啊。不知道要多久。', correct: true, feedback: '附和後問一句，是自然的閒聊。' },
      { jp: 'はい、遅れています。私です。', kana: 'はい、おくれています。わたしです', zh: '是的，誤點了。是我。', correct: false, feedback: '後半句沒有意義。' },
      { jp: '窓側をお願いします。', kana: 'まどがわをおねがいします', zh: '麻煩給我靠窗。', correct: false, feedback: '這是對報到櫃台說的。' }] },
    { speaker: '隔壁的乘客', emoji: '👨‍💼', jp: '三十分くらい遅れるそうですよ。', kana: 'さんじゅっぷんくらいおくれるそうですよ', zh: '聽說會延誤三十分鐘左右。', choices: [
      { jp: 'そうですか。教えてくれてありがとうございます。', kana: 'そうですか。おしえてくれてありがとうございます', zh: '這樣啊，謝謝你告訴我。', correct: true, feedback: '「〜てくれて」＝謝謝對方為你做〜。' },
      { jp: '三十分です。', kana: 'さんじゅっぷんです', zh: '是三十分鐘。', correct: false, feedback: '只重複數字，像在糾正對方。' },
      { jp: '遅れてすみません。', kana: 'おくれてすみません', zh: '抱歉我遲到了。', correct: false, feedback: '遲到的是飛機，不是你。' }] },
    { speaker: '隔壁的乘客', emoji: '👨‍💼', jp: 'どちらまで行かれるんですか。', kana: 'どちらまでいかれるんですか', zh: '您要去哪裡呢？', choices: [
      { jp: '台北に帰ります。', kana: 'タイペイにかえります', zh: '我要回台北。', correct: true, feedback: '「〜に帰ります」＝回〜。' },
      { jp: 'ここにいます。', kana: 'ここにいます', zh: '我在這裡。', correct: false, feedback: '對方問目的地。' },
      { jp: '行かれません。', kana: 'いかれません', zh: '去不了。', correct: false, feedback: '對方的「行かれる」是敬語，不是可能形。' }] }] }] },
  cafe: { name: '咖啡廳', icon: '☕', dialogues: [{ title: '隔壁的客人：座位', steps: [
    { speaker: '隔壁的客人', emoji: '👩‍🦰', jp: 'この席、空いていますか。', kana: 'このせき、あいていますか', zh: '這個位子有人坐嗎？', choices: [
      { jp: 'はい、どうぞ。', kana: 'はい、どうぞ', zh: '沒有，請坐。', correct: true, feedback: '「空いています」＝空著，回「どうぞ」請對方坐。' },
      { jp: 'お腹が空いています。', kana: 'おなかがすいています', zh: '我肚子餓了。', correct: false, feedback: '同一個「空」，席が空く讀あく，腹が空く讀すく。' },
      { jp: 'いいえ、空いています。', kana: 'いいえ、あいています', zh: '不，空著。', correct: false, feedback: '「いいえ」和「空いています」互相矛盾。' }] },
    { speaker: '隔壁的客人', emoji: '👩‍🦰', jp: 'Wi-Fiのパスワード、わかりますか。', kana: 'ワイファイのパスワード、わかりますか', zh: '你知道 Wi-Fi 密碼嗎？', choices: [
      { jp: 'レシートに書いてありますよ。', kana: 'レシートにかいてありますよ', zh: '寫在收據上喔。', correct: true, feedback: '「〜に書いてあります」＝寫在〜上。' },
      { jp: 'パスワードを書きました。', kana: 'パスワードをかきました', zh: '我寫了密碼。', correct: false, feedback: '沒有回答對方。' },
      { jp: 'ホットでお願いします。', kana: 'ホットでおねがいします', zh: '麻煩給我熱的。', correct: false, feedback: '這是點飲料。' }] },
    { speaker: '隔壁的客人', emoji: '👩‍🦰', jp: 'あ、本当だ。ありがとうございます。', kana: 'あ、ほんとうだ。ありがとうございます', zh: '啊，真的耶。謝謝。', choices: [
      { jp: 'いえいえ。', kana: 'いえいえ', zh: '不會不會。', correct: true, feedback: '「いえいえ」是輕鬆的不客氣。' },
      { jp: '本当ですか。', kana: 'ほんとうですか', zh: '真的嗎？', correct: false, feedback: '對方在道謝，不用再確認。' },
      { jp: 'ごちそうさまでした。', kana: 'ごちそうさまでした', zh: '謝謝招待。', correct: false, feedback: '這是吃完飯說的。' }] }] }] },
  drug: { name: '藥妝店', icon: '💊', dialogues: [{ title: '旅伴：買伴手禮', steps: [
    { speaker: '旅伴', emoji: '🧑‍🤝‍🧑', jp: 'この目薬、人気らしいよ。', kana: 'このめぐすり、にんきらしいよ', zh: '這個眼藥水好像很受歡迎喔。', choices: [
      { jp: 'じゃあ、二つ買おうかな。', kana: 'じゃあ、ふたつかおうかな', zh: '那我買兩個好了。', correct: true, feedback: '「〜かな」＝自言自語的「〜好了」。' },
      { jp: '目が痛いです。', kana: 'めがいたいです', zh: '我眼睛痛。', correct: false, feedback: '對方在推薦商品，不是問你身體。' },
      { jp: 'どういたしまして。', kana: 'どういたしまして', zh: '不客氣。', correct: false, feedback: '答非所問。' }] },
    { speaker: '旅伴', emoji: '🧑‍🤝‍🧑', jp: '五千円以上で免税になるって。', kana: 'ごせんえんいじょうでめんぜいになるって', zh: '聽說滿五千日圓就能免稅。', choices: [
      { jp: 'パスポート、持ってきた？', kana: 'パスポート、もってきた', zh: '你有帶護照嗎？', correct: true, feedback: '免稅要護照，提醒旅伴。' },
      { jp: '五千円ください。', kana: 'ごせんえんください', zh: '給我五千日圓。', correct: false, feedback: '對方在說免稅門檻。' },
      { jp: '免税は高いです。', kana: 'めんぜいはたかいです', zh: '免稅很貴。', correct: false, feedback: '意思不通。' }] },
    { speaker: '旅伴', emoji: '🧑‍🤝‍🧑', jp: 'あ、忘れた！ホテルに置いてきちゃった。', kana: 'あ、わすれた。ホテルにおいてきちゃった', zh: '啊，忘了！放在飯店了。', choices: [
      { jp: '大丈夫、明日また来よう。', kana: 'だいじょうぶ、あしたまたこよう', zh: '沒關係，明天再來吧。', correct: true, feedback: '「また来よう」＝再來一次吧。' },
      { jp: 'ホテルに置いてください。', kana: 'ホテルにおいてください', zh: '請放在飯店。', correct: false, feedback: '已經放在飯店了。' },
      { jp: 'よかったね！', kana: 'よかったね', zh: '太好了！', correct: false, feedback: '對方忘了帶，不是好事。' }] }] }] },
  shop: { name: '商店街', icon: '🛍️', dialogues: [{ title: '路人：拍照', steps: [
    { speaker: '路人', emoji: '👨', jp: 'すみません、写真を撮ってもらえませんか。', kana: 'すみません、しゃしんをとってもらえませんか', zh: '不好意思，可以幫我拍照嗎？', choices: [
      { jp: 'いいですよ。', kana: 'いいですよ', zh: '好啊。', correct: true, feedback: '答應請求的常用說法。' },
      { jp: '写真はいりません。', kana: 'しゃしんはいりません', zh: '我不需要照片。', correct: false, feedback: '對方是請你幫他拍。' },
      { jp: '撮らないでください。', kana: 'とらないでください', zh: '請不要拍。', correct: false, feedback: '對方是請你幫忙，不是要拍你。' }] },
    { speaker: '路人', emoji: '👨', jp: 'このボタンを押すだけです。', kana: 'このボタンをおすだけです', zh: '只要按這個按鈕就好。', choices: [
      { jp: 'はい、撮りますね。はい、チーズ。', kana: 'はい、とりますね。はい、チーズ', zh: '好，要拍囉。來，笑一個。', correct: true, feedback: '日本拍照時常說「はい、チーズ」。' },
      { jp: 'ボタンを買います。', kana: 'ボタンをかいます', zh: '我要買按鈕。', correct: false, feedback: '答非所問。' },
      { jp: '押さないでください。', kana: 'おさないでください', zh: '請不要按。', correct: false, feedback: '意思相反。' }] },
    { speaker: '路人', emoji: '👨', jp: 'ありがとうございます！よく撮れてます。', kana: 'ありがとうございます。よくとれてます', zh: '謝謝！拍得很好。', choices: [
      { jp: 'よかったです。', kana: 'よかったです', zh: '那就好。', correct: true, feedback: '對方滿意時回「よかったです」。' },
      { jp: 'もう一枚ください。', kana: 'もういちまいください', zh: '請再給我一張。', correct: false, feedback: '不合情境。' },
      { jp: 'いらっしゃいませ。', kana: 'いらっしゃいませ', zh: '歡迎光臨。', correct: false, feedback: '這是店員說的。' }] }] }] },
  izakaya: { name: '居酒屋', icon: '🏮', dialogues: [{ title: '隔壁桌的客人', steps: [
    { speaker: '隔壁桌的客人', emoji: '🧑‍🦱', jp: '日本は初めてですか。', kana: 'にほんははじめてですか', zh: '第一次來日本嗎？', choices: [
      { jp: 'いいえ、二回目です。', kana: 'いいえ、にかいめです', zh: '不是，第二次了。', correct: true, feedback: '「二回目」＝第二次。' },
      { jp: 'はい、初めまして。', kana: 'はい、はじめまして', zh: '是的，初次見面。', correct: false, feedback: '「初めまして」是自我介紹用，這裡答「初めてです」才對。' },
      { jp: '日本酒をください。', kana: 'にほんしゅをください', zh: '請給我日本酒。', correct: false, feedback: '這是點酒，對方在聊天。' }] },
    { speaker: '隔壁桌的客人', emoji: '🧑‍🦱', jp: 'この焼き鳥、おいしいですよ。', kana: 'このやきとり、おいしいですよ', zh: '這家的烤雞串很好吃喔。', choices: [
      { jp: '本当ですか。頼んでみます。', kana: 'ほんとうですか。たのんでみます', zh: '真的嗎？我點來試試。', correct: true, feedback: '「〜てみます」＝試著〜。' },
      { jp: '焼き鳥です。', kana: 'やきとりです', zh: '是烤雞串。', correct: false, feedback: '只重複名稱，沒有回應。' },
      { jp: 'まずいです。', kana: 'まずいです', zh: '很難吃。', correct: false, feedback: '還沒吃就說難吃，很失禮。' }] },
    { speaker: '隔壁桌的客人', emoji: '🧑‍🦱', jp: '乾杯しましょう！', kana: 'かんぱいしましょう', zh: '來乾杯吧！', choices: [
      { jp: '乾杯！', kana: 'かんぱい', zh: '乾杯！', correct: true, feedback: '舉杯一起說「乾杯」。' },
      { jp: 'いただきました。', kana: 'いただきました', zh: '我吃過了。', correct: false, feedback: '不合情境。' },
      { jp: 'お会計は別々で。', kana: 'おかいけいはべつべつで', zh: '帳分開算。', correct: false, feedback: '這是對店員說的。' }] }] }] },
  sight: { name: '神社', icon: '⛩️', dialogues: [{ title: '旅伴：參拜', steps: [
    { speaker: '旅伴', emoji: '🧑‍🤝‍🧑', jp: '手水舎で手を洗ってから行こう。', kana: 'ちょうずやでてをあらってからいこう', zh: '先在手水舍洗手再過去吧。', choices: [
      { jp: 'うん。左手から洗うんだよね。', kana: 'うん。ひだりてからあらうんだよね', zh: '嗯，要先洗左手對吧。', correct: true, feedback: '洗手的順序是左手、右手、漱口、再洗左手。' },
      { jp: '手を洗いました。行きません。', kana: 'てをあらいました。いきません', zh: '我洗手了。不去。', correct: false, feedback: '前後意思不通。' },
      { jp: 'お手洗いはどこですか。', kana: 'おてあらいはどこですか', zh: '廁所在哪裡？', correct: false, feedback: '手水舍不是廁所。' }] },
    { speaker: '旅伴', emoji: '🧑‍🤝‍🧑', jp: 'お参りは二礼二拍手一礼だよ。', kana: 'おまいりはにれいにはくしゅいちれいだよ', zh: '參拜是兩鞠躬、兩拍手、一鞠躬喔。', choices: [
      { jp: 'わかった、やってみる。', kana: 'わかった、やってみる', zh: '知道了，我試試看。', correct: true, feedback: '朋友間用普通體。' },
      { jp: '三回拍手します。', kana: 'さんかいはくしゅします', zh: '我拍三次手。', correct: false, feedback: '是拍兩次手。' },
      { jp: 'お賽銭をください。', kana: 'おさいせんをください', zh: '請給我香油錢。', correct: false, feedback: '香油錢是自己投的。' }] },
    { speaker: '旅伴', emoji: '🧑‍🤝‍🧑', jp: 'おみくじ、引いてみる？', kana: 'おみくじ、ひいてみる', zh: '要不要抽個籤？', choices: [
      { jp: 'うん、一回引いてみよう。', kana: 'うん、いっかいひいてみよう', zh: '嗯，抽一次看看。', correct: true, feedback: '籤用「引く」、次數用「回」。' },
      { jp: 'おみくじを三つください。', kana: 'おみくじをみっつください', zh: '請給我三個籤。', correct: false, feedback: '籤是用「抽」的，一次一支。' },
      { jp: 'いいえ、大吉です。', kana: 'いいえ、だいきちです', zh: '不，是大吉。', correct: false, feedback: '還沒抽，不知道結果。' }] }] }] },
  market: { name: '市場', icon: '🦀', dialogues: [{ title: '旅伴：邊走邊吃', steps: [
    { speaker: '旅伴', emoji: '🧑‍🤝‍🧑', jp: 'ここ、食べ歩きしていいのかな。', kana: 'ここ、たべあるきしていいのかな', zh: '這裡可以邊走邊吃嗎？', choices: [
      { jp: 'あの看板に「食べ歩き禁止」って書いてあるよ。', kana: 'あのかんばんに「たべあるききんし」ってかいてあるよ', zh: '那個招牌寫著「禁止邊走邊吃」喔。', correct: true, feedback: '很多市場禁止邊走邊吃，要在店前吃完。' },
      { jp: '歩いて食べましょう。', kana: 'あるいてたべましょう', zh: '我們走路吃吧。', correct: false, feedback: '要先看規定。' },
      { jp: 'いただきます。', kana: 'いただきます', zh: '我開動了。', correct: false, feedback: '沒有回答問題。' }] },
    { speaker: '旅伴', emoji: '🧑‍🤝‍🧑', jp: 'じゃあ、お店の前で食べよう。', kana: 'じゃあ、おみせのまえでたべよう', zh: '那就在店門口吃吧。', choices: [
      { jp: 'そうだね。ゴミはお店に返そう。', kana: 'そうだね。ゴミはおみせにかえそう', zh: '對啊。垃圾還給店家吧。', correct: true, feedback: '日本街上垃圾桶少，吃完把籤、杯還給店家。' },
      { jp: 'ゴミを捨てよう。道に。', kana: 'ゴミをすてよう。みちに', zh: '把垃圾丟掉吧，丟路上。', correct: false, feedback: '亂丟垃圾很失禮。' },
      { jp: 'お店は閉まっています。', kana: 'おみせはしまっています', zh: '店關了。', correct: false, feedback: '不合情境。' }] },
    { speaker: '旅伴', emoji: '🧑‍🤝‍🧑', jp: 'このカニ、高いけどおいしそう。', kana: 'このカニ、たかいけどおいしそう', zh: '這螃蟹雖然貴，但看起來好好吃。', choices: [
      { jp: '半分ずつにしようか。', kana: 'はんぶんずつにしようか', zh: '我們一人一半吧？', correct: true, feedback: '「〜ずつ」＝各〜。' },
      { jp: 'おいしかったです。', kana: 'おいしかったです', zh: '很好吃。', correct: false, feedback: '還沒吃，不能用過去式。' },
      { jp: 'カニは安いです。', kana: 'カニはやすいです', zh: '螃蟹很便宜。', correct: false, feedback: '對方說很貴。' }] }] }] },
  rental: { name: '租車店', icon: '🚗', dialogues: [{ title: '旅伴：開車前', steps: [
    { speaker: '旅伴', emoji: '🧑‍🤝‍🧑', jp: '日本は左側通行だから気をつけてね。', kana: 'にほんはひだりがわつうこうだからきをつけてね', zh: '日本是靠左行駛，要小心喔。', choices: [
      { jp: 'うん、ゆっくり運転するね。', kana: 'うん、ゆっくりうんてんするね', zh: '嗯，我會慢慢開。', correct: true, feedback: '「ゆっくり」＝慢慢地。' },
      { jp: '右側を走ります。', kana: 'みぎがわをはしります', zh: '我要開右邊。', correct: false, feedback: '日本靠左。' },
      { jp: '気をつけません。', kana: 'きをつけません', zh: '我不注意。', correct: false, feedback: '不合情理。' }] },
    { speaker: '旅伴', emoji: '🧑‍🤝‍🧑', jp: '返す前にガソリンを満タンにしないと。', kana: 'かえすまえにガソリンをまんタンにしないと', zh: '還車前要先加滿油。', choices: [
      { jp: '近くのガソリンスタンドを探そう。', kana: 'ちかくのガソリンスタンドをさがそう', zh: '找附近的加油站吧。', correct: true, feedback: '「〜を探そう」＝找〜吧。' },
      { jp: 'ガソリンは食べません。', kana: 'ガソリンはたべません', zh: '我不吃汽油。', correct: false, feedback: '意思不通。' },
      { jp: 'もう返しました。', kana: 'もうかえしました', zh: '已經還了。', correct: false, feedback: '還沒還車。' }] },
    { speaker: '旅伴', emoji: '🧑‍🤝‍🧑', jp: 'ナビ、日本語しかないみたい。', kana: 'ナビ、にほんごしかないみたい', zh: '導航好像只有日文。', choices: [
      { jp: '電話番号で目的地を入れられるよ。', kana: 'でんわばんごうでもくてきちをいれられるよ', zh: '可以用電話號碼輸入目的地喔。', correct: true, feedback: '日本導航常可用電話號碼或 Mapcode 設定目的地。' },
      { jp: '日本語が話せません。さようなら。', kana: 'にほんごがはなせません。さようなら', zh: '我不會說日文。再見。', correct: false, feedback: '放棄得太快了。' },
      { jp: 'ナビを買いましょう。', kana: 'ナビをかいましょう', zh: '我們買導航吧。', correct: false, feedback: '不需要買。' }] }] }] },
  emer: { name: '路上', icon: '🆘', dialogues: [{ title: '路人：身體不舒服', steps: [
    { speaker: '路人', emoji: '👵', jp: '大丈夫ですか。顔色が悪いですよ。', kana: 'だいじょうぶですか。かおいろがわるいですよ', zh: '你還好嗎？臉色很差耶。', choices: [
      { jp: '少し気分が悪いです。', kana: 'すこしきぶんがわるいです', zh: '有點不舒服。', correct: true, feedback: '「気分が悪い」＝身體不舒服、想吐。' },
      { jp: '顔はいいです。', kana: 'かおはいいです', zh: '臉很好。', correct: false, feedback: '對方說的是臉色，不是長相。' },
      { jp: 'どういたしまして。', kana: 'どういたしまして', zh: '不客氣。', correct: false, feedback: '答非所問。' }] },
    { speaker: '路人', emoji: '👵', jp: '救急車を呼びましょうか。', kana: 'きゅうきゅうしゃをよびましょうか', zh: '要幫你叫救護車嗎？', choices: [
      { jp: 'いいえ、少し休めば大丈夫です。', kana: 'いいえ、すこしやすめばだいじょうぶです', zh: '不用，稍微休息一下就好。', correct: true, feedback: '「〜ば大丈夫」＝只要〜就沒事。真的很嚴重就說「お願いします」。' },
      { jp: '救急車を買います。', kana: 'きゅうきゅうしゃをかいます', zh: '我要買救護車。', correct: false, feedback: '意思不通。' },
      { jp: '呼んでいません。', kana: 'よんでいません', zh: '我沒有叫。', correct: false, feedback: '對方是問要不要幫你叫。' }] },
    { speaker: '路人', emoji: '👵', jp: 'あそこのベンチで座ったらどうですか。', kana: 'あそこのベンチですわったらどうですか', zh: '去那邊的長椅坐一下如何？', choices: [
      { jp: 'そうします。ご親切にありがとうございます。', kana: 'そうします。ごしんせつにありがとうございます', zh: '我會的。謝謝您的好意。', correct: true, feedback: '「ご親切に」＝感謝對方的好意。' },
      { jp: 'ベンチはどこにもありません。', kana: 'ベンチはどこにもありません', zh: '哪裡都沒有長椅。', correct: false, feedback: '對方指著長椅給你看。' },
      { jp: '立ちます。', kana: 'たちます', zh: '我站著。', correct: false, feedback: '太生硬，也沒道謝。' }] }] }] }
};
