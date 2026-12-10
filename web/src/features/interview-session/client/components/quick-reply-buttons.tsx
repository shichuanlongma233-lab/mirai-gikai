"use client";

import { cn } from "@/lib/utils";

interface QuickReplyButtonsProps {
  replies: string[];
  onSelect: (reply: string) => void;
  disabled?: boolean;
  /** "start": 1画面1問の表示で、左から大きなボタンで並べる */
  align?: "end" | "start";
}

export function QuickReplyButtons({
  replies,
  onSelect,
  disabled = false,
  align = "end",
}: QuickReplyButtonsProps) {
  if (replies.length === 0) {
    return null;
  }

  const isHorizontal = replies.length >= 5;

  return (
    <div
      className={
        align === "start"
          ? "flex flex-row flex-wrap gap-3"
          : isHorizontal
            ? "flex flex-row flex-wrap justify-end gap-2 ml-auto w-[80%]"
            : "flex flex-col items-end gap-2"
      }
    >
      {replies.map((reply) => (
        <button
          key={reply}
          type="button"
          onClick={() => onSelect(reply)}
          disabled={disabled}
          className={cn(
            "px-4 py-2 text-base font-bold text-qa-ink bg-qa-card border-2 border-qa-ink rounded-md shadow-[2px_2px_0_0_var(--color-qa-ink)] hover:bg-qa-ink hover:text-qa-card transition-colors disabled:opacity-50 disabled:cursor-not-allowed animate-fade-in",
            align === "start" && "border-2 px-5 py-3 text-lg"
          )}
        >
          {reply}
        </button>
      ))}
    </div>
  );
}
