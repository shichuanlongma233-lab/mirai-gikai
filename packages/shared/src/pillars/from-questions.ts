import { type PillarSet, pillarSetSchema } from "./schema";
import { validatePillarSet } from "./validate";

/**
 * 柱を取り込んでいないインタビューでも回答メモ方式で動かすため、
 * 今までの「事前に決めた質問」から柱を自動で作る。
 * 質問1つ＝聞きたい点1つ。柱は最大5本、1本に点は最大4個。
 */

/** interview_questions の行のうち、柱づくりに使う項目 */
export interface QuestionForPillars {
  id: string;
  question: string;
  question_order?: number | null;
  follow_up_guide?: string | null;
  quick_replies?: string[] | null;
}

export interface PillarMeta {
  /** トピック（資料）の名前 */
  title?: string | null;
  /** インタビューのテーマ */
  themes?: string[] | null;
  /** 目安の時間（分） */
  estimatedDuration?: number | null;
  /** 管理者が書いた「特に聞きたいこと」。調査の目的に足す */
  focusPoints?: string | null;
}

const FOCUS_MAX = 500;

/** 「特に聞きたいこと」を調査の目的（goal）の後ろに足す。空なら元のまま */
export function appendFocusPoints(
  goal: string,
  focusPoints?: string | null
): string {
  const focus = focusPoints?.replace(/\s+/g, " ").trim().slice(0, FOCUS_MAX);
  if (!focus) return goal;
  return `${goal}。特に知りたいこと: ${focus}`;
}

const MAX_PILLARS = 5;
const MAX_POINTS_PER_PILLAR = 4;
export const MAX_DERIVED_POINTS = MAX_PILLARS * MAX_POINTS_PER_PILLAR;
const NAME_LENGTH = 24;

/** 自由回答の質問で深掘りする回数の上限 */
const FREE_FOLLOW_UP_MAX = 2;
/** 深掘りのしかた（AI向けメモ）として渡す長さの上限 */
const GUIDE_MAX = 600;

/** 深掘りの質問として使える文の長さの上限 */
const FOLLOW_UP_QUESTION_MAX = 120;

/**
 * follow_up_guide から、回答者にそのまま聞ける質問文を1つ取り出す。
 * 「何を引き出すか」などAI向けの説明文しかなければ undefined
 * （説明文を「聞き方の例」として渡すと、答えと関係ない深掘りになるため）。
 */
export function followUpQuestionFrom(
  guide?: string | null
): string | undefined {
  if (!guide) return undefined;
  const sentences = guide
    .replace(/\s+/g, " ")
    .split(/(?<=[。！!？?])/)
    .map((s) => s.trim().replace(/^[「『"]+|[」』"]+$/g, "").trim());
  return sentences.find(
    (s) =>
      /[？?]$/.test(s) &&
      s.length >= 4 &&
      s.length <= FOLLOW_UP_QUESTION_MAX
  );
}

function shorten(text: string, max = NAME_LENGTH): string {
  const oneLine = text.replace(/\s+/g, " ").trim();
  return oneLine.length > max ? `${oneLine.slice(0, max)}…` : oneLine;
}

/** n 個を、なるべく同じ数ずつ k 個に分ける */
function chunkEvenly<T>(items: T[], groups: number): T[][] {
  const out: T[][] = [];
  let start = 0;
  for (let g = 0; g < groups; g++) {
    const size = Math.ceil((items.length - start) / (groups - g));
    out.push(items.slice(start, start + size));
    start += size;
  }
  return out;
}

/** 質問から柱を作る。質問がなければ null */
export function pillarSetFromQuestions(
  questions: QuestionForPillars[],
  meta: PillarMeta = {}
): PillarSet | null {
  const sorted = questions
    .filter((q) => q.question.trim().length > 0)
    .map((q, i) => ({ q, i }))
    .sort(
      (a, b) =>
        (a.q.question_order ?? a.i) - (b.q.question_order ?? b.i) || a.i - b.i
    )
    .map(({ q }) => q)
    .slice(0, MAX_DERIVED_POINTS);
  if (sorted.length === 0) return null;

  const points = sorted.map((q) => {
    const question = q.question.trim();
    const choices = [
      ...new Set((q.quick_replies ?? []).map((c) => c.trim())),
    ].filter((c) => c.length > 0);
    const ask = followUpQuestionFrom(q.follow_up_guide);
    const guide = q.follow_up_guide?.replace(/\s+/g, " ").trim().slice(0, GUIDE_MAX);
    // 自由回答は2回まで深掘りする（みらい議会の「1つの質問に2〜3問重ねる」に近づける）。
    // 選択式は、深掘りのしかたが書かれているときだけ1回
    // （ボタンを押しただけの答えに毎回「なぜ？」と聞き返さないため）
    const followUpMax =
      choices.length > 0 ? (guide ? 1 : 0) : FREE_FOLLOW_UP_MAX;
    return {
      // 質問の行idを使う（並べ替えても回答メモがずれないように）
      id: `q-${q.id}`,
      name: shorten(question),
      question,
      answeredWhen: `「${question}」に対して、回答者自身の考え・感想・事実のどれかが、具体的に1つ以上述べられている`,
      notAnsweredExamples: ["あいづちだけ（はい・そうですね など）"],
      answerType: "free" as const,
      choices,
      followUp: {
        max: followUpMax,
        ...(ask ? { ask } : {}),
        ...(guide ? { guide } : {}),
      },
    };
  });

  const groupCount = Math.min(
    MAX_PILLARS,
    Math.ceil(points.length / MAX_POINTS_PER_PILLAR)
  );
  const groups =
    points.length <= MAX_PILLARS
      ? points.map((p) => [p])
      : chunkEvenly(points, groupCount);

  const title = meta.title?.trim();
  const themes = (meta.themes ?? []).map((t) => t.trim()).filter(Boolean);
  const goal = [
    title
      ? `「${title}」について、回答者の率直な感想とその理由を聞く`
      : "資料について、回答者の率直な感想とその理由を聞く",
    themes.length > 0 ? `（テーマ: ${themes.join("、")}）` : "",
  ].join("");
  const duration = Math.min(
    60,
    Math.max(
      1,
      meta.estimatedDuration ?? Math.max(10, Math.ceil(points.length * 1.2))
    )
  );

  return pillarSetSchema.parse({
    goal: appendFocusPoints(goal, meta.focusPoints),
    audience: "資料を読んだ海外の回答者",
    durationMinutes: duration,
    pillars: groups.map((group, i) => ({
      id: `p${i + 1}`,
      name: group[0].name,
      intent:
        group.length === 1
          ? `「${group[0].question}」への答えを集める`
          : `次の質問への答えを集める: ${group.map((p) => `「${p.question}」`).join(" ")}`,
      points: group,
    })),
  });
}

/** 柱を自分で取り込まず、質問から作ったときの版（保存した柱の版は1以上） */
export const DERIVED_PILLARS_VERSION = 0;

export interface ConfigForPillars {
  question_engine: string;
  pillars: unknown;
  pillars_version: number;
}

/**
 * このインタビューを回答メモ方式で動かすときの柱と版を返す。
 * 取り込んだ柱があればそれを使い、なければ質問から作る。
 * 「今までの進め方」に戻してある設定や、質問も柱もない設定は null。
 */
export function resolveMemoPillars(
  config: ConfigForPillars | null,
  questions: QuestionForPillars[],
  meta: PillarMeta = {}
): { set: PillarSet; version: number; derived: boolean } | null {
  if (!config || config.question_engine !== "memo") return null;
  if (config.pillars) {
    const r = validatePillarSet(config.pillars);
    if (r.ok) {
      const set = { ...r.set, goal: appendFocusPoints(r.set.goal, meta.focusPoints) };
      return { set, version: config.pillars_version, derived: false };
    }
    console.error("Invalid pillars; falling back to questions:", r.issues);
  }
  const set = pillarSetFromQuestions(questions, meta);
  return set
    ? { set, version: DERIVED_PILLARS_VERSION, derived: true }
    : null;
}
