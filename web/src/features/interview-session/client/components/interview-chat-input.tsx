"use client";

import { SendHorizontal } from "lucide-react";
import type { ChangeEvent } from "react";
import { useEffect, useRef } from "react";
import {
  PromptInput,
  PromptInputBody,
  PromptInputError,
  PromptInputHint,
  type PromptInputMessage,
  PromptInputTextarea,
} from "@/components/ai-elements/prompt-input";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n/i18n-provider";

interface InterviewChatInputProps {
  input: string;
  onInputChange: (value: string) => void;
  onSubmit: (message: PromptInputMessage) => void;
  placeholder: string;
  isResponding: boolean;
  error?: Error | null;
  showHint?: boolean;
}

export function InterviewChatInput({
  input,
  onInputChange,
  onSubmit,
  placeholder,
  isResponding,
  error,
}: InterviewChatInputProps) {
  const { t } = useI18n();
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!input && textareaRef.current) {
      textareaRef.current.style.height = "";
    }
  }, [input]);

  const handleInputChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    onInputChange(e.target.value);

    // Auto-resize
    const textarea = e.target;
    textarea.style.height = "auto";
    textarea.style.height = `${textarea.scrollHeight}px`;
  };

  return (
    <>
      <PromptInput
        onSubmit={onSubmit}
        className="flex items-end gap-2.5 py-2 pl-4 pr-2 bg-white rounded-lg border-2 border-qa-ink divide-y-0"
      >
        <PromptInputBody className="flex-1">
          <PromptInputTextarea
            ref={textareaRef}
            onChange={handleInputChange}
            value={input}
            placeholder={placeholder}
            rows={1}
            // 返事を待っている間は書けないようにする
            disabled={isResponding}
            // 回答者はスマホでもPCでも Enter で送信（Shift+Enter で改行）。
            // 日本語・中国語・韓国語の変換確定の Enter では送らない（PromptInputTextarea 側で判定）
            submitOnEnter
            enterKeyHint="send"
            className="!min-h-0 min-w-0 wrap-anywhere text-base font-medium leading-[1.5em] tracking-[0.01em] placeholder:text-mirai-text-placeholder placeholder:font-medium placeholder:leading-[1.5em] placeholder:tracking-[0.01em] placeholder:no-underline border-none focus:ring-0 bg-transparent shadow-none !py-2 !px-0"
          />
        </PromptInputBody>
        <Button
          type="submit"
          size="icon"
          disabled={!input || isResponding}
          aria-label={t.chat.sendAlt}
          className="size-11 flex-shrink-0"
        >
          <SendHorizontal className="size-5" />
        </Button>
      </PromptInput>
      <PromptInputError status={error ? "error" : undefined} error={error} />
      {/* {showHint && <PromptInputHint />} */}
      <PromptInputHint>{t.chat.privacyWarning}</PromptInputHint>
    </>
  );
}
