import { describe, expect, it } from "vitest";
import {
  type EngineDeps,
  remainingQuestionsOf,
  runTurn,
  startInterview,
} from "./engine";
import { applyUpdates, createMemo, type AnswerMemo } from "./memo";
import { planNextAction, recordAction } from "./planner";
import {
  cleanRankedIds,
  parseQuestionCount,
  rankPointsByFocusText,
} from "./question-limit";
import { orderedPoints, type PillarSet, pillarSetSchema } from "./schema";

const T0 = new Date("2026-12-04T00:00:00Z");

function point(id: string, name: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    name,
    question: `${name}について教えてください`,
    answeredWhen: `${name}が分かる`,
    ...extra,
  };
}

function set(): PillarSet {
  return pillarSetSchema.parse({
    goal: "抹茶の感想",
    audience: "海外の人",
    durationMinutes: 10,
    pillars: [
      {
        id: "a",
        name: "印象",
        intent: "印象",
        points: [point("a.look", "見た目の印象"), point("a.taste", "味の感想")],
      },
      {
        id: "b",
        name: "購入",
        intent: "購入",
        points: [
          point("b.price", "価格の印象"),
          point("b.gift", "贈り物にしたいか", { required: false }),
        ],
      },
    ],
  });
}

/** 聞いた点を「答えた（十分）」にして次へ進める */
function answer(memo: AnswerMemo, s: PillarSet, depth: "enough" | "shallow") {
  const last = memo.lastAction;
  if (last?.kind !== "ask") throw new Error("no ask");
  return applyUpdates(
    memo,
    [
      {
        id: last.pointId,
        status: "answered",
        value: "v",
        quote: "q",
        missing: null,
        depth,
      },
    ],
    s
  );
}

/** 進行係の決めた順に、全部答えながら最後まで進める */
function runAll(s: PillarSet, memo: AnswerMemo, depth: "enough" | "shallow") {
  const asked: string[] = [];
  let m = memo;
  for (let i = 0; i < 20; i++) {
    const action = planNextAction({ set: s, memo: m, now: T0 });
    if (action.kind === "summary") return { asked, end: action.reason };
    asked.push(`${action.pointId}:${action.mode}`);
    m = answer(recordAction(m, action), s, depth);
  }
  throw new Error("終わらない");
}

describe("parseQuestionCount", () => {
  it("選べる数だけを受け付ける", () => {
    expect(parseQuestionCount("5")).toBe(5);
    expect(parseQuestionCount(10)).toBe(10);
    expect(parseQuestionCount("20")).toBe(20);
    expect(parseQuestionCount("4")).toBeNull();
    expect(parseQuestionCount(undefined)).toBeNull();
  });
});

describe("選んだ質問数で進める", () => {
  it("質問数を決めなければ今までどおり全部聞き、浅い答えは深掘りする", () => {
    const s = set();
    const r = runAll(s, createMemo(s, T0), "shallow");
    expect(r.asked).toHaveLength(8);
    expect(r.end).toBe("done");
  });

  it("選んだ数に達したら、深掘りを含めてそこで終わる", () => {
    const s = set();
    const r = runAll(s, createMemo(s, T0, 1, { questionLimit: 3 }), "shallow");
    expect(r.asked).toHaveLength(3);
    expect(r.end).toBe("limit");
  });

  it("質問数が点の数より少なければ深掘りせず、必須の点を設定順に聞く", () => {
    const s = set();
    const r = runAll(s, createMemo(s, T0, 1, { questionLimit: 3 }), "shallow");
    expect(r.asked).toEqual(["a.look:first", "a.taste:first", "b.price:first"]);
  });

  it("優先する点があれば、それを残して設定順に聞く", () => {
    const s = set();
    const memo = createMemo(s, T0, 1, {
      questionLimit: 2,
      priority: ["b.gift", "b.price"],
    });
    const r = runAll(s, memo, "enough");
    expect(r.asked).toEqual(["b.price:first", "b.gift:first"]);
  });

  it("余裕があるときだけ深掘りする", () => {
    const s = set();
    const r = runAll(s, createMemo(s, T0, 1, { questionLimit: 5 }), "shallow");
    // 4点を聞く分を残し、1回だけ深掘りできる
    expect(r.asked).toEqual([
      "a.look:first",
      "a.look:reason",
      "a.taste:first",
      "b.price:first",
      "b.gift:first",
    ]);
    expect(r.end).toBe("limit");
  });
});

describe("特に聞きたいことに近い順", () => {
  it("文字の重なりで並べる", () => {
    expect(rankPointsByFocusText(set(), "価格の印象\n贈り物にしたいか")).toEqual(
      ["b.price", "b.gift"]
    );
    expect(rankPointsByFocusText(set(), "")).toEqual([]);
  });

  it("AIが返したidは実在するものだけ残す", () => {
    expect(cleanRankedIds(set(), ["b.gift", "x", "b.gift", "a.look"])).toEqual([
      "b.gift",
      "a.look",
    ]);
  });

  function deps(rank?: EngineDeps["rank"]): EngineDeps {
    return {
      now: () => T0,
      record: async () => ({ utterance: "answer", updates: [] }),
      write: async () => ({ text: "Hello?", quick_replies: null }),
      rank,
    };
  }
  const ctx = { set: set(), locale: "en" as const, material: "" };

  it("質問数が足りないときは、AIの並べた順を優先にして始める", async () => {
    const r = await startInterview(
      ctx,
      deps(async () => ({ ids: ["b.gift"] })),
      { questionLimit: 3, focusPoints: "贈り物" }
    );
    expect(r.memo.questionLimit).toBe(3);
    expect(r.memo.priority).toEqual(["b.gift"]);
  });

  it("AIが失敗したら文字の重なりで並べる", async () => {
    const r = await startInterview(
      ctx,
      deps(async () => {
        throw new Error("503");
      }),
      { questionLimit: 3, focusPoints: "価格の印象" }
    );
    expect(r.memo.priority).toEqual(["b.price"]);
  });

  it("全部聞ける数ならAIを呼ばない", async () => {
    let called = false;
    const r = await startInterview(
      ctx,
      deps(async () => {
        called = true;
        return { ids: [] };
      }),
      { questionLimit: 10, focusPoints: "価格" }
    );
    expect(called).toBe(false);
    expect(r.memo.priority).toEqual([]);
  });
});

describe("残りの質問数", () => {
  it("今の質問を含めて数え、まとめなら0、決めていなければ null", () => {
    const s = set();
    const memo = recordAction(createMemo(s, T0, 1, { questionLimit: 5 }), {
      kind: "ask",
      pointId: "a.look",
      mode: "first",
    });
    expect(remainingQuestionsOf(memo, false)).toBe(5);
    expect(remainingQuestionsOf(memo, true)).toBe(0);
    expect(remainingQuestionsOf(createMemo(s, T0), false)).toBeNull();
  });
});

describe("選んだ数が終わったら、続けるかを聞く", () => {
  const ctx = { set: set(), locale: "ja" as const, material: "" };
  function deps(utterance: "answer" | "end" = "answer"): EngineDeps {
    return {
      now: () => T0,
      record: async () => ({ utterance, updates: [] }),
      write: async () => ({ text: "もう少し教えてください", quick_replies: null }),
    };
  }
  /** 3問聞き終えた（浅い答え）メモ */
  function finished(): AnswerMemo {
    const s = set();
    let m = createMemo(s, T0, 1, { questionLimit: 3 });
    for (let i = 0; i < 3; i++) {
      const a = planNextAction({ set: s, memo: m, now: T0 });
      if (a.kind !== "ask") throw new Error("ask");
      m = answer(recordAction(m, a), s, "shallow");
    }
    return m;
  }

  it("まとめずに、続けるか・終わるかのボタンを出す", async () => {
    const r = await runTurn(ctx, deps(), {
      memo: finished(),
      userMessage: "q",
      lastQuestion: "?",
      recent: [],
    });
    expect(r.nextStage).toBe("chat");
    expect(r.quickReplies).toEqual(["もう少し答える", "ここで終わる"]);
    expect(r.memo.awaitingMore).toBe(true);
    expect(r.remainingQuestions).toBe(0);
  });

  it("「もう少し答える」なら3問足して続ける", async () => {
    const offered = await runTurn(ctx, deps(), {
      memo: finished(),
      userMessage: "q",
      lastQuestion: "?",
      recent: [],
    });
    const r = await runTurn(ctx, deps(), {
      memo: offered.memo,
      userMessage: "もう少し答える",
      lastQuestion: offered.text,
      recent: [],
    });
    expect(r.nextStage).toBe("chat");
    expect(r.action.kind).toBe("ask");
    expect(r.memo.extended).toBe(true);
    expect(r.remainingQuestions).toBe(3);
  });

  it("「ここで終わる」ならまとめへ進む", async () => {
    const offered = await runTurn(ctx, deps(), {
      memo: finished(),
      userMessage: "q",
      lastQuestion: "?",
      recent: [],
    });
    const r = await runTurn(ctx, deps(), {
      memo: offered.memo,
      userMessage: "ここで終わる",
      lastQuestion: offered.text,
      recent: [],
    });
    expect(r.nextStage).toBe("summary");
  });

  it("文字で「もう終わりたい」と書いたらまとめへ進む", async () => {
    const offered = await runTurn(ctx, deps(), {
      memo: finished(),
      userMessage: "q",
      lastQuestion: "?",
      recent: [],
    });
    const r = await runTurn(ctx, deps("end"), {
      memo: offered.memo,
      userMessage: "もう大丈夫です",
      lastQuestion: offered.text,
      recent: [],
    });
    expect(r.nextStage).toBe("summary");
  });

  it("質問数を選んでいなければ聞かずにまとめる", async () => {
    const s = set();
    let m = createMemo(s, T0);
    for (const { point } of orderedPoints(s)) {
      m = recordAction(m, { kind: "ask", pointId: point.id, mode: "first" });
      m = answer(m, s, "enough");
    }
    const r = await runTurn(ctx, deps(), {
      memo: m,
      userMessage: "q",
      lastQuestion: "?",
      recent: [],
    });
    expect(r.nextStage).toBe("summary");
  });
});
