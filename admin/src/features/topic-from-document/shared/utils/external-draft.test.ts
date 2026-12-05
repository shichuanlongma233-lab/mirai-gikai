import { describe, expect, it } from "vitest";
import { OTHER_FREE_TEXT_OPTION } from "@/features/interview-config/shared/utils/default-questions-template";
import { formatBriefAnswers } from "./brief-answers";
import {
  briefAsAnswers,
  EXTERNAL_DRAFT_FORMAT,
  EXTERNAL_DRAFT_PROMPT,
  extractJsonText,
  parseExternalDraft,
} from "./external-draft";

const full = {
  format: EXTERNAL_DRAFT_FORMAT,
  brief: {
    goal: "値段を決めたい",
    audience: "欧米の20〜40代",
    focus: ["いくらなら買うか", "贈り物にしたいか"],
    skip: "",
  },
  name: "抹茶の調査",
  title: "抹茶ってなに？",
  summary: "要約",
  content: "## 抹茶とは\n- 粉末の緑茶",
  config_name: "抹茶についてのインタビュー",
  themes: ["味", "値段"],
  questions: [
    {
      question: "抹茶との関わりは？",
      follow_up_guide: "",
      quick_replies: ["初めて知った", "よく飲む"],
    },
    {
      question: "いくらまでなら払いますか？",
      follow_up_guide: "その値段だと思った理由は？",
      quick_replies: [],
    },
  ],
  background: "抹茶は碾茶を臼でひいた粉末。",
};

describe("extractJsonText", () => {
  it("```json の四角の中だけを取り出す", () => {
    const text = `できました。\n\`\`\`json\n{"a": 1}\n\`\`\`\nコピーしてください。`;
    expect(extractJsonText(text)).toBe('{"a": 1}');
  });

  it("四角が複数あれば最後のものを使う", () => {
    const text = '```json\n{"a": 1}\n```\n直しました\n```json\n{"a": 2}\n```';
    expect(extractJsonText(text)).toBe('{"a": 2}');
  });

  it("四角がなければ最初の { から最後の } まで", () => {
    expect(extractJsonText('前置き {"a": {"b": 1}} 後ろ')).toBe(
      '{"a": {"b": 1}}'
    );
  });

  it("{ がなければ null", () => {
    expect(extractJsonText("ただの文章")).toBeNull();
  });
});

describe("parseExternalDraft", () => {
  it("質問まであれば下書きと方針・資料を返す", () => {
    const result = parseExternalDraft(
      `\`\`\`json\n${JSON.stringify(full)}\n\`\`\``
    );
    if (!result.ok) throw new Error(result.error);
    const { draft, brief, background } = result.value;
    expect(draft?.name).toBe("抹茶の調査");
    expect(draft?.questions).toHaveLength(2);
    expect(draft?.questions[0].quick_replies).toEqual([
      "初めて知った",
      "よく飲む",
      OTHER_FREE_TEXT_OPTION,
    ]);
    expect(draft?.questions[1].follow_up_guide).toBe(
      "その値段だと思った理由は？"
    );
    expect(brief.focus).toEqual(["いくらなら買うか", "贈り物にしたいか"]);
    expect(brief.goal).toEqual(["値段を決めたい"]);
    expect(brief.skip).toBeUndefined();
    expect(background).toBe("抹茶は碾茶を臼でひいた粉末。");
  });

  it("末尾のカンマや全角の引用符があっても読める", () => {
    const text = '{“name”: "x", "questions": [{"question": "Q1",},],}';
    const result = parseExternalDraft(text);
    if (!result.ok) throw new Error(result.error);
    expect(result.value.draft?.questions[0].question).toBe("Q1");
  });

  it("choices / follow_up など別名や文字列だけの質問も受け付ける", () => {
    const result = parseExternalDraft(
      JSON.stringify({
        name: "n",
        questions: [
          { question: "Q1", follow_up: "なぜ？", choices: ["A", "B"] },
          "Q2",
        ],
      })
    );
    if (!result.ok) throw new Error(result.error);
    const qs = result.value.draft?.questions ?? [];
    expect(qs[0].follow_up_guide).toBe("なぜ？");
    expect(qs[0].quick_replies).toContain("A");
    expect(qs[1]).toEqual({
      question: "Q2",
      follow_up_guide: "",
      quick_replies: [],
    });
  });

  it("名前が欠けていればタイトルなどで補う", () => {
    const result = parseExternalDraft(
      JSON.stringify({ title: "金継ぎ", questions: [{ question: "Q" }] })
    );
    if (!result.ok) throw new Error(result.error);
    expect(result.value.draft?.name).toBe("金継ぎ");
    expect(result.value.draft?.config_name).toBe("金継ぎのインタビュー");
  });

  it("質問がなく資料だけなら draft は null で資料を返す", () => {
    const result = parseExternalDraft(
      JSON.stringify({ brief: { goal: "売り方" }, background: "資料本文" })
    );
    if (!result.ok) throw new Error(result.error);
    expect(result.value.draft).toBeNull();
    expect(result.value.background).toBe("資料本文");
  });

  it("JSON がなければやさしいエラー", () => {
    const result = parseExternalDraft("こんにちは");
    expect(result.ok).toBe(false);
  });

  it("途中で切れた JSON はエラー", () => {
    const result = parseExternalDraft('{"name": "x", "questions": [');
    expect(result.ok).toBe(false);
  });

  it("質問も資料もなければエラー", () => {
    expect(parseExternalDraft('{"name": "x"}').ok).toBe(false);
  });

  it("お願い文の見本のJSONは、そのまま取り込める", () => {
    const result = parseExternalDraft(EXTERNAL_DRAFT_PROMPT);
    expect(result.ok).toBe(true);
  });
});

describe("briefAsAnswers", () => {
  it("答えのある項目だけを、方針の文にできる形にする", () => {
    const { questions, answers } = briefAsAnswers({
      goal: ["値段"],
      focus: ["贈り物", "味"],
    });
    expect(formatBriefAnswers(questions, answers)).toBe(
      "- この調査で決めたいこと: 値段\n- 回答者に特に聞きたいこと: 贈り物、味"
    );
  });
});
