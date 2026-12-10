-- 質問の進め方を、みらい議会と同じ「1つのAIが質問リストを見ながら深掘りする」方式（classic・都度深掘り）に戻す。
-- 2026-12-10 の比較（同じ資料・AI回答者3人）で、回答メモ方式より深掘りと管理者の指示の反映が良かったため。
-- 回答メモ方式に戻したい調査は、管理画面の「聞きたいことリスト」から設定ごとに切り替えられる。
ALTER TABLE interview_configs
  ALTER COLUMN question_engine SET DEFAULT 'classic';

UPDATE interview_configs
  SET question_engine = 'classic'
  WHERE question_engine = 'memo';

UPDATE interview_configs
  SET mode = 'loop'
  WHERE mode <> 'loop';

COMMENT ON COLUMN interview_configs.question_engine IS 'classic=みらい議会方式（既定。1つのAIが質問リストを見て深掘りする） / memo=回答メモ方式';
