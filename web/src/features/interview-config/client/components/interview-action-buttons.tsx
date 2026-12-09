"use client";

import { ArrowRight, MessagesSquare } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { getInterviewChatLink } from "@/features/interview-config/shared/utils/interview-links";
import { NewInterviewButton } from "@/features/interview-session/client/components/new-interview-button";
import { RestartInterviewButton } from "@/features/interview-session/client/components/restart-interview-button";
import type { LatestInterviewSession } from "@/features/interview-session/server/loaders/get-latest-interview-session";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { InterviewConsentModal } from "./interview-consent-modal";

interface InterviewActionButtonsProps {
  billId: string;
  sessionInfo: LatestInterviewSession | null;
  previewToken?: string;
}

export function InterviewActionButtons({
  billId,
  sessionInfo,
  previewToken,
}: InterviewActionButtonsProps) {
  const { t } = useI18n();
  const [showConsentModal, setShowConsentModal] = useState(false);
  const isActive = sessionInfo?.status === "active";
  const isCompleted = sessionInfo?.status === "completed";

  // 完了済みの場合：「もう一度新たに回答する」ボタン（確認ダイアログなし）
  if (isCompleted && sessionInfo?.reportId) {
    return <NewInterviewButton billId={billId} previewToken={previewToken} />;
  }

  // 進行中の場合は直接遷移
  if (isActive) {
    const chatLink = getInterviewChatLink(billId, previewToken);

    return (
      <>
        <Button
          asChild
          className="w-full bg-qa-ink text-qa-card border-2 border-qa-ink rounded-lg h-[56px] px-6 font-bold text-[18px] shadow-[3px_3px_0_0_var(--color-qa-deco)] hover:opacity-90 transition-all active:translate-x-[2px] active:translate-y-[2px] active:shadow-none flex items-center justify-center gap-4"
        >
          <Link href={chatLink as Route}>
            <MessagesSquare className="size-6" aria-hidden />
            <span>{t.lp.resume}</span>
            <ArrowRight className="size-5" />
          </Link>
        </Button>
        <RestartInterviewButton
          sessionId={sessionInfo.id}
          billId={billId}
          previewToken={previewToken}
        />
      </>
    );
  }

  // 新規の場合はモーダルを表示
  return (
    <>
      <Button
        onClick={() => setShowConsentModal(true)}
        className="w-full bg-qa-ink text-qa-card border-2 border-qa-ink rounded-lg h-[56px] px-6 font-bold text-[18px] shadow-[3px_3px_0_0_var(--color-qa-deco)] hover:opacity-90 transition-all active:translate-x-[2px] active:translate-y-[2px] active:shadow-none flex items-center justify-center gap-4"
      >
        <MessagesSquare className="size-6" aria-hidden />
        <span>{t.lp.start}</span>
        <ArrowRight className="size-5" />
      </Button>

      <InterviewConsentModal
        open={showConsentModal}
        onOpenChange={setShowConsentModal}
        billId={billId}
        previewToken={previewToken}
      />
    </>
  );
}
