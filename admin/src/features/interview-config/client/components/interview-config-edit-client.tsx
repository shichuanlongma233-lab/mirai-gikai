"use client";

import type { PromptOverridesByMode } from "@mirai-gikai/shared/interview-prompts/sections";
import type { InterviewMode } from "@mirai-gikai/shared/interview-prompts/types";
import { useRouter } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { routes } from "@/lib/routes";
import { saveInterviewQuestions } from "../../server/actions/save-interview-questions";
import {
  createInterviewConfig,
  updateInterviewConfig,
} from "../../server/actions/upsert-interview-config";
import type {
  InterviewConfig,
  InterviewQuestion,
  InterviewQuestionInput,
} from "../../shared/types";
import { ConfigGenerationChat } from "./config-generation-chat";
import { InterviewConfigForm } from "./interview-config-form";
import { InterviewQuestionList } from "./interview-question-list";
import { PillarsPanel } from "./pillars-panel";

interface InterviewConfigEditClientProps {
  billId: string;
  config: InterviewConfig | null;
  questions: InterviewQuestion[];
  initialName?: string | null;
}

export function InterviewConfigEditClient({
  billId,
  config: initialConfig,
  questions,
  initialName,
}: InterviewConfigEditClientProps) {
  const router = useRouter();
  const [configId, setConfigId] = useState<string | undefined>(
    initialConfig?.id
  );
  const [aiGeneratedThemes, setAiGeneratedThemes] = useState<string[] | null>(
    null
  );
  const [aiGeneratedQuestions, setAiGeneratedQuestions] = useState<
    InterviewQuestionInput[] | null
  >(null);

  // フォームの値を取得するためのref
  const getFormValuesRef = useRef<
    | (() => {
        name: string;
        mode: string;
        themes: string[];
        chat_model: string | null;
        estimated_duration: number | null;
        prompt_overrides: PromptOverridesByMode;
        focus_points: string | null;
      })
    | null
  >(null);
  // 質問一覧の現在値を取得するための ref（シミュレーション機能で使用）
  const getQuestionsRef = useRef<(() => InterviewQuestionInput[]) | null>(null);

  // 新規config 作成の race condition 対策。
  // state (configId) は setConfigId 後の render を待つため、in-flight の
  // 作成リクエストと作成済み ID を ref で同期的に共有する。
  const createdConfigIdRef = useRef<string | undefined>(initialConfig?.id);
  const createConfigPromiseRef = useRef<Promise<string | null> | null>(null);

  /** 新規configを即時作成する（テーマ未確定でも質問を保存できるようにするため） */
  const createConfigIfNeeded = useCallback(
    async (themes: string[]): Promise<string | null> => {
      // 既に作成済みならそれを返す
      if (createdConfigIdRef.current) return createdConfigIdRef.current;
      // 作成中なら同じ Promise を共有（concurrent呼び出しの重複作成防止）
      if (createConfigPromiseRef.current) return createConfigPromiseRef.current;

      const promise = (async () => {
        try {
          const formValues = getFormValuesRef.current?.();
          const result = await createInterviewConfig(billId, {
            name: formValues?.name || "AIが作った設定",
            status: "closed",
            mode: (formValues?.mode as InterviewMode) || "loop",
            themes,
            chat_model: formValues?.chat_model || null,
            estimated_duration: formValues?.estimated_duration ?? null,
            prompt_overrides: formValues?.prompt_overrides,
            focus_points: formValues?.focus_points ?? null,
          });
          if (!result.success) {
            toast.error(result.error || "設定の作成に失敗しました");
            return null;
          }
          const newConfigId = result.data.id;
          createdConfigIdRef.current = newConfigId;
          setConfigId(newConfigId);
          toast.success("インタビュー設定を自動作成しました");
          window.history.replaceState(
            null,
            "",
            routes.billInterviewEdit(billId, newConfigId)
          );
          return newConfigId;
        } finally {
          // 失敗時は再試行できるように、未作成なら promise 参照を解放
          if (!createdConfigIdRef.current) {
            createConfigPromiseRef.current = null;
          }
        }
      })();
      createConfigPromiseRef.current = promise;
      return promise;
    },
    [billId]
  );

  // 質問確定時: configがなければ先に作成してから質問を保存する（テーマ未確定でもOK）
  const handleQuestionsConfirmed = useCallback(
    async (confirmedQuestions: InterviewQuestionInput[]) => {
      const targetConfigId = await createConfigIfNeeded([]);
      if (!targetConfigId) return;

      const result = await saveInterviewQuestions(
        targetConfigId,
        confirmedQuestions
      );
      if (result.success) {
        setAiGeneratedQuestions(confirmedQuestions);
        toast.success(`${confirmedQuestions.length}件の質問を保存しました`);
        router.refresh();
      } else {
        toast.error(result.error || "質問の保存に失敗しました");
      }
    },
    [createConfigIfNeeded, router]
  );

  // テーマ確定時: configがなければ作成、あれば更新
  const handleThemesConfirmed = useCallback(
    async (themes: string[]) => {
      // ref を優先して参照することで、state 更新待ちの間に二重作成されるのを防ぐ
      const targetConfigId = await createConfigIfNeeded(themes);
      if (!targetConfigId) return;

      // 既存 / 直前に作成済みだった場合はテーマを上書き更新（create は themes=[] で呼ばれる場合がある）
      // create と同じフォールバックを使って、未入力時に name/mode が空で上書きされるのを防ぐ。
      const formValues = getFormValuesRef.current?.();
      const result = await updateInterviewConfig(targetConfigId, {
        name: formValues?.name || initialConfig?.name || "AIが作った設定",
        status: initialConfig?.status || "closed",
        mode:
          (formValues?.mode as InterviewMode) || initialConfig?.mode || "loop",
        themes,
        chat_model: formValues?.chat_model ?? initialConfig?.chat_model ?? null,
        estimated_duration:
          formValues?.estimated_duration ??
          initialConfig?.estimated_duration ??
          null,
        // 取得できないときは undefined のまま送り、保存済みの文面を残す
        prompt_overrides: formValues?.prompt_overrides,
        // 取得できないときは undefined のまま送り、保存済みの値を残す
        focus_points: formValues?.focus_points,
      });
      if (result.success) {
        setAiGeneratedThemes(themes);
      } else {
        toast.error(result.error || "テーマの更新に失敗しました");
      }
    },
    [createConfigIfNeeded, initialConfig]
  );

  return (
    // AI模擬インタビュー（シミュレーション）タブは市場調査では使わないため削除し、設定編集のみ表示する
    <Tabs defaultValue="edit" className="w-full">
      <TabsContent
        value="edit"
        forceMount
        className="mt-4 data-[state=inactive]:hidden"
      >
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* 左カラム: フォーム */}
          <div className="space-y-6">
            <InterviewConfigForm
              billId={billId}
              config={initialConfig}
              aiGeneratedThemes={aiGeneratedThemes}
              onAiThemesApplied={() => setAiGeneratedThemes(null)}
              getFormValuesRef={getFormValuesRef}
              initialName={initialName}
            />
            {configId ? (
              <InterviewQuestionList
                interviewConfigId={configId}
                questions={questions}
                aiGeneratedQuestions={aiGeneratedQuestions}
                onAiQuestionsApplied={() => setAiGeneratedQuestions(null)}
                getQuestionsRef={getQuestionsRef}
              />
            ) : (
              aiGeneratedQuestions &&
              aiGeneratedQuestions.length > 0 && (
                <AiQuestionsPreview questions={aiGeneratedQuestions} />
              )
            )}
            {configId && (
              <PillarsPanel
                configId={configId}
                savedPillars={initialConfig?.pillars ?? null}
                savedVersion={initialConfig?.pillars_version ?? 0}
                engine={
                  initialConfig?.question_engine === "memo" ? "memo" : "classic"
                }
              />
            )}
          </div>

          {/* 右カラム: AI 設定生成チャット */}
          <div>
            <ConfigGenerationChat
              billId={billId}
              configId={configId}
              existingThemes={initialConfig?.themes ?? undefined}
              existingQuestions={questions.map((q) => ({
                question: q.question,
                follow_up_guide: q.follow_up_guide ?? undefined,
                quick_replies: q.quick_replies ?? undefined,
              }))}
              onQuestionsConfirmed={handleQuestionsConfirmed}
              onThemesConfirmed={handleThemesConfirmed}
              getFocusPoints={() =>
                getFormValuesRef.current?.()?.focus_points ??
                initialConfig?.focus_points
              }
            />
          </div>
        </div>
      </TabsContent>
    </Tabs>
  );
}

/** 新規作成時のAI生成質問プレビュー */
function AiQuestionsPreview({
  questions,
}: {
  questions: InterviewQuestionInput[];
}) {
  return (
    <Card>
      <CardContent className="space-y-4">
        <div>
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold">
              AIが作った質問の下書き ({questions.length}件)
            </h3>
          </div>
          <p className="text-sm text-amber-700 bg-amber-50 p-3 rounded mb-4">
            設定を保存すると、以下の質問が登録されます。
          </p>
          <div className="space-y-3">
            {questions.map((question, index) => (
              <Card
                key={`preview-${index}-${question.question?.slice(0, 10) ?? ""}`}
              >
                <CardContent className="py-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-gray-500">
                        Q{index + 1}
                      </span>
                      <div className="font-semibold text-gray-900">
                        {question.question}
                      </div>
                    </div>
                    {question.follow_up_guide && (
                      <div className="text-sm text-gray-600">
                        <span className="font-medium">深掘りのしかた:</span>{" "}
                        {question.follow_up_guide}
                      </div>
                    )}
                    {question.quick_replies &&
                      question.quick_replies.length > 0 && (
                        <div className="text-sm text-gray-600">
                          <span className="font-medium">選択肢ボタン:</span>{" "}
                          {question.quick_replies.join(", ")}
                        </div>
                      )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
