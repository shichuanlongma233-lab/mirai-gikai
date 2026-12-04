-- 管理者が「特に聞きたいこと」を書いておく欄。
-- AIが質問を考えるときと、インタビュー中の「聞きたいことリスト（柱）」の目的に使う。回答者には見せない。
ALTER TABLE interview_configs
  ADD COLUMN focus_points text;

COMMENT ON COLUMN interview_configs.focus_points IS '特に聞きたいこと（管理者向けメモ。AIの質問づくりと回答メモ方式の調査目的に使う。回答者には見せない）';
