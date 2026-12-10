"use client";

import {
  DEFAULT_QUESTION_COUNT,
  parseQuestionCount,
  QUESTION_COUNT_COOKIE,
  QUESTION_COUNT_OPTIONS,
  type QuestionCount,
} from "@mirai-gikai/shared/pillars";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n/i18n-provider";

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

function readQuestionCountCookie(): QuestionCount | null {
  const hit = document.cookie
    .split("; ")
    .find((c) => c.startsWith(`${QUESTION_COUNT_COOKIE}=`));
  return parseQuestionCount(hit?.split("=")[1]);
}

function writeQuestionCountCookie(n: QuestionCount) {
  // biome-ignore lint/suspicious/noDocumentCookie: 次に開くチャット画面（サーバー）で読む
  document.cookie = `${QUESTION_COUNT_COOKIE}=${n}; path=/; max-age=${ONE_YEAR_SECONDS}; samesite=lax`;
}

/**
 * インタビューを始める前に、答える質問の数を選んでもらう。
 * 選んだ数は Cookie に残し、チャット画面で最初の質問を作るときに使う。
 */
export function QuestionCountPicker() {
  const { t } = useI18n();
  const [count, setCount] = useState<QuestionCount>(DEFAULT_QUESTION_COUNT);

  useEffect(() => {
    const saved = readQuestionCountCookie();
    if (saved) {
      setCount(saved);
    } else {
      writeQuestionCountCookie(DEFAULT_QUESTION_COUNT);
    }
  }, []);

  const choose = (n: QuestionCount) => {
    setCount(n);
    writeQuestionCountCookie(n);
  };

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="text-sm font-bold text-black mb-3">
        {t.questionCount.title}
      </legend>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {QUESTION_COUNT_OPTIONS.map((n) => {
          const selected = n === count;
          return (
            <Button
              key={n}
              type="button"
              variant="outline"
              aria-pressed={selected}
              onClick={() => choose(n)}
              className={`h-auto flex-col gap-0.5 rounded-xl py-2 ${
                selected
                  ? "border-primary bg-primary text-white hover:bg-primary hover:text-white"
                  : "border-gray-300 bg-white text-gray-800"
              }`}
            >
              <span className="text-xs font-medium">
                {t.questionCount.labels[n]}
              </span>
              <span className="text-base font-bold">
                {t.questionCount.count(n)}
              </span>
              <span className="text-xs font-medium">
                {t.questionCount.minutes(n)}
              </span>
            </Button>
          );
        })}
      </div>
      <p className="text-xs text-mirai-text-note leading-[1.6]">
        {t.questionCount.note}
      </p>
    </fieldset>
  );
}
