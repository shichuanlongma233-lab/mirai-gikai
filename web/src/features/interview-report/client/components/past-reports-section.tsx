"use client";

import { getInterviewReportCompleteLink } from "@/features/interview-config/shared/utils/interview-links";
import type { ReportCardData } from "../../shared/components/report-card";
import { ReportCard } from "../../shared/components/report-card";
import { useI18n } from "@/lib/i18n/i18n-provider";

interface PastReportsSectionProps {
  reports: ReportCardData[];
}

export function PastReportsSection({ reports }: PastReportsSectionProps) {
  const { t } = useI18n();
  if (reports.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-col gap-4 w-full max-w-[560px]">
      <h2 className="border-b-2 border-qa-ink pb-2 text-xl font-bold text-qa-ink">
        {t.lp.pastReports}
      </h2>
      <div className="flex flex-col gap-4">
        {reports.map((report) => (
          <div
            key={report.id}
            className="border-2 border-qa-ink rounded-lg overflow-hidden shadow-[3px_3px_0_0_var(--color-qa-ink)]"
          >
            <ReportCard
              report={report}
              href={getInterviewReportCompleteLink(report.id)}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
