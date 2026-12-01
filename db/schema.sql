-- 日語冒險・內容資料庫 schema（SQLite，node:sqlite）
-- 定位：編輯端唯一來源；前端不載入本檔，改由 tools/db-export.mjs 匯出相容的 data/*.js（第 2 階段）。
-- 建庫與匯入：node tools/db-import.mjs（會刪掉並重建 db/japanese.sqlite）
-- 與 docs/盤點報告-資料庫遷移.md §8.2 草案的差異（第 1 階段實作時調整，見各表註解）：
--   1. vocabulary.learn_id、sentences.learn_id 改成「非唯一索引」：前端 Learn ID 本來就允許同形同讀不同詞性共用、同句不同中文共用。
--   2. vocabulary_senses 加 sense_set（site 本站釋義／news、fill、big 各補充字典／jmdict 多義），唯一鍵改成 (vocabulary_id, sense_set, ord)。
--   3. content_items 改用自己的 id 當主鍵，唯一鍵 (content_id, role, sort)：同一份清單可以出現同一筆兩次（lex 各級重複列）。
--   4. learning_contents.kind 增加 word_list、dict_list、card_deck、mind_script、kana_table、world_meta、gram_list；content_items.item_type 增加 loanword。
--   5. questions 加 ref（原資料指向的 Learn ID）；categories.scheme 增加 travel_scene、sign_cat。
--   7. editorial_reviews 加 entity_key、review_key（穩定鍵）、note；issue 增加 格式、例句不足；entity_type 增加 loanwords。
--      審核決定存在 db/reviews.csv（文字檔，可進 git），tools/db-check.mjs 每次執行時套回。
--   6. raw_records 的 locator 一律是 JSON 路徑陣列（例 ["MIND","lex","N5",12]），{"l":n} 代表長字串的第 n 行；
--      version 欄記錄「同一路徑被後面的檔案改寫」（例 travel-ext 補題到 TravelData.stops[i]）。
PRAGMA foreign_keys = ON;

-- ───── 來源・授權 ─────
CREATE TABLE licenses (
  id          INTEGER PRIMARY KEY,
  code        TEXT NOT NULL UNIQUE,          -- 'CC-BY-SA-4.0','MIT','CC-BY','PD','EDRDG','Apache-2.0','EXCEPTION'
  name        TEXT NOT NULL,
  url         TEXT,
  is_open     INTEGER NOT NULL CHECK (is_open IN (0,1)),
  share_alike INTEGER NOT NULL DEFAULT 0,
  attribution_required INTEGER NOT NULL DEFAULT 1,
  note        TEXT
);
CREATE TABLE sources (
  id          INTEGER PRIMARY KEY,
  code        TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  url         TEXT,
  version     TEXT,
  license_id  INTEGER NOT NULL REFERENCES licenses(id),
  attribution TEXT,
  retrieved_at TEXT,
  status      TEXT NOT NULL DEFAULT '待審核' CHECK (status IN ('已確認','待審核','禁用')),
  note        TEXT
);
CREATE TABLE import_batches (
  id INTEGER PRIMARY KEY, source_id INTEGER NOT NULL REFERENCES sources(id),
  file TEXT NOT NULL, sha256 TEXT NOT NULL, imported_at TEXT NOT NULL, tool TEXT, note TEXT,
  UNIQUE (file)
);
CREATE TABLE raw_records (
  id INTEGER PRIMARY KEY, batch_id INTEGER NOT NULL REFERENCES import_batches(id),
  locator TEXT NOT NULL,                     -- JSON 路徑陣列，或文字檔 'n5.csv:13'
  version INTEGER NOT NULL DEFAULT 1,
  raw TEXT NOT NULL,                         -- 原始內容（JSON；函式存成 {"$fn": 原始碼}；文字檔存原行）
  UNIQUE (batch_id, locator)
);
CREATE INDEX ix_raw_locator ON raw_records(locator);

-- ───── 分類・標籤 ─────
CREATE TABLE categories (
  id INTEGER PRIMARY KEY,
  scheme TEXT NOT NULL CHECK (scheme IN ('wh','scene','pos','grammar_cat','conj_kind','travel_scene','biz_unit','region','loan_lang','sign_cat')),
  code TEXT NOT NULL, name TEXT NOT NULL, parent_id INTEGER REFERENCES categories(id),
  sort INTEGER DEFAULT 0, color TEXT, description TEXT,
  UNIQUE (scheme, code)
);
CREATE TABLE tags (id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL, note TEXT);

-- ───── 詞彙 ─────
CREATE TABLE vocabulary (
  id INTEGER PRIMARY KEY,
  headword    TEXT NOT NULL,
  reading     TEXT NOT NULL,
  romaji      TEXT,
  pos_id      INTEGER REFERENCES categories(id),
  verb_group  TEXT CHECK (verb_group IN ('1','2','3','s') OR verb_group IS NULL),
  jlpt        TEXT CHECK (jlpt IN ('N5','N4','N3','N2','N1') OR jlpt IS NULL),
  jlpt_basis  TEXT,
  is_core     INTEGER NOT NULL DEFAULT 0,
  hint        TEXT,
  emoji       TEXT,
  usage_note  TEXT,
  learn_id    TEXT NOT NULL,                 -- 前端 Learn ID（v:字面 或 v:字面|讀音），凍結不跟著字面改
  source_id   INTEGER NOT NULL REFERENCES sources(id),
  raw_id      INTEGER REFERENCES raw_records(id),
  review_status TEXT NOT NULL DEFAULT '待審核' CHECK (review_status IN ('已審','待審核','需修正','停用')),
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  UNIQUE (headword, reading, pos_id)
);
CREATE INDEX ix_vocab_reading ON vocabulary(reading);
CREATE INDEX ix_vocab_jlpt ON vocabulary(jlpt, is_core);
CREATE INDEX ix_vocab_learn ON vocabulary(learn_id);
CREATE TABLE vocabulary_forms (
  id INTEGER PRIMARY KEY, vocabulary_id INTEGER NOT NULL REFERENCES vocabulary(id) ON DELETE CASCADE,
  form TEXT NOT NULL, reading TEXT, kind TEXT CHECK (kind IN ('kanji','kana','variant','abbr')),
  UNIQUE (vocabulary_id, form, reading)
);
CREATE INDEX ix_vforms_form ON vocabulary_forms(form);
CREATE TABLE vocabulary_senses (
  id INTEGER PRIMARY KEY, vocabulary_id INTEGER NOT NULL REFERENCES vocabulary(id) ON DELETE CASCADE,
  sense_set TEXT NOT NULL DEFAULT 'site' CHECK (sense_set IN ('site','news','fill','big','jmdict')),
  ord INTEGER NOT NULL, zh TEXT NOT NULL, domain TEXT, note TEXT,
  source_id INTEGER NOT NULL REFERENCES sources(id),
  UNIQUE (vocabulary_id, sense_set, ord)
);
CREATE TABLE vocabulary_level_refs (
  vocabulary_id INTEGER NOT NULL REFERENCES vocabulary(id) ON DELETE CASCADE,
  source_id INTEGER NOT NULL REFERENCES sources(id), jlpt TEXT NOT NULL,
  PRIMARY KEY (vocabulary_id, source_id)
);
CREATE TABLE vocabulary_categories (
  vocabulary_id INTEGER NOT NULL REFERENCES vocabulary(id) ON DELETE CASCADE,
  category_id INTEGER NOT NULL REFERENCES categories(id),
  is_primary INTEGER NOT NULL DEFAULT 0, sort INTEGER DEFAULT 0,
  PRIMARY KEY (vocabulary_id, category_id)
);
CREATE INDEX ix_vc_cat ON vocabulary_categories(category_id);
CREATE TABLE vocabulary_tags (
  vocabulary_id INTEGER NOT NULL REFERENCES vocabulary(id) ON DELETE CASCADE,
  tag_id INTEGER NOT NULL REFERENCES tags(id), PRIMARY KEY (vocabulary_id, tag_id)
);
CREATE TABLE loanwords (
  id INTEGER PRIMARY KEY, vocabulary_id INTEGER REFERENCES vocabulary(id),
  katakana TEXT NOT NULL UNIQUE, lang_id INTEGER REFERENCES categories(id), origin TEXT, note TEXT,
  source_id INTEGER NOT NULL REFERENCES sources(id), raw_id INTEGER REFERENCES raw_records(id)
);

-- ───── 漢字 ─────
CREATE TABLE kanji (
  id INTEGER PRIMARY KEY, character TEXT NOT NULL UNIQUE,
  onyomi TEXT, kunyomi TEXT, zh TEXT, grade INTEGER, jlpt TEXT, strokes INTEGER,
  is_joyo INTEGER, source_id INTEGER NOT NULL REFERENCES sources(id), raw_id INTEGER REFERENCES raw_records(id),
  review_status TEXT NOT NULL DEFAULT '待審核'
);
CREATE TABLE vocabulary_kanji (
  vocabulary_id INTEGER NOT NULL REFERENCES vocabulary(id) ON DELETE CASCADE,
  kanji_id INTEGER NOT NULL REFERENCES kanji(id), position INTEGER NOT NULL,
  PRIMARY KEY (vocabulary_id, position)
);
CREATE INDEX ix_vk_kanji ON vocabulary_kanji(kanji_id);

-- ───── 活用 ─────
CREATE TABLE conjugations (
  id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL, kind_id INTEGER REFERENCES categories(id),
  from_id INTEGER REFERENCES conjugations(id), example TEXT, rule TEXT,
  source_id INTEGER NOT NULL REFERENCES sources(id), raw_id INTEGER REFERENCES raw_records(id)
);

-- ───── 文法 ─────
CREATE TABLE grammar (
  id INTEGER PRIMARY KEY,
  pattern TEXT NOT NULL,
  disambig TEXT,
  jlpt TEXT NOT NULL CHECK (jlpt IN ('N5','N4','N3','N2','N1')),
  ord INTEGER NOT NULL,
  zh TEXT NOT NULL, connection TEXT NOT NULL, note TEXT,
  register TEXT CHECK (register IN ('普通','丁寧','尊敬','謙讓','書面','口語') OR register IS NULL),
  category_id INTEGER REFERENCES categories(id),
  wh_id INTEGER REFERENCES categories(id),
  learn_id TEXT NOT NULL UNIQUE,             -- 'g:〜ために（目的）'
  source_id INTEGER NOT NULL REFERENCES sources(id), raw_id INTEGER REFERENCES raw_records(id),
  review_status TEXT NOT NULL DEFAULT '待審核',
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  UNIQUE (pattern, disambig)
);
CREATE INDEX ix_grammar_lv ON grammar(jlpt, ord);
CREATE TABLE grammar_relations (
  from_id INTEGER NOT NULL REFERENCES grammar(id) ON DELETE CASCADE,
  to_id   INTEGER NOT NULL REFERENCES grammar(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('pre','rel','confusable','contrast')),
  auto INTEGER NOT NULL DEFAULT 0, sort INTEGER DEFAULT 0, note TEXT,
  PRIMARY KEY (from_id, to_id, kind), CHECK (from_id <> to_id)
);
CREATE TABLE grammar_categories (grammar_id INTEGER NOT NULL REFERENCES grammar(id) ON DELETE CASCADE,
  category_id INTEGER NOT NULL REFERENCES categories(id), sort INTEGER DEFAULT 0, PRIMARY KEY (grammar_id, category_id));
CREATE TABLE grammar_conjugations (grammar_id INTEGER NOT NULL REFERENCES grammar(id) ON DELETE CASCADE,
  conjugation_id INTEGER NOT NULL REFERENCES conjugations(id), sort INTEGER DEFAULT 0, PRIMARY KEY (grammar_id, conjugation_id));
CREATE TABLE grammar_tags (grammar_id INTEGER NOT NULL REFERENCES grammar(id) ON DELETE CASCADE,
  tag_id INTEGER NOT NULL REFERENCES tags(id), PRIMARY KEY (grammar_id, tag_id));

-- ───── 慣用語・諺語 ─────
CREATE TABLE idioms (
  id INTEGER PRIMARY KEY, kind TEXT NOT NULL CHECK (kind IN ('idiom','proverb','set_phrase','onomatopoeia')),
  jp TEXT NOT NULL, reading TEXT, romaji TEXT, zh TEXT NOT NULL, literal TEXT, hint TEXT, jlpt TEXT,
  learn_id TEXT NOT NULL UNIQUE, source_id INTEGER NOT NULL REFERENCES sources(id), raw_id INTEGER REFERENCES raw_records(id),
  review_status TEXT NOT NULL DEFAULT '待審核', UNIQUE (kind, jp)
);

-- ───── 例句 ─────
CREATE TABLE sentences (
  id INTEGER PRIMARY KEY,
  jp TEXT NOT NULL, reading TEXT, romaji TEXT, zh TEXT,
  norm TEXT NOT NULL,                        -- 去空白與句尾標點（同 Learn normP）
  register TEXT, jlpt TEXT, use_note TEXT, hint TEXT,
  learn_id TEXT,                             -- 'p:<norm>'
  source_id INTEGER NOT NULL REFERENCES sources(id), raw_id INTEGER REFERENCES raw_records(id),
  review_status TEXT NOT NULL DEFAULT '待審核',
  UNIQUE (norm, zh)
);
CREATE INDEX ix_sent_norm ON sentences(norm);
CREATE INDEX ix_sent_learn ON sentences(learn_id);
CREATE TABLE sentence_vocabulary (sentence_id INTEGER NOT NULL REFERENCES sentences(id) ON DELETE CASCADE,
  vocabulary_id INTEGER NOT NULL REFERENCES vocabulary(id), position INTEGER, surface TEXT,
  PRIMARY KEY (sentence_id, vocabulary_id, position));
CREATE TABLE sentence_grammar (sentence_id INTEGER NOT NULL REFERENCES sentences(id) ON DELETE CASCADE,
  grammar_id INTEGER NOT NULL REFERENCES grammar(id), role TEXT CHECK (role IN ('example','uses')),
  sort INTEGER DEFAULT 0, PRIMARY KEY (sentence_id, grammar_id));
CREATE INDEX ix_sg_grammar ON sentence_grammar(grammar_id);
CREATE TABLE idiom_sentences (idiom_id INTEGER NOT NULL REFERENCES idioms(id) ON DELETE CASCADE,
  sentence_id INTEGER NOT NULL REFERENCES sentences(id), PRIMARY KEY (idiom_id, sentence_id));

-- ───── 會話 ─────
CREATE TABLE conversations (
  id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK (kind IN ('dialogue','clerk_ask','situation','email','biz_dialogue')),
  title TEXT, context_zh TEXT, jlpt TEXT, scene_id INTEGER REFERENCES categories(id),
  source_id INTEGER NOT NULL REFERENCES sources(id), review_status TEXT NOT NULL DEFAULT '待審核'
);
CREATE TABLE conversation_lines (
  id INTEGER PRIMARY KEY, conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  ord INTEGER NOT NULL, speaker TEXT, emoji TEXT, sentence_id INTEGER NOT NULL REFERENCES sentences(id),
  variant_of INTEGER REFERENCES conversation_lines(id),
  register TEXT, UNIQUE (conversation_id, ord, sentence_id)
);
CREATE TABLE conversation_choices (
  id INTEGER PRIMARY KEY, line_id INTEGER NOT NULL REFERENCES conversation_lines(id) ON DELETE CASCADE,
  ord INTEGER NOT NULL, sentence_id INTEGER NOT NULL REFERENCES sentences(id),
  is_correct INTEGER NOT NULL, feedback TEXT, UNIQUE (line_id, ord)
);

-- ───── 學習內容 ─────
CREATE TABLE learning_contents (
  id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK (kind IN ('scene','shop','district','region','travel_stop','reading','biz_unit','kana_unit','path_unit','menu','drill_set','song_meta','word_list','dict_list','card_deck','mind_script','kana_table','world_meta','gram_list')),
  parent_id INTEGER REFERENCES learning_contents(id),
  title TEXT NOT NULL, title_jp TEXT, reading TEXT, icon TEXT, description TEXT,
  jlpt TEXT, level_code TEXT,
  goal TEXT CHECK (goal IN ('travel','exam','work','fun','kana','study') OR goal IS NULL),
  payload TEXT,                              -- JSON：引擎專用欄位原樣保存
  sort INTEGER DEFAULT 0, source_id INTEGER NOT NULL REFERENCES sources(id), raw_id INTEGER REFERENCES raw_records(id),
  review_status TEXT NOT NULL DEFAULT '待審核'
);
CREATE INDEX ix_lc_kind ON learning_contents(kind, parent_id);

-- ───── 題目 ─────
CREATE TABLE questions (
  id INTEGER PRIMARY KEY, code TEXT UNIQUE,
  type TEXT NOT NULL CHECK (type IN ('choice','order','fill','listen','reading','situation','keigo','kana')),
  jlpt TEXT, prompt TEXT, stem TEXT NOT NULL, stem_zh TEXT, explanation TEXT, ref TEXT,   -- prompt：題目指示（例：意思是哪一個？）
  sentence_id INTEGER REFERENCES sentences(id), grammar_id INTEGER REFERENCES grammar(id),
  vocabulary_id INTEGER REFERENCES vocabulary(id), content_id INTEGER REFERENCES learning_contents(id),
  is_generated INTEGER NOT NULL DEFAULT 0,
  source_id INTEGER NOT NULL REFERENCES sources(id), review_status TEXT NOT NULL DEFAULT '待審核'
);
CREATE TABLE question_options (
  id INTEGER PRIMARY KEY, question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  ord INTEGER NOT NULL, text TEXT NOT NULL, is_correct INTEGER NOT NULL, feedback TEXT,
  UNIQUE (question_id, ord)
);
CREATE INDEX ix_q_type ON questions(type, jlpt);
CREATE INDEX ix_q_content ON questions(content_id);

CREATE TABLE content_items (
  id INTEGER PRIMARY KEY,
  content_id INTEGER NOT NULL REFERENCES learning_contents(id) ON DELETE CASCADE,
  item_type TEXT NOT NULL CHECK (item_type IN ('vocabulary','sentence','grammar','idiom','question','conversation','kanji','loanword')),
  item_id INTEGER NOT NULL, role TEXT NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0, extra TEXT,
  UNIQUE (content_id, role, sort)
);
CREATE INDEX ix_ci_item ON content_items(item_type, item_id);
CREATE TABLE content_tags (content_id INTEGER NOT NULL REFERENCES learning_contents(id) ON DELETE CASCADE,
  tag_id INTEGER NOT NULL REFERENCES tags(id), PRIMARY KEY (content_id, tag_id));

-- ───── 審核 ─────
CREATE TABLE editorial_reviews (
  id INTEGER PRIMARY KEY,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('vocabulary','vocabulary_senses','kanji','grammar','sentences','idioms','conversations','questions','learning_contents','sources','loanwords')),
  entity_key TEXT NOT NULL,                  -- 穩定鍵（重建資料庫後 id 會變，靠這個對回人工決定）
  entity_id INTEGER NOT NULL,
  field TEXT,
  issue TEXT NOT NULL CHECK (issue IN ('重複','假名','詞性','中文釋義','JLPT分級','接續','例句翻譯','相似文法','來源缺漏','授權不明','格式','例句不足','其他')),
  detail TEXT, suggested TEXT,
  status TEXT NOT NULL DEFAULT '待審核' CHECK (status IN ('待審核','已修正','維持原樣','不處理')),
  detected_by TEXT,
  reviewer TEXT, note TEXT, created_at TEXT NOT NULL, resolved_at TEXT,
  review_key TEXT NOT NULL UNIQUE           -- 規則＋對象穩定鍵＋欄位；db/reviews.csv 用它對回人工決定
);
CREATE INDEX ix_rev_entity ON editorial_reviews(entity_type, entity_id);
CREATE INDEX ix_rev_status ON editorial_reviews(status, issue);
CREATE TABLE change_log (
  id INTEGER PRIMARY KEY, entity_type TEXT NOT NULL, entity_id INTEGER NOT NULL,
  entity_key TEXT,                           -- 重建資料庫後用來重新對上 entity_id（詞彙 字面|讀音、文法 learn_id…）
  op TEXT NOT NULL CHECK (op IN ('insert','update','delete')), before TEXT, after TEXT,
  actor TEXT, at TEXT NOT NULL
);
CREATE TABLE learn_id_aliases (old_id TEXT PRIMARY KEY, new_id TEXT NOT NULL, at TEXT NOT NULL);
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
