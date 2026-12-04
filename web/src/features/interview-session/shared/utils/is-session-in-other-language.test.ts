import { describe, expect, it } from "vitest";
import { isSessionInOtherLanguage } from "./is-session-in-other-language";

const ai = (text: string) => ({
  role: "assistant",
  content: JSON.stringify({ text, quick_replies: null }),
});

describe("isSessionInOtherLanguage", () => {
  it("英語で進んでいたインタビューを日本語で開いたら true", () => {
    expect(
      isSessionInOtherLanguage(
        [ai("Hi! What was your first impression of matcha?")],
        "ja"
      )
    ).toBe(true);
  });

  it("同じ言語なら false", () => {
    expect(
      isSessionInOtherLanguage(
        [ai("こんにちは。抹茶の第一印象はどうでしたか？")],
        "ja"
      )
    ).toBe(false);
    expect(
      isSessionInOtherLanguage(
        [ai("Hi! What was your first impression of matcha?")],
        "en"
      )
    ).toBe(false);
  });

  it("回答者の発言の言語は見ない", () => {
    expect(
      isSessionInOtherLanguage(
        [
          ai("こんにちは。抹茶の第一印象はどうでしたか？"),
          { role: "user", content: "I like it a lot." },
        ],
        "ja"
      )
    ).toBe(false);
  });

  it("AIの発言がなければ false", () => {
    expect(isSessionInOtherLanguage([], "en")).toBe(false);
  });

  it("JSONでない保存形式でも本文として見る", () => {
    expect(
      isSessionInOtherLanguage(
        [{ role: "assistant", content: "이 접시를 어떻게 생각하세요?" }],
        "ko"
      )
    ).toBe(false);
  });
});
