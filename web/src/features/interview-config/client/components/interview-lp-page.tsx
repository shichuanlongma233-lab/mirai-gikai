import { ArrowRight, Check } from "lucide-react";
import type { Route } from "next";
import Image from "next/image";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import { ForkNotice } from "@/components/layouts/fork-notice";
import type { BillWithContent } from "@/features/bills/shared/types";
import type { TopicIntro } from "@/features/interview-config/server/services/translate-topic-intro";
import { getInterviewDisclosureLink } from "@/features/interview-config/shared/utils/interview-links";
import { PastReportsSection } from "@/features/interview-report/client/components/past-reports-section";
import type { UserReportsResult } from "@/features/interview-report/server/loaders/get-user-reports-by-interview-config";
import { InterviewStatusBadge } from "@/features/interview-session/client/components/interview-status-badge";
import { NewInterviewButton } from "@/features/interview-session/client/components/new-interview-button";
import type { LatestInterviewSession } from "@/features/interview-session/server/loaders/get-latest-interview-session";
import { type Dictionary, getDictionary } from "@/lib/i18n/get-dictionary";
import { LanguageSwitcher } from "@/lib/i18n/language-switcher";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/locales";
import { routes } from "@/lib/routes";
import type { InterviewConfig } from "../../server/loaders/get-interview-config";
import { InterviewActionButtons } from "./interview-action-buttons";

interface InterviewLPPageProps {
  bill: BillWithContent;
  interviewConfig: InterviewConfig;
  sessionInfo: LatestInterviewSession | null;
  previewToken?: string;
  userReports?: UserReportsResult | null;
  /** 回答者が選んだ言語 */
  locale?: Locale;
  /** 回答者の言語に翻訳したトピックの紹介 */
  intro?: TopicIntro;
}

function _InterviewLPCover({
  bill,
  topicTitle,
  estimatedDuration,
  billId,
  sessionInfo,
  previewToken,
  t,
}: {
  bill: BillWithContent;
  topicTitle: string;
  estimatedDuration: number | null;
  billId: string;
  sessionInfo: LatestInterviewSession | null;
  previewToken?: string;
  t: Dictionary;
}) {
  return (
    <div className="flex w-full flex-col gap-5">
      <LanguageSwitcher className="self-end" />
      <div className="flex flex-col gap-5 overflow-hidden rounded-xl border-2 border-qa-ink bg-white p-6 text-qa-ink shadow-[5px_5px_0_0_var(--color-qa-ink)]">
        <span className="text-base font-bold tracking-wide text-qa-ink-muted">
          {t.lp.badge}
        </span>
        {bill.thumbnail_url && (
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg border-2 border-qa-ink">
            <Image
              src={bill.thumbnail_url}
              alt=""
              fill
              className="object-cover"
              sizes="(max-width: 600px) 100vw, 560px"
              priority
            />
          </div>
        )}
        <h1 className="text-[28px] font-bold leading-[1.45]">{topicTitle}</h1>
        <p className="text-lg leading-[1.7] text-qa-ink-muted">
          {t.lp.coverLead}
          {estimatedDuration !== null &&
            ` ${t.duration.minutes(estimatedDuration)}`}
        </p>
        {sessionInfo && (
          <InterviewStatusBadge
            status={sessionInfo.status}
            className="self-start"
          />
        )}
      </div>

      {sessionInfo?.status !== "completed" && (
        <div className="flex w-full flex-col gap-3">
          <InterviewActionButtons
            billId={billId}
            sessionInfo={sessionInfo}
            previewToken={previewToken}
          />
        </div>
      )}
    </div>
  );
}

function _InterviewOverviewSection({
  intro,
  t,
}: {
  intro: TopicIntro;
  t: Dictionary;
}) {
  return (
    <div className="w-full border-t-[1.5px] border-qa-ink pt-5 space-y-4">
      <h2 className="text-lg font-bold text-qa-ink leading-[1.64]">
        {t.lp.overviewTitle}
      </h2>
      <div className="space-y-4 text-[17px] font-medium text-qa-ink leading-[1.87]">
        <p>
          {t.lp.overviewBefore}
          <span className="font-bold">{intro.title}</span>
          {t.lp.overviewAfter}
        </p>
        {intro.summary && <p>{intro.summary}</p>}
        <p>{t.lp.overviewUsage}</p>
      </div>
      {intro.content && (
        <details className="group rounded-lg border-2 border-qa-ink px-6 py-3">
          <summary className="cursor-pointer list-none font-bold text-[17px] flex items-center justify-center gap-4">
            <span>{t.lp.billDetailLink}</span>
            <ArrowRight className="size-4 transition-transform group-open:rotate-90" />
          </summary>
          <div className="prose prose-sm max-w-none mt-4">
            <ReactMarkdown>{intro.content}</ReactMarkdown>
          </div>
        </details>
      )}
    </div>
  );
}

function _InterviewThemesSection({
  themes,
  t,
}: {
  themes: string[] | null | undefined;
  t: Dictionary;
}) {
  if (!themes || themes.length === 0) {
    return null;
  }

  return (
    <div className="w-full border-t-[1.5px] border-qa-ink pt-5 space-y-4">
      <h2 className="text-lg font-bold text-qa-ink leading-[1.64]">
        {t.lp.themesTitle}
      </h2>
      <div className="flex flex-col gap-3">
        {themes.map((theme) => (
          <div key={theme} className="flex gap-2">
            <Check
              className="mt-1.5 size-4 flex-shrink-0 text-qa-ink"
              aria-hidden
            />
            <span className="text-[17px] font-medium text-qa-ink leading-[1.87]">
              {theme}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function _InterviewNoticeSection({
  t,
  showContentLanguageNote,
}: {
  t: Dictionary;
  showContentLanguageNote: boolean;
}) {
  return (
    <div className="w-full border-t-[1.5px] border-qa-ink pt-5 space-y-4">
      <h2 className="text-lg font-bold text-qa-ink leading-[1.64]">
        {t.lp.noticeTitle}
      </h2>
      <div className="space-y-3 text-[15px] font-medium text-qa-ink leading-[1.69]">
        <p>{t.lp.notice1}</p>
        <p>{t.lp.notice2}</p>
        {showContentLanguageNote && <p>{t.lp.contentLanguageNote}</p>}
      </div>
    </div>
  );
}

function _InterviewDisclosureLink({
  billId,
  previewToken,
  t,
}: {
  billId: string;
  previewToken?: string;
  t: Dictionary;
}) {
  const disclosureLink = getInterviewDisclosureLink(billId, previewToken);

  return (
    <div className="w-full">
      <Link
        href={disclosureLink as Route}
        className="text-xs text-qa-ink leading-[1.83] underline underline-offset-2 hover:opacity-70 transition-opacity"
      >
        {t.lp.disclosureLink}
      </Link>
    </div>
  );
}

export function InterviewLPPage({
  bill,
  interviewConfig,
  sessionInfo,
  previewToken,
  userReports,
  locale = DEFAULT_LOCALE,
  intro,
}: InterviewLPPageProps) {
  const t = getDictionary(locale);
  // 翻訳済みの紹介が渡されなければ、登録された日本語の内容を使う
  const topicIntro: TopicIntro = intro ?? {
    title: bill.bill_content?.title ?? bill.name,
    summary: bill.bill_content?.summary ?? "",
    content: bill.bill_content?.content ?? "",
    themes: interviewConfig.themes ?? [],
  };
  return (
    <div className="flex flex-col gap-8 pb-8 bg-qa-paper">
      <div className="mx-auto grid w-full max-w-[1280px] grid-cols-1 gap-8 px-4 pt-24 md:px-8 md:pt-10 pc:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] pc:items-start pc:gap-12">
        <div className="pc:sticky pc:top-24">
          <_InterviewLPCover
            bill={bill}
            topicTitle={topicIntro.title}
            estimatedDuration={interviewConfig.estimated_duration}
            billId={bill.id}
            sessionInfo={sessionInfo}
            previewToken={previewToken}
            t={t}
          />
        </div>
        <div className="flex flex-col gap-8">
          {userReports && userReports.reports.length > 0 && (
            <PastReportsSection reports={userReports.reports} />
          )}
          {sessionInfo?.status === "completed" && sessionInfo?.reportId && (
            <div className="w-full">
              <NewInterviewButton
                billId={bill.id}
                previewToken={previewToken}
              />
            </div>
          )}
          <details className="group w-full rounded-lg border-2 border-qa-ink bg-qa-card px-5 py-4">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-lg font-bold text-qa-ink">
              {t.lp.moreInfo}
              <ArrowRight className="size-5 transition-transform group-open:rotate-90" />
            </summary>
            <div className="mt-5 flex flex-col gap-6">
              <_InterviewOverviewSection intro={topicIntro} t={t} />
              <_InterviewThemesSection themes={topicIntro.themes} t={t} />
              <_InterviewNoticeSection
                t={t}
                showContentLanguageNote={locale !== DEFAULT_LOCALE}
              />
              <_InterviewDisclosureLink
                billId={bill.id}
                previewToken={previewToken}
                t={t}
              />
            </div>
          </details>
          {!previewToken && (
            <div className="w-full">
              <Link
                href={routes.home() as Route}
                className="text-base font-bold text-qa-ink hover:underline"
              >
                {t.lp.backToList}
              </Link>
            </div>
          )}
        </div>
        <ForkNotice t={t} className="pt-4 pc:col-span-2" />
      </div>
    </div>
  );
}
