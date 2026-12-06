import { ArrowRight } from "lucide-react";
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

/** 特徴のアイコン。文言は辞書の lp.features と同じ順に対応する */
const FEATURE_ICONS: { iconSrc: string; iconSize: { w: number; h: number } }[] =
  [
    { iconSrc: "/icons/interview-ear.svg", iconSize: { w: 21, h: 29 } },
    { iconSrc: "/icons/interview-messages.svg", iconSize: { w: 33, h: 26 } },
    { iconSrc: "/icons/interview-landmark.svg", iconSize: { w: 30, h: 29 } },
  ];

function _InterviewLPHeader({ bill }: { bill: BillWithContent }) {
  // 画像が無いときは灰色の箱を出さず、ヘッダーに隠れない分の余白だけ取る
  if (!bill.thumbnail_url) {
    return <div className="h-20 md:h-6" aria-hidden />;
  }
  return (
    <div className="relative w-full h-50 md:h-80">
      <Image
        src={bill.thumbnail_url}
        alt={bill.bill_content?.title ?? bill.name}
        fill
        className="object-cover"
        sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
        priority
      />
    </div>
  );
}

function _InterviewLPHero({
  topicTitle,
  billId,
  sessionInfo,
  previewToken,
  t,
}: {
  topicTitle: string;
  billId: string;
  sessionInfo: LatestInterviewSession | null;
  previewToken?: string;
  t: Dictionary;
}) {
  return (
    <div className="flex flex-col items-center gap-6 px-4">
      <LanguageSwitcher className="self-end" />
      <div className="relative isolate mt-10 flex w-full max-w-[560px] flex-col items-center gap-3 rounded-t-[120px] rounded-b-3xl bg-qa-card px-6 pt-12 pb-6">
        <span
          aria-hidden
          className="pointer-events-none absolute top-2 right-4 -z-10 font-qa-display text-7xl font-black leading-none text-qa-deco"
        >
          Q,
        </span>
        <Image
          src="/illustrations/qa-person.svg"
          alt=""
          width={60}
          height={88}
          className="absolute -top-8 left-3"
        />
        <span className="relative -rotate-3 rounded-full border-[1.5px] border-qa-ink px-4 py-1 font-qa-hand text-sm text-qa-ink">
          {t.lp.badge}
        </span>
        <span
          aria-hidden
          className="relative font-qa-display text-7xl font-black leading-none tracking-tight text-qa-ink md:text-8xl"
        >
          Q&amp;A
        </span>
        <h1 className="relative text-xl font-bold text-center leading-[1.5] text-qa-ink">
          {t.lp.title}
        </h1>
        <p className="relative text-center text-lg font-bold leading-[1.7] text-qa-ink">
          {topicTitle}
        </p>
        {sessionInfo && <InterviewStatusBadge status={sessionInfo.status} />}
      </div>

      <div className="flex flex-col gap-4 w-full max-w-[334px] pl-4">
        {FEATURE_ICONS.map((feature, index) => (
          <div key={feature.iconSrc} className="flex items-center gap-4">
            <div className="flex-shrink-0 w-[54px] h-[54px] bg-qa-card border-[1.5px] border-qa-ink rounded-[30px] flex items-center justify-center">
              <Image
                src={feature.iconSrc}
                alt=""
                width={feature.iconSize.w}
                height={feature.iconSize.h}
              />
            </div>
            <span className="text-[15px] font-medium text-black leading-[1.73] whitespace-pre-line">
              {t.lp.features[index]}
            </span>
          </div>
        ))}
      </div>

      {sessionInfo?.status !== "completed" && (
        <div className="w-full max-w-[560px] mt-2 flex flex-col gap-3">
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
    <div className="w-full max-w-[560px] mx-auto bg-qa-card rounded-3xl p-6 space-y-4">
      <h2 className="text-[22px] font-bold text-black leading-[1.64]">
        {t.lp.overviewTitle}
      </h2>
      <div className="space-y-4 text-[15px] font-normal text-black leading-[1.87]">
        <p>
          {t.lp.overviewBefore}
          <span className="font-bold">{intro.title}</span>
          {t.lp.overviewAfter}
        </p>
        {intro.summary && <p>{intro.summary}</p>}
        <p>{t.lp.overviewUsage}</p>
      </div>
      {intro.content && (
        <details className="group rounded-full border-[1.5px] border-qa-ink px-6 py-3">
          <summary className="cursor-pointer list-none font-bold text-[15px] flex items-center justify-center gap-4">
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

function _InterviewDurationSection({
  estimatedDuration,
  t,
}: {
  estimatedDuration: number | null;
  t: Dictionary;
}) {
  const durationText =
    estimatedDuration === null ? null : t.duration.minutes(estimatedDuration);

  if (!durationText) {
    return null;
  }

  return (
    <div className="w-full max-w-[560px] mx-auto bg-qa-card rounded-3xl p-6 space-y-2">
      <h2 className="text-[22px] font-bold text-black leading-[1.64]">
        {t.lp.durationTitle}
      </h2>
      <p className="text-[22px] font-bold text-primary-accent leading-[1.64]">
        {durationText}
      </p>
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
    <div className="w-full max-w-[560px] mx-auto bg-qa-card rounded-3xl p-6 space-y-4">
      <h2 className="text-[22px] font-bold text-black leading-[1.64]">
        {t.lp.themesTitle}
      </h2>
      <div className="flex flex-col gap-3">
        {themes.map((theme) => (
          <div key={theme} className="flex gap-2">
            <div className="flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center">
              <Image
                src="/icons/check-icon.svg"
                alt=""
                width={24}
                height={24}
                className="object-contain mt-2"
              />
            </div>
            <span className="text-[15px] font-normal text-black leading-[1.87]">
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
    <div className="w-full max-w-[560px] mx-auto bg-qa-card rounded-3xl p-6 space-y-4">
      <h2 className="text-[22px] font-bold text-black leading-[1.64]">
        {t.lp.noticeTitle}
      </h2>
      <div className="space-y-3 text-[13px] font-normal text-black leading-[1.69]">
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
    <div className="w-full max-w-[560px] mx-auto">
      <Link
        href={disclosureLink as Route}
        className="text-xs text-black leading-[1.83] underline underline-offset-2 hover:opacity-70 transition-opacity"
      >
        {t.lp.disclosureLink}
      </Link>
    </div>
  );
}

function _InterviewFooterActions({
  billId,
  sessionInfo,
  previewToken,
  t,
}: {
  billId: string;
  sessionInfo: LatestInterviewSession | null;
  previewToken?: string;
  t: Dictionary;
}) {
  return (
    <div className="flex flex-col w-full max-w-[370px] mx-auto space-y-4">
      <InterviewActionButtons
        billId={billId}
        sessionInfo={sessionInfo}
        previewToken={previewToken}
      />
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
    <div className="flex flex-col gap-8 pb-8 bg-mirai-light-gradient">
      <_InterviewLPHeader bill={bill} />
      <div className="flex flex-col items-center gap-8 px-4">
        {!previewToken && (
          <div className="w-full max-w-[560px]">
            <Link
              href={routes.home() as Route}
              className="text-sm font-medium text-primary-accent hover:underline"
            >
              {t.lp.backToList}
            </Link>
          </div>
        )}
        <_InterviewLPHero
          topicTitle={topicIntro.title}
          billId={bill.id}
          sessionInfo={sessionInfo}
          previewToken={previewToken}
          t={t}
        />
        {userReports && userReports.reports.length > 0 && (
          <PastReportsSection reports={userReports.reports} />
        )}
        {sessionInfo?.status === "completed" && sessionInfo?.reportId && (
          <div className="w-full max-w-[560px]">
            <NewInterviewButton billId={bill.id} previewToken={previewToken} />
          </div>
        )}
        <_InterviewOverviewSection intro={topicIntro} t={t} />
        <_InterviewDurationSection
          estimatedDuration={interviewConfig.estimated_duration}
          t={t}
        />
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
        <_InterviewFooterActions
          billId={bill.id}
          sessionInfo={sessionInfo}
          previewToken={previewToken}
          t={t}
        />
        <ForkNotice t={t} className="pt-4" />
      </div>
    </div>
  );
}
