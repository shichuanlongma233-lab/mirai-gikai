import { describe, expect, it } from "vitest";
import { buildLoopModeSystemPrompt } from "./loop-mode";

const base = {
  bill: { name: "抹茶", knowledge_source: "苦味が苦手なら和菓子の話を聞く" },
  questions: [{ id: "q1", question: "抹茶を飲んだことはありますか？" }],
  currentStage: "chat" as const,
  askedQuestionIds: new Set<string>(),
};

describe("buildLoopModeSystemPrompt", () => {
  it("管理者が特に聞きたいことを入れる", () => {
    const prompt = buildLoopModeSystemPrompt({
      ...base,
      interviewConfig: { themes: [], focus_points: "値段の感じ方" },
    });
    expect(prompt).toContain("## 管理者が特に聞きたいこと\n値段の感じ方");
  });

  it("特に聞きたいことがなければ節を入れない", () => {
    const prompt = buildLoopModeSystemPrompt({
      ...base,
      interviewConfig: { themes: [], focus_points: "  " },
    });
    expect(prompt).not.toContain("管理者が特に聞きたいこと");
  });

  it("背景知識（管理者の追加指示）を入れる", () => {
    const prompt = buildLoopModeSystemPrompt({
      ...base,
      interviewConfig: { themes: [] },
    });
    expect(prompt).toContain("苦味が苦手なら和菓子の話を聞く");
  });
});
