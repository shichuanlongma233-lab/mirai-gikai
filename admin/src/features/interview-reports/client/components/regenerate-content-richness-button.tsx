"use client";

import { RefreshCw } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { runSingleContentRichnessAction } from "../../server/actions/run-single-content-richness-action";

interface RegenerateContentRichnessButtonProps {
  reportId: string;
  sessionId: string;
  billId: string;
}

export function RegenerateContentRichnessButton({
  reportId,
  sessionId,
  billId,
}: RegenerateContentRichnessButtonProps) {
  const [isPending, startTransition] = useTransition();

  const handleClick = () => {
    startTransition(async () => {
      try {
        const result = await runSingleContentRichnessAction(
          reportId,
          billId,
          sessionId
        );

        if (result.success) {
          toast.success(`採点し直しました: 合計 ${result.total}`);
        } else {
          toast.error(result.error || "中身の濃さの採点に失敗しました");
        }
      } catch {
        toast.error("中身の濃さの採点に失敗しました");
      }
    });
  };

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={handleClick}
      disabled={isPending}
    >
      <RefreshCw
        className={`h-4 w-4 mr-1 ${isPending ? "animate-spin" : ""}`}
      />
      {isPending ? "採点中..." : "AIで採点し直す"}
    </Button>
  );
}
