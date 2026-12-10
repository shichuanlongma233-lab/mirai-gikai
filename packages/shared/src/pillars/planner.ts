import type { Action, AnswerMemo } from "./memo";
import { pillarApplies, pointMemoOf, totalAsked } from "./memo";
import {
  findPoint,
  orderedPoints,
  type Pillar,
  type PillarSet,
  type Point,
} from "./schema";

/** 設定時間を超えてよい分 */
const OVERTIME_MINUTES = 3;
/** 1回のインタビューの往復の上限 */
const MAX_TURNS = 25;
/** 残りがこれより少ないと、深掘りと任意の点を省く */
const SHORT_ON_TIME_MINUTES = 2;

export interface PlanInput {
  set: PillarSet;
  memo: AnswerMemo;
  now: Date;
  /** 回答者が終わりたいと言った */
  userWantsToEnd?: boolean;
}

export function elapsedMinutes(memo: AnswerMemo, now: Date): number {
  return (now.getTime() - new Date(memo.startedAt).getTime()) / 60000;
}

/** これから最初の質問（または自分から話した点の続き）を聞く候補 */
interface Candidate {
  pillar: Pillar;
  point: Point;
  mode: "first" | "missing";
}

function nextCandidates(
  set: PillarSet,
  memo: AnswerMemo,
  shortOnTime: boolean
): Candidate[] {
  const out: Candidate[] = [];
  for (const { pillar, point } of orderedPoints(set)) {
    const pm = pointMemoOf(memo, point.id);
    if (!pillarApplies(pillar.askIf, memo)) continue;
    // 一度聞いた点は、もう一度同じことを聞かない
    if (pm.asked > 0) continue;
    // 自分から話して一部だけ埋まった点は、足りない部分だけを聞く
    if (pm.status === "partial") {
      if (!shortOnTime) out.push({ pillar, point, mode: "missing" });
      continue;
    }
    if (pm.status !== "unasked") continue;
    if (shortOnTime && (!pillar.required || !point.required)) continue;
    out.push({ pillar, point, mode: "first" });
  }
  return out;
}

/**
 * 「答えた」点をもう一度深掘りするか。
 * - 答えが浅い（理由や具体例がない）→ 深掘りする
 * - 深掘りのしかたが書かれていて、まだ1度も深掘りしていない → 答えが十分でも1回は聞く
 *   （みらい議会と同じく、答えを受けてから背景やエピソードを引き出すため）
 * 最初の質問への答えがすでに十分で、深掘りのしかたもなければ次へ進む。
 */
export function wantsDeeper(
  point: Point,
  pm: { depth: "shallow" | "enough" | null; followUps: number },
  last: Extract<Action, { kind: "ask" }>
): boolean {
  if (pm.depth === "shallow") return true;
  return (
    last.mode === "first" &&
    pm.followUps === 0 &&
    Boolean(point.followUp.guide || point.followUp.ask)
  );
}

/**
 * 残りの質問数より候補が多いときは、優先度の高いものだけ残す（聞く順は設定順のまま）。
 * 優先度: メモの priority の順（「特に聞きたいこと」に近い順）→ 必須 → 設定順
 */
export function pickByPriority<T extends Candidate>(
  candidates: T[],
  budget: number,
  priority: string[]
): T[] {
  if (candidates.length <= budget) return candidates;
  const rank = (c: T) => {
    const i = priority.indexOf(c.point.id);
    return i === -1 ? priority.length : i;
  };
  const required = (c: T) => (c.pillar.required && c.point.required ? 0 : 1);
  const keep = new Set(
    candidates
      .map((c, i) => ({ c, i }))
      .sort(
        (a, b) =>
          rank(a.c) - rank(b.c) ||
          required(a.c) - required(b.c) ||
          a.i - b.i
      )
      .slice(0, Math.max(0, budget))
      .map(({ c }) => c)
  );
  return candidates.filter((c) => keep.has(c));
}

/** 「もう少し答える」を選んだときに足す質問数 */
export const EXTRA_QUESTIONS = 3;

/**
 * 「もう少し答える」を選んだあとに聞ける深掘り。
 * 一部だけの点の続き → 浅い答えの理由 → まだ深掘りしていない点、の順。
 * 深掘りの上限は、点の設定より1回だけ多くしてよい。
 */
function deepenCandidates(
  set: PillarSet,
  memo: AnswerMemo
): Array<{ pointId: string; mode: "missing" | "reason" }> {
  const scored: Array<{
    pointId: string;
    mode: "missing" | "reason";
    rank: number;
    i: number;
  }> = [];
  orderedPoints(set).forEach(({ pillar, point }, i) => {
    if (!pillarApplies(pillar.askIf, memo)) return;
    const pm = pointMemoOf(memo, point.id);
    if (pm.followUps >= point.followUp.max + 1) return;
    if (pm.status === "partial") {
      scored.push({ pointId: point.id, mode: "missing", rank: 0, i });
    } else if (pm.status === "answered") {
      const rank = pm.depth === "shallow" ? 1 : pm.followUps === 0 ? 2 : 3;
      scored.push({ pointId: point.id, mode: "reason", rank, i });
    }
  });
  return scored
    .sort((a, b) => a.rank - b.rank || a.i - b.i)
    .map(({ pointId, mode }) => ({ pointId, mode }));
}

/** 選んだ質問数が終わったあとに、まだ聞けることがあるか（続けるかを聞いてよいか） */
export function hasMoreToAsk(set: PillarSet, memo: AnswerMemo): boolean {
  return (
    nextCandidates(set, memo, false).length > 0 ||
    deepenCandidates(set, memo).length > 0
  );
}

/** 「もう少し答える」を選んだ: 今までに聞いた数から質問数を足す */
export function extendQuestionLimit(memo: AnswerMemo): AnswerMemo {
  return {
    ...memo,
    awaitingMore: false,
    extended: true,
    questionLimit: totalAsked(memo) + EXTRA_QUESTIONS,
  };
}

/**
 * 進行係。回答メモだけを見て次の一手をルールで決める（AIは使わない）。
 * 上から順に当てはまったものを選ぶ:
 * 1. 回答者が終わりたい → まとめ
 * 2. 時間（設定+3分）か往復数（25）を超えた → まとめ
 * 3. 回答者が選んだ質問数に達した → まとめ
 * 4. 直前の点が「一部」で、深掘りの上限内 → 足りない部分を聞く
 * 5. 直前の点が「答えた」が浅いか、深掘りのしかたがあってまだ深掘りしていない
 *    （深掘りの上限内で時間もある）→ 理由や具体例を聞く
 *    （質問数が決まっているときは、残りの点を聞き終えられる余裕があるときだけ深掘りする）
 * 6. 設定順で、条件(askIf)に合う点のうち、
 *    自分から話して「一部」になった点 → 足りない部分 / まだの点 → 最初の質問
 *    （質問数が足りなければ、優先度の高い点だけを聞く）
 * 7. 「もう少し答える」を選んだあとなら、深掘りを聞く
 * 8. 残りなし → まとめ
 * （「もう少し答える」を選んだあとは、時間では打ち切らない）
 */
export function planNextAction({
  set,
  memo,
  now,
  userWantsToEnd,
}: PlanInput): Action {
  if (userWantsToEnd) return { kind: "summary", reason: "user_end" };

  const elapsed = elapsedMinutes(memo, now);
  if (
    memo.turns >= MAX_TURNS ||
    (!memo.extended && elapsed > set.durationMinutes + OVERTIME_MINUTES)
  ) {
    return { kind: "summary", reason: "time" };
  }
  const shortOnTime =
    !memo.extended && set.durationMinutes - elapsed < SHORT_ON_TIME_MINUTES;

  const limit = memo.questionLimit;
  const budget = limit == null ? Number.POSITIVE_INFINITY : limit - totalAsked(memo);
  if (budget <= 0) return { kind: "summary", reason: "limit" };

  const candidates = nextCandidates(set, memo, shortOnTime);
  // 深掘りしても、残りの点を聞く分の質問数が残るか
  const canFollowUp = budget > candidates.length;

  const last = memo.lastAction;
  if (last?.kind === "ask" && !shortOnTime && canFollowUp) {
    const found = findPoint(set, last.pointId);
    const pm = pointMemoOf(memo, last.pointId);
    if (found && pm.followUps < found.point.followUp.max) {
      if (pm.status === "partial") {
        return { kind: "ask", pointId: last.pointId, mode: "missing" };
      }
      if (pm.status === "answered" && wantsDeeper(found.point, pm, last)) {
        return { kind: "ask", pointId: last.pointId, mode: "reason" };
      }
    }
  }

  const next = pickByPriority(candidates, budget, memo.priority)[0];
  if (next) return { kind: "ask", pointId: next.point.id, mode: next.mode };

  if (memo.extended) {
    const deeper = deepenCandidates(set, memo)[0];
    if (deeper) return { kind: "ask", ...deeper };
  }

  return { kind: "summary", reason: "done" };
}

/** 決めた一手をメモに記録する（元のメモは変えない） */
export function recordAction(memo: AnswerMemo, action: Action): AnswerMemo {
  const next: AnswerMemo = structuredClone(memo);
  next.lastAction = action;
  if (action.kind === "ask") {
    const pm = pointMemoOf(next, action.pointId);
    next.points[action.pointId] = {
      ...pm,
      asked: pm.asked + 1,
      followUps: action.mode === "first" ? pm.followUps : pm.followUps + 1,
    };
  }
  return next;
}
