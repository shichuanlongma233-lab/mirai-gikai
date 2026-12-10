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
  it("知らない id なら既定（共通）のひな形", () => {
    expect(findExternalPromptTemplate("unknown").id).toBe(
      DEFAULT_EXTERNAL_PROMPT_TEMPLATE_ID
    );
  });
});

describe("分野ごとのお願い文", () => {
  it("共通・海外向け・会員向け・ふだんのやり方の4つ", () => {
    expect(EXTERNAL_PROMPT_TEMPLATES.map((t) => t.id)).toEqual([
      "general",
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
    for (const t of EXTERNAL_PROMPT_TEMPLATES.filter(
      (t) => t.id === "overseas" || t.id === "member"
    )) {
      expect(buildExternalDraftPrompt(t)).toContain(
        "私が「決めたいこと」で選んだものだけを使う"
      );
    }
  });
});

describe("共通のお願い文", () => {
  const prompt = buildExternalDraftPrompt(
    findExternalPromptTemplate("general")
  );

  it("管理者に聞く前に、テーマについて調べて考える観点を整理する", () => {
    expect(prompt).toContain("私に質問する前に");
    expect(prompt).toContain("あなた自身で調べて整理してください");
    expect(prompt.indexOf("あなた自身で調べて")).toBeLessThan(
      prompt.indexOf("「私に聞くこと」を1問ずつ")
    );
  });

  it("手順の番号が重ならない", () => {
    const numbers = [...prompt.matchAll(/^(\d)\. /gm)].map((m) => m[1]);
    const steps = numbers.slice(0, 6);
    expect(steps).toEqual(["1", "2", "3", "4", "5", "6"]);
  });

  it("必ず聞きたい質問を選ぶ手順の番号を正しく指す", () => {
    expect(prompt).toContain("4. 聞き終わったら");
    expect(prompt).toContain("focus には、4.で私が選んだ");
  });

  it("特定の分野（海外・会員）に決めつけない", () => {
    expect(prompt).not.toContain("海外に住む一般の人");
    expect(prompt).not.toContain("海外での似た商品");
  });

  it("ほかのお願い文には調べる手順を入れない", () => {
    expect(
      buildExternalDraftPrompt(findExternalPromptTemplate("overseas"))
    ).not.toContain("あなた自身で調べて整理してください");
  });
});
