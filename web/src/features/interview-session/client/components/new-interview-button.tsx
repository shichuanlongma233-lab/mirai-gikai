"use client";

import { ArrowRight } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { InterviewConsentModal } from "@/features/interview-config/client/components/interview-consent-modal";
import { useI18n } from "@/lib/i18n/i18n-provider";

interface NewInterviewButtonProps {
  billId: string;
  previewToken?: string;
}

/**
 * 回答済みのトピックにもう一度答えるボタン。
 * 始める前に質問の数を選べるよう、同意画面（質問数の選択つき）を出す。
 */
export function NewInterviewButton({
  billId,
  previewToken,
}: NewInterviewButtonProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        variant="outline"
        onClick={() => setOpen(true)}
        className="w-full bg-qa-card text-qa-ink border-2 border-qa-ink rounded-lg h-[56px] px-6 font-bold text-[18px] shadow-[3px_3px_0_0_var(--color-qa-ink)] hover:bg-white transition-all active:translate-x-[2px] active:translate-y-[2px] active:shadow-none flex items-center justify-center gap-4"
      >
        <Image
          src="/icons/messages-square-icon.svg"
          alt=""
          width={24}
          height={24}
          className="object-contain"
        />
        <span>{t.lp.newAnswer}</span>
        <ArrowRight className="size-4" />
      </Button>
      <InterviewConsentModal
        open={open}
        onOpenChange={setOpen}
        billId={billId}
        previewToken={previewToken}
      />
    </>
  );
}
