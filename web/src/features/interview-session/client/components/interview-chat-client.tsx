"use client";

import { Loader2 } from "lucide-react";
import type { InterviewMode } from "@mirai-gikai/shared/interview-prompts/types";
import { useCallback, useMemo, useState } from "react";
import { getInterviewLPLink } from "@/features/interview-config/shared/utils/interview-links";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { isLoopFamilyMode } from "../../shared/utils/is-loop-family-mode";
import { SystemMessage } from "@/features/chat/client/components/system-message";
import { calcQuestionStep } from "../../shared/utils/calc-question-step";
import { useInterviewChat } from "../hooks/use-interview-chat";
import { useInterviewRating } from "../hooks/use-interview-rating";
import { useInterviewTimer } from "../hooks/use-interview-timer";
import { calcInterviewProgress } from "../utils/calc-interview-progress";
import { embedBillLink } from "../utils/embed-bill-link";
import { CardAnswerInput } from "./card-answer-input";
import { InterviewErrorDisplay } from "./interview-error-display";
import { InterviewMessage } from "./interview-message";
import { InterviewProgressBar } from "./interview-progress-bar";
import { InterviewRatingWidget } from "./interview-rating-widget";
import { InterviewSummaryInput } from "./interview-summary-input";
import { QuestionStepBar } from "./question-step-bar";
import { QuickReplyButtons } from "./quick-reply-buttons";
import { SkipActionPopover } from "./skip-action-popover";
import { TimeUpPrompt } from "./time-up-prompt";

interface InterviewChatClientProps {
  billId: string;
  billTitle: string;
  sessionId: string;
  initialMessages: Array<{
    id: string;
    role: "assistant" | "user";
    content: string;
    created_at: string;
  }>;
  mode?: InterviewMode;
  totalQuestions?: number;
  estimatedDuration?: number | null;
  sessionStartedAt?: string;
  hasRated?: boolean;
  previewToken?: string;
}

export function InterviewChatClient({
  billId,
  billTitle,
  sessionId,
  initialMessages,
  mode,
  totalQuestions,
  estimatedDuration,
  sessionStartedAt,
  hasRated,
  previewToken,
}: InterviewChatClientProps) {
  const { t } = useI18n();
  const {
    input,
    setInput,
    stage,
    messages,
    isLoading,
    error,
    object,
    streamingReportData,
    currentQuickReplies,
    streamingQuickReplies,
    canRetry,
    handleSubmit,
    handleQuickReply,
    handleRetry,
    handleResumeInterview,
  } = useInterviewChat({
    billId,
    initialMessages,
    previewToken,
  });

  const { remainingMinutes, isTimeUp } = useInterviewTimer({
    estimatedDuration,
    sessionStartedAt,
  });

  const [timeUpDismissed, setTimeUpDismissed] = useState(false);

  const progress = useMemo(
    () => calcInterviewProgress(totalQuestions, stage, messages),
    [messages, totalQuestions, stage]
  );

  const { showRating, handleRatingDismiss } = useInterviewRating({
    mode,
    progress,
    hasRated,
  });

  const billDetailLink = getInterviewLPLink(billId, previewToken);

  // 質問数を選んだインタビューは、方式に関係なく「あと○問」を出す
  const showProgressBar =
    progress !== null &&
    (isLoopFamilyMode(mode) || progress.remainingQuestions != null);
  const timerMinutes =
    remainingMinutes !== null && stage === "chat" && !timeUpDismissed
      ? remainingMinutes
      : null;
  const showTimeUpPrompt =
    isTimeUp && !timeUpDismissed && stage === "chat" && !isLoading;

  // チャット操作時にタイムアップアラートを自動非表示にする
  const dismissTimeUpIfNeeded = useCallback(() => {
    if (isTimeUp && !timeUpDismissed) {
      setTimeUpDismissed(true);
    }
  }, [isTimeUp, timeUpDismissed]);

  const handleChatSubmit = useCallback(
    (params: { text?: string }) => {
      if (params.text) {
        dismissTimeUpIfNeeded();
      }
      handleSubmit(params);
    },
    [dismissTimeUpIfNeeded, handleSubmit]
  );

  const handleChatQuickReply = useCallback(
    (text: string) => {
      dismissTimeUpIfNeeded();
      handleQuickReply(text);
    },
    [dismissTimeUpIfNeeded, handleQuickReply]
  );

  const handleSkipAction = (text: string) => {
    handleSubmit({ text });
  };

  const handleEndInterviewTimeUp = () => {
    setTimeUpDismissed(true);
    handleSubmit({
      text: t.chat.timeUpMessage,
    });
  };

  const handleContinueInterview = () => {
    setTimeUpDismissed(true);
  };

  // ストリーミング中のメッセージがすでに会話履歴に追加されているかどうか
  const isStreamingMessageCommitted =
    object &&
    messages.some((m) => m.role === "assistant" && m.content === object.text);

  // ストリーミング中のメッセージを表示するかどうか
  const showStreamingMessage = object && !isStreamingMessageCommitted;

  // メッセージ内にレポートが存在するかどうか
  const hasReport = messages.some((m) => m.report != null);

  // 最後のAIメッセージのインデックスを事前計算
  const lastAssistantIndex = messages.findLastIndex(
    (m) => m.role === "assistant"
  );

  // 1画面1問の表示：いま答える質問（ストリーミング中ならその文）
  const questionStep = calcQuestionStep(messages);
  const currentQuestionText = showStreamingMessage
    ? (object?.text ?? "")
    : lastAssistantIndex >= 0
      ? lastAssistantIndex === 0
        ? embedBillLink(messages[0].content, billTitle, billDetailLink)
        : messages[lastAssistantIndex].content
      : null;
  // 「これまでの回答」には、いま表示中の質問より前のやりとりを入れる
  const historyMessages = showStreamingMessage
    ? messages
    : messages.filter((_, index) => index !== lastAssistantIndex);
  const cardQuickReplies = isLoading
    ? streamingQuickReplies
    : currentQuickReplies;

  if (stage === "chat") {
    return (
      <div className="min-h-dvh bg-qa-paper">
        <div className="mx-auto flex w-full max-w-[880px] flex-col gap-6 px-5 pt-24 pb-12 md:px-8 md:pt-12">
          {questionStep ? (
            <QuestionStepBar step={questionStep} />
          ) : (
            showProgressBar &&
            progress && (
              <InterviewProgressBar
                percentage={progress.percentage}
                currentTopic={progress.currentTopic}
                remainingMinutes={timerMinutes}
                remainingQuestions={progress.remainingQuestions}
              />
            )
          )}

          <section
            className="flex flex-col gap-4 rounded-3xl border-2 border-qa-ink bg-white px-5 py-6 shadow-[4px_4px_0_0_var(--color-qa-ink)]"
            aria-live="polite"
          >
            {currentQuestionText === null ? (
              <div className="flex flex-col gap-3">
                <p className="text-2xl font-bold leading-[1.6] text-qa-ink">
                  {t.chat.introTitle}
                </p>
                <p className="text-lg text-qa-ink-muted">{t.chat.introBody}</p>
              </div>
            ) : (
              <SystemMessage
                message={{
                  id: "current-question",
                  role: "assistant",
                  parts: [{ type: "text", text: currentQuestionText }],
                }}
                isStreaming={!!showStreamingMessage && isLoading}
                contentClassName="text-[26px] font-bold leading-[1.65] text-qa-ink"
              />
            )}
            {isLoading && !object && (
              <p className="flex items-center gap-3 text-lg font-bold text-qa-ink-muted">
                <Loader2 className="size-6 animate-spin" aria-hidden />
                {t.chat.thinking}
              </p>
            )}
            {!isLoading && !showStreamingMessage && lastAssistantIndex >= 0 && (
              <div className="flex justify-end">
                <SkipActionPopover
                  onSelect={handleSkipAction}
                  disabled={isLoading}
                />
              </div>
            )}
          </section>

          <InterviewErrorDisplay
            error={error}
            canRetry={canRetry}
            onRetry={handleRetry}
            isRetrying={isLoading}
          />

          {cardQuickReplies.length > 0 && (
            <QuickReplyButtons
              replies={cardQuickReplies}
              onSelect={handleChatQuickReply}
              disabled={isLoading}
              align="start"
            />
          )}

          {showTimeUpPrompt && (
            <TimeUpPrompt
              onEndInterview={handleEndInterviewTimeUp}
              onContinue={handleContinueInterview}
              disabled={isLoading}
            />
          )}

          <CardAnswerInput
            input={input}
            onInputChange={setInput}
            onSubmit={handleChatSubmit}
            isResponding={isLoading}
          />

          {showRating && (
            <InterviewRatingWidget
              sessionId={sessionId}
              onDismiss={handleRatingDismiss}
            />
          )}

          {historyMessages.length > 0 && (
            <details className="group rounded-2xl border-[1.5px] border-qa-ink bg-qa-card px-5 py-4">
              <summary className="cursor-pointer list-none text-base font-bold text-qa-ink">
                {t.chat.history(
                  historyMessages.filter((m) => m.role === "user").length
                )}
              </summary>
              <div className="mt-4 flex flex-col gap-4">
                {historyMessages.map((message) => (
                  <InterviewMessage
                    key={message.id}
                    message={{
                      id: message.id,
                      role: message.role,
                      parts: [{ type: "text" as const, text: message.content }],
                    }}
                    isStreaming={false}
                  />
                ))}
              </div>
            </details>
          )}
        </div>
      </div>
    );
  }

  // まとめ画面：最後のレポートより前の会話は「これまでの回答」に畳み、
  // レポートとそれ以降（修正のやりとり）をカードに出す
  const lastReportIndex = messages.findLastIndex((m) => !!m.report);
  const reviewSplit =
    lastReportIndex >= 0 ? lastReportIndex : Math.max(messages.length - 1, 0);
  const reviewHistory = messages.slice(0, reviewSplit);
  const reviewMessages = messages.slice(reviewSplit);

  return (
    // まとめ・レポートは狭い枠でスクロールさせず、ページ全体で読めるようにする
    <div className="min-h-dvh bg-qa-paper">
      <div className="mx-auto flex w-full max-w-[760px] flex-col gap-4 px-4 pt-24 pb-10 md:pt-10">
        {/* 回答のまとめ：会話の吹き出しは折りたたみ、レポートを1枚のカードで見せる */}
        <h1 className="text-2xl font-bold leading-[1.5] text-qa-ink">
          {t.chat.reviewTitle}
        </h1>
        <p className="text-lg text-qa-ink-muted">{t.chat.reviewLead}</p>

        {reviewHistory.length > 0 && (
          <details className="group rounded-lg border-2 border-qa-ink bg-qa-card px-5 py-4">
            <summary className="cursor-pointer list-none text-base font-bold text-qa-ink">
              {t.chat.history(
                reviewHistory.filter((m) => m.role === "user").length
              )}
            </summary>
            <div className="mt-4 flex flex-col gap-4">
              {reviewHistory.map((message, index) => (
                <InterviewMessage
                  key={message.id}
                  message={{
                    id: message.id,
                    role: message.role,
                    parts: [
                      {
                        type: "text" as const,
                        text:
                          index === 0 && message.role === "assistant"
                            ? embedBillLink(
                                message.content,
                                billTitle,
                                billDetailLink
                              )
                            : message.content,
                      },
                    ],
                  }}
                  openLinksInNewTab={index === 0}
                  isStreaming={false}
                />
              ))}
            </div>
          </details>
        )}

        <section
          className="flex flex-col gap-4 rounded-3xl border-2 border-qa-ink bg-white px-5 py-6 shadow-[4px_4px_0_0_var(--color-qa-ink)]"
          aria-live="polite"
        >
          {reviewMessages.map((message) => (
            <InterviewMessage
              key={message.id}
              message={{
                id: message.id,
                role: message.role,
                parts: [{ type: "text" as const, text: message.content }],
              }}
              isStreaming={false}
              report={message.report}
            />
          ))}

          {showStreamingMessage && (
            <InterviewMessage
              key="streaming-assistant"
              message={{
                id: "streaming-assistant",
                role: "assistant",
                parts: [{ type: "text" as const, text: object.text ?? "" }],
              }}
              isStreaming={isLoading}
              report={streamingReportData}
            />
          )}

          {isLoading && !object && (
            <span className="text-lg text-qa-ink-muted">{t.chat.thinking}</span>
          )}

          <InterviewErrorDisplay
            error={error}
            canRetry={canRetry}
            onRetry={handleRetry}
            isRetrying={isLoading}
          />
        </section>

        {/* 評価ウィジェット */}
        {showRating && (
          <div className="py-2">
            <InterviewRatingWidget
              sessionId={sessionId}
              onDismiss={handleRatingDismiss}
            />
          </div>
        )}

        {/* 入力エリア */}
        <div className="sticky bottom-0 bg-qa-paper pt-2 pb-4">
          {(stage === "summary" || stage === "summary_complete") && (
            <InterviewSummaryInput
              sessionId={sessionId}
              billId={billId}
              hasReport={hasReport}
              previewToken={previewToken}
              input={input}
              onInputChange={setInput}
              onSubmit={handleSubmit}
              onResume={handleResumeInterview}
              isLoading={isLoading}
              error={error}
            />
          )}
        </div>
      </div>
    </div>
  );
}
