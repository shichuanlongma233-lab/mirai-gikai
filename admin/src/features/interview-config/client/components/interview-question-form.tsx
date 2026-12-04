"use client";

import type { FormEvent } from "react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { InterviewQuestionInput } from "../../shared/types";
import { arrayToText, textToArray } from "../../shared/types";

interface InterviewQuestionFormProps {
  onSubmit: (question: InterviewQuestionInput) => void;
  onCancel?: () => void;
  initialData?: InterviewQuestionInput;
  submitLabel?: string;
}

export function InterviewQuestionForm({
  onSubmit,
  onCancel,
  initialData,
  submitLabel = "追加",
}: InterviewQuestionFormProps) {
  const questionId = useId();
  const followUpGuideId = useId();
  const quickRepliesId = useId();
  const targetAudienceId = useId();
  const [question, setQuestion] = useState(initialData?.question || "");
  const [followUpGuide, setFollowUpGuide] = useState(
    initialData?.follow_up_guide || ""
  );
  const [quickRepliesText, setQuickRepliesText] = useState(
    arrayToText(initialData?.quick_replies)
  );
  const [targetAudience, setTargetAudience] = useState(
    initialData?.target_audience || ""
  );

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();

    if (!question.trim()) {
      return;
    }

    onSubmit({
      question: question.trim(),
      follow_up_guide: followUpGuide.trim() || undefined,
      quick_replies:
        quickRepliesText.trim() !== ""
          ? textToArray(quickRepliesText)
          : undefined,
      target_audience: targetAudience.trim() || undefined,
    });

    // フォームをリセット
    setQuestion("");
    setFollowUpGuide("");
    setQuickRepliesText("");
    setTargetAudience("");
  };

  const handleCancel = () => {
    if (onCancel) {
      onCancel();
    } else {
      // フォームをリセット
      setQuestion("");
      setFollowUpGuide("");
      setQuickRepliesText("");
      setTargetAudience("");
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 border rounded-lg p-4 bg-gray-50"
    >
      <div className="space-y-2">
        <Label htmlFor={questionId}>
          質問文 <span className="text-red-500">*</span>
        </Label>
        <Input
          id={questionId}
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="質問文を入力"
          required
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor={followUpGuideId}>
          深掘りのしかた（AIへのメモ・任意）
        </Label>
        <Textarea
          id={followUpGuideId}
          value={followUpGuide}
          onChange={(e) => setFollowUpGuide(e.target.value)}
          placeholder="答えをもらった後、どう詳しく聞くかをAIへのメモとして入力"
          className="min-h-[80px] resize-y"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor={quickRepliesId}>選択肢ボタン（任意）</Label>
        <Textarea
          id={quickRepliesId}
          value={quickRepliesText}
          onChange={(e) => setQuickRepliesText(e.target.value)}
          placeholder="選択肢ボタンの文字を1行に1つ入力（例：&#10;ぜひ買いたい&#10;少し興味がある&#10;あまり興味がない）"
          className="min-h-[80px] resize-y"
        />
        <p className="text-sm text-gray-500">
          各選択肢ボタンを1行ずつ入力してください
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor={targetAudienceId}>この質問をする相手（任意）</Label>
        <Textarea
          id={targetAudienceId}
          value={targetAudience}
          onChange={(e) => setTargetAudience(e.target.value)}
          placeholder="例: この分野の仕事をしている人"
          className="min-h-[60px] resize-y"
          maxLength={500}
        />
        <p className="text-sm text-gray-500">
          ここに書いた人にだけ、この質問をします（空欄なら全員に聞きます）。当てはまるかどうかはAIが会話から判断します。
        </p>
      </div>

      <div className="flex gap-2">
        <Button type="submit">{submitLabel}</Button>
        {onCancel && (
          <Button type="button" variant="outline" onClick={handleCancel}>
            キャンセル
          </Button>
        )}
      </div>
    </form>
  );
}
