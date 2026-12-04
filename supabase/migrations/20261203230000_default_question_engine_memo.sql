-- 質問の進め方を、すべてのインタビューで回答メモ方式にする（重複して聞かないため）
-- 柱を取り込んでいない設定は、事前に決めた質問から柱を自動で作って動く（アプリ側）
ALTER TABLE interview_configs
  ALTER COLUMN question_engine SET DEFAULT 'memo';

UPDATE interview_configs
  SET question_engine = 'memo'
  WHERE question_engine = 'classic';

COMMENT ON COLUMN interview_configs.question_engine IS 'memo=回答メモ方式（既定。柱がなければ質問から作る） / classic=従来';
