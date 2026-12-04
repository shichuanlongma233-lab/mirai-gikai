import { describe, expect, it } from "vitest";
import { pillarSetFromQuestions } from "./from-questions";
import { createMemo } from "./memo";
import { buildWriterPrompt } from "./prompts";

const set = pillarSetFromQuestions([
  { id: "a", question: "抹茶を最後に飲んだのはどこですか？", question_order: 1 },
]);
if (!set) throw new Error("set");
const memo = createMemo(set, new Date("2026-12-04T00:00:00Z"), 0);

function build(mode: "first" | "reason") {
  return buildWriterPrompt({
    set: set as NonNullable<typeof set>,
    memo,
    action: { kind: "ask", pointId: "q-a", mode },
    languageName: "英語",
    material: "",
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

  it("最初の質問では深掘り用の情報を入れない", () => {
    const { prompt } = build("first");
    expect(prompt).not.toContain("元の質問:");
    expect(prompt).not.toContain("回答者の直前の発言");
  });
});
