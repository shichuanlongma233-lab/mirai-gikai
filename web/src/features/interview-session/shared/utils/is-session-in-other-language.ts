import { isWrongLanguage } from "@mirai-gikai/shared/pillars";
import type { Locale } from "@/lib/i18n/locales";

/** 保存済みのAIの出力(JSON)から本文だけを取り出す */
function assistantText(content: string): string {
  try {
    const parsed = JSON.parse(content);
    return typeof parsed?.text === "string" ? parsed.text : content;
  } catch {
    return content;
  }
}

/**
 * 途中のインタビューが、いま回答者が選んだ言語とは別の言語で進んでいたか。
 * AIの最初の発言（あいさつと最初の質問）の文字の種類で見る。
 * 別の言語なら、続きからではなく選んだ言語で始め直すために使う。
 */
export function isSessionInOtherLanguage(
  messages: Array<{ role: string; content: string }>,
  locale: Locale
): boolean {
  const first = messages.find((m) => m.role === "assistant");
  if (!first) return false;
  return isWrongLanguage(assistantText(first.content), locale);
}
