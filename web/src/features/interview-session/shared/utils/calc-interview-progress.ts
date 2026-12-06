import type { InterviewStage } from "../schemas";

export interface InterviewProgress {
  percentage: number;
  currentTopic: string | null;
  showSkip: boolean;
  /**
   * 回答者が質問数を選んだとき、今の質問を含めた残りの質問数（chat 中だけ）。
   * これがあるときはバーの代わりに「あと○問」を出す
   */
  remainingQuestions: number | null;
}

interface ProgressMessage {
  role: "assistant" | "user";
  questionId?: string | null;
  topicTitle?: string | null;
  remainingQuestions?: number | null;
  questionLimit?: number | null;
}

/**
 * インタビューのプログレスバー進捗を計算する純粋関数
 *
 * - summary_complete: 100%
 * - summary: 90% 固定
 * - chat: 完了質問数 / 全質問数 x 80%（残り20%はsummary+summary_complete）
 *
 * currentTopic は全ステージ共通で最後のトピック名を返す。
 *
 * 回答者が質問数を選んだインタビュー（回答メモ方式）では、最後のAIの発言にある
 * 残りの質問数から計算する（chat: 聞き終えた数 / 選んだ数 x 80%）。
 */
export function calcInterviewProgress(
  totalQuestions: number | undefined,
  stage: InterviewStage,
  messages: ProgressMessage[]
): InterviewProgress | null {
  const lastCounted = [...messages]
    .reverse()
    .find(
      (m) =>
        m.role === "assistant" &&
        m.remainingQuestions != null &&
        m.questionLimit != null &&
        m.questionLimit > 0
    );
  if (!lastCounted && (!totalQuestions || totalQuestions === 0)) return null;

  // 全ステージ共通: 最後のトピック名を取得
  const lastTopicMessage = [...messages]
    .reverse()
    .find((m) => m.role === "assistant" && m.topicTitle);
  const currentTopic = lastTopicMessage?.topicTitle ?? null;

  if (stage === "summary_complete") {
    return {
      percentage: 100,
      currentTopic,
      showSkip: false,
      remainingQuestions: null,
    };
  }

  if (stage === "summary") {
    return {
      percentage: 90,
      currentTopic,
      showSkip: false,
      remainingQuestions: null,
    };
  }

  if (lastCounted) {
    const limit = lastCounted.questionLimit as number;
    const remaining = lastCounted.remainingQuestions as number;
    const done = Math.min(limit, Math.max(0, limit - remaining));
    return {
      percentage: Math.round((done / limit) * 80),
      currentTopic,
      showSkip: true,
      remainingQuestions: remaining > 0 ? remaining : null,
    };
  }

  // chat: 質問ベースの進捗
  const askedIds = new Set(
    messages
      .filter((m) => m.role === "assistant" && m.questionId)
      .map((m) => m.questionId as string)
  );
  // 現在聞いている質問は「完了」ではないので除外
  const completedCount = Math.max(0, askedIds.size - 1);
  // chatステージでは最大80%まで
  const percentage = Math.round(
    (completedCount / (totalQuestions as number)) * 80
  );

  return { percentage, currentTopic, showSkip: true, remainingQuestions: null };
}
