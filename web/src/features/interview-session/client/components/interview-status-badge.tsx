"use client";

import { cva } from "class-variance-authority";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import type { InterviewSessionStatus } from "../../server/loaders/get-latest-interview-session";
import { useI18n } from "@/lib/i18n/i18n-provider";

const interviewStatusBadgeVariants = cva(
  "inline-flex items-center justify-center gap-1.5 rounded-md border-2 border-qa-ink px-3 py-1 text-base font-bold text-qa-ink",
  {
    variants: {
      status: {
        active: "bg-qa-deco",
        completed: "bg-qa-paper",
      },
    },
  }
);

interface InterviewStatusBadgeProps {
  status: InterviewSessionStatus;
  className?: string;
}

export function InterviewStatusBadge({
  status,
  className,
}: InterviewStatusBadgeProps) {
  const { t } = useI18n();
  if (status === "none") {
    return null;
  }

  return (
    <span className={cn(interviewStatusBadgeVariants({ status }), className)}>
      {status === "completed" && <Check className="size-4" aria-hidden />}
      {t.status[status]}
    </span>
  );
}
