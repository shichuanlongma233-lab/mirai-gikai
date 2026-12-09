"use client";

import type { FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n/i18n-provider";

interface CardAnswerInputProps {
  input: string;
  onInputChange: (value: string) => void;
  onSubmit: (params: { text?: string }) => void;
  isResponding: boolean;
}

/**
 * 1画面1問の答えを書く欄。Enter は改行にして、「次へ」で送る
 * （年配の方が書きかけで送ってしまわないように）
 */
export function CardAnswerInput({
  input,
  onInputChange,
  onSubmit,
  isResponding,
}: CardAnswerInputProps) {
  const { t } = useI18n();
  const canSubmit = input.trim().length > 0 && !isResponding;

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!canSubmit) return;
    onSubmit({ text: input });
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <label htmlFor="card-answer" className="text-base font-bold text-qa-ink">
        {t.chat.answerLabel}
      </label>
      <textarea
        id="card-answer"
        value={input}
        onChange={(e) => onInputChange(e.target.value)}
        placeholder={t.chat.answerPlaceholder}
        rows={4}
        className="w-full resize-none rounded-2xl border-2 border-qa-ink bg-qa-card px-4 py-3 text-lg leading-[1.7] text-qa-ink placeholder:text-qa-ink-muted/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-qa-ink/40"
      />
      <p className="text-sm text-qa-ink-muted">{t.chat.privacyWarning}</p>
      <Button
        type="submit"
        disabled={!canSubmit}
        className="h-14 w-full rounded-full border-none bg-qa-ink text-lg font-bold text-qa-card shadow-none hover:opacity-90 active:translate-x-0 active:translate-y-0"
      >
        {t.chat.next}
      </Button>
    </form>
  );
}
