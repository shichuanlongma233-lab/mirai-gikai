import type { ReactNode } from "react";
import { I18nProvider } from "@/lib/i18n/i18n-provider";
import { LanguageChooser } from "@/lib/i18n/language-chooser";
import { getRequestLocale } from "@/lib/i18n/server";

/**
 * 回答者向け画面（AIインタビュー）は、回答者が選んだ言語で表示する。
 * 紹介ページ・チャットのどこから開いても、いちばん最初に言語選択を出す。
 */
export default async function InterviewLocaleLayout({
  children,
}: {
  children: ReactNode;
}) {
  const locale = await getRequestLocale();
  return (
    <I18nProvider locale={locale}>
      <LanguageChooser suggested={locale} />
      {children}
    </I18nProvider>
  );
}
