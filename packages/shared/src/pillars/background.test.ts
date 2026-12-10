import { describe, expect, it } from "vitest";
import { buildBackground } from "./background";
import { BACKGROUND_MAX } from "./prompts";

describe("buildBackground", () => {
  it("背景知識を先に、本文を後に並べる", () => {
    const text = buildBackground({
      knowledge_source: "苦味が苦手な人には和菓子と一緒の飲み方を聞く",
      bill_content: { content: "抹茶は粉末の緑茶です" },
    });
    expect(text.indexOf("和菓子")).toBeLessThan(text.indexOf("粉末の緑茶"));
  });

  it("どちらもなければ空文字", () => {
    expect(buildBackground(null)).toBe("");
    expect(buildBackground({ knowledge_source: " ", bill_content: null })).toBe(
      ""
    );
  });

  it("長すぎるときは上限で切る", () => {
    const text = buildBackground({
      bill_content: { content: "あ".repeat(BACKGROUND_MAX * 2) },
    });
    expect(text.length).toBe(BACKGROUND_MAX);
  });
});
