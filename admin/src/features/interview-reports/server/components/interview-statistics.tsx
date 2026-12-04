import "server-only";

import {
  CheckCircle2,
  Clock,
  DollarSign,
  Eye,
  Hourglass,
  MessageSquare,
  Star,
  Target,
  Timer,
  Users,
} from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import type { InterviewStatistics as InterviewStatisticsType } from "../../shared/types";
import {
  formatDurationSeconds,
  formatTotalDurationSeconds,
} from "../../shared/utils/format-average-duration";

interface InterviewStatisticsProps {
  statistics: InterviewStatisticsType;
}

function StatCard({
  icon,
  label,
  value,
  sub,
}: {
  icon: React.ReactNode;
  label: string;
  value: string | number;
  sub?: string;
}) {
  return (
    <Card className="py-4">
      <CardContent className="flex items-start gap-3">
        <div className="rounded-lg bg-muted p-2 text-muted-foreground">
          {icon}
        </div>
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="text-2xl font-bold tracking-tight">{value}</p>
          {sub && <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>}
        </div>
      </CardContent>
    </Card>
  );
}

function StanceBar({
  forCount,
  againstCount,
  neutralCount,
}: {
  forCount: number;
  againstCount: number;
  neutralCount: number;
}) {
  const total = forCount + againstCount + neutralCount;
  if (total === 0) {
    return <p className="text-sm text-muted-foreground">データなし</p>;
  }

  const forPct = Math.round((forCount / total) * 100);
  const againstPct = Math.round((againstCount / total) * 100);
  const neutralPct = 100 - forPct - againstPct;

  return (
    <div className="space-y-2">
      <div className="flex h-3 overflow-hidden rounded-full">
        {forPct > 0 && (
          <div className="bg-stance-for" style={{ width: `${forPct}%` }} />
        )}
        {neutralPct > 0 && (
          <div
            className="bg-stance-neutral"
            style={{ width: `${neutralPct}%` }}
          />
        )}
        {againstPct > 0 && (
          <div
            className="bg-stance-against"
            style={{ width: `${againstPct}%` }}
          />
        )}
      </div>
      <div className="flex justify-between text-xs text-muted-foreground">
        <span className="flex items-center gap-1">
          <span className="inline-block h-2 w-2 rounded-full bg-stance-for" />
          好意的 {forCount}件 ({forPct}%)
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-2 w-2 rounded-full bg-stance-neutral" />
          中立 {neutralCount}件 ({neutralPct}%)
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-2 w-2 rounded-full bg-stance-against" />
          否定的 {againstCount}件 ({againstPct}%)
        </span>
      </div>
    </div>
  );
}

function RoleDistribution({
  subjectExpert,
  workRelated,
  dailyLifeAffected,
  generalCitizen,
}: {
  subjectExpert: number;
  workRelated: number;
  dailyLifeAffected: number;
  generalCitizen: number;
}) {
  const roles = [
    { label: "専門家", count: subjectExpert, color: "bg-role-subject-expert" },
    { label: "業務関連", count: workRelated, color: "bg-role-work-related" },
    {
      label: "生活影響",
      count: dailyLifeAffected,
      color: "bg-role-daily-life-affected",
    },
    {
      label: "一般市民",
      count: generalCitizen,
      color: "bg-role-general-citizen",
    },
  ];

  const total = roles.reduce((sum, r) => sum + r.count, 0);
  if (total === 0) {
    return <p className="text-sm text-muted-foreground">データなし</p>;
  }

  return (
    <div className="space-y-1.5">
      {roles.map((role) => {
        const pct = Math.round((role.count / total) * 100);
        return (
          <div key={role.label} className="flex items-center gap-2 text-sm">
            <span
              className={`inline-block h-2 w-2 rounded-full ${role.color}`}
            />
            <span className="w-16 text-muted-foreground">{role.label}</span>
            <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden">
              <div
                className={`h-full ${role.color}`}
                style={{ width: `${pct}%` }}
              />
            </div>
            <span className="w-16 text-right text-muted-foreground">
              {role.count}件
            </span>
          </div>
        );
      })}
    </div>
  );
}

function FeedbackDistribution({
  irrelevantQuestions,
  notAligned,
  misunderstood,
  tooManyQuestions,
  other,
}: {
  irrelevantQuestions: number;
  notAligned: number;
  misunderstood: number;
  tooManyQuestions: number;
  other: number;
}) {
  const items = [
    { label: "質問が的外れ", count: irrelevantQuestions },
    { label: "話が噛み合わない", count: notAligned },
    { label: "言いたいことと違う", count: misunderstood },
    { label: "質問が多い", count: tooManyQuestions },
    { label: "その他", count: other },
  ];

  const maxCount = Math.max(...items.map((i) => i.count), 1);
  const total = items.reduce((sum, i) => sum + i.count, 0);

  if (total === 0) {
    return <p className="text-sm text-muted-foreground">データなし</p>;
  }

  return (
    <div className="space-y-1.5">
      {items.map((item) => {
        const pct = Math.round((item.count / maxCount) * 100);
        return (
          <div key={item.label} className="flex items-center gap-2 text-sm">
            <span className="w-28 text-muted-foreground shrink-0">
              {item.label}
            </span>
            <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden">
              <div
                className="h-full bg-feedback-bar rounded-full"
                style={{ width: `${pct}%` }}
              />
            </div>
            <span className="w-12 text-right text-muted-foreground">
              {item.count}件
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function InterviewStatistics({
  statistics: stats,
}: InterviewStatisticsProps) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatCard
          icon={<Users className="h-5 w-5" />}
          label="回答の数（合計）"
          value={stats.totalSessions}
        />
        <StatCard
          icon={<CheckCircle2 className="h-5 w-5" />}
          label="完了済み"
          value={stats.completedSessions}
          sub={`完了率 ${stats.completionRate.toFixed(0)}%`}
        />
        <StatCard
          icon={<Star className="h-5 w-5" />}
          label="平均満足度"
          value={stats.avgRating != null ? stats.avgRating.toFixed(2) : "-"}
          sub={stats.avgRating != null ? "5段階評価" : undefined}
        />
        <StatCard
          icon={<Target className="h-5 w-5" />}
          label="回答の中身の濃さ（平均）"
          value={
            stats.avgTotalContentRichness != null
              ? stats.avgTotalContentRichness.toFixed(1)
              : "-"
          }
          sub={stats.avgTotalContentRichness != null ? "100点満点" : undefined}
        />
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
        <StatCard
          icon={<MessageSquare className="h-5 w-5" />}
          label="やりとりの回数（平均）"
          value={
            stats.avgMessageCount != null
              ? stats.avgMessageCount.toFixed(1)
              : "-"
          }
          sub="1回答あたり"
        />
        <StatCard
          icon={<Clock className="h-5 w-5" />}
          label="かかった時間（真ん中の人）"
          value={formatDurationSeconds(stats.medianDurationSeconds)}
        />
        <StatCard
          icon={<Hourglass className="h-5 w-5" />}
          label="かかった時間の合計"
          value={formatTotalDurationSeconds(stats.totalDurationSeconds)}
          sub="途中でやめた人も含む"
        />
        <StatCard
          icon={<Timer className="h-5 w-5" />}
          label="かかった時間の合計（1時間未満の回答のみ）"
          value={formatTotalDurationSeconds(stats.totalDurationSecondsUnder1h)}
          sub="1時間以上かかった回答は除く"
        />
        <StatCard
          icon={<Eye className="h-5 w-5" />}
          label="本人の公開OK"
          value={stats.publicByUserCount}
          sub={`公開率 ${stats.publicRate.toFixed(0)}%`}
        />
        <StatCard
          icon={<DollarSign className="h-5 w-5" />}
          label="AIの利用料（合計）"
          value={`$${stats.totalCostUsd.toFixed(2)}`}
          sub={`平均 $${stats.avgCostUsd.toFixed(4)}/回答`}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card className="py-4">
          <CardContent className="space-y-3">
            <p className="text-sm font-semibold">反応の内訳</p>
            <StanceBar
              forCount={stats.stanceFor}
              againstCount={stats.stanceAgainst}
              neutralCount={stats.stanceNeutral}
            />
          </CardContent>
        </Card>

        <Card className="py-4">
          <CardContent className="space-y-3">
            <p className="text-sm font-semibold">立場の内訳</p>
            <RoleDistribution
              subjectExpert={stats.roleSubjectExpert}
              workRelated={stats.roleWorkRelated}
              dailyLifeAffected={stats.roleDailyLifeAffected}
              generalCitizen={stats.roleGeneralCitizen}
            />
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card className="py-4">
          <CardContent className="space-y-3">
            <p className="text-sm font-semibold">回答者が感じた不満の内訳</p>
            <FeedbackDistribution
              irrelevantQuestions={stats.feedbackIrrelevantQuestions}
              notAligned={stats.feedbackNotAligned}
              misunderstood={stats.feedbackMisunderstood}
              tooManyQuestions={stats.feedbackTooManyQuestions}
              other={stats.feedbackOther}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
