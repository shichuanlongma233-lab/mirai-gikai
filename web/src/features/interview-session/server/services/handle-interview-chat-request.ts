import "server-only";

import {
  CLOSING_TEXTS,
  createMemo,
  type EngineResult,
  MORE_OFFER_CHOICES,
  MORE_OFFER_TEXTS,
  matchMoreChoice,
  type PillarSet,
  runTurn,
  startInterview,
} from "@mirai-gikai/shared/pillars";
import {
  convertToModelMessages,
  type LanguageModel,
  type LanguageModelUsage,
  Output,
  streamText,
} from "ai";
import { getBillById } from "@/features/bills/server/loaders/get-bill-by-id";
import { getBillByIdAdmin } from "@/features/bills/server/loaders/get-bill-by-id-admin";
import { validatePreviewToken } from "@/features/bills/server/loaders/validate-preview-token";
import type { BillWithContent } from "@/features/bills/shared/types";
import {
  isWithinDailyCostLimit,
  recordChatUsage,
} from "@/features/chat/server/services/cost-tracker";
import { ChatError, ChatErrorCode } from "@/features/chat/shared/types/errors";
import { getInterviewConfig } from "@/features/interview-config/server/loaders/get-interview-config";
import type { InterviewConfig } from "@/features/interview-config/server/loaders/get-interview-config-admin";
import { getInterviewConfigAdmin } from "@/features/interview-config/server/loaders/get-interview-config-admin";
import { getInterviewQuestions } from "@/features/interview-config/server/loaders/get-interview-questions";
import { createInterviewSession } from "@/features/interview-session/server/actions/create-interview-session";
import { getInterviewMessages } from "@/features/interview-session/server/loaders/get-interview-messages";
import { getInterviewSession } from "@/features/interview-session/server/loaders/get-interview-session";
import {
  interviewChatTextSchema,
  interviewChatWithReportSchema,
} from "@/features/interview-session/shared/schemas";
import type {
  InterviewChatRequestParams,
  InterviewMessage,
  InterviewSession,
} from "@/features/interview-session/shared/types";
import { resolveInterviewChatLoaders } from "@/features/interview-session/shared/utils/resolve-interview-chat-loaders";
import { DEFAULT_INTERVIEW_CHAT_MODEL } from "@/lib/ai/models";
import { env } from "@/lib/env";
import { buildAiLanguageInstruction } from "@/lib/i18n/ai-language-instruction";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/locales";
import { logger } from "@/lib/logger";
import { injectJsonFields } from "@/lib/stream/inject-json-fields";
import { buildSummaryModelMessages } from "../../shared/utils/build-summary-model-messages";
import { ensureTrailingUserMessage } from "../../shared/utils/ensure-trailing-user-message";
import {
  buildQuestionLimitGuidance,
  decideClassicLimit,
  readQuestionLimitState,
} from "../../shared/utils/classic-question-limit";
import { mergeMessagesWithIds } from "../../shared/utils/merge-messages-with-ids";
import {
  buildInterviewSystemPrompt,
  buildSummarySystemPrompt,
} from "../utils/build-interview-system-prompt";
import { collectAskedQuestionIds } from "../utils/interview-logic";
import { bulkModeLogic } from "../utils/interview-logic/bulk-mode";
import { loopModeLogic } from "../utils/interview-logic/loop-mode";
import { targetedModeLogic } from "../utils/interview-logic/targeted-mode";
import {
  detectCoveredQuestions,
  setCoveredInContent,
} from "./detect-covered-questions";
import {
  buildBackground,
  buildMaterial,
  buildMemoSummaryAddition,
  createEngineDeps,
  engineResultToContent,
  getMemoPillars,
  jsonTextResponse,
  loadAnswerMemo,
  resolveEngineModel,
  saveAnswerMemo,
} from "./memo-engine";
import { saveInterviewMessage } from "./save-interview-message";

// モードロジックのマップ
const modeLogicMap = {
  bulk: bulkModeLogic,
  loop: loopModeLogic,
  targeted: targetedModeLogic,
} as const;

/** テスト時にモック注入するための外部依存 */
export type InterviewChatDeps = {
  chatModel?: LanguageModel;
  summaryModel?: LanguageModel;
  /** テスト時に認証をバイパスするためのセッション取得関数 */
  getSession?: (configId: string) => Promise<InterviewSession | null>;
  /** テスト時に認証をバイパスするためのメッセージ取得関数 */
  getMessages?: (sessionId: string) => Promise<InterviewMessage[]>;
  /** テスト時にcookies依存をバイパスするための法案取得関数 */
  getBill?: (billId: string) => Promise<BillWithContent | null>;
  /** テスト時にnext/cache依存をバイパスするためのインタビュー設定取得関数 */
  getInterviewConfig?: (billId: string) => Promise<InterviewConfig | null>;
};

/**
 * インタビューチャットリクエストを処理してストリーミングレスポンスを返す
 *
 * チャットLLM自身がnext_stageを出力するため、
 * 別途ファシリテーターLLMを呼び出す必要はない。
 */
export async function handleInterviewChatRequest({
  messages,
  billId,
  currentStage,
  isRetry = false,
  previewToken,
  locale = DEFAULT_LOCALE,
  userId,
  deps,
}: InterviewChatRequestParams & {
  userId: string;
  deps?: InterviewChatDeps;
}) {
  // リクエスト単位のトレースID（同一リクエスト内のLLM呼び出しをまとめる）
  const traceId = crypto.randomUUID();

  // プレビュートークンが有効な場合のみ、非公開の議案・インタビュー設定も読める
  // 管理者用ローダーを使う。トークンがない/無効なリクエスト（＝一般公開の経路）は
  // 公開ローダーに限定し、未公開議案の本文や非公開設定へ到達させない。
  const loaders = await resolveInterviewChatLoaders({
    billId,
    previewToken,
    validate: validatePreviewToken,
    adminLoaders: {
      getInterviewConfig: getInterviewConfigAdmin,
      getBill: getBillByIdAdmin,
    },
    publicLoaders: { getInterviewConfig, getBill: getBillById },
  });

  // TTFB短縮のため、互いに依存しないDBアクセスは並列実行する。
  // 日次コスト制限チェック（fail-closed: エラー時もリクエストをブロック）と
  // インタビュー設定・法案情報の取得（テスト時はdeps経由でNext.js依存をバイパス）
  const getInterviewConfigFn =
    deps?.getInterviewConfig ?? loaders.getInterviewConfig;
  const getBillFn = deps?.getBill ?? loaders.getBill;
  const [isWithinLimit, interviewConfig, bill] = await Promise.all([
    isWithinDailyCostLimit(userId, env.chat.dailyUserCostLimitUsd),
    getInterviewConfigFn(billId),
    getBillFn(billId),
  ]);
  if (!isWithinLimit) {
    throw new ChatError(ChatErrorCode.DAILY_COST_LIMIT_REACHED);
  }

  if (!interviewConfig) {
    throw new Error("Interview config not found");
  }

  // 最新のメッセージを取得
  const lastMessage = messages[messages.length - 1];

  // 「セッション取得→ユーザーメッセージ保存→全メッセージ取得」は順序依存があるため
  // チェーンとして実行する（テスト時はdeps経由で認証をバイパス）
  const loadSessionAndMessages = async () => {
    const getSessionFn = deps?.getSession ?? getInterviewSession;
    const getMessagesFn = deps?.getMessages ?? getInterviewMessages;
    const session =
      (await getSessionFn(interviewConfig.id)) ??
      (await createInterviewSession({ interviewConfigId: interviewConfig.id }));

    // ユーザーメッセージを保存（保存後に取得することで dbMessages に最新を含める）
    if (lastMessage?.role === "user" && lastMessage.content.trim()) {
      await saveInterviewMessage({
        sessionId: session.id,
        role: "user",
        content: lastMessage.content,
        isRetry,
      });
    }

    const dbMessages = await getMessagesFn(session.id);
    return { session, dbMessages };
  };

  // 独立した事前定義質問の取得とセッション系チェーンを並列実行
  const [questions, { session, dbMessages }] = await Promise.all([
    getInterviewQuestions(interviewConfig.id),
    loadSessionAndMessages(),
  ]);

  // モードに応じたロジックを取得（DBの設定を使用）
  const mode = interviewConfig.mode;
  const logic = modeLogicMap[mode] ?? bulkModeLogic;

  // 既に聞いた質問IDを収集
  const askedQuestionIds = collectAskedQuestionIds(dbMessages);

  // クライアントから受け取ったステージで判定
  const isSummaryPhase = currentStage === "summary";

  // 回答メモ方式（柱）のインタビューは、別の進め方で1往復進める
  const memoPillars = getMemoPillars(interviewConfig, questions, bill);
  if (memoPillars && !isSummaryPhase) {
    return handleMemoChatTurn({
      set: memoPillars.set,
      version: memoPillars.version,
      interviewConfig,
      bill,
      session,
      dbMessages,
      lastUserText:
        lastMessage?.role === "user" ? lastMessage.content.trim() : "",
      locale,
      userId,
      billId,
      chatModel: deps?.chatModel,
    });
  }

  // 回答者が選んだ質問数（3/5/10問）を守る。
  // 数に達したら「もう少し答えるか」を聞き、返事に合わせて続けるかまとめる（AIは使わない）
  const lastUserText =
    lastMessage?.role === "user" ? lastMessage.content.trim() : "";
  const limitDecision = isSummaryPhase
    ? null
    : decideClassicLimit(
        readQuestionLimitState(dbMessages),
        matchMoreChoice(lastUserText)
      );
  if (limitDecision && limitDecision.kind !== "ask") {
    const choices = MORE_OFFER_CHOICES[locale];
    const content = JSON.stringify(
      limitDecision.kind === "offer"
        ? {
            text: MORE_OFFER_TEXTS[locale],
            quick_replies: [choices.more, choices.end],
            question_id: null,
            topic_title: null,
            next_stage: "chat",
            remaining_questions: 0,
            question_limit: limitDecision.limit,
            more_offer: true,
          }
        : {
            text: CLOSING_TEXTS[locale],
            quick_replies: null,
            question_id: null,
            topic_title: null,
            next_stage: "summary",
            remaining_questions: 0,
          }
    );
    await saveInterviewMessage({
      sessionId: session.id,
      role: "assistant",
      content,
    });
    return jsonTextResponse(content);
  }
  const limitFields =
    limitDecision?.kind === "ask" && limitDecision.limit != null
      ? {
          remaining_questions: limitDecision.remaining,
          question_limit: limitDecision.limit,
        }
      : {};
  const limitGuidance =
    limitDecision?.kind === "ask" &&
    limitDecision.limit != null &&
    limitDecision.remaining != null
      ? buildQuestionLimitGuidance(limitDecision.limit, limitDecision.remaining)
      : "";

  // 長めの回答で、まだ聞いていない質問の答えがすでに出ていれば「済み」にする
  // （同じことを重ねて聞いて回答者を不快にさせないため）
  const coveredIds = isSummaryPhase
    ? []
    : await detectCoveredQuestions({
        model:
          deps?.chatModel ??
          interviewConfig.chat_model ??
          DEFAULT_INTERVIEW_CHAT_MODEL,
        remainingQuestions: questions.filter(
          (q) => !askedQuestionIds.has(q.id)
        ),
        messages: dbMessages.map((m) => ({
          role: m.role,
          content:
            m.role === "assistant" ? parseAssistantText(m.content) : m.content,
        })),
        lastUserMessage:
          lastMessage?.role === "user" ? lastMessage.content : undefined,
      });
  for (const id of coveredIds) {
    askedQuestionIds.add(id);
  }

  // 次に聞くべき質問を特定（モードに応じてロジックが異なる）
  const effectiveNextQuestionId = logic.calculateNextQuestionId({
    messages: dbMessages,
    questions,
  });

  // 残り目安時間を計算（estimated_durationが設定されている場合のみ）
  const remainingMinutes = interviewConfig.estimated_duration
    ? Math.max(
        0,
        Math.ceil(
          interviewConfig.estimated_duration -
            (Date.now() - new Date(session.started_at).getTime()) / 60000
        )
      )
    : null;

  // summaryフェーズではメッセージにDBのIDをマージ
  const summaryMessages = isSummaryPhase
    ? mergeMessagesWithIds(messages, dbMessages)
    : messages;

  // システムプロンプトを構築（ステージ遷移ガイダンスを含む）
  const basePrompt = isSummaryPhase
    ? buildSummarySystemPrompt({
        bill,
        interviewConfig,
        messages: summaryMessages,
      })
    : buildInterviewSystemPrompt({
        bill,
        interviewConfig,
        questions,
        nextQuestionId: effectiveNextQuestionId,
        currentStage,
        askedQuestionIds,
        remainingMinutes,
      });
  // 回答メモ方式なら、まとめは回答メモをもとに作る
  const memoAddition = isSummaryPhase
    ? await buildMemoSummaryAddition(
        interviewConfig,
        session.id,
        questions,
        bill
      )
    : "";
  const systemPrompt =
    basePrompt +
    memoAddition +
    limitGuidance +
    buildAiLanguageInstruction(locale);

  logger.debug("System Prompt:", systemPrompt);

  // ストリーミングレスポンスを生成（LLMがnext_stageを直接出力）
  return generateStreamingResponse({
    systemPrompt,
    messages,
    sessionId: session.id,
    userId,
    billId,
    isSummaryPhase,
    chatModel: deps?.chatModel,
    summaryModel: deps?.summaryModel,
    configChatModel: interviewConfig.chat_model,
    coveredIds,
    extraFields: limitFields,
    telemetry: {
      sessionId: session.id,
      billId,
      traceId,
      stage: currentStage,
    },
  });
}

/**
 * ストリーミングレスポンスを生成
 *
 * LLMの出力スキーマにnext_stageが含まれるため、
 * 後からストリームに注入する必要はない。
 */
async function generateStreamingResponse({
  systemPrompt,
  messages,
  sessionId,
  userId,
  billId,
  isSummaryPhase,
  chatModel,
  summaryModel,
  configChatModel,
  coveredIds = [],
  extraFields = {},
  telemetry,
}: {
  systemPrompt: string;
  messages: { role: string; content: string }[];
  sessionId: string;
  userId: string;
  billId: string;
  isSummaryPhase: boolean;
  chatModel?: LanguageModel;
  summaryModel?: LanguageModel;
  configChatModel?: string | null;
  coveredIds?: string[];
  /** AIの出力JSONに足す項目（残りの質問数など）。画面と保存の両方に入れる */
  extraFields?: Record<string, unknown>;
  telemetry?: {
    sessionId: string;
    billId: string;
    traceId: string;
    stage: string;
  };
}) {
  // summaryフェーズもchatフェーズと同じモデルを使用（インタビューAIとモデルを揃える）
  const model = isSummaryPhase
    ? (summaryModel ?? configChatModel ?? DEFAULT_INTERVIEW_CHAT_MODEL)
    : (chatModel ?? configChatModel ?? DEFAULT_INTERVIEW_CHAT_MODEL);

  const modelName =
    typeof model === "string" ? model : (model.modelId ?? "unknown");

  const handleError = (error: unknown) => {
    console.error("LLM generation error:", error);
    throw new Error(
      `LLM generation failed: ${error instanceof Error ? error.message : String(error)}`
    );
  };

  const handleFinish = async (event: {
    text?: string;
    totalUsage: LanguageModelUsage;
    providerMetadata?: unknown;
  }) => {
    try {
      if (event.text) {
        await saveInterviewMessage({
          sessionId,
          role: "assistant",
          content: mergeJsonFields(
            setCoveredInContent(event.text, coveredIds),
            extraFields
          ),
        });
      }
    } catch (err) {
      console.error("Failed to save interview message:", err);
    }

    // LLM利用コストを記録
    try {
      const providerCost = extractGatewayCost(event);
      await recordChatUsage({
        userId,
        sessionId,
        promptName: isSummaryPhase ? "interview-summary" : "interview-chat",
        model: modelName,
        usage: event.totalUsage,
        costUsd: providerCost,
        metadata: {
          pageType: "interview",
          billId,
          finishReason: null,
          stepCount: 0,
        },
      });
    } catch (usageError) {
      console.error("Failed to record interview usage:", usageError);
    }
  };

  // Anthropic 系などは会話が user メッセージで終わる必要がある。
  // summary フェーズは会話履歴全文をシステムプロンプトに埋め込んでいるため、
  // 入力トークンの二重送信を避けて末尾の user メッセージ1件のみをモデルへ渡す
  // （末尾が assistant の場合はレポート作成を促す合成 user メッセージを補う）。
  // chat フェーズで末尾が assistant の場合は続行を促す user メッセージを補う。
  // いずれの合成メッセージも DB には保存しない。
  const modelMessages = isSummaryPhase
    ? buildSummaryModelMessages(messages)
    : ensureTrailingUserMessage(messages);

  const uiMessages = modelMessages.map((message) => ({
    role: message.role as "user" | "assistant",
    parts: [{ type: "text" as const, text: message.content }],
  }));

  const functionId = isSummaryPhase ? "interview-summary" : "interview-chat";

  const streamParams = {
    model,
    system: systemPrompt,
    messages: await convertToModelMessages(uiMessages),
    onError: handleError,
    onFinish: handleFinish,
    experimental_telemetry: telemetry
      ? {
          isEnabled: true as const,
          functionId,
          metadata: {
            langfuseTraceId: telemetry.traceId,
            sessionId: telemetry.sessionId,
            billId: telemetry.billId,
            stage: telemetry.stage,
          },
        }
      : undefined,
  } as const;

  try {
    let textStream: ReadableStream<string>;

    if (isSummaryPhase) {
      const result = streamText({
        ...streamParams,
        output: Output.object({ schema: interviewChatWithReportSchema }),
      });
      textStream = result.textStream;
    } else {
      const result = streamText({
        ...streamParams,
        output: Output.object({ schema: interviewChatTextSchema }),
      });
      textStream = result.textStream;
    }

    // LLMがnext_stageを直接出力するため、ストリームをそのまま返す
    // （残りの質問数などは、JSONの最後に足して返す）
    const body =
      Object.keys(extraFields).length > 0
        ? injectJsonFields(textStream, extraFields)
        : textStream.pipeThrough(new TextEncoderStream());
    return new Response(body, {
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  } catch (error) {
    handleError(error);
    throw error;
  }
}

/** 保存するJSONに項目を足す。JSONでなければそのまま */
function mergeJsonFields(
  content: string,
  fields: Record<string, unknown>
): string {
  if (Object.keys(fields).length === 0) return content;
  try {
    const parsed = JSON.parse(content);
    if (typeof parsed !== "object" || parsed === null) return content;
    return JSON.stringify({ ...parsed, ...fields });
  } catch {
    return content;
  }
}

function extractGatewayCost(event: {
  providerMetadata?: unknown;
}): number | undefined {
  const providerMetadata = event.providerMetadata;
  if (!providerMetadata || typeof providerMetadata !== "object") {
    return undefined;
  }

  const gatewayCost = (
    providerMetadata as {
      gateway?: { cost?: unknown };
    }
  ).gateway?.cost;

  const numericCost = Number(gatewayCost);

  return Number.isFinite(numericCost) ? numericCost : undefined;
}

/**
 * 回答メモ方式の1往復。
 * 記録係（AI）→ 進行係（ルール）→ 聞き手（AI）→ 最終チェック の結果を、
 * 従来と同じJSONの形で返す（画面側はそのまま読める）。
 */
async function handleMemoChatTurn({
  set,
  version,
  interviewConfig,
  bill,
  session,
  dbMessages,
  lastUserText,
  locale,
  userId,
  billId,
  chatModel,
}: {
  set: PillarSet;
  version: number;
  interviewConfig: InterviewConfig;
  bill: BillWithContent | null;
  session: InterviewSession;
  dbMessages: InterviewMessage[];
  lastUserText: string;
  locale: Locale;
  userId: string;
  billId: string;
  chatModel?: LanguageModel;
}): Promise<Response> {
  const engineDeps = createEngineDeps({
    model: resolveEngineModel(interviewConfig, chatModel),
    userId,
    sessionId: session.id,
    billId,
  });
  const ctx = {
    set,
    locale,
    material: buildMaterial(bill),
    background: buildBackground(bill),
  };
  const texts = dbMessages.map((m) => ({
    role: m.role,
    content: m.role === "assistant" ? parseAssistantText(m.content) : m.content,
  }));

  let result: EngineResult;
  const memo = await loadAnswerMemo(session.id, version);
  if (!lastUserText) {
    // 作り直しのときも、回答者が選んだ質問数は引き継ぐ
    result = await startInterview(ctx, engineDeps, {
      pillarVersion: version,
      questionLimit: memo?.questionLimit ?? null,
      focusPoints: interviewConfig.focus_points ?? null,
    });
  } else {
    const lastAssistant = [...texts]
      .reverse()
      .find((m) => m.role === "assistant");
    result = await runTurn(ctx, engineDeps, {
      // 最初の質問が従来方式で作られていたなど、メモがなければここから始める
      memo: memo ?? createMemo(set, new Date(session.started_at), version),
      userMessage: lastUserText,
      lastQuestion: lastAssistant?.content ?? "",
      recent: texts,
    });
  }

  const content = engineResultToContent(result);
  try {
    await saveInterviewMessage({
      sessionId: session.id,
      role: "assistant",
      content,
    });
    await saveAnswerMemo(session.id, result.memo);
  } catch (err) {
    console.error("Failed to save memo engine turn:", err);
  }
  return jsonTextResponse(content);
}

/** 保存済みのAIの出力(JSON)から本文だけを取り出す */
function parseAssistantText(content: string): string {
  try {
    const parsed = JSON.parse(content);
    return typeof parsed?.text === "string" ? parsed.text : content;
  } catch {
    return content;
  }
}
