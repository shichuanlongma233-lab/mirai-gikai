import { describe, expect, it } from "vitest";
import { pillarSetFromQuestions } from "./from-questions";
import { createMemo } from "./memo";
import { wantsDeeper } from "./planner";
import { buildRecorderPrompt, buildWriterPrompt } from "./prompts";

const set = pillarSetFromQuestions([
  {
    id: "a",
    question: "抹茶を最後に飲んだのはどこですか？",
    question_order: 1,
    follow_up_guide: "そのときの味の感想と、だれと飲んだかを引き出す",
  },
]);
if (!set) throw new Error("set");
const memo = createMemo(set, new Date("2026-12-04T00:00:00Z"), 0);

function build(mode: "first" | "reason", background?: string) {
  return buildWriterPrompt({
    set: set as NonNullable<typeof set>,
    memo,
    action: { kind: "ask", pointId: "q-a", mode },
    languageName: "英語",
    material: "",
    background,
    recent: [
      { role: "assistant", content: "Where did you last drink matcha?" },
      { role: "user", content: "At a cafe near my office, as a latte." },
    ],
  });
}

describe("buildWriterPrompt", () => {
  it("深掘りでは元の質問と回答者の直前の発言を渡す", () => {
    const { prompt } = build("reason");
    expect(prompt).toContain("元の質問: 「抹茶を最後に飲んだのはどこですか？」");
    expect(prompt).toContain("回答者の直前の発言");
    expect(prompt).toContain("At a cafe near my office, as a latte.");
  });

  it("深掘りでは深掘りのしかたを全文渡す", () => {
    const { prompt } = build("reason");
    expect(prompt).toContain(
      "深掘りのしかた（管理者のメモ）: そのときの味の感想と、だれと飲んだかを引き出す"
    );
  });

  it("最初の質問では深掘り用の情報を入れない", () => {
    const { prompt } = build("first");
    expect(prompt).not.toContain("元の質問:");
    expect(prompt).not.toContain("回答者の直前の発言");
    expect(prompt).not.toContain("深掘りのしかた");
  });

  it("資料の本文と背景知識を渡す", () => {
    const { prompt } = build("first", "苦味が苦手な人には和菓子の話をする");
    expect(prompt).toContain("苦味が苦手な人には和菓子の話をする");
  });
});

describe("buildRecorderPrompt", () => {
  it("今回聞いた点は答えた後も入れ、深掘りで引き出したいことを渡す", () => {
    const asked = {
      ...memo,
      lastAction: { kind: "ask" as const, pointId: "q-a", mode: "first" as const },
      points: {
        "q-a": { ...memo.points["q-a"], status: "answered" as const, asked: 1 },
      },
    };
    const { prompt } = buildRecorderPrompt({
      set: set as NonNullable<typeof set>,
      memo: asked,
      lastQuestion: "Where?",
      userMessage: "With my sister, it was bitter",
    });
    expect(prompt).toContain("id: q-a（今回聞いた点）");
    expect(prompt).toContain("深掘りで引き出したいこと");
  });
});

describe("wantsDeeper", () => {
  const point = (set as NonNullable<typeof set>).pillars[0].points[0];
  const first = { kind: "ask" as const, pointId: "q-a", mode: "first" as const };
  const reason = { kind: "ask" as const, pointId: "q-a", mode: "reason" as const };

  it("浅い答えは深掘りする", () => {
    expect(wantsDeeper(point, { depth: "shallow", followUps: 1 }, reason)).toBe(
      true
    );
  });

  it("深掘りのしかたがあれば、十分な答えでも1回は深掘りする", () => {
    expect(wantsDeeper(point, { depth: "enough", followUps: 0 }, first)).toBe(
      true
    );
    expect(wantsDeeper(point, { depth: "enough", followUps: 1 }, reason)).toBe(
      false
    );
  });

  it("深掘りのしかたがなく十分な答えなら次へ進む", () => {
    const plain = { ...point, followUp: { max: 2 } };
    expect(wantsDeeper(plain, { depth: "enough", followUps: 0 }, first)).toBe(
      false
    );
  });
});
