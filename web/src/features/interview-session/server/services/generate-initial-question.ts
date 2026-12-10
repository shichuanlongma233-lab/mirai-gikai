import "server-only";

import { startInterview } from "@mirai-gikai/shared/pillars";
import { generateText, type LanguageModel, Output } from "ai";
import { getBillByIdAdmin } from "@/features/bills/server/loaders/get-bill-by-id-admin";
import {
  isWithinDailyCostLimit,
  recordChatUsage,
} from "@/features/chat/server/services/cost-tracker";
import { getInterviewConfigAdmin } from "@/features/interview-config/server/loaders/get-interview-config-admin";
import { getInterviewQuestions } from "@/features/interview-config/server/loaders/get-interview-questions";
import { DEFAULT_INTERVIEW_CHAT_MODEL } from "@/lib/ai/models";
import { env } from "@/lib/env";
import { buildAiLanguageInstruction } from "@/lib/i18n/ai-language-instruction";
import { getDictionary } from "@/lib/i18n/get-dictionary";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/locales";
import { interviewChatTextSchema } from "../../shared/schemas";
import type { InterviewMessage } from "../../shared/types";
import { overrideInitialTopicTitle } from "../../shared/utils/override-initial-topic-title";
import { createInterviewMessage } from "../repositories/interview-session-repository";
import { buildQuestionLimitGuidance } from "../../shared/utils/classic-question-limit";
import { buildInterviewSystemPrompt } from "../utils/build-interview-system-prompt";
import {
  buildBackground,
  buildMaterial,
  createEngineDeps,
  engineResultToContent,
  getMemoPillars,
  resolveEngineModel,
  saveAnswerMemo,
} from "./memo-engine";

type GenerateInitialQuestionParams = {
  sessionId: string;
  billId: string;
  interviewConfigId: string;
  userId: string;
  /** 回答者が選んだ言語。日本語以外ならその言語で質問する */
  locale?: Locale;
  /** 回答者が選んだ質問数（選んでいなければ null） */
  questionLimit?: number | null;
  deps?: GenerateQuestionDeps;
};

/** テスト時にモック注入するための外部依存 */
export type GenerateQuestionDeps = {
  model?: LanguageModel;
};

/**
 * インタビューの最初の質問を生成して保存
 */
export async function generateInitialQuestion({
  sessionId,
  billId,
  interviewConfigId,
  userId,
  locale = DEFAULT_LOCALE,
  questionLimit = null,
  deps,
}: GenerateInitialQuestionParams): Promise<InterviewMessage | null> {
  try {
    // インタビュー設定とトピック情報を取得
    // どちらもサーバーサイドでの生成処理のため、常にAdmin用（非公開制限なし）を使用する
    const [interviewConfig, bill, questions] = await Promise.all([
      getInterviewConfigAdmin(billId),
      getBillByIdAdmin(billId),
      getInterviewQuestions(interviewConfigId),
    ]);

    if (!interviewConfig) {
      throw new Error("Interview config not found");
    }

    // 回答メモ方式（柱）なら、柱の最初の点から始める
    const memoPillars = getMemoPillars(interviewConfig, questions, bill);
    if (memoPillars) {
      try {
        const withinLimit = await isWithinDailyCostLimit(
          userId,
          env.chat.dailyUserCostLimitUsd
        );
        if (!withinLimit) {
          console.error("Daily cost limit reached for initial question");
          return null;
        }
      } catch (error) {
        console.error("Cost limit check error:", error);
        return null;
      }
      const result = await startInterview(
        {
          set: memoPillars.set,
          locale,
          material: buildMaterial(bill),
          background: buildBackground(bill),
        },
        createEngineDeps({
          model: resolveEngineModel(interviewConfig, deps?.model),
          userId,
          sessionId,
          billId,
        }),
        {
          pillarVersion: memoPillars.version,
          questionLimit,
          focusPoints: interviewConfig.focus_points ?? null,
        }
      );
      const content = overrideInitialTopicTitle(
        engineResultToContent(result),
        getDictionary(locale).chat.introTopic
      );
      const message = await createInterviewMessage({
        sessionId,
        role: "assistant",
        content,
      });
      await saveAnswerMemo(sessionId, result.memo);
      return message;
    }

    // プロンプトを構築（初期質問なので currentStage は chat、askedQuestionIds は空）
    const systemPrompt = buildInterviewSystemPrompt({
      bill,
      interviewConfig,
      questions,
      currentStage: "chat",
      askedQuestionIds: new Set(),
    });

    // インタビュー開始の指示を追加（最初の質問にはクイックリプライとquestion_idを含める）
    const firstQuestionId = questions[0]?.id;
    const billTitle = bill?.bill_content?.title ?? bill?.name ?? "このトピック";
    const enhancedSystemPrompt = `${systemPrompt}\n\n## 重要: これはインタビューの開始です。ユーザーからのメッセージはありません。事前定義質問の最初の質問から始めてください。挨拶は温かく丁寧に（2文程度）、「${billTitle}」についてのインタビューであることを明確に伝えた上で、すぐに最初の質問をしてください。最初の質問にクイックリプライが設定されている場合は、必ず quick_replies フィールドに含めてください。${firstQuestionId ? `最初の質問は ID: ${firstQuestionId} であり、レスポンスの question_id にこの値を含めてください。` : ""}${questionLimit ? buildQuestionLimitGuidance(questionLimit, questionLimit) : ""}${buildAiLanguageInstruction(locale)}`;

    // 日次コスト制限チェック（fail-closed: エラー時も生成をブロック）
    try {
      const isWithinLimit = await isWithinDailyCostLimit(
        userId,
        env.chat.dailyUserCostLimitUsd
      );
      if (!isWithinLimit) {
        console.error("Daily cost limit reached for initial question");
        return null;
      }
    } catch (error) {
      console.error("Cost limit check error:", error);
      return null;
    }

    // メッセージ履歴なしで最初の質問を生成（構造化出力）
    const occurredAt = new Date().toISOString();
    const model =
      deps?.model ?? interviewConfig.chat_model ?? DEFAULT_INTERVIEW_CHAT_MODEL;
    const result = await generateText({
      model,
      prompt: enhancedSystemPrompt,
      output: Output.object({ schema: interviewChatTextSchema }),
      experimental_telemetry: {
        isEnabled: true,
        functionId: "interview-initial-question",
        metadata: {
          sessionId,
          billId,
        },
      },
    });

    // LLM利用コストを記録
    const modelName =
      typeof model === "string" ? model : (model.modelId ?? "unknown");
    try {
      await recordChatUsage({
        userId,
        sessionId,
        promptName: "interview-initial-question",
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
    } catch (usageError) {
      console.error("Failed to record interview usage:", usageError);
    }

    const generatedText = result.text;

    if (!generatedText?.trim()) {
      console.error("Generated question is empty");
      return null;
    }

    // 初回メッセージのtopic_titleを「はじめに」に強制上書き
    // 回答者が質問数を選んでいれば、画面の「1 / 5」と以後の数え方のために入れておく
    const content = withQuestionLimit(
      overrideInitialTopicTitle(
        generatedText,
        getDictionary(locale).chat.introTopic
      ),
      questionLimit
    );

    // 生成した質問を保存
    return await createInterviewMessage({
      sessionId,
      role: "assistant",
      content,
    });
  } catch (error) {
    console.error("Failed to generate initial question:", error);
    return null;
  }
}

/** 最初の発言に、回答者が選んだ質問数を入れる（選んでいなければそのまま） */
function withQuestionLimit(content: string, limit: number | null): string {
  if (!limit) return content;
  try {
    const parsed = JSON.parse(content);
    if (typeof parsed !== "object" || parsed === null) return content;
    return JSON.stringify({
      ...parsed,
      remaining_questions: limit,
      question_limit: limit,
    });
  } catch {
    return content;
  }
}
