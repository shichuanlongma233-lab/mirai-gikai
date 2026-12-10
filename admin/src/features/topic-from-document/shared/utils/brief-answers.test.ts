import { describe, expect, it } from "vitest";
import type { BriefQuestion } from "../schemas";
import {
  focusPointsFromBrief,
  formatBriefAnswers,
  knowledgeSourceWithBrief,
  normalizeBriefQuestions,
} from "./brief-answers";

const questions: BriefQuestion[] = [
  { kind: "goal", question: "何を決めたいですか？", choices: ["値段"] },
  { kind: "audience", question: "誰に聞きますか？", choices: ["知らない人"] },
  {
    kind: "focus",
    question: "何を聞きたいですか？",
    choices: ["買う場所", "味"],
  },
  { kind: "skip", question: "聞かなくていいことは？", choices: ["歴史"] },
];

describe("formatBriefAnswers", () => {
  it("選んだものと書いた言葉をまとめ、答えのない質問は省く", () => {
    const text = formatBriefAnswers(questions, [
      { selected: ["値段"], note: "" },
      { selected: [], note: "  " },
      { selected: ["買う場所"], note: "贈り物にするか" },
      { selected: ["歴史"], note: "" },
    ]);
    expect(text).toBe(
      [
        "- この調査で決めたいこと: 値段",
        "- 回答者に特に聞きたいこと: 買う場所、贈り物にするか",
        "- 聞かなくていいこと: 歴史",
      ].join("\n")
    );
  });
});

describe("focusPointsFromBrief", () => {
  it("回答者に聞きたいことへの答えだけを1行ずつ返す", () => {
    expect(
      focusPointsFromBrief(questions, [
        { selected: ["値段"], note: "" },
        { selected: [], note: "" },
        { selected: ["買う場所", "味"], note: "贈り物" },
        { selected: ["歴史"], note: "" },
      ])
    ).toBe("買う場所\n味\n贈り物");
    expect(focusPointsFromBrief(questions, [])).toBe("");
  });
});

describe("normalizeBriefQuestions", () => {
  it("空の質問と選択肢を除き、重複をなくして6件までにする", () => {
    const out = normalizeBriefQuestions([
      { kind: "goal", question: " ", choices: ["a"] },
      {
        kind: "focus",
        question: " 何を？ ",
        choices: ["a", "a ", "", "b", "c", "d", "e", "f", "g"],
      },
      { kind: "skip", question: "x", choices: [" "] },
    ]);
    expect(out).toEqual([
      {
        kind: "focus",
        question: "何を？",
        choices: ["a", "b", "c", "d", "e", "f"],
      },
    ]);
  });
});

describe("knowledgeSourceWithBrief", () => {
  it("方針を背景知識の先頭に足す", () => {
    const text = knowledgeSourceWithBrief(
      "- この調査で決めたいこと: 値段",
      "抹茶は粉末の緑茶です",
      1000
    );
    expect(text).toBe(
      "【調査の方針（管理者の答え）】\n- この調査で決めたいこと: 値段\n\n抹茶は粉末の緑茶です"
    );
  });

  it("方針がなければ資料だけ。すでに方針が入っていれば足さない", () => {
    expect(knowledgeSourceWithBrief(" ", "資料", 1000)).toBe("資料");
    const once = knowledgeSourceWithBrief("- 相手: 学生", "資料", 1000);
    expect(knowledgeSourceWithBrief("- 相手: 学生", once, 1000)).toBe(once);
  });

  it("上限で切る", () => {
    expect(knowledgeSourceWithBrief("- a", "あ".repeat(50), 20)).toHaveLength(
      20
    );
  });
});
