import { z } from "zod";

/**
 * 資料から生成するトピック（トピック）とインタビュー設定の下書き。
 *
 * LLM の出力スキーマ兼、画面で編集する下書きの形。
 * 構造化出力は任意項目を扱いにくいため、項目はすべて必須にし、
 * 「無し」は空文字・空配列で表す。文字数の上限は LLM が守りきれず
 * パースに失敗するため、ここでは課さずに normalizeTopicDraft で切り詰める。
 */
export const topicDraftSchema = z.object({
  name: z
    .string()
    .describe("トピック名。資料の主題を一言で表す名前（40文字程度まで）"),
  title: z
    .string()
    .describe(
      "記事タイトル。一般の人が興味を持てる平易な見出し（60文字程度まで）"
    ),
  summary: z
    .string()
    .describe(
      "記事の要約。200〜300文字程度。それが何か・どう使うか・値段の目安を含める（インタビュー中のAIもこれを見る）"
    ),
  content: z
    .string()
    .describe(
      "記事本文（Markdown）。見出し（##）と箇条書きを使い、それが何か・どう使う／楽しむか・値段の目安・どこで手に入るかを、初めて知る海外の人向けに短く紹介する。800〜1,500文字程度"
    ),
  config_name: z
    .string()
    .describe(
      "インタビュー設定名。例:『〇〇についての海外の人へのインタビュー』（30文字程度まで）"
    ),
  themes: z
    .array(z.string())
    .describe(
      "回答者が感想を言う観点を短い言葉で3〜5件（例: 味、値段、使う場面）"
    ),
  questions: z
    .array(
      z.object({
        question: z.string().describe("回答者に投げかける質問文"),
        follow_up_guide: z
          .string()
          .describe(
            "答えのあとにAIがそのまま聞く深掘りの質問を1文（例:「それはどんな場面でしたか？」）。選択式で深掘りが要らなければ空文字"
          ),
        quick_replies: z
          .array(z.string())
          .describe(
            "選択式で答えやすい質問のクイックリプライ。自由回答の質問は空配列"
          ),
      })
    )
    .describe("インタビュー質問を4〜7問。大事な質問ほど前に並べる"),
});

export type TopicDraft = z.infer<typeof topicDraftSchema>;
export type TopicDraftQuestion = TopicDraft["questions"][number];

/**
 * 下書きを保存するときの入力。画面で編集した下書きを、保存先と同じ基準で検証する。
 */
export const createTopicFromDraftSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "トピック名は必須です")
    .max(200, "トピック名は200文字以内で入力してください"),
  title: z.string().max(200, "タイトルは200文字以内で入力してください"),
  summary: z.string().max(500, "要約は500文字以内で入力してください"),
  content: z.string().max(50_000, "本文は50,000文字以内で入力してください"),
  config_name: z
    .string()
    .trim()
    .min(1, "インタビュー設定名は必須です")
    .max(100, "インタビュー設定名は100文字以内で入力してください"),
  themes: z.array(z.string().trim().min(1)),
  questions: z
    .array(
      z.object({
        question: z
          .string()
          .trim()
          .min(1, "質問文は必須です")
          .max(1000, "質問文は1000文字以内で入力してください"),
        follow_up_guide: z
          .string()
          .max(2000, "フォローアップ指針は2000文字以内で入力してください"),
        quick_replies: z.array(z.string().trim().min(1)),
      })
    )
    .min(1, "質問を1問以上入れてください"),
  knowledge_source: z
    .string()
    .max(40_000, "ナレッジソースは40,000文字以内で入力してください"),
  focus_points: z
    .string()
    .max(1000, "特に聞きたいことは1000文字以内で入力してください")
    .optional(),
});

export type CreateTopicFromDraftInput = z.input<
  typeof createTopicFromDraftSchema
>;

/**
 * 資料を読んだAIが、下書きを作る前に管理者へたずねる質問（調査の方針を決めるため）。
 * 操作に慣れていない人でも答えられるよう、1問ずつ選択肢で答える。
 */
export const BRIEF_QUESTION_KINDS = [
  "goal",
  "audience",
  "focus",
  "skip",
] as const;
export type BriefQuestionKind = (typeof BRIEF_QUESTION_KINDS)[number];

export const briefQuestionsSchema = z.object({
  questions: z
    .array(
      z.object({
        kind: z
          .enum(BRIEF_QUESTION_KINDS)
          .describe(
            "goal=この調査で決めたいこと / audience=誰に聞きたいか / focus=回答者に特に聞きたいこと / skip=聞かなくていいこと"
          ),
        question: z
          .string()
          .describe("管理者への質問文。やさしい日本語で1文、40文字程度まで"),
        choices: z
          .array(z.string())
          .describe(
            "選択肢を3〜6件。資料の中身に合わせた具体的な言葉で、1件20文字程度まで"
          ),
      })
    )
    .describe("goal, audience, focus, skip の順に1問ずつ、合わせて4問"),
});
export type BriefQuestions = z.infer<typeof briefQuestionsSchema>;
export type BriefQuestion = BriefQuestions["questions"][number];
