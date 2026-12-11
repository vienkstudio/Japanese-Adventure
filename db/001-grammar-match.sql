-- 文法比對層（本套件預寫）。對應主站 db/schema.sql 的 grammar 表；
-- 用 learn_id 對應（'g:〜てから'），不寫死數字 id，主資料重建後仍可重跑。
-- 全部 review_status='待審核'；審核流程沿用 db/reviews.csv 的做法。產生方式：node tools/export-sql.mjs

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS grammar_match (
  id INTEGER PRIMARY KEY,
  grammar_id INTEGER NOT NULL REFERENCES grammar(id) ON DELETE CASCADE,
  rule_key TEXT NOT NULL,                 -- 規則群組鍵：同形多義時，一條規則對應多個文法並共用此鍵
  pattern TEXT NOT NULL,                  -- 正規表示式原始碼（JavaScript 語法，不含旗標）
  exclude_pattern TEXT,                   -- 命中範圍與此重疊就丟棄
  confidence TEXT NOT NULL CHECK (confidence IN ('high','ref')),   -- high＝高精確；ref＝只能當參考
  pos_samples TEXT NOT NULL DEFAULT '[]', -- JSON 陣列：必須命中的樣本
  neg_samples TEXT NOT NULL DEFAULT '[]', -- JSON 陣列：必須不命中的樣本
  review_status TEXT NOT NULL DEFAULT '待審核' CHECK (review_status IN ('已審','待審核','需修正','停用')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (grammar_id, rule_key)
);
CREATE INDEX IF NOT EXISTS ix_grammar_match_g ON grammar_match(grammar_id);

CREATE TABLE IF NOT EXISTS grammar_alias (
  id INTEGER PRIMARY KEY,
  grammar_id INTEGER NOT NULL REFERENCES grammar(id) ON DELETE CASCADE,
  query TEXT NOT NULL,                    -- 使用者在查詞句輸入的完整字串（慣用語或中文說法）
  note TEXT,
  review_status TEXT NOT NULL DEFAULT '待審核' CHECK (review_status IN ('已審','待審核','需修正','停用')),
  UNIQUE (grammar_id, query)
);

INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r001', '(?<!すみ)ません(?!でした)', NULL, 'high', '["お酒を飲みません"]', '["すみません","飲みませんでした"]'
  FROM grammar WHERE learn_id = 'g:〜ません';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r002', 'ませんでした', NULL, 'high', '["朝ごはんを食べませんでした"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ませんでした';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r003', 'ました', NULL, 'high', '["昨日は映画を見ました"]', '["飲みません"]'
  FROM grammar WHERE learn_id = 'g:〜ました';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r004', 'ましょう(?!か)', NULL, 'high', '["いっしょに行きましょう"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ましょう';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r005', 'ましょうか', NULL, 'high', '["手伝いましょうか"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ましょうか';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r006', 'ませんか', NULL, 'high', '["いっしょに食べませんか"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ませんか';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r007', 'をください', NULL, 'high', '["水をください"]', '["見てください"]'
  FROM grammar WHERE learn_id = 'g:〜をください';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r008', '(?:て|(?<=[んぎい])で)ください(?!ませんか)', 'ないでください', 'high', '["ちょっと見てください"]', '["水をください"]'
  FROM grammar WHERE learn_id = 'g:〜てください';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r009', 'ないでください', NULL, 'high', '["ここで写真を撮らないでください"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ないでください';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r010', '(?:[いきぎしじちにびみりえけげせぜてでねべめれ]|[一-龥])たい(?=です|ん|と|な|の|ね|よ|から|けど|が|で|し|[。、！？!?\s]|$)', '冷たい|つめたい|眠たい|ねむたい|重たい|おもたい|平たい|ひらたい|粘ったい|ぼったい|みたい', 'ref', '["日本に行きたい","会いたいよ","食べたいです"]', '["冷たいです"]'
  FROM grammar WHERE learn_id = 'g:〜たい';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r011', '(?<=[一-龥ぁ-んァ-ヶ])みたい(?![だでなに])', NULL, 'ref', '["まるで嘘みたい","本を読みたい"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜たい';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r011', '(?<=[一-龥ぁ-んァ-ヶ])みたい(?![だでなに])', NULL, 'ref', '["まるで嘘みたい","本を読みたい"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜みたいだ';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r012', '(?:て|(?<=[んぎい])で)い(る|ます|ません|ました|た|ない)', NULL, 'ref', '["今ごはんを食べています"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ている（進行）';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r012', '(?:て|(?<=[んぎい])で)い(る|ます|ません|ました|た|ない)', NULL, 'ref', '["今ごはんを食べています"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ている（狀態）';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r013', '(?:て|(?<=[んぎい])で)も(いい|よい|良い|いいです)', NULL, 'high', '["ここで食べてもいいですか","飲んでもいい"]', '["いつでもいいです","何でもいい"]'
  FROM grammar WHERE learn_id = 'g:〜てもいい';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r014', '(?:て|(?<=[んぎい])で)は(いけない|いけません|ならない|ならない)', NULL, 'high', '["ここで吸ってはいけません"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜てはいけない';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r015', '(?:て|(?<=[んぎい])で)から(?!こそ)', NULL, 'high', '["手を洗ってから食べます"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜てから';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r016', 'なければな(らない|らず|らなかった|りません|りました)', NULL, 'high', '["早く帰らなければならない","毎日薬を飲まなければなりません"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜なければならない';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r017', 'なくても(いい|よい|良い|かまわない)', NULL, 'high', '["行かなくてもいいです"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜なくてもいい';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r018', 'た(こと|事)が(ある|あり|ない|なく)', NULL, 'high', '["京都に行ったことがあります"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜たことがある';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r019', '(こと|事)が(できる|でき(ます|ない|た|ません))', NULL, 'high', '["日本語を話すことができる"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ことができる';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r020', '(?:る|う|く|ぐ|す|つ|ぬ|ぶ|む|の)前に', NULL, 'ref', '["寝る前に歯をみがく"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜前に';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r021', '(?:た|だ)(あと|後)(で|に)', NULL, 'ref', '["食べた後で薬を飲む"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜た後で';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r022', '(?<!あ)[たっだ]り.{0,15}(?<!あ)[たっだ]り', NULL, 'high', '["見たり聞いたりする","泣いたり笑ったり"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜たり〜たりする';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r023', 'ながら(?!れ)', NULL, 'high', '["歩きながら話す"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ながら';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r024', 'が(ほしい|欲しい|ほしく|欲しく|ほしかった)', NULL, 'high', '["新しい車がほしい"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜がほしい';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r025', 'でしょう(?!か)', NULL, 'high', '["明日は雨でしょう"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜でしょう';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r026', 'が(あります|ありません|ありました)', NULL, 'high', '["机の上に本があります"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜があります';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r027', 'が(います|いません|いました)', NULL, 'high', '["庭に犬がいます"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜がいます';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r028', 'くない|くありません', NULL, 'high', '["この料理は高くない"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜くない（い形容詞否定）';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r029', 'くて(?!も)', NULL, 'high', '["安くておいしい"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜くて（い形容詞連接）';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r030', '(く|に)(なる|なっ|なり)', NULL, 'high', '["だんだん寒くなる","大人になった"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜くなる・〜になる';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r031', '(?:て|(?<=[んぎい])で)しま(う|い|っ|わ)', NULL, 'high', '["財布を忘れてしまった"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜てしまう';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r032', '(ちゃ|じゃ)(う|った|って|いました|います|わない)', NULL, 'ref', '["忘れちゃった","食べちゃうよ"]', '["じゃない"]'
  FROM grammar WHERE learn_id = 'g:〜ちゃう';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r033', '(?:て|(?<=[んぎい])で)お(く|き(ます|ました|たい|ない)|い(て|た)|か(ない|ず|なかった))(?!れ)', NULL, 'high', '["先に買っておく","窓を開けておいた"]', '["安くておいしい"]'
  FROM grammar WHERE learn_id = 'g:〜ておく';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r034', '(?:て|(?<=[んぎ])で)あ(る|り|っ)(?!る)', NULL, 'ref', '["窓が開けてある","名前が書いてあった"]', '["サービスである","でありません"]'
  FROM grammar WHERE learn_id = 'g:〜てある';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r035', '(?:て|(?<=[んぎい])で)(いく|いき|いった|いって|いかない|いこう)', NULL, 'ref', '["だんだん増えていく","飲んでいく"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ていく';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r036', '(?:て|(?<=[んぎい])で)(くる|きた|きて|きます|きました|こない|こよう)', NULL, 'ref', '["雨が降ってきた","走ってくる"]', '["タブレットで注文することもできます","ここでできる"]'
  FROM grammar WHERE learn_id = 'g:〜てくる';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r037', '(?:て|(?<=[んぎい])で)み(る|て|た|ない|よう|ます|たい)', NULL, 'high', '["食べてみる","やってみたい"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜てみる';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r038', '(?:て|(?<=[んぎい])で)あげ(る|て|た|ま|よう)', NULL, 'high', '["手伝ってあげる","本を読んであげました"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜てあげる';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r039', '(?:て|(?<=[んぎい])で)くれ(る|た|て|ない|ま|よ|(?=[。、！\s]|$))', NULL, 'high', '["教えてくれる","待っててくれ","送ってくれました"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜てくれる';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r040', '(?:て|(?<=[んぎい])で)もら(う|い|っ|わ|え)', NULL, 'high', '["直してもらう"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜てもらう';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r041', '(?:て|(?<=[んぎい])で)(ほし|欲し)(い|く|かった)', NULL, 'high', '["そばにいてほしい"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜てほしい';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r042', 'たばかり', NULL, 'high', '["起きたばかりです"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜たばかり';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r043', '[るう]ところ(だ|です|でした|だった)', NULL, 'ref', '["出かけるところだ"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜るところだ';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r044', 'いるところ(だ|です|でした|だった)', NULL, 'high', '["食べているところです"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ているところだ';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r045', 'たところ(だ|です|でした|だった)', NULL, 'high', '["今着いたところだ"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜たところだ';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r046', 'ようと(する|し(て|た|ない|ます))', NULL, 'ref', '["出かけようとした"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ようとする';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r047', '(?:[おこそとのほもよろごぞどぼぽ]う|よう)と思(う|い|っ)', NULL, 'high', '["行こうと思う","食べようと思っている"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜（よ）うと思う';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r048', '(?<!こ)と思(う|い(?!出)|っ)(?!う)', NULL, 'ref', '["明日は雨だと思う","行きたいと思います"]', '["嫌なこと思い出して"]'
  FROM grammar WHERE learn_id = 'g:〜と思う';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r049', 'つもり', NULL, 'high', '["来年日本へ行くつもりだ"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜つもりだ';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r050', '予定(だ|です|が|は)', NULL, 'high', '["来週出発する予定です"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜予定だ';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r051', '(こと|事)にし(た|て|よう|ま|ない)', NULL, 'high', '["毎日歩くことにした","日記を書くことにしました"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ことにする';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r052', '(こと|事)にな(る|った|って|ります|り)', NULL, 'high', '["来月引っ越すことになった"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ことになる';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r053', 'ようにな(る|った|って|ります|り)', NULL, 'high', '["泳げるようになった"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ようになる';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r054', 'ようにし(て|た|よう|ま|ない)', NULL, 'high', '["毎日運動するようにしている"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ようにする';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r055', '[たなう](方|ほう)が(いい|よい|よかった|いいです)', NULL, 'high', '["早く寝たほうがいい"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ほうがいい';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r056', '(の|ほう)(方|ほう)が', NULL, 'ref', '["電車のほうが早い"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜のほうが';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r057', 'かもしれ(ない|ません|ず)', NULL, 'high', '["雨が降るかもしれない"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜かもしれない';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r058', 'はず(だ|です|の|が(?!ない))', NULL, 'high', '["彼はもう着いたはずだ"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜はずだ';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r059', 'だろう', NULL, 'high', '["明日は晴れるだろう"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜だろう';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r060', 'でしょうか', NULL, 'high', '["どこでしょうか"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜でしょうか';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r061', 'かどうか', NULL, 'high', '["行くかどうか分からない"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜かどうか';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r062', 'よう(だ|です|で(?!す))', NULL, 'ref', '["誰かいるようだ"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ようだ';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r063', 'みたい(だ|です|な|に)', NULL, 'ref', '["夢みたいだ"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜みたいだ';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r064', '(?<![ばず晴くにいや愛憎誇と])らしい', NULL, 'ref', '["彼は来るらしい"]', '["憎らしい","いやらしい","わざとらしい","素晴らしい","すばらしい","めずらしい"]'
  FROM grammar WHERE learn_id = 'g:〜らしい';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r065', '[いきぎしじちにびみりえけげせぜてでねべめれ](すぎ|過ぎ)(る|て|た|ます|ない|ました)', NULL, 'ref', '["食べすぎる","飲みすぎた"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜すぎる';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r066', '(?<=[いきぎしじちにびみりえけげせぜてでねべめれ])やすい', NULL, 'ref', '["使いやすい"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜やすい';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r067', '(?<=[いきぎしじちにびみりえけげせぜてでねべめれ])にくい', NULL, 'ref', '["食べにくい"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜にくい';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r068', '[いきぎしじちにびみりえけげせぜてでねべめれ]はじめ(る|た|ます|ない|ました)', NULL, 'high', '["走りはじめる"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜はじめる';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r069', '[いきぎしじちにびみりえけげせぜてでねべめれ]おわ(る|った|ります|りました)', NULL, 'high', '["読みおわる"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜おわる';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r070', '(つづけ|続け)(る|て|た|ます|ない|ました)', NULL, 'ref', '["歩き続ける"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜つづける';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r071', 'たが(る|っ|り)', NULL, 'high', '["子供が行きたがる"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜たがる';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r072', '[れけげせぜべめえね]ば(?!かり)', NULL, 'ref', '["急げば間に合う","安ければ買う"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ば';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r073', '(?<![あ新])(たら|だら)(?![しこ]|ない)', 'だらけ|だらだら|くだら', 'ref', '["雨が降ったら行かない","読んだら教えて"]', '["新しい","くだらない","見当たらない"]'
  FROM grammar WHERE learn_id = 'g:〜たら';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r073', '(?<![あ新])(たら|だら)(?![しこ]|ない)', 'だらけ|だらだら|くだら', 'ref', '["雨が降ったら行かない","読んだら教えて"]', '["新しい","くだらない","見当たらない"]'
  FROM grammar WHERE learn_id = 'g:〜たら（發現）';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r074', '(?<!さよう|さよー|さよ)なら(?!ない|ぶ|べ|う|び|ず|では)', NULL, 'ref', '["行くなら早く行こう"]', '["さよなら","さよーなら","さようなら","行かなければならない","喫茶店ならではのメニュー"]'
  FROM grammar WHERE learn_id = 'g:〜なら';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r075', 'けれど|けど', NULL, 'high', '["高いけど買う"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜けど';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r076', 'のに', NULL, 'ref', '["練習したのにできなかった"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜のに（逆接）';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r077', 'ので(?!す|は)', NULL, 'ref', '["雨なので行かない"]', '["行くのです"]'
  FROM grammar WHERE learn_id = 'g:〜ので';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r078', 'ために', NULL, 'ref', '["健康のために歩く"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ために（目的）';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r078', 'ために', NULL, 'ref', '["健康のために歩く"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ため（に）（原因）';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r079', 'あいだ(?!に)', NULL, 'high', '["寝ているあいだ"]', '["あいだに"]'
  FROM grammar WHERE learn_id = 'g:〜あいだ';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r080', 'あいだに', NULL, 'high', '["留守のあいだに来た"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜あいだに';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r081', 'までに', NULL, 'high', '["五時までに来てください"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜までに';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r082', 'ないで(?!しょう|ください)', NULL, 'high', '["傘を持たないで出かけた"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ないで';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r083', 'ずに', NULL, 'high', '["何も言わずに帰った"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ずに';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r084', 'たまま', NULL, 'high', '["窓を開けたまま寝た"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜たまま';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r085', '(と|ど)おりに', NULL, 'high', '["言われたとおりにする"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜とおりに';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r086', '場合(は|に|も)', NULL, 'high', '["雨の場合は中止する"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜場合は';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r087', '(?<=[るたいうくつすぬむぶぐだな])んです|のです', NULL, 'ref', '["行けないんです","好きなんです","疲れたんです"]', '["ぜんぶで300えんです","よにんです"]'
  FROM grammar WHERE learn_id = 'g:〜んです';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r088', 'たらどう', NULL, 'high', '["医者に行ったらどうですか"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜たらどうですか';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r089', 'ばよかった', NULL, 'high', '["もっと勉強すればよかった"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ばよかった';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r090', '(?:て|(?<=[んぎい])で)ばかり(い|だ)', NULL, 'high', '["ゲームしてばかりいる"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜てばかりいる';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r091', 'ばかり(?!だ|で(?!なく))', NULL, 'ref', '["お菓子ばかり食べる"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ばかり（只）';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r092', '(音|におい|匂い|味|声|気|感じ|香り)が(する|し(て|た|ない|ます|ました))', NULL, 'high', '["変な音がする"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜がする';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r093', 'が(見え|聞こえ|聴こえ)(る|た|て|ない|ます|ません)', NULL, 'high', '["山が見える","声が聞こえた"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜が見える・〜が聞こえる';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r094', 'ことになって(いる|います|いた)', NULL, 'high', '["ここでは靴を脱ぐことになっている"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ことになっている';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r095', 'ことにして(いる|います|いた)', NULL, 'high', '["毎朝走ることにしている"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ことにしている';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r096', 'ようになって(いる|います|いた)', NULL, 'high', '["ドアは自動で開くようになっている"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ようになっている';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r097', 'なさい(?!ま)', 'ごめんなさい|おやすみなさい|お休みなさい|おかえりなさい|お帰りなさい', 'ref', '["早く寝なさい"]', '["ごめんなさい","おやすみなさい","どちらになさいますか","おかえりなさい"]'
  FROM grammar WHERE learn_id = 'g:〜なさい';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r098', 'なきゃ|なくちゃ|なくっちゃ', NULL, 'high', '["行かなきゃ"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜なきゃ／〜なくちゃ';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r099', '(?<=[てでっんしいきぎりみびちにけげせめれ])(と|ど)(く|こう|いて|いた)', NULL, 'ref', '["先に買っとくね","ビール、冷やしとくね","机の上に置いといて"]', '["ひとり"]'
  FROM grammar WHERE learn_id = 'g:〜とく';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r100', 'かしら', NULL, 'high', '["どうしたのかしら"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜かしら';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r101', '(?<=[ぁ-んー])かな(?=[。、！？!?\s]|$)', NULL, 'ref', '["明日は晴れるかな"]', '["悲しい"]'
  FROM grammar WHERE learn_id = 'g:〜かな';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r102', 'っけ(?=[。、？?\s]|$)', NULL, 'ref', '["あれ、どこだっけ"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜っけ';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r103', 'ないかな', NULL, 'high', '["来ないかな"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ないかな';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r104', 'でござい(ます|ました)', NULL, 'high', '["こちらでございます"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜でございます';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r105', 'ており(ます|ました|ません)', NULL, 'ref', '["お待ちしております"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ております';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r106', 'いらっしゃ(る|い|っ)|召し上が(る|り|っ)|めしあが(る|り|っ)', NULL, 'high', '["先生がいらっしゃる"]', '[]'
  FROM grammar WHERE learn_id = 'g:いらっしゃる・召し上がる（尊敬語）';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r107', 'お[^をがはにでと、。\s]{1,5}ください', NULL, 'ref', '["少々お待ちください"]', '["お水をください"]'
  FROM grammar WHERE learn_id = 'g:お〜ください';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r108', '(参り|まいり|いたし|致し)(ます|ました)', NULL, 'ref', '["すぐに参ります","ご案内いたします"]', '[]'
  FROM grammar WHERE learn_id = 'g:まいる・いたす（謙讓語）';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r109', '(?:て|(?<=[んぎい])で)さしあげ(る|ま|た|て)', NULL, 'high', '["荷物を持ってさしあげる"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜てさしあげる';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r110', 'いただ(く|き|け|いた)', NULL, 'ref', '["お土産をいただく"]', '[]'
  FROM grammar WHERE learn_id = 'g:いただく';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r111', '(?:て|(?<=[んぎい])で)いただ(く|き|け|いた)', NULL, 'high', '["教えていただく"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ていただく';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r112', '(?:て|(?<=[んぎい])で)くださ(る|い(?!ませ)|っ)(?!い)', NULL, 'high', '["教えてくださる"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜てくださる';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r113', 'うちに', NULL, 'ref', '["若いうちに旅行する"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜うちに（趁）';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r114', 'ないうちに', NULL, 'high', '["忘れないうちにメモする"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ないうちに';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r115', '最中(に|だ|です)', NULL, 'high', '["会議の最中に電話が鳴った"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜最中に';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r116', 'たとたん', NULL, 'high', '["立ち上がったとたんにめまいがした"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜たとたん（に）';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r117', '(?:て|(?<=[んぎい])で)以来', NULL, 'high', '["日本に来て以来、毎日勉強している"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜て以来';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r118', 'たびに', NULL, 'high', '["会うたびに笑う"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜たびに';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r119', 'ごとに', NULL, 'high', '["一時間ごとに休む"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ごとに';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r120', 'おきに(?!いり)', 'おきにいり', 'high', '["一日おきに通う"]', '["お気に入り"]'
  FROM grammar WHERE learn_id = 'g:〜おきに';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r121', 'がち(だ|です|な|に|で|の)', NULL, 'high', '["忘れがちだ"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜がち';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r122', 'ぎみ', NULL, 'high', '["風邪ぎみだ"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ぎみ';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r123', 'っぽ(い|く|さ)', NULL, 'high', '["子供っぽい"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜っぽい';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r124', 'だらけ', NULL, 'high', '["ほこりだらけの部屋"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜だらけ';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r125', '(ふり|振り)をし(て|た|ない|ます)|ふりをする', NULL, 'high', '["寝たふりをする"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ふりをする';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r126', 'に(違い|ちがい)(ない|ありません)', NULL, 'high', '["彼が犯人に違いない"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜に違いない';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r127', 'はずが(ない|ありません)', NULL, 'high', '["そんなはずがない"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜はずがない';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r128', 'わけ(だ|です|か)', NULL, 'ref', '["だから遅れたわけだ"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜わけだ';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r129', 'わけが(ない|ありません)|わけない', NULL, 'high', '["できるわけがない"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜わけがない';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r130', 'わけ(では|じゃ)(ない|ありません)', NULL, 'high', '["嫌いなわけではない"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜わけではない';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r131', 'わけにはいか(ない|ません)', NULL, 'high', '["帰るわけにはいかない"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜わけにはいかない';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r132', 'とは(限ら|かぎら)(ない|ず|ません)', NULL, 'high', '["高いものが良いとは限らない"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜とは限らない';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r133', 'ないことはない', NULL, 'high', '["行けないことはない"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ないことはない';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r134', '(こと|事)はな(い|く)(?!なる)', NULL, 'ref', '["心配することはない"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ことはない';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r135', 'べき(だ|です|では|じゃ|で|な)', NULL, 'high', '["約束は守るべきだ"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜べきだ';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r136', 'もの(だ|です|だなあ|ですね)', NULL, 'ref', '["若い頃はよく遊んだものだ"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ものだ（應然）';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r136', 'もの(だ|です|だなあ|ですね)', NULL, 'ref', '["若い頃はよく遊んだものだ"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ものだ（回想）';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r136', 'もの(だ|です|だなあ|ですね)', NULL, 'ref', '["若い頃はよく遊んだものだ"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ものだ（感嘆）';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r137', 'ものだから', NULL, 'high', '["急いでいたものだから転んだ"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ものだから';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r138', '(おかげ|お陰)で', NULL, 'high', '["先生のおかげで合格した"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜おかげで';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r139', 'せいで(?!ん)', NULL, 'high', '["雨のせいで遅れた"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜せいで';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r140', 'せいか(?!つ)', NULL, 'high', '["疲れたせいか眠い"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜せいか';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r141', 'によって(?!は)|によっては', NULL, 'ref', '["人によって違う"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜によって（行為者）';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r141', 'によって(?!は)|によっては', NULL, 'ref', '["人によって違う"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜によって（原因）';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r141', 'によって(?!は)|によっては', NULL, 'ref', '["人によって違う"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜によって（手段）';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r141', 'によって(?!は)|によっては', NULL, 'ref', '["人によって違う"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜によって（不同）';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r142', 'による(?!と)', NULL, 'ref', '["事故による遅れ"]', '["によると"]'
  FROM grammar WHERE learn_id = 'g:〜による';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r143', 'からこそ', NULL, 'high', '["好きだからこそ心配する"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜からこそ';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r144', 'さえ(?![ずぎ])', NULL, 'ref', '["名前さえ知らない"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜さえ';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r145', 'さえ.{0,10}[れけげせぜべめえね]ば', NULL, 'high', '["お金さえあれば何でもできる"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜さえ〜ば';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r146', 'ばかりでなく|ばかりか', NULL, 'high', '["彼は歌ばかりでなくダンスも上手だ"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ばかりでなく';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r147', 'だけでなく|だけじゃなく', NULL, 'high', '["英語だけでなく中国語も話せる"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜だけでなく';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r148', '(に加えて|にくわえて)', NULL, 'high', '["雨に加えて風も強い"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜に加えて';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r149', 'はもちろん', NULL, 'high', '["日本語はもちろん英語も話せる"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜はもちろん';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r150', 'なんて', NULL, 'ref', '["私が一位だなんて信じられない"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜なんて';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r151', 'しかな(い|く|かった|いです)', NULL, 'high', '["待つしかない"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜しかない';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r152', '(ほか|他)な(い|く|かった)|ほかありません', NULL, 'high', '["やるほかない"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ほかない';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r153', '(にすぎ|に過ぎ)(ない|ません)', NULL, 'high', '["うわさにすぎない"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜にすぎない';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r154', 'に限る', NULL, 'high', '["夏はビールに限る"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜に限る';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r155', 'に限って', NULL, 'high', '["こんな日に限って雨だ"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜に限って';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r156', 'に限らず', NULL, 'high', '["日本人に限らず誰でも参加できる"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜に限らず';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r157', 'について', NULL, 'high', '["日本の文化について勉強する"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜について';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r158', 'に(関し|関する|かんし)', NULL, 'high', '["環境に関して話す"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜に関して／〜に関する';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r159', 'に(対し|対する|たいし)', NULL, 'ref', '["お客様に対して失礼だ"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜に対して（對象）';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r159', 'に(対し|対する|たいし)', NULL, 'ref', '["お客様に対して失礼だ"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜に対して（對比）';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r160', 'にとって', NULL, 'high', '["私にとって大切だ"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜にとって';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r161', 'として(?![もは])', NULL, 'high', '["留学生として来た"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜として';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r162', 'としては', NULL, 'high', '["私としては賛成だ"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜としては';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r163', 'としても', NULL, 'high', '["たとえ失敗したとしても"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜としても';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r164', 'から(見る|みる)と', NULL, 'high', '["外から見ると小さい"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜から見ると';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r165', 'によ(ると|れば)', NULL, 'high', '["天気予報によると明日は雨だ"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜によると／〜によれば';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r166', 'ということ(だ|です)', NULL, 'ref', '["来週から寒くなるということだ"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ということだ（傳聞）';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r167', 'とのこと(だ|です)', NULL, 'high', '["遅れるとのことだ"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜とのことだ';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r168', '(と言|といわ)われて(いる|います)', NULL, 'high', '["体に良いと言われている"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜と言われている';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r169', '(という|っていう)のは', NULL, 'high', '["ゆとりというのは余裕のことだ"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜というのは';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r170', 'というより', NULL, 'high', '["暑いというより熱い"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜というより';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r171', 'といえば|と言えば', NULL, 'high', '["京都といえばお寺だ"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜といえば';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r172', '(と言|といっ)ても', NULL, 'high', '["日本語が話せるといっても少しだけだ"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜といっても';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r173', 'からといって', NULL, 'high', '["高いからといって良いとは限らない"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜からといって';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r174', 'くせに', NULL, 'high', '["知っているくせに教えない"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜くせに';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r175', '(?<![終始])わりに', NULL, 'high', '["値段のわりにおいしい"]', '["終わりにしたい","始まりに戻る"]'
  FROM grammar WHERE learn_id = 'g:〜わりに（は）';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r176', 'にしては', NULL, 'high', '["子供にしては上手だ"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜にしては';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r177', 'にもかかわらず|にも拘わらず', NULL, 'high', '["雨にもかかわらず出かけた"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜にもかかわらず';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r178', 'にしても', NULL, 'high', '["どちらにしても行く"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜にしても';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r179', '一方(で|、)', NULL, 'ref', '["給料が上がる一方で物価も上がった"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜一方（で）';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r180', '反面', NULL, 'high', '["便利な反面、危険もある"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜反面';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r181', 'に(比べ|くらべ)(て|ると|れば)', NULL, 'high', '["去年に比べて暑い"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜に比べて';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r182', '(?:て|(?<=[んぎい])で)(たまらない|たまりません)', NULL, 'high', '["眠くてたまらない"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜てたまらない';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r183', '(?:て|(?<=[んぎい])で)(しかたが|仕方が)(ない|ありません)', NULL, 'high', '["気になってしかたがない"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜てしかたがない';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r184', '(?:て|(?<=[んぎい])で)しょうがない', NULL, 'high', '["寂しくてしょうがない"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜てしょうがない';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r185', '(たら|だら|ば)いいのに', NULL, 'high', '["雨が止んだらいいのに"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜たらいいのに／〜ばいいのに';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r186', '(じゃ|では)ないか', NULL, 'ref', '["それは大変じゃないか"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜じゃないか／〜ではないか';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r187', 'のでは(ない|ありません)(だろう|でしょう)か', NULL, 'high', '["無理なのではないだろうか"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜のではないだろうか';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r188', '(おそれ|恐れ)がある', NULL, 'high', '["台風が来るおそれがある"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜おそれがある';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r189', '(とともに|と共に)', NULL, 'high', '["年をとるとともに体力が落ちる"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜とともに';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r190', 'につれ(て)?', NULL, 'high', '["時間がたつにつれて慣れた"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜につれて';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r191', '(にしたがっ|に従っ)て', NULL, 'high', '["年齢が上がるにしたがって増える"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜にしたがって';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r192', '(としたら|とすれば)', NULL, 'high', '["もし行くとしたら夏がいい"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜としたら／〜とすれば';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r193', 'をはじめ', NULL, 'high', '["東京をはじめ各地で雨が降る"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜をはじめ';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r194', 'を中心に', NULL, 'high', '["関東を中心に雪が降る"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜を中心に';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r195', 'を通(じ|し)て', NULL, 'high', '["友人を通じて知り合った"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜を通じて／〜を通して';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r196', 'を(もと|基)に', NULL, 'high', '["実話をもとにした映画"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜をもとに';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r197', 'を(こめ|込め)て', NULL, 'high', '["感謝をこめて贈る"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜をこめて';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r198', 'から.{1,12}にかけて', NULL, 'high', '["三月から五月にかけて桜が咲く"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜から〜にかけて';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r199', 'ついでに', NULL, 'high', '["買い物のついでに寄る"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ついでに';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r200', 'ように(言|いっ|いい)', NULL, 'high', '["早く来るように言った"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜ように言う';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r201', 'っぱなし', NULL, 'high', '["電気をつけっぱなしで寝た"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜っぱなし';
INSERT OR IGNORE INTO grammar_match (grammar_id, rule_key, pattern, exclude_pattern, confidence, pos_samples, neg_samples)
  SELECT id, 'r202', 'まま(?!ご)', NULL, 'ref', '["そのまま行く"]', '[]'
  FROM grammar WHERE learn_id = 'g:〜まま';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, 'すみません', '慣用語：原意是「（心裡）過意不去、無法了結」，現在用於道歉、道謝、搭話。文法上是〜ます的否定。' FROM grammar WHERE learn_id = 'g:〜ません';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, 'sumimasen', '慣用語：原意是「（心裡）過意不去、無法了結」，現在用於道歉、道謝、搭話。文法上是〜ます的否定。' FROM grammar WHERE learn_id = 'g:〜ません';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '済みません', '慣用語：原意是「（心裡）過意不去、無法了結」，現在用於道歉、道謝、搭話。文法上是〜ます的否定。' FROM grammar WHERE learn_id = 'g:〜ません';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, 'ください', '名詞後面用〜をください（請給我），動詞て形後面用〜てください（請做）。' FROM grammar WHERE learn_id = 'g:〜をください';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, 'kudasai', '名詞後面用〜をください（請給我），動詞て形後面用〜てください（請做）。' FROM grammar WHERE learn_id = 'g:〜をください';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, 'ください', '名詞後面用〜をください（請給我），動詞て形後面用〜てください（請做）。' FROM grammar WHERE learn_id = 'g:〜てください';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, 'kudasai', '名詞後面用〜をください（請給我），動詞て形後面用〜てください（請做）。' FROM grammar WHERE learn_id = 'g:〜てください';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, 'いただきます', '用餐前的慣用語，字面是「我領受了」。' FROM grammar WHERE learn_id = 'g:いただく';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, 'itadakimasu', '用餐前的慣用語，字面是「我領受了」。' FROM grammar WHERE learn_id = 'g:いただく';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, 'ちゃった', '〜てしまった的口語縮約，常帶遺憾或不小心。' FROM grammar WHERE learn_id = 'g:〜ちゃう';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, 'ちゃう', '〜てしまった的口語縮約，常帶遺憾或不小心。' FROM grammar WHERE learn_id = 'g:〜ちゃう';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, 'chatta', '〜てしまった的口語縮約，常帶遺憾或不小心。' FROM grammar WHERE learn_id = 'g:〜ちゃう';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, 'しちゃった', '〜てしまった的口語縮約，常帶遺憾或不小心。' FROM grammar WHERE learn_id = 'g:〜ちゃう';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '食べられる', '同形有「可以吃」（可能）與「被吃」（被動）兩種，看語境判斷。' FROM grammar WHERE learn_id = 'g:〜（ら）れる（可能）';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, 'たべられる', '同形有「可以吃」（可能）與「被吃」（被動）兩種，看語境判斷。' FROM grammar WHERE learn_id = 'g:〜（ら）れる（可能）';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '食べられる', '同形有「可以吃」（可能）與「被吃」（被動）兩種，看語境判斷。' FROM grammar WHERE learn_id = 'g:〜（ら）れる（被動）';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, 'たべられる', '同形有「可以吃」（可能）與「被吃」（被動）兩種，看語境判斷。' FROM grammar WHERE learn_id = 'g:〜（ら）れる（被動）';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '必須', '' FROM grammar WHERE learn_id = 'g:〜なければならない';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '一定要', '' FROM grammar WHERE learn_id = 'g:〜なければならない';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '不得不', '' FROM grammar WHERE learn_id = 'g:〜なければならない';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '得要', '' FROM grammar WHERE learn_id = 'g:〜なければならない';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '必須', '' FROM grammar WHERE learn_id = 'g:〜なくてはいけない';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '一定要', '' FROM grammar WHERE learn_id = 'g:〜なくてはいけない';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '不得不', '' FROM grammar WHERE learn_id = 'g:〜なくてはいけない';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '得要', '' FROM grammar WHERE learn_id = 'g:〜なくてはいけない';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '必須', '' FROM grammar WHERE learn_id = 'g:〜ないといけない';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '一定要', '' FROM grammar WHERE learn_id = 'g:〜ないといけない';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '不得不', '' FROM grammar WHERE learn_id = 'g:〜ないといけない';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '得要', '' FROM grammar WHERE learn_id = 'g:〜ないといけない';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '想要', '' FROM grammar WHERE learn_id = 'g:〜たい';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '想做', '' FROM grammar WHERE learn_id = 'g:〜たい';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '我想', '' FROM grammar WHERE learn_id = 'g:〜たい';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '想要', '' FROM grammar WHERE learn_id = 'g:〜がほしい';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '想做', '' FROM grammar WHERE learn_id = 'g:〜がほしい';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '我想', '' FROM grammar WHERE learn_id = 'g:〜がほしい';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '不可以', '' FROM grammar WHERE learn_id = 'g:〜てはいけない';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '禁止', '' FROM grammar WHERE learn_id = 'g:〜てはいけない';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '不能做', '' FROM grammar WHERE learn_id = 'g:〜てはいけない';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '不可以', '' FROM grammar WHERE learn_id = 'g:〜ないでください';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '禁止', '' FROM grammar WHERE learn_id = 'g:〜ないでください';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '不能做', '' FROM grammar WHERE learn_id = 'g:〜ないでください';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '可以嗎', '' FROM grammar WHERE learn_id = 'g:〜てもいい';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '可以', '' FROM grammar WHERE learn_id = 'g:〜てもいい';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '允許', '' FROM grammar WHERE learn_id = 'g:〜てもいい';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '可以嗎', '' FROM grammar WHERE learn_id = 'g:〜てもかまわない';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '可以', '' FROM grammar WHERE learn_id = 'g:〜てもかまわない';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '允許', '' FROM grammar WHERE learn_id = 'g:〜てもかまわない';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '不小心', '' FROM grammar WHERE learn_id = 'g:〜てしまう';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '做完了', '' FROM grammar WHERE learn_id = 'g:〜てしまう';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '遺憾', '' FROM grammar WHERE learn_id = 'g:〜てしまう';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '不小心', '' FROM grammar WHERE learn_id = 'g:〜ちゃう';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '做完了', '' FROM grammar WHERE learn_id = 'g:〜ちゃう';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '遺憾', '' FROM grammar WHERE learn_id = 'g:〜ちゃう';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '試試看', '' FROM grammar WHERE learn_id = 'g:〜てみる';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '試著', '' FROM grammar WHERE learn_id = 'g:〜てみる';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '之前', '' FROM grammar WHERE learn_id = 'g:〜前に';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '做…以前', '' FROM grammar WHERE learn_id = 'g:〜前に';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '之後', '' FROM grammar WHERE learn_id = 'g:〜てから';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '做完再', '' FROM grammar WHERE learn_id = 'g:〜てから';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '之後', '' FROM grammar WHERE learn_id = 'g:〜た後で';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '做完再', '' FROM grammar WHERE learn_id = 'g:〜た後で';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '一邊', '' FROM grammar WHERE learn_id = 'g:〜ながら';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '一邊做', '' FROM grammar WHERE learn_id = 'g:〜ながら';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '因為', '' FROM grammar WHERE learn_id = 'g:〜から（理由）';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '所以', '' FROM grammar WHERE learn_id = 'g:〜から（理由）';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '因為', '' FROM grammar WHERE learn_id = 'g:〜ので';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '所以', '' FROM grammar WHERE learn_id = 'g:〜ので';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '因為', '' FROM grammar WHERE learn_id = 'g:〜ため（に）（原因）';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '所以', '' FROM grammar WHERE learn_id = 'g:〜ため（に）（原因）';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '可能', '' FROM grammar WHERE learn_id = 'g:〜かもしれない';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '也許', '' FROM grammar WHERE learn_id = 'g:〜かもしれない';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '說不定', '' FROM grammar WHERE learn_id = 'g:〜かもしれない';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '可能', '' FROM grammar WHERE learn_id = 'g:〜だろう';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '也許', '' FROM grammar WHERE learn_id = 'g:〜だろう';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '說不定', '' FROM grammar WHERE learn_id = 'g:〜だろう';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '可能', '' FROM grammar WHERE learn_id = 'g:〜でしょう';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '也許', '' FROM grammar WHERE learn_id = 'g:〜でしょう';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '說不定', '' FROM grammar WHERE learn_id = 'g:〜でしょう';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '應該', '' FROM grammar WHERE learn_id = 'g:〜はずだ';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '理應', '' FROM grammar WHERE learn_id = 'g:〜はずだ';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '應該', '' FROM grammar WHERE learn_id = 'g:〜べきだ';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '理應', '' FROM grammar WHERE learn_id = 'g:〜べきだ';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '聽說', '' FROM grammar WHERE learn_id = 'g:〜そうだ（傳聞）';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '據說', '' FROM grammar WHERE learn_id = 'g:〜そうだ（傳聞）';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '傳聞', '' FROM grammar WHERE learn_id = 'g:〜そうだ（傳聞）';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '聽說', '' FROM grammar WHERE learn_id = 'g:〜ということだ（傳聞）';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '據說', '' FROM grammar WHERE learn_id = 'g:〜ということだ（傳聞）';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '傳聞', '' FROM grammar WHERE learn_id = 'g:〜ということだ（傳聞）';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '聽說', '' FROM grammar WHERE learn_id = 'g:〜らしい';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '據說', '' FROM grammar WHERE learn_id = 'g:〜らしい';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '傳聞', '' FROM grammar WHERE learn_id = 'g:〜らしい';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '如果', '' FROM grammar WHERE learn_id = 'g:〜たら';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '假如', '' FROM grammar WHERE learn_id = 'g:〜たら';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '要是', '' FROM grammar WHERE learn_id = 'g:〜たら';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '如果', '' FROM grammar WHERE learn_id = 'g:〜ば';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '假如', '' FROM grammar WHERE learn_id = 'g:〜ば';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '要是', '' FROM grammar WHERE learn_id = 'g:〜ば';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '如果', '' FROM grammar WHERE learn_id = 'g:〜なら';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '假如', '' FROM grammar WHERE learn_id = 'g:〜なら';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '要是', '' FROM grammar WHERE learn_id = 'g:〜なら';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '如果', '' FROM grammar WHERE learn_id = 'g:〜と（條件）';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '假如', '' FROM grammar WHERE learn_id = 'g:〜と（條件）';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '要是', '' FROM grammar WHERE learn_id = 'g:〜と（條件）';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '雖然', '' FROM grammar WHERE learn_id = 'g:〜けど';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '可是', '' FROM grammar WHERE learn_id = 'g:〜けど';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '但是', '' FROM grammar WHERE learn_id = 'g:〜けど';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '雖然', '' FROM grammar WHERE learn_id = 'g:〜が（逆接）';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '可是', '' FROM grammar WHERE learn_id = 'g:〜が（逆接）';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '但是', '' FROM grammar WHERE learn_id = 'g:〜が（逆接）';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '雖然', '' FROM grammar WHERE learn_id = 'g:〜のに（逆接）';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '可是', '' FROM grammar WHERE learn_id = 'g:〜のに（逆接）';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '但是', '' FROM grammar WHERE learn_id = 'g:〜のに（逆接）';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '打算', '' FROM grammar WHERE learn_id = 'g:〜つもりだ';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '預計', '' FROM grammar WHERE learn_id = 'g:〜つもりだ';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '打算', '' FROM grammar WHERE learn_id = 'g:〜予定だ';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '預計', '' FROM grammar WHERE learn_id = 'g:〜予定だ';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '打算', '' FROM grammar WHERE learn_id = 'g:〜（よ）うと思う';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '預計', '' FROM grammar WHERE learn_id = 'g:〜（よ）うと思う';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '有經驗', '' FROM grammar WHERE learn_id = 'g:〜たことがある';
INSERT OR IGNORE INTO grammar_alias (grammar_id, query, note) SELECT id, '曾經', '' FROM grammar WHERE learn_id = 'g:〜たことがある';
