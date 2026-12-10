interface StepMessage {
  role: "assistant" | "user";
  remainingQuestions?: number | null;
  questionLimit?: number | null;
}

export interface QuestionStep {
  /** 今の質問が何問目か（1から） */
  current: number;
  /** 全部で何問か（回答者が選んだ数。続けた場合は増えた後の数） */
  total: number;
}

/**
 * 1画面1問の表示で使う「4 / 5」のような位置を、最後のAIの発言にある
 * 残りの質問数と選んだ質問数から求める。質問数を選んでいないときは null。
 */
export function calcQuestionStep(messages: StepMessage[]): QuestionStep | null {
  const last = [...messages]
    .reverse()
    .find(
      (m) =>
        m.role === "assistant" &&
        m.remainingQuestions != null &&
        m.questionLimit != null &&
        m.questionLimit > 0
    );
  if (!last) return null;
  const total = last.questionLimit as number;
  const remaining = Math.max(0, last.remainingQuestions as number);
  const current = Math.min(total, Math.max(1, total - remaining + 1));
  return { current, total };
}

/**
 * コーヒーカップにたまる量（0〜100%）。答え終わった問題の割合で、
 * 最初の質問でも少しだけ入っているように見せる
 */
export function calcCoffeeFillPercent(step: QuestionStep): number {
  if (step.total <= 0) return 0;
  const answered = Math.min(step.total, Math.max(0, step.current - 1));
  return Math.max(6, Math.round((answered / step.total) * 100));
}
