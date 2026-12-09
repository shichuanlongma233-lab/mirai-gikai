"use client";

import { useI18n } from "@/lib/i18n/i18n-provider";
import { cn } from "@/lib/utils";
import type { QuestionStep } from "../../shared/utils/calc-question-step";

interface QuestionStepBarProps {
  step: QuestionStep;
}

/** 1画面1問の表示の上に出す「何問目か」の区切りバー */
export function QuestionStepBar({ step }: QuestionStepBarProps) {
  const { t } = useI18n();
  const segments = Array.from({ length: step.total }, (_, i) => i);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-1.5" aria-hidden>
        {segments.map((i) => (
          <span
            key={i}
            className={cn(
              "h-2 flex-1 rounded-full",
              i < step.current ? "bg-qa-ink" : "bg-qa-ink/20"
            )}
          />
        ))}
      </div>
      <p className="text-base font-bold text-qa-ink" aria-live="polite">
        {t.chat.step(step.current, step.total)}
      </p>
    </div>
  );
}
