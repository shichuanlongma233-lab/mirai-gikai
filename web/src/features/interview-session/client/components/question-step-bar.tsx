"use client";

import { useI18n } from "@/lib/i18n/i18n-provider";
import {
  calcCoffeeFillPercent,
  type QuestionStep,
} from "../../shared/utils/calc-question-step";

interface QuestionStepBarProps {
  step: QuestionStep;
}

/**
 * 1画面1問の表示の上に出す進み具合。答えるほどカップにコーヒーがたまり、
 * いっぱいになったら終わり、と見てわかるようにする
 */
export function QuestionStepBar({ step }: QuestionStepBarProps) {
  const { t } = useI18n();
  const fill = calcCoffeeFillPercent(step);
  const remaining = step.total - step.current + 1;
  // 1問ごとの目盛り（いちばん上は縁なので描かない）
  const ticks = Array.from({ length: step.total - 1 }, (_, i) => i + 1);

  return (
    <div className="flex items-center gap-5">
      <div className="relative shrink-0 pr-4" aria-hidden>
        <div className="relative h-20 w-16 overflow-hidden rounded-b-2xl border-[3px] border-qa-ink bg-white">
          <div
            className="absolute inset-x-0 bottom-0 bg-qa-coffee transition-[height] duration-700 ease-out"
            style={{ height: `${fill}%` }}
          />
          {ticks.map((i) => (
            <span
              key={i}
              className="absolute inset-x-0 border-t border-dashed border-qa-ink/30"
              style={{ bottom: `${(i / step.total) * 100}%` }}
            />
          ))}
        </div>
        <span className="absolute top-3 right-0 h-9 w-5 rounded-r-full border-[3px] border-l-0 border-qa-ink" />
      </div>
      <div className="flex flex-col gap-1" aria-live="polite">
        <p className="text-xl font-bold text-qa-ink">
          {t.chat.step(step.current, step.total)}
        </p>
        <p className="text-base font-bold text-qa-ink-muted">
          {t.chat.remainingQuestions(remaining)}
        </p>
      </div>
    </div>
  );
}
