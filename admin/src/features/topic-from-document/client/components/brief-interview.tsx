"use client";

import { Check, ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { BriefQuestion } from "../../shared/schemas";
import type { BriefAnswer } from "../../shared/utils/brief-answers";

/**
 * 資料を読んだAIが、管理者に1問ずつたずねる画面。
 * パソコンに慣れていない人でも答えられるよう、大きな選択肢を押すだけで進める。
 */
export function BriefInterview({
  questions,
  disabled,
  onFinish,
}: {
  questions: BriefQuestion[];
  disabled?: boolean;
  onFinish: (answers: BriefAnswer[]) => void;
}) {
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<BriefAnswer[]>(() =>
    questions.map(() => ({ selected: [], note: "" }))
  );

  const question = questions[index];
  const answer = answers[index];
  const isLast = index === questions.length - 1;
  const hasAnswer = answer.selected.length > 0 || answer.note.trim() !== "";

  const update = (patch: Partial<BriefAnswer>) =>
    setAnswers((prev) =>
      prev.map((a, i) => (i === index ? { ...a, ...patch } : a))
    );

  const toggle = (choice: string) =>
    update({
      selected: answer.selected.includes(choice)
        ? answer.selected.filter((c) => c !== choice)
        : [...answer.selected, choice],
    });

  const next = () => {
    if (isLast) onFinish(answers);
    else setIndex(index + 1);
  };

  return (
    <Card>
      <CardContent className="space-y-6 py-6">
        <p className="text-base text-gray-600">
          質問 {index + 1} / {questions.length}
        </p>
        <h2 className="text-2xl font-bold leading-relaxed">
          {question.question}
        </h2>
        <p className="text-base text-gray-600">
          あてはまるものを押してください（いくつでも選べます）
        </p>

        <div className="grid gap-3 sm:grid-cols-2">
          {question.choices.map((choice) => {
            const selected = answer.selected.includes(choice);
            return (
              <Button
                key={choice}
                type="button"
                variant={selected ? "default" : "outline"}
                aria-pressed={selected}
                disabled={disabled}
                onClick={() => toggle(choice)}
                className="h-auto min-h-16 justify-start whitespace-normal px-5 py-4 text-left text-lg"
              >
                {selected && <Check className="h-5 w-5 shrink-0" />}
                {choice}
              </Button>
            );
          })}
        </div>

        <div className="space-y-2">
          <Label htmlFor={`brief-note-${index}`} className="text-base">
            ほかにあれば書いてください（書かなくても大丈夫です）
          </Label>
          <Input
            id={`brief-note-${index}`}
            value={answer.note}
            onChange={(e) => update({ note: e.target.value })}
            disabled={disabled}
            className="h-12 text-lg"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {index > 0 && (
            <Button
              type="button"
              variant="outline"
              size="lg"
              disabled={disabled}
              onClick={() => setIndex(index - 1)}
              className="h-14 px-6 text-lg"
            >
              <ChevronLeft className="h-5 w-5" />
              もどる
            </Button>
          )}
          <Button
            type="button"
            size="lg"
            disabled={disabled}
            onClick={next}
            className="h-14 px-8 text-lg"
          >
            {isLast ? (
              <>
                <Sparkles className="h-5 w-5" />
                この答えでインタビューを作る
              </>
            ) : (
              <>
                {hasAnswer ? "次へ" : "わからないので次へ"}
                <ChevronRight className="h-5 w-5" />
              </>
            )}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
