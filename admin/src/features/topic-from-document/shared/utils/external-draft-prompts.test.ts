import { describe, expect, it } from "vitest";
import { parseExternalDraft } from "./external-draft";
import {
  buildExternalDraftPrompt,
  DEFAULT_EXTERNAL_PROMPT_TEMPLATE_ID,
  EXTERNAL_PROMPT_TEMPLATES,
  EXTERNAL_PROMPT_THEMES,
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
    const template = findExternalPromptTemplate("price");
    const prompt = buildExternalDraftPrompt(template);
    expect(prompt).toContain(`1. ${template.adminQuestions[0].label}:`);
    expect(prompt).toContain("「値段を決めたい」");
  });
});

describe("findExternalPromptTemplate", () => {
  it("知らない id なら最初のひな形", () => {
    expect(findExternalPromptTemplate("unknown").id).toBe(
      DEFAULT_EXTERNAL_PROMPT_TEMPLATE_ID
    );
  });
});

describe("EXTERNAL_PROMPT_THEMES", () => {
  it("どのテーマにも、いちばん上に「まずはここから」がある", () => {
    for (const theme of EXTERNAL_PROMPT_THEMES) {
      const first = EXTERNAL_PROMPT_TEMPLATES.find((t) => t.theme === theme.id);
      expect(first?.title).toContain("まずはここから");
    }
  });

  it("会員向けのお願い文は、会員向けの役割とごあいさつの書き方を使う", () => {
    for (const t of EXTERNAL_PROMPT_TEMPLATES.filter(
      (t) => t.theme === "member"
    )) {
      const prompt = buildExternalDraftPrompt(t);
      expect(prompt).toContain("会員・利用者へのAIインタビュー");
      expect(prompt).toContain("ごあいさつ");
      expect(prompt).not.toContain("海外に住む一般の人");
    }
  });
});
