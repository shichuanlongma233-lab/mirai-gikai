import { describe, expect, it } from "vitest";
import { needsTranslation } from "./needs-translation";

const en = {
  title: "From Zen Temples to Global Cafes: The Story of Matcha",
  summary: "Matcha is a powdered green tea made from shade-grown tea leaves.",
  content: "",
};
const ja = {
  title: "400年続く日本の伝統演劇「歌舞伎」の魅力と世界への広がり",
  summary: "歌舞伎は江戸時代のはじめに生まれた日本の伝統演劇です。",
  content: "",
};

describe("needsTranslation", () => {
  it("英語で登録したトピックを日本語で見るときは翻訳する", () => {
    expect(needsTranslation(en, "ja")).toBe(true);
  });

  it("すでに回答者の言語なら翻訳しない", () => {
    expect(needsTranslation(ja, "ja")).toBe(false);
    expect(needsTranslation(en, "en")).toBe(false);
  });

  it("日本語のトピックを他の言語で見るときは翻訳する", () => {
    expect(needsTranslation(ja, "en")).toBe(true);
    expect(needsTranslation(ja, "zh")).toBe(true);
    expect(needsTranslation(ja, "ko")).toBe(true);
  });

  it("要約がなければ本文の最初で判断する", () => {
    expect(
      needsTranslation(
        { title: "Matcha", summary: "", content: "Matcha is a green tea." },
        "ja"
      )
    ).toBe(true);
  });

  it("中身が空なら翻訳しない", () => {
    expect(
      needsTranslation({ title: "", summary: "", content: "" }, "en")
    ).toBe(false);
  });
});
