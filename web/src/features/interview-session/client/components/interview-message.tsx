import type { UIMessage } from "@ai-sdk/react";
import type { ComponentProps, ReactNode } from "react";
import { useMemo } from "react";
import { SystemMessage } from "@/features/chat/client/components/system-message";
import { UserMessage } from "@/features/chat/client/components/user-message";
import { InterviewSummary } from "@/features/interview-session/client/components/interview-summary";
import { useI18n } from "@/lib/i18n/i18n-provider";
import { rehypeOpenLinksInNewTab } from "@/lib/markdown/rehype-open-links-in-new-tab";
import type { InterviewReportViewData } from "../../shared/schemas";

type RehypePlugins = ComponentProps<typeof SystemMessage>["rehypePlugins"];

interface InterviewMessageProps {
  message: UIMessage;
  isStreaming?: boolean;
  report?: InterviewReportViewData | null;
  footer?: ReactNode;
  openLinksInNewTab?: boolean;
}

export function InterviewMessage({
  message,
  isStreaming = false,
  report,
  footer,
  openLinksInNewTab = false,
}: InterviewMessageProps) {
  const { t } = useI18n();
  const rehypePlugins: RehypePlugins = useMemo(
    () => (openLinksInNewTab ? [rehypeOpenLinksInNewTab] : undefined),
    [openLinksInNewTab]
  );

  if (message.role === "user") {
    return <UserMessage message={message} />;
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="relative isolate flex-1 space-y-2 overflow-hidden rounded-3xl bg-qa-card px-5 pt-4 pb-4">
        <span
          aria-hidden
          className="pointer-events-none absolute top-1 right-3 -z-10 font-qa-display text-5xl font-black leading-none text-qa-deco"
        >
          Q,
        </span>
        <span className="sr-only">AI</span>
        <SystemMessage
          message={message}
          isStreaming={isStreaming}
          rehypePlugins={rehypePlugins}
        />
        {report && (
          <div className="mt-2">
            <InterviewSummary report={report} />
            <p className="text-sm font-medium mt-2">{t.chat.reportConfirm}</p>
          </div>
        )}
      </div>
      {footer && <div className="flex justify-end">{footer}</div>}
    </div>
  );
}
