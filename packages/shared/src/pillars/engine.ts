import {
  CHECK_FIX_HINTS,
  checkWriterText,
  isWrongLanguage,
  MAX_REWRITES_PER_INTERVIEW,
} from "./check";
import {
  type Action,
  type AnswerMemo,
  applyUpdates,
  choicesOf,
  createMemo,
  markNotApplicable,
  matchShownChoice,
  totalAsked,
  type PointUpdate,
  type ShownChoice,
} from "./memo";
import {
  extendQuestionLimit,
  hasMoreToAsk,
  planNextAction,
  recordAction,
} from "./planner";
import {
  buildRecorderPrompt,
  buildWriterPrompt,
  type RecorderOutput,
  type UtteranceKind,
  type WriterOutput,
} from "./prompts";
import {
  buildRankPrompt,
  cleanRankedIds,
  type RankOutput,
  rankPointsByFocusText,
} from "./question-limit";
import { findPoint, orderedPoints, type PillarSet } from "./schema";

/**
 * 回答メモ方式の1往復を進める。AIの呼び出しは外から渡す（web と admin で共用するため）。
 *
 * 流れ: 記録係（AI）→ メモ更新 → 進行係（ルール）→ 聞き手（AI）→ 最終チェック
 */

export interface PromptPair {
  system: string;
  prompt: string;
}

export interface EngineDeps {
  /** 記録係を呼ぶ（recorderOutputSchema の形で返す） */
  record: (p: PromptPair) => Promise<RecorderOutput>;
  /** 聞き手を呼ぶ（writerOutputSchema の形で返す） */
  write: (p: PromptPair) => Promise<WriterOutput>;
  /**
   * 「特に聞きたいこと」に近い順に点を並べてもらう（rankOutputSchema の形で返す）。
   * 省略するか失敗したら、文字の重なりで並べる。
   */
  rank?: (p: PromptPair) => Promise<RankOutput>;
  now?: () => Date;
}

export type EngineLocale = "ja" | "en" | "zh" | "ko";

export const ENGINE_LANGUAGE_NAMES: Record<EngineLocale, string> = {
  ja: "日本語",
  en: "英語（English）",
  zh: "簡体字中国語（简体中文）",
  ko: "韓国語（한국어）",
};

/** 選んだ質問数が終わったときに、続けるかを聞く決まった文（AIを使わない） */
export const MORE_OFFER_TEXTS: Record<EngineLocale, string> = {
  ja: "ご用意した質問はここまでです。ありがとうございました。よろしければ、もう少しくわしくお聞きしてもよいですか？ここで終わりにすることもできます。",
  en: "That's all the questions I had planned — thank you! Would you be willing to answer a few more in-depth questions, or would you like to finish here?",
  zh: "预定的问题到此为止，非常感谢！您愿意再回答几个更深入的问题吗？也可以在这里结束。",
  ko: "준비한 질문은 여기까지입니다. 감사합니다! 조금 더 자세한 질문에 답해 주실 수 있을까요? 여기서 마치셔도 됩니다.",
};

export const MORE_OFFER_CHOICES: Record<
  EngineLocale,
  { more: string; end: string }
> = {
  ja: { more: "もう少し答える", end: "ここで終わる" },
  en: { more: "Answer a few more", end: "Finish here" },
  zh: { more: "再回答几个", end: "到此结束" },
  ko: { more: "조금 더 답하기", end: "여기서 마치기" },
};

/** 続けるかの返事がボタンの文字と同じなら "more" / "end"。違えば null */
export function matchMoreChoice(text: string): "more" | "end" | null {
  const t = normalizeChoiceText(text);
  for (const c of Object.values(MORE_OFFER_CHOICES)) {
    if (normalizeChoiceText(c.more) === t) return "more";
    if (normalizeChoiceText(c.end) === t) return "end";
  }
  return null;
}

function normalizeChoiceText(s: string): string {
  return s.normalize("NFKC").trim().toLowerCase().replace(/[。.!！]+$/u, "");
}

/** まとめに移るときの決まった文（AIを使わない） */
export const CLOSING_TEXTS: Record<EngineLocale, string> = {
  ja: "ありがとうございました。お話しいただいた内容をまとめますので、少しお待ちください。",
  en: "Thank you very much. I'll put together a summary of what you shared — just a moment.",
  zh: "非常感谢。我来整理一下您刚才分享的内容，请稍等。",
  ko: "감사합니다. 말씀해 주신 내용을 정리하겠습니다. 잠시만 기다려 주세요.",
};

export interface EngineContext {
  set: PillarSet;
  locale: EngineLocale;
  /** 資料の要約（300字まで使う） */
  material: string;
  /** 資料の本文と背景知識（聞き手に渡す。省略可） */
  background?: string;
}

export interface EngineResult {
  text: string;
  quickReplies: string[] | null;
  action: Action;
  memo: AnswerMemo;
  nextStage: "chat" | "summary";
  /** 聞いた点のid（まとめなら null） */
  pointId: string | null;
  /** 柱の名前（画面の見出しに使う） */
  pillarName: string | null;
  /** 記録係が判断した発言の種類（最初の質問では null） */
  utterance: UtteranceKind | null;
  /** 今回メモに入った更新（管理画面・ログ用） */
  updates: PointUpdate[];
  /**
   * 回答者が選んだ質問数のうち、今の質問を含めて残りいくつか（まとめなら 0）。
   * 質問数を決めていなければ null
   */
  remainingQuestions: number | null;
  /** 回答者が選んだ質問数（決めていなければ null） */
  questionLimit: number | null;
}

/** 今の質問を含めた残りの質問数。メモはこの質問を記録した後のもの */
export function remainingQuestionsOf(
  memo: AnswerMemo,
  isSummary: boolean
): number | null {
  if (memo.questionLimit == null) return null;
  if (isSummary) return 0;
  return Math.max(1, memo.questionLimit - totalAsked(memo) + 1);
}

export interface StartOptions {
  pillarVersion?: number;
  /** 回答者が選んだ質問数（深掘りを含む）。省略なら決めない */
  questionLimit?: number | null;
  /** 管理者が書いた「特に聞きたいこと」。質問数が足りないときに優先する */
  focusPoints?: string | null;
}

/**
 * 質問数が聞きたい点の数より少ないときだけ、優先する点の順を決める。
 * 「特に聞きたいこと」がなければ空（必須→設定順で選ぶ）。
 */
async function decidePriority(
  set: PillarSet,
  deps: EngineDeps,
  opts: StartOptions
): Promise<string[]> {
  const focus = opts.focusPoints?.trim();
  if (!focus || opts.questionLimit == null) return [];
  if (orderedPoints(set).length <= opts.questionLimit) return [];
  if (deps.rank) {
    try {
      const out = await deps.rank(buildRankPrompt(set, focus));
      const ids = cleanRankedIds(set, out.ids);
      if (ids.length > 0) return ids;
    } catch (e) {
      console.error("Failed to rank points by focus:", e);
    }
  }
  return rankPointsByFocusText(set, focus);
}

/** インタビューの最初の質問を作る */
export async function startInterview(
  ctx: EngineContext,
  deps: EngineDeps,
  opts: StartOptions = {}
): Promise<EngineResult> {
  const now = deps.now?.() ?? new Date();
  const priority = await decidePriority(ctx.set, deps, opts);
  const memo = createMemo(ctx.set, now, opts.pillarVersion ?? 1, {
    questionLimit: opts.questionLimit ?? null,
    priority,
  });
  return askOrClose(ctx, deps, memo, {
    now,
    recent: [],
    isOpening: true,
    utterance: null,
    updates: [],
  });
}

export interface TurnInput {
  memo: AnswerMemo;
  userMessage: string;
  /** 直前にAIが聞いた文 */
  lastQuestion: string;
  /** これまでのやりとり（古い順。最新の回答者の発言を含む。長ければ聞き手に渡す前に古いものから省く） */
  recent: Array<{ role: "assistant" | "user"; content: string }>;
}

/** 回答者の発言を受けて1往復進める */
export async function runTurn(
  ctx: EngineContext,
  deps: EngineDeps,
  input: TurnInput
): Promise<EngineResult> {
  const now = deps.now?.() ?? new Date();
  let memo: AnswerMemo = { ...input.memo, turns: input.memo.turns + 1 };

  // 0. 「もう少し答えるか・終わるか」への返事
  if (memo.awaitingMore) {
    memo = { ...memo, awaitingMore: false };
    let choice = matchMoreChoice(input.userMessage);
    let utterance: UtteranceKind | null = null;
    let updates: PointUpdate[] = [];
    if (!choice) {
      // 文字で書かれたら記録係に読んでもらい、「終わりたい」以外なら続ける
      const recorded = await deps.record(
        buildRecorderPrompt({
          set: ctx.set,
          memo,
          lastQuestion: input.lastQuestion,
          userMessage: input.userMessage,
        })
      );
      utterance = recorded.utterance;
      updates = recorded.updates.map((u) => ({
        id: u.id,
        status: u.status,
        value: u.value,
        quote: u.quote,
        missing: u.missing,
        depth: u.depth,
      }));
      memo = markNotApplicable(ctx.set, applyUpdates(memo, updates, ctx.set));
      choice = utterance === "end" ? "end" : "more";
    }
    if (choice === "more") memo = extendQuestionLimit(memo);
    return askOrClose(ctx, deps, memo, {
      now,
      recent: input.recent,
      isOpening: false,
      utterance,
      updates,
      userWantsToEnd: choice === "end",
      noOffer: true,
    });
  }

  // 1. 記録係（選択肢を押しただけならAIを使わない）
  let utterance: UtteranceKind = "answer";
  let updates: PointUpdate[] = matchShownChoice(memo, input.userMessage) ?? [];
  if (updates.length === 0) {
    const recorded = await deps.record(
      buildRecorderPrompt({
        set: ctx.set,
        memo,
        lastQuestion: input.lastQuestion,
        userMessage: input.userMessage,
      })
    );
    utterance = recorded.utterance;
    updates = recorded.updates.map((u) => ({
      id: u.id,
      status: u.status,
      value: u.value,
      quote: u.quote,
      missing: u.missing,
      depth: u.depth,
    }));
  }

  // 2. メモを更新し、条件に合わない柱を対象外にする
  memo = applyUpdates(memo, updates, ctx.set);
  memo = markNotApplicable(ctx.set, memo);

  // 3. 質問・それた話のときは、直前の点を1回だけ聞き直してよい
  const last = memo.lastAction;
  const retryLast =
    (utterance === "question" || utterance === "off_topic") &&
    last?.kind === "ask" &&
    updates.length === 0 &&
    (memo.points[last.pointId]?.asked ?? 0) < 2;

  return askOrClose(ctx, deps, memo, {
    now,
    recent: input.recent,
    isOpening: false,
    utterance,
    updates,
    userWantsToEnd: utterance === "end",
    forced: retryLast && last?.kind === "ask" ? last : null,
  });
}

async function askOrClose(
  ctx: EngineContext,
  deps: EngineDeps,
  memoIn: AnswerMemo,
  opts: {
    now: Date;
    recent: TurnInput["recent"];
    isOpening: boolean;
    utterance: UtteranceKind | null;
    updates: PointUpdate[];
    userWantsToEnd?: boolean;
    forced?: Extract<Action, { kind: "ask" }> | null;
    /** 続けるかを聞かずにまとめへ進む（返事を受けた直後） */
    noOffer?: boolean;
  }
): Promise<EngineResult> {
  const action =
    opts.forced ??
    planNextAction({
      set: ctx.set,
      memo: memoIn,
      now: opts.now,
      userWantsToEnd: opts.userWantsToEnd,
    });
  // 選んだ質問数が終わったら、すぐまとめずに「もう少し答えるか」を聞く
  if (
    action.kind === "summary" &&
    (action.reason === "limit" || action.reason === "done") &&
    memoIn.questionLimit != null &&
    !opts.noOffer &&
    !opts.isOpening &&
    hasMoreToAsk(ctx.set, memoIn)
  ) {
    const choices = MORE_OFFER_CHOICES[ctx.locale];
    const memo: AnswerMemo = {
      ...memoIn,
      awaitingMore: true,
      shownChoices: [],
    };
    return {
      text: MORE_OFFER_TEXTS[ctx.locale],
      quickReplies: [choices.more, choices.end],
      action,
      memo,
      nextStage: "chat",
      pointId: null,
      pillarName: null,
      utterance: opts.utterance,
      updates: opts.updates,
      remainingQuestions: 0,
      questionLimit: memo.questionLimit,
    };
  }

  let memo = recordAction(memoIn, action);

  if (action.kind === "summary") {
    memo = { ...memo, shownChoices: [] };
    return {
      text: CLOSING_TEXTS[ctx.locale],
      quickReplies: null,
      action,
      memo,
      nextStage: "summary",
      pointId: null,
      pillarName: null,
      utterance: opts.utterance,
      updates: opts.updates,
      remainingQuestions: remainingQuestionsOf(memo, true),
      questionLimit: memo.questionLimit,
    };
  }

  const found = findPoint(ctx.set, action.pointId);
  if (!found) throw new Error(`point not found: ${action.pointId}`);

  const respondTo =
    opts.utterance === "question" || opts.utterance === "off_topic"
      ? opts.utterance
      : null;
  const writerInput = {
    set: ctx.set,
    memo,
    action,
    languageName: ENGINE_LANGUAGE_NAMES[ctx.locale],
    material: ctx.material,
    background: ctx.background,
    recent: opts.recent,
    isOpening: opts.isOpening,
    respondTo,
  };

  let out = await deps.write(buildWriterPrompt(writerInput));
  let problem = checkWriterText(out.text, memo.askedTexts, ctx.locale);
  // 言語違いは回答者が読めないので、書き直しの回数制限に関係なく直してもらう
  if (
    problem &&
    (memo.rewrites < MAX_REWRITES_PER_INTERVIEW || problem === "wrong_language")
  ) {
    memo = { ...memo, rewrites: memo.rewrites + 1 };
    const retry = await deps.write(
      buildWriterPrompt({ ...writerInput, fixHint: CHECK_FIX_HINTS[problem] })
    );
    const retryProblem = checkWriterText(
      retry.text,
      memo.askedTexts,
      ctx.locale
    );
    // 直した方が良くなっていれば使う（どちらもだめなら、空でない方。言語違いよりは他の問題の方がまし）
    if (
      !retryProblem ||
      problem === "empty" ||
      (problem === "wrong_language" &&
        retryProblem !== "empty" &&
        retryProblem !== "wrong_language")
    ) {
      out = retry;
      problem = retryProblem;
    }
  }

  // 選択肢は「最初の質問」のときだけ出す。
  // 訳がうまくできていなければ、日本語なら元の文字を使い、それ以外の言語では選択肢を出さない
  // （回答者が選んだ言語以外のボタンを見せないため。回答は文字で書いてもらう）
  const choices = action.mode === "first" ? choicesOf(found.point) : [];
  const translatedOk =
    out.quick_replies !== null &&
    out.quick_replies.length === choices.length &&
    !isWrongLanguage(out.quick_replies.join(" "), ctx.locale);
  const translated = translatedOk
    ? (out.quick_replies as string[])
    : ctx.locale === "ja"
      ? choices.map((c) => c.label)
      : null;
  const shownChoices: ShownChoice[] = translated
    ? choices.map((c, i) => ({
        shown: translated[i] ?? c.label,
        label: c.label,
        fills: c.fills,
      }))
    : [];

  memo = {
    ...memo,
    shownChoices,
    askedTexts: [...memo.askedTexts, out.text.trim()],
  };

  return {
    text: out.text.trim(),
    quickReplies: shownChoices.length > 0 ? shownChoices.map((c) => c.shown) : null,
    action,
    memo,
    nextStage: "chat",
    pointId: action.pointId,
    pillarName: found.pillar.name,
    utterance: opts.utterance,
    updates: opts.updates,
    remainingQuestions: remainingQuestionsOf(memo, false),
    questionLimit: memo.questionLimit,
  };
}
