import { describe, expect, it } from "vitest";
import type { BriefQuestion } from "../schemas";
import {
  focusPointsFromBrief,
  formatBriefAnswers,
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
