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
