import { describe, expect, it } from "vitest";
import {
  buildQuestionLimitGuidance,
  CLASSIC_EXTRA_QUESTIONS,
  decideClassicLimit,
  readQuestionLimitState,
} from "./classic-question-limit";

const ai = (fields: Record<string, unknown> = {}) => ({
  role: "assistant",
  content: JSON.stringify({ text: "Q", ...fields }),
});
const user = (content = "A") => ({ role: "user", content });

describe("readQuestionLimitState", () => {
  it("最初の発言の question_limit と、聞いた質問の数を読む", () => {
    const state = readQuestionLimitState([
      ai({ question_limit: 5, remaining_questions: 5 }),
      user(),
      ai({ question_limit: 5, remaining_questions: 4 }),
      user(),
    ]);
    expect(state).toEqual({
      limit: 5,
      asked: 2,
      awaitingMore: false,
      offered: false,
    });
  });

  it("「もう少し答えるか」は質問に数えず、返事待ちにする", () => {
    const state = readQuestionLimitState([
      ai({ question_limit: 1 }),
      user(),
      ai({ question_limit: 1, more_offer: true }),
      user("もう少し答える"),
    ]);
    expect(state).toEqual({
      limit: 1,
      asked: 1,
      awaitingMore: true,
      offered: true,
    });
  });

  it("JSONでない発言や質問数がない発言でも数える", () => {
    const state = readQuestionLimitState([
      { role: "assistant", content: "plain text" },
      user(),
    ]);
    expect(state).toEqual({
      limit: null,
      asked: 1,
      awaitingMore: false,
      offered: false,
    });
  });
});

describe("decideClassicLimit", () => {
  const base = { limit: 3, asked: 1, awaitingMore: false, offered: false };

  it("質問数の途中なら、残りの数を付けてAIに聞かせる", () => {
    expect(decideClassicLimit(base, null)).toEqual({
      kind: "ask",
      limit: 3,
      remaining: 2,
    });
  });

  it("質問数を選んでいなければ決まりなしで聞く", () => {
    expect(decideClassicLimit({ ...base, limit: null }, null)).toEqual({
      kind: "ask",
      limit: null,
      remaining: null,
    });
  });

  it("選んだ数に達したら、1回目は「もう少し答えるか」を聞き、2回目はまとめる", () => {
    expect(decideClassicLimit({ ...base, asked: 3 }, null)).toEqual({
      kind: "offer",
      limit: 3,
    });
    expect(
      decideClassicLimit({ ...base, asked: 6, limit: 6, offered: true }, null)
    ).toEqual({ kind: "close" });
  });

  it("「終わる」ならまとめ、「答える」なら質問を足して続ける", () => {
    const waiting = { ...base, asked: 3, awaitingMore: true, offered: true };
    expect(decideClassicLimit(waiting, "end")).toEqual({ kind: "close" });
    expect(decideClassicLimit(waiting, "more")).toEqual({
      kind: "ask",
      limit: 3 + CLASSIC_EXTRA_QUESTIONS,
      remaining: CLASSIC_EXTRA_QUESTIONS,
    });
    // ボタン以外の文字で答えたら続ける
    expect(decideClassicLimit(waiting, null).kind).toBe("ask");
  });
});

describe("buildQuestionLimitGuidance", () => {
  it("選んだ数と残りの数を伝える", () => {
    const text = buildQuestionLimitGuidance(10, 4);
    expect(text).toContain("10 問");
    expect(text).toContain("残り 4 問");
    expect(text).not.toContain("最後の質問");
  });

  it("残り1問なら最後の質問だと伝える", () => {
    expect(buildQuestionLimitGuidance(5, 1)).toContain("これが最後の質問");
  });
});
