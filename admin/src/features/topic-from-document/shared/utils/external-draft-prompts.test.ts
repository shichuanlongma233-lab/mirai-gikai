import { describe, expect, it } from "vitest";
import { parseExternalDraft } from "./external-draft";
import {
  buildExternalDraftPrompt,
  DEFAULT_EXTERNAL_PROMPT_TEMPLATE_ID,
  EXTERNAL_PROMPT_TEMPLATES,
  findExternalPromptTemplate,
} from "./external-draft-prompts";

describe("EXTERNAL_PROMPT_TEMPLATES", () => {
  it("id が重ならない", () => {
    const ids = EXTERNAL_PROMPT_TEMPLATES.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("どのひな形も「聞かなくていいこと」を最後に聞く", () => {
    for (const t of EXTERNAL_PROMPT_TEMPLATES) {
      expect(t.adminQuestions.at(-1)?.label).toBe("聞かなくていいこと");
    }
  });
});

describe("buildExternalDraftPrompt", () => {
  it.each(
    EXTERNAL_PROMPT_TEMPLATES
  )("$id: 見本のJSONがそのまま取り込める", (template) => {
    const prompt = buildExternalDraftPrompt(template);
    expect(parseExternalDraft(prompt).ok).toBe(true);
  });

  it("管理者に聞くことを番号つきで並べる", () => {
    const template = findExternalPromptTemplate("member");
    const prompt = buildExternalDraftPrompt(template);
    expect(prompt).toContain(`1. ${template.adminQuestions[0].label}:`);
    expect(prompt).toContain(`「${template.title}」`);
  });
});

describe("findExternalPromptTemplate", () => {
  it("知らない id なら最初のひな形", () => {
    expect(findExternalPromptTemplate("unknown").id).toBe(
      DEFAULT_EXTERNAL_PROMPT_TEMPLATE_ID
    );
  });
});

describe("分野ごとのお願い文", () => {
  it("海外向け・会員向け・ふだんのやり方の3つ", () => {
    expect(EXTERNAL_PROMPT_TEMPLATES.map((t) => t.id)).toEqual([
      "overseas",
      "member",
      "habit",
    ]);
  });

  it("会員向けは、会員向けの役割とごあいさつの書き方を使う", () => {
    const prompt = buildExternalDraftPrompt(
      findExternalPromptTemplate("member")
    );
    expect(prompt).toContain("会員・利用者へのAIインタビュー");
    expect(prompt).toContain("ごあいさつ");
    expect(prompt).not.toContain("海外に住む一般の人");
  });

  it("ふだんのやり方は、していない人にも聞くように書く", () => {
    const prompt = buildExternalDraftPrompt(
      findExternalPromptTemplate("habit")
    );
    expect(prompt).toContain("「していない」「やめた」人も");
    expect(prompt).not.toContain("海外に住む一般の人");
  });

  it("細かい目的は、選んだものだけを使うように書く", () => {
    for (const t of EXTERNAL_PROMPT_TEMPLATES.filter((t) => t.id !== "habit")) {
      expect(buildExternalDraftPrompt(t)).toContain(
        "私が「決めたいこと」で選んだものだけを使う"
      );
    }
  });
});
