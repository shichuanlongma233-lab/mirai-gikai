import "server-only";

import type { Route } from "next";
import { Check } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getBillById } from "@/features/bills/server/loaders/get-bill-by-id";
import { getInterviewLPLink } from "@/features/interview-config/shared/utils/interview-links";
import { PublicStatusSection } from "@/features/interview-report/client/components/public-status-section";
import { getInterviewReportById } from "@/features/interview-report/server/loaders/get-interview-report-by-id";
import { getInterviewMessages } from "@/features/interview-session/server/loaders/get-interview-messages";
import { getAuthenticatedUser } from "@/features/interview-session/server/utils/verify-session-ownership";
import { getDictionary } from "@/lib/i18n/get-dictionary";
import { getRequestLocale } from "@/lib/i18n/server";
import { ExpertRegistrationSection } from "../../client/components/expert-registration-section";
import { ReportContent } from "../../shared/components/report-content";
import { isExpertRegistrationTargetRole } from "../../shared/utils/expert-registration-validation";
import { parseOpinions } from "../../shared/utils/format-utils";
import { countCharacters } from "../../shared/utils/report-utils";
import { getExpertRegistrationStatus } from "../loaders/get-expert-registration-status";

interface ReportCompletePageProps {
  reportId: string;
}

export async function ReportCompletePage({
  reportId,
}: ReportCompletePageProps) {
  // レポートIDから全ての情報を取得
  // 完了ページなので、所有者のみが閲覧できるように制限する
  const report = await getInterviewReportById(reportId, { onlyOwner: true });

  if (!report) {
    notFound();
  }

  const billId = report.bill_id;

  const isExpertRole = isExpertRegistrationTargetRole(report.role);
  const authResult = await getAuthenticatedUser();

  // 法案・メッセージ・有識者登録状況を並列取得
  const [bill, messages, isExpertRegistered] = await Promise.all([
    getBillById(billId),
    getInterviewMessages(report.interview_session_id),
    isExpertRole && authResult.authenticated
      ? getExpertRegistrationStatus(authResult.userId)
      : Promise.resolve(false),
  ]);

  if (!bill) {
    notFound();
  }

  const opinions = parseOpinions(report.opinions);
  const characterCount = countCharacters(messages);
  const billName = bill.bill_content?.title || bill.name;
  const t = getDictionary(await getRequestLocale());

  return (
    <div className="min-h-dvh bg-qa-paper">
      <div className="mx-auto grid w-full max-w-[1200px] grid-cols-1 gap-10 px-4 pt-24 pb-16 md:px-8 md:pt-12 pc:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] pc:items-start pc:gap-12">
        {/* 提出済みの控え（左） */}
        <section className="flex flex-col gap-5 rounded-lg border-2 border-qa-ink bg-white p-6 shadow-[5px_5px_0_0_var(--color-qa-ink)] pc:sticky pc:top-24">
          <span className="inline-flex items-center gap-1.5 self-start rounded-md border-2 border-qa-ink bg-qa-deco px-3 py-1 text-base font-bold text-qa-ink">
            <Check className="size-4" aria-hidden />
            {t.complete.stamp}
          </span>
          <div className="flex items-end justify-between gap-4">
            <h1 className="text-[26px] font-bold leading-[1.5] text-qa-ink">
              {t.complete.thanks}
            </h1>
            <Image
              src="/illustrations/drinking-coffee.svg"
              alt={t.complete.imageAlt}
              width={120}
              height={108}
              unoptimized
              className="shrink-0"
            />
          </div>
          <p className="border-t-2 border-qa-ink pt-4 text-lg leading-[1.7] text-qa-ink-muted">
            {t.complete.usage}
          </p>
          <Link
            href={getInterviewLPLink(billId) as Route}
            className="text-base font-bold text-qa-ink underline underline-offset-4"
          >
            {billName}
          </Link>
        </section>

        {/* インタビューレポート（右） */}
        <div className="flex flex-col gap-8">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b-2 border-qa-ink pb-3">
            <h2 className="text-2xl font-bold text-qa-ink">
              {t.complete.reportTitle}
            </h2>
            <PublicStatusSection
              sessionId={report.interview_session_id}
              initialIsPublic={report.is_public_by_user}
            />
          </div>

          {/* レポート本体（共通コンポーネント） */}
          <ReportContent
            reportId={reportId}
            billId={billId}
            from="complete"
            summary={report.summary}
            stance={report.stance}
            role={report.role}
            roleTitle={report.role_title}
            sessionStartedAt={report.session_started_at}
            characterCount={characterCount}
            messages={messages}
            roleDescription={report.role_description}
            opinions={opinions}
            t={t}
          >
            {/* 有識者リスト登録バナー */}
            {isExpertRole && !isExpertRegistered && (
              <ExpertRegistrationSection />
            )}
          </ReportContent>
        </div>
      </div>
    </div>
  );
}
