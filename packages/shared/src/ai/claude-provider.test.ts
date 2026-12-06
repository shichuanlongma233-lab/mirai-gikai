import { describe, expect, it } from "vitest";
import {
  DEFAULT_CLAUDE_EFFORT,
  shouldUseClaude,
  toClaudeModelId,
  toEffort,
  withDefaultEffort,
} from "./claude-provider";

describe("toClaudeModelId", () => {
  it("素の claude- ID はそのまま使う", () => {
    expect(toClaudeModelId("claude-haiku-5-5", "fallback")).toBe(
      "claude-haiku-5-5"
    );
  });

  it("Gateway 形式や他社モデルは既定モデルにする", () => {
    expect(toClaudeModelId("anthropic/claude-haiku-4.5", "x")).toBe("x");
    expect(toClaudeModelId("openai/gpt-5.2", "x")).toBe("x");
    expect(toClaudeModelId("gemini-3.8-flash", "x")).toBe("x");
  });
});

describe("shouldUseClaude", () => {
  it("API キーがあれば Claude を使う", () => {
    expect(shouldUseClaude({ ANTHROPIC_API_KEY: "k" })).toBe(true);
  });

  it("キーが無い・空白のみ・AI_PROVIDER が gateway か gemini なら使わない", () => {
    expect(shouldUseClaude({})).toBe(false);
    expect(shouldUseClaude({ ANTHROPIC_API_KEY: "  " })).toBe(false);
    expect(
      shouldUseClaude({ ANTHROPIC_API_KEY: "k", AI_PROVIDER: "gateway" })
    ).toBe(false);
    expect(
      shouldUseClaude({ ANTHROPIC_API_KEY: "k", AI_PROVIDER: "gemini" })
    ).toBe(false);
  });
});

describe("toEffort", () => {
  it("正しい値はそのまま、それ以外は既定値", () => {
    expect(toEffort("high")).toBe("high");
    expect(toEffort(" medium ")).toBe("medium");
    expect(toEffort("bogus")).toBe(DEFAULT_CLAUDE_EFFORT);
    expect(toEffort(undefined)).toBe(DEFAULT_CLAUDE_EFFORT);
  });
});

describe("withDefaultEffort", () => {
  it("effort が無ければ既定値を足す", () => {
    const result = withDefaultEffort(
      { prompt: "x", providerOptions: { anthropic: { foo: 1 } } },
      "low"
    );
    expect(result.providerOptions?.anthropic).toEqual({ foo: 1, effort: "low" });
    expect(result.prompt).toBe("x");
  });

  it("呼び出し側の effort は上書きしない", () => {
    const options = { providerOptions: { anthropic: { effort: "high" } } };
    expect(withDefaultEffort(options, "low")).toBe(options);
  });
});
