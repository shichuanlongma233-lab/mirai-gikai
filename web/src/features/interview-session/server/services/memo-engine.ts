import "server-only";

import {
  type AnswerMemo,
  buildMemoSummaryInstruction,
  type EngineDeps,
  type EngineResult,
  type PillarSet,
  parseMemo,
  type QuestionForPillars,
  rankOutputSchema,
  recorderOutputSchema,
  resolveMemoPillars,
  writerOutputSchema,
} from "@mirai-gikai/shared/pillars";
import { generateText, type LanguageModel, Output } from "ai";
import type { BillWithContent } from "@/features/bills/shared/types";
import { recordChatUsage } from "@/features/chat/server/services/cost-tracker";
import type { InterviewConfig } from "@/features/interview-config/server/loaders/get-interview-config-admin";
import { DEFAULT_INTERVIEW_CHAT_MODEL } from "@/lib/ai/models";
import {
  findInterviewSessionAnswerMemo,
  updateInterviewSessionAnswerMemo,
} from "../repositories/interview-session-repository";

/**
 * 回答メモ方式で動かす設定なら、柱と版を返す。
 * 柱を取り込んでいなければ、事前に決めた質問から柱を作る。
 */
export function getMemoPillars(
  config: InterviewConfig | null,
  questions: QuestionForPillars[] = [],
  bill: BillWithContent | null = null
): { set: PillarSet; version: number } | null {
  const r = resolveMemoPillars(config, questions, {
    title: bill?.bill_content?.title || bill?.name || null,
    themes: config?.themes ?? null,
    estimatedDuration: config?.estimated_duration ?? null,
    focusPoints: config?.focus_points ?? null,
  });
  return r ? { set: r.set, version: r.version } : null;
}

/** 聞き手に渡す資料の本文と背景知識 */
export { buildBackground } from "@mirai-gikai/shared/pillars";

/** 聞き手に渡す資料の要約（タイトル＋概要） */
export function buildMaterial(bill: BillWithContent | null): string {
  const title = bill?.bill_content?.title || bill?.name || "";
  const summary = bill?.bill_content?.summary || "";
  return [title, summary].filter(Boolean).join("\n").slice(0, 300);
}

/** AIの呼び出し（記録係・聞き手）を作る。使った分は利用記録に残す */
export function createEngineDeps({
  model,
  userId,
  sessionId,
  billId,
}: {
  model: LanguageModel;
  userId: string;
  sessionId: string;
  billId: string;
}): EngineDeps {
  const modelName =
    typeof model === "string" ? model : (model.modelId ?? "unknown");

  const call = async <T>(
    promptName: string,
    schema: Parameters<typeof Output.object>[0]["schema"],
    p: { system: string; prompt: string }
  ): Promise<T> => {
    const occurredAt = new Date().toISOString();
    const result = await generateText({
      model,
      system: p.system,
      prompt: p.prompt,
      output: Output.object({ schema }),
      experimental_telemetry: {
        isEnabled: true,
        functionId: promptName,
        metadata: { sessionId, billId },
      },
    });
    try {
      await recordChatUsage({
        userId,
        sessionId,
        promptName,
        model: modelName,
        usage: result.usage,
        occurredAt,
        metadata: {
          pageType: "interview",
          billId,
          finishReason: result.finishReason ?? null,
          stepCount: 0,
        },
      });
    } catch (e) {
      console.error("Failed to record memo engine usage:", e);
    }
    return result.output as T;
  };

  return {
    record: (p) => call("interview-memo-recorder", recorderOutputSchema, p),
    write: (p) => call("interview-memo-writer", writerOutputSchema, p),
    rank: (p) => call("interview-memo-rank", rankOutputSchema, p),
  };
}

export function resolveEngineModel(
  config: InterviewConfig,
  override?: LanguageModel
): LanguageModel {
  return override ?? config.chat_model ?? DEFAULT_INTERVIEW_CHAT_MODEL;
}

/** エンジンの結果を、画面が読むJSON（ストリームと同じ形）にする */
export function engineResultToContent(result: EngineResult): string {
  return JSON.stringify({
    text: result.text,
    quick_replies: result.quickReplies,
    question_id: result.pointId,
    topic_title: result.pillarName,
    next_stage: result.nextStage,
    // 画面に「あと○問」を出すため（質問数を選んでいなければ null）
    remaining_questions: result.remainingQuestions,
    question_limit: result.questionLimit,
    // 管理画面で「何を聞いたか・なぜか」を見るための記録（回答者には出ない）
    engine: {
      action: result.action,
      utterance: result.utterance,
      updates: result.updates,
    },
  });
}

export async function loadAnswerMemo(
  sessionId: string,
  version: number
): Promise<AnswerMemo | null> {
  const raw = await findInterviewSessionAnswerMemo(sessionId);
  return parseMemo(raw, version);
}

export async function saveAnswerMemo(
  sessionId: string,
  memo: AnswerMemo
): Promise<void> {
  await updateInterviewSessionAnswerMemo(sessionId, memo);
}

/** まとめ用プロンプトに足す回答メモ（メモがなければ空文字） */
export async function buildMemoSummaryAddition(
  config: InterviewConfig | null,
  sessionId: string,
  questions: QuestionForPillars[] = [],
  bill: BillWithContent | null = null
): Promise<string> {
  const pillars = getMemoPillars(config, questions, bill);
  if (!pillars) return "";
  try {
    const memo = await loadAnswerMemo(sessionId, pillars.version);
    return memo ? buildMemoSummaryInstruction(pillars.set, memo) : "";
  } catch (e) {
    console.error("Failed to load answer memo for summary:", e);
    return "";
  }
}

/** 文字列をそのまま1回で流すレスポンス（画面はストリームのJSONを読む） */
export function jsonTextResponse(content: string): Response {
  return new Response(content, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
