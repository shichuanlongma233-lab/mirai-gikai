import { describe, expect, it } from "vitest";
import {
  appendFocusPoints,
  DERIVED_PILLARS_VERSION,
  MAX_DERIVED_POINTS,
  followUpQuestionFrom,
  pillarSetFromQuestions,
  type QuestionForPillars,
  resolveMemoPillars,
} from "./from-questions";
import { orderedPoints } from "./schema";
import { validatePillarSet } from "./validate";

function q(n: number, extra: Partial<QuestionForPillars> = {}) {
  return {
    id: `id-${n}`,
    question: `質問${n}はどうですか？`,
    question_order: n,
    ...extra,
  };
}

const SAVED = {
  goal: "g",
  audience: "a",
  pillars: [
    {
      id: "p",
      name: "柱",
      intent: "意図",
      points: [
        { id: "p.1", name: "点", question: "質問？", answeredWhen: "条件" },
      ],
    },
  ],
};

describe("followUpQuestionFrom", () => {
  it("回答者にそのまま聞ける質問文だけを取り出す", () => {
    expect(followUpQuestionFrom("なぜそう思いましたか？")).toBe(
      "なぜそう思いましたか？"
    );
    expect(
      followUpQuestionFrom("場面を引き出す。「どこで飲みましたか?」と聞く。")
    ).toBe("どこで飲みましたか?");
  });

  it("AI向けの説明文しかなければ undefined", () => {
    expect(
      followUpQuestionFrom(
        "理由・具体的な場面・自国での比較対象を引き出す。具体的な回答が得られたら次へ進む。"
      )
    ).toBeUndefined();
    expect(followUpQuestionFrom("")).toBeUndefined();
    expect(followUpQuestionFrom(null)).toBeUndefined();
  });
});

describe("pillarSetFromQuestions", () => {
  it("質問がなければ null", () => {
    expect(pillarSetFromQuestions([])).toBeNull();
    expect(pillarSetFromQuestions([q(1, { question: "  " })])).toBeNull();
  });

  it("5問以下は1問1本の柱にし、順番・深掘り・選択肢を引き継ぐ", () => {
    const set = pillarSetFromQuestions(
      [
        q(2),
        q(1, {
          follow_up_guide: "理由を引き出す。「それはどんな場面でしたか？」と聞く。",
          quick_replies: ["はい", "はい", " いいえ ", ""],
        }),
      ],
      { title: "抹茶", themes: ["味"] }
    );
    expect(set).not.toBeNull();
    if (!set) return;
    expect(validatePillarSet(set).ok).toBe(true);
    expect(set.pillars).toHaveLength(2);
    const points = orderedPoints(set).map(({ point }) => point);
    expect(points.map((p) => p.id)).toEqual(["q-id-1", "q-id-2"]);
    expect(points[0].followUp).toEqual({
      max: 1,
      ask: "それはどんな場面でしたか？",
      guide: "理由を引き出す。「それはどんな場面でしたか？」と聞く。",
    });
    // 自由回答は2回まで深掘りする
    expect(points[1].followUp).toEqual({ max: 2 });
    expect(points[0].choices).toEqual(["はい", "いいえ"]);
    expect(points[0].answerType).toBe("free");
    expect(set.goal).toContain("抹茶");
    expect(set.goal).toContain("味");
  });

  it("選択式は、深掘りのしかたがなければ深掘りしない。自由回答は2回まで", () => {
    const set = pillarSetFromQuestions([
      q(1, { quick_replies: ["A", "B"] }),
      q(2, { quick_replies: ["A", "B"], follow_up_guide: "理由を引き出す" }),
      q(3, { quick_replies: ["A", "B"], follow_up_guide: "なぜですか？" }),
      q(4, { follow_up_guide: "理由を引き出す" }),
    ]);
    const points = set ? orderedPoints(set).map(({ point }) => point) : [];
    expect(points.map((p) => p.followUp)).toEqual([
      { max: 0 },
      { max: 1, guide: "理由を引き出す" },
      { max: 1, ask: "なぜですか？", guide: "なぜですか？" },
      { max: 2, guide: "理由を引き出す" },
    ]);
  });

  it("6問以上は柱5本までにまとめ、20問を超えた分は使わない", () => {
    const seven = pillarSetFromQuestions(
      Array.from({ length: 7 }, (_, i) => q(i + 1))
    );
    expect(seven?.pillars.map((p) => p.points.length)).toEqual([4, 3]);

    const many = pillarSetFromQuestions(
      Array.from({ length: 25 }, (_, i) => q(i + 1))
    );
    expect(many?.pillars).toHaveLength(5);
    expect(many && orderedPoints(many)).toHaveLength(MAX_DERIVED_POINTS);
    expect(many && validatePillarSet(many).ok).toBe(true);
  });

  it("目安時間は設定値を使い、なければ質問数から決める", () => {
    expect(
      pillarSetFromQuestions([q(1)], { estimatedDuration: 15 })
        ?.durationMinutes
    ).toBe(15);
    expect(pillarSetFromQuestions([q(1)])?.durationMinutes).toBe(10);
  });
});

describe("resolveMemoPillars", () => {
  const base = { question_engine: "memo", pillars: null, pillars_version: 0 };

  it("取り込んだ柱があればそれを使う", () => {
    const r = resolveMemoPillars(
      { ...base, pillars: SAVED, pillars_version: 3 },
      [q(1)]
    );
    expect(r?.derived).toBe(false);
    expect(r?.version).toBe(3);
    expect(r?.set.pillars[0].id).toBe("p");
  });

  it("柱がない・壊れているときは質問から作る", () => {
    for (const pillars of [null, { goal: "x" }]) {
      const r = resolveMemoPillars({ ...base, pillars }, [q(1)]);
      expect(r?.derived).toBe(true);
      expect(r?.version).toBe(DERIVED_PILLARS_VERSION);
    }
  });

  it("従来方式・設定なし・質問も柱もないときは null", () => {
    expect(
      resolveMemoPillars({ ...base, question_engine: "classic" }, [q(1)])
    ).toBeNull();
    expect(resolveMemoPillars(null, [q(1)])).toBeNull();
    expect(resolveMemoPillars(base, [])).toBeNull();
  });
});

describe("appendFocusPoints", () => {
  it("特に聞きたいことを目的の後ろに足す（改行は空白にまとめる）", () => {
    expect(appendFocusPoints("感想を聞く", " 価格の印象\n贈り物にしたいか ")).toBe(
      "感想を聞く。特に知りたいこと: 価格の印象 贈り物にしたいか"
    );
  });

  it("空なら目的はそのまま", () => {
    expect(appendFocusPoints("感想を聞く", "  ")).toBe("感想を聞く");
    expect(appendFocusPoints("感想を聞く", null)).toBe("感想を聞く");
  });

  it("長すぎる分は切る", () => {
    const goal = appendFocusPoints("g", "あ".repeat(600));
    expect(goal).toBe(`g。特に知りたいこと: ${"あ".repeat(500)}`);
  });
});

describe("特に聞きたいことを柱の目的に入れる", () => {
  const base = { question_engine: "memo", pillars: null, pillars_version: 0 };

  it("質問から作る柱の目的に入る", () => {
    const r = resolveMemoPillars(base, [q(1)], { focusPoints: "価格の印象" });
    expect(r?.set.goal).toContain("特に知りたいこと: 価格の印象");
  });

  it("取り込んだ柱の目的にも入る", () => {
    const r = resolveMemoPillars(
      { ...base, pillars: SAVED, pillars_version: 1 },
      [q(1)],
      { focusPoints: "価格の印象" }
    );
    expect(r?.set.goal).toContain("特に知りたいこと: 価格の印象");
  });
});
