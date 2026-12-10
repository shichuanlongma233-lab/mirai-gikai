import { describe, expect, it } from "vitest";
import { calcCoffeeFillPercent, calcQuestionStep } from "./calc-question-step";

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

describe("calcCoffeeFillPercent", () => {
  it("最初の質問では少しだけ入っている", () => {
    expect(calcCoffeeFillPercent({ current: 1, total: 5 })).toBe(6);
  });

  it("答え終わった問題の割合でたまる", () => {
    expect(calcCoffeeFillPercent({ current: 3, total: 5 })).toBe(40);
    expect(calcCoffeeFillPercent({ current: 5, total: 5 })).toBe(80);
  });

  it("全部で0問のときは0", () => {
    expect(calcCoffeeFillPercent({ current: 1, total: 0 })).toBe(0);
  });
});
