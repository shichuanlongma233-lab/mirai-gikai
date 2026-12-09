import { describe, expect, it } from "vitest";
import { calcQuestionStep } from "./calc-question-step";

describe("calcQuestionStep", () => {
  it("最後のAIの発言の残り数から、今が何問目かを返す", () => {
    expect(
      calcQuestionStep([
        { role: "assistant", remainingQuestions: 5, questionLimit: 5 },
        { role: "user" },
        { role: "assistant", remainingQuestions: 2, questionLimit: 5 },
      ])
    ).toEqual({ current: 4, total: 5 });
  });

  it("質問数を選んでいないときは null", () => {
    expect(
      calcQuestionStep([{ role: "assistant" }, { role: "user" }])
    ).toBeNull();
  });

  it("残りが0でも最後の問を超えない", () => {
    expect(
      calcQuestionStep([
        { role: "assistant", remainingQuestions: 0, questionLimit: 3 },
      ])
    ).toEqual({ current: 3, total: 3 });
  });

  it("続けて質問数が増えたら、増えた後の数を使う", () => {
    expect(
      calcQuestionStep([
        { role: "assistant", remainingQuestions: 0, questionLimit: 5 },
        { role: "user" },
        { role: "assistant", remainingQuestions: 3, questionLimit: 8 },
      ])
    ).toEqual({ current: 6, total: 8 });
  });
});
