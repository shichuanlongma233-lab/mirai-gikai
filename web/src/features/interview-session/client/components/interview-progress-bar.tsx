"use client";

import { Progress } from "@/components/ui/progress";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { InterviewTimer } from "./interview-timer";

interface InterviewProgressBarProps {
  percentage: number;
  currentTopic: string | null;
  remainingMinutes?: number | null;
  /** 今の質問を含めた残りの質問数。あればバーの代わりに「あと○問」を出す */
  remainingQuestions?: number | null;
}

export function InterviewProgressBar({
  percentage,
  currentTopic,
  remainingMinutes,
  remainingQuestions,
}: InterviewProgressBarProps) {
  const { t } = useI18n();
  if (remainingQuestions != null) {
    return (
      <div className="flex items-center gap-2">
        <p
          className="shrink-0 rounded-full border-[1.5px] border-qa-ink bg-qa-card px-3.5 py-0.5 text-sm font-bold leading-[1.8] text-qa-ink"
          aria-live="polite"
        >
          {t.chat.remainingQuestions(remainingQuestions)}
        </p>
        {currentTopic && (
          <div className="inline-flex min-w-0 rounded-full bg-qa-deco px-4 py-0.5">
            <p className="min-w-0 truncate text-sm font-bold leading-[1.8] text-mirai-text">
              {currentTopic}
            </p>
          </div>
        )}
        {remainingMinutes != null && (
          <div className="ml-auto shrink-0">
            <InterviewTimer remainingMinutes={remainingMinutes} />
          </div>
        )}
      </div>
    );
  }
  return (
    <div className="rounded-[18px]">
      {(currentTopic || remainingMinutes != null) && (
        <div className="mb-3 flex items-center gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {currentTopic && (
              <div className="inline-flex max-w-full rounded-full bg-qa-deco px-4 py-0.5">
                <p className="min-w-0 truncate text-sm font-bold leading-[1.8] text-mirai-text">
                  {currentTopic}
                </p>
              </div>
            )}
          </div>
          {remainingMinutes != null && (
            <div className="ml-auto shrink-0">
              <InterviewTimer remainingMinutes={remainingMinutes} />
            </div>
          )}
        </div>
      )}
      <Progress
        value={percentage}
        className="h-[7px] rounded-full bg-mirai-progress-track [&>[data-slot=progress-indicator]]:bg-primary"
      />
    </div>
  );
}
