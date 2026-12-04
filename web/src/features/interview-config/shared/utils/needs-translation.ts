import { isWrongLanguage } from "@mirai-gikai/shared/pillars";
import type { Locale } from "@/lib/i18n/locales";

/**
 * トピックの紹介を回答者の言語へ翻訳する必要があるか。
 * タイトルと要約（なければ本文の最初）が回答者の言語で書かれていなければ翻訳する。
 * 日本語以外（英語など）で登録したトピックを、日本語を選んだ人に日本語で見せるためにも使う。
 */
export function needsTranslation(
  intro: { title: string; summary: string; content: string },
  locale: Locale
): boolean {
  const sample = [intro.title, intro.summary || intro.content.slice(0, 300)]
    .join("\n")
    .trim();
  if (!sample) return false;
  return isWrongLanguage(sample, locale);
}
