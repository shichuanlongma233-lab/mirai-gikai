import type { UIMessage } from "@ai-sdk/react";
import type { ComponentProps } from "react";
import { Message, MessageContent } from "@/components/ai-elements/message";
import { cn } from "@/lib/utils";
import {
  Reasoning,
  ReasoningContent,
  ReasoningTrigger,
} from "@/components/ai-elements/reasoning";
import { Response } from "@/components/ai-elements/response";
import { SUGGEST_INTERVIEW_TOOL_TYPE } from "@/features/chat/shared/constants";
import { InterviewSuggestionBanner } from "./interview-suggestion-banner";

type RehypePlugins = ComponentProps<typeof Response>["rehypePlugins"];

interface SystemMessageProps {
  message: UIMessage;
  isStreaming: boolean;
  billId?: string;
  billName?: string;
  rehypePlugins?: RehypePlugins;
  /** 文字の大きさなどを変えたいとき（1画面1問の大きな質問など） */
  contentClassName?: string;
}

export function SystemMessage({
  message,
  isStreaming,
  billId,
  billName,
  rehypePlugins,
  contentClassName,
}: SystemMessageProps) {
  const hasInterviewSuggestion = message.parts.some(
    (part) => part.type === SUGGEST_INTERVIEW_TOOL_TYPE
  );

  return (
    <Message from="assistant" className="justify-start py-0">
      <MessageContent
        variant="flat"
        className={cn(
          "text-base font-medium leading-[1.8] text-qa-ink",
          contentClassName
        )}
      >
        {message.parts.map((part, i: number) => {
          if (part.type === "text") {
            return (
              <Response
                key={`${message.id}-${i}`}
                className="break-words"
                rehypePlugins={rehypePlugins}
              >
                {part.text}
              </Response>
            );
          }
          if (part.type === "reasoning") {
            return (
              <Reasoning
                key={`${message.id}-${i}`}
                className="w-full"
                isStreaming={isStreaming && i === message.parts.length - 1}
              >
                <ReasoningTrigger />
                <ReasoningContent>{part.text}</ReasoningContent>
              </Reasoning>
            );
          }
          return null;
        })}
        {/* ツール呼び出しがテキストより先に来ても、導線は返答の描画が終わってから表示する */}
        {hasInterviewSuggestion && !isStreaming && billId && billName && (
          <InterviewSuggestionBanner billId={billId} billName={billName} />
        )}
      </MessageContent>
    </Message>
  );
}
