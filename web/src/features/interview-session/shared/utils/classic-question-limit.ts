/**
 * みらい議会方式（1つのAIが質問リストを見ながら進める方式）で、
 * 回答者が選んだ質問数（3/5/10問）を守るための計算。
 *
 * 質問数はDBの別の場所に持たず、AIの発言（JSON）に入れた question_limit を読む。
 * AIの発言1つ＝質問1つ（深掘りも1問に数える）。
 * 「もう少し答えるか」を聞いた発言には more_offer: true を付け、質問には数えない。
 */

/** 「もう少し答える」を選んだときに足す質問数（回答メモ方式と同じ） */
export const CLASSIC_EXTRA_QUESTIONS = 3;

export interface StoredMessage {
  role: string;
  content: string;
}

export interface QuestionLimitState {
  /** 回答者が選んだ質問数（続けた場合は増えた後）。選んでいなければ null */
  limit: number | null;
  /** これまでにAIが聞いた質問の数 */
  asked: number;
  /** 直前のAIの発言が「もう少し答えるか」だった */
  awaitingMore: boolean;
  /** すでに一度「もう少し答えるか」を聞いた */
  offered: boolean;
}

function parseJson(content: string): Record<string, unknown> | null {
  try {
    const v = JSON.parse(content);
    return typeof v === "object" && v !== null ? v : null;
  } catch {
    return null;
  }
}

/** DBのメッセージから、質問数の状態を読む */
export function readQuestionLimitState(
  messages: StoredMessage[]
): QuestionLimitState {
  let limit: number | null = null;
  let asked = 0;
  let offered = false;
  let lastWasOffer = false;
  for (const m of messages) {
    if (m.role !== "assistant") continue;
    const parsed = parseJson(m.content);
    const l = parsed?.question_limit;
    if (typeof l === "number" && Number.isFinite(l) && l > 0) limit = l;
    lastWasOffer = parsed?.more_offer === true;
    if (lastWasOffer) offered = true;
    else asked++;
  }
  return { limit, asked, awaitingMore: lastWasOffer, offered };
}

export type ClassicLimitDecision =
  /** AIに次の質問を作らせる。limit が null なら質問数の決まりなし */
  | { kind: "ask"; limit: number | null; remaining: number | null }
  /** 決まった文で「もう少し答えるか」を聞く（AIは使わない） */
  | { kind: "offer"; limit: number }
  /** まとめに進む（AIは使わない） */
  | { kind: "close" };

/**
 * 次の一手を決める。
 * - 「もう少し答えるか」への返事が「終わる」→ まとめ、「答える」→ 3問足して続ける
 * - 選んだ質問数に達した → 1回目は「もう少し答えるか」を聞き、2回目はまとめ
 * - それ以外 → AIに聞かせる（残りの数を伝える）
 */
export function decideClassicLimit(
  state: QuestionLimitState,
  reply: "more" | "end" | null
): ClassicLimitDecision {
  let limit = state.limit;
  if (state.awaitingMore) {
    if (reply === "end") return { kind: "close" };
    limit = state.asked + CLASSIC_EXTRA_QUESTIONS;
  } else if (limit != null && state.asked >= limit) {
    return state.offered ? { kind: "close" } : { kind: "offer", limit };
  }
  if (limit == null) return { kind: "ask", limit: null, remaining: null };
  return { kind: "ask", limit, remaining: Math.max(1, limit - state.asked) };
}

/** AIへの指示に足す「質問数」の節 */
export function buildQuestionLimitGuidance(
  limit: number,
  remaining: number
): string {
  const last =
    remaining <= 1
      ? "\n- これが最後の質問です。まだ聞いていない事前定義質問のうち、調査の目的にいちばん大事なものを1つだけ聞いてください。next_stage は chat のままにしてください。"
      : "";
  return `

## 質問数（回答者が選んだ数）
- 回答者が選んだ質問数は ${limit} 問です（深掘りの質問も1問に数えます）。
- この発言を含めて、残り ${remaining} 問です。
- 残りの数に合わせて、深掘りと次の事前定義質問の配分を決めてください。すべての事前定義質問を聞けなくてもかまいません。すでに答えが出ている質問は飛ばし、調査の目的に大事な質問と、回答者の具体的な話を引き出す深掘りを優先してください。${last}`;
}
