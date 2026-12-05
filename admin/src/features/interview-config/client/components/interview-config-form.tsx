"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  type PromptOverridesByMode,
  parsePromptOverridesByMode,
} from "@mirai-gikai/shared/interview-prompts/sections";
import type { InterviewMode } from "@mirai-gikai/shared/interview-prompts/types";
import { Eye } from "lucide-react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import type { MutableRefObject } from "react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { routes } from "@/lib/routes";
import { generateInterviewPreviewUrl } from "../../server/actions/generate-interview-preview-url";
import {
  createInterviewConfig,
  updateInterviewConfig,
} from "../../server/actions/upsert-interview-config";
import {
  arrayToText,
  type InterviewConfig,
  type InterviewConfigInput,
  interviewConfigSchema,
  textToArray,
} from "../../shared/types";
import {
  CHAT_MODEL_GROUPS,
  DEFAULT_MODEL_LABEL,
} from "../../shared/utils/chat-model-options";
import { generateDefaultConfigName } from "../../shared/utils/default-config-name";
import { PromptOverridesFields } from "./prompt-overrides-fields";

interface InterviewConfigFormProps {
  billId: string;
  config: InterviewConfig | null;
  aiGeneratedThemes?: string[] | null;
  onAiThemesApplied?: () => void;
  onConfigCreated?: (configId: string) => Promise<void>;
  getFormValuesRef?: MutableRefObject<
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
  >;
  /** 新規作成時の設定名初期値（ログインユーザー名） */
  initialName?: string | null;
}

export function InterviewConfigForm({
  billId,
  config,
  aiGeneratedThemes,
  onAiThemesApplied,
  onConfigCreated,
  getFormValuesRef,
  initialName,
}: InterviewConfigFormProps) {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isNew = !config;

  const form = useForm<InterviewConfigInput>({
    resolver: zodResolver(interviewConfigSchema),
    defaultValues: {
      name: config?.name || initialName || generateDefaultConfigName(),
      status: config?.status || "closed",
      mode: config?.mode || "loop",
      themes: config?.themes || [],
      chat_model: config?.chat_model || null,
      estimated_duration: isNew ? 10 : (config?.estimated_duration ?? null),
      prompt_overrides: parsePromptOverridesByMode(config?.prompt_overrides),
      focus_points: config?.focus_points ?? "",
    },
  });

  // 親コンポーネントからフォーム値を読み取れるようにする
  useEffect(() => {
    if (getFormValuesRef) {
      getFormValuesRef.current = () => {
        const values = form.getValues();
        return {
          name: values.name,
          mode: values.mode,
          themes: values.themes || [],
          chat_model: values.chat_model || null,
          estimated_duration: values.estimated_duration ?? null,
          prompt_overrides: parsePromptOverridesByMode(values.prompt_overrides),
          focus_points: values.focus_points?.trim() || null,
        };
      };
    }
  }, [form, getFormValuesRef]);

  // AI生成テーマの反映
  useEffect(() => {
    if (aiGeneratedThemes && aiGeneratedThemes.length > 0) {
      form.setValue("themes", aiGeneratedThemes, { shouldDirty: true });
      onAiThemesApplied?.();
      toast.success(`AIが${aiGeneratedThemes.length}件のテーマを設定しました`);
    }
  }, [aiGeneratedThemes, form, onAiThemesApplied]);

  const handleSubmit = async (data: InterviewConfigInput) => {
    setIsSubmitting(true);
    try {
      const result = isNew
        ? await createInterviewConfig(billId, data)
        : await updateInterviewConfig(config.id, data);

      if (result.success) {
        if (isNew) {
          // 新規作成時: 質問があればコールバックで保存してから遷移
          if (onConfigCreated) {
            await onConfigCreated(result.data.id);
          }
          toast.success("インタビュー設定を作成しました");
          router.push(
            routes.billInterviewEdit(billId, result.data.id) as Route
          );
        } else {
          toast.success("インタビュー設定を保存しました");
          router.refresh();
        }
      } else {
        toast.error(result.error || "エラーが発生しました");
      }
    } catch (error) {
      console.error("Error submitting interview config:", error);
      toast.error("予期しないエラーが発生しました");
    } finally {
      setIsSubmitting(false);
    }
  };

  const [isPreviewing, setIsPreviewing] = useState(false);
  const handlePreview = async () => {
    if (!config) {
      toast.error("保存すると回答者画面を確認できます");
      return;
    }

    // プレビューの前に保存を実行
    const data = form.getValues();
    const isValid = await form.trigger();
    if (!isValid) {
      toast.error("入力内容を確認してください");
      return;
    }

    setIsPreviewing(true);
    try {
      // 1. 保存
      const saveResult = await updateInterviewConfig(config.id, data);
      if (!saveResult.success) {
        toast.error(saveResult.error || "保存に失敗しました");
        return;
      }

      // 2. プレビューURL生成
      const result = await generateInterviewPreviewUrl(billId);

      if (result.success && result.url) {
        window.open(result.url, "_blank");
      } else {
        toast.error(result.error || "回答者画面のリンク作成に失敗しました");
      }
    } catch (error) {
      console.error("Preview URL generation failed:", error);
      toast.error("回答者画面のリンク作成中にエラーが発生しました");
    } finally {
      setIsPreviewing(false);
    }
  };

  return (
    <div className="space-y-4">
      {config && (
        <div className="flex justify-end">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handlePreview}
            disabled={isPreviewing}
          >
            <Eye className="mr-2 h-4 w-4" />
            {isPreviewing ? "準備中..." : "回答者画面を見る"}
          </Button>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>インタビュー設定</CardTitle>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form
              onSubmit={form.handleSubmit(handleSubmit)}
              className="space-y-6"
            >
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>設定名</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="例: 本番用、お試し用など"
                        {...field}
                      />
                    </FormControl>
                    <FormDescription>
                      設定を識別するための名前を入力してください
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="focus_points"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>特に聞きたいこと（任意）</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder={
                          "例: 価格が高いと感じるか、いくらなら買うか\n贈り物にしたいと思うか\n使い方がわかりにくい点はないか"
                        }
                        className="min-h-[100px] resize-y"
                        {...field}
                        value={field.value ?? ""}
                      />
                    </FormControl>
                    <FormDescription>
                      このインタビューで一番知りたいことを、自由に書いてください。AIが質問を考えるときと、インタビュー中に何を詳しく聞くかを決めるときに使います。回答者には見えません。
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="status"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>状態</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="状態を選ぶ" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="public">
                          公開（回答を受け付ける）
                        </SelectItem>
                        <SelectItem value="closed">
                          非公開（回答を受け付けない）
                        </SelectItem>
                      </SelectContent>
                    </Select>
                    <FormDescription>
                      インタビュー機能の有効/無効を設定します。公開設定は調査ごとに1つのみ可能です。
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="mode"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>質問の進め方</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="進め方を選ぶ" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="loop">
                          1問ずつ、その場で詳しく聞く
                        </SelectItem>
                        <SelectItem value="bulk">
                          最初に全部聞いてから、まとめて詳しく聞く
                        </SelectItem>
                        <SelectItem value="targeted">
                          対象者指定（targeted）
                        </SelectItem>
                      </SelectContent>
                    </Select>
                    <FormDescription>
                      loop: 質問ごとに深掘り / bulk:
                      事前定義質問を先にすべて消化してから深掘り / targeted:
                      質問ごとに対象者条件を設定し、該当しないインタビュイーにはスキップ
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="chat_model"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>使うAIの種類</FormLabel>
                    <Select
                      onValueChange={(value) =>
                        field.onChange(value === "__default__" ? null : value)
                      }
                      value={field.value ?? "__default__"}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="AIを選ぶ" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="__default__">
                          デフォルト（{DEFAULT_MODEL_LABEL}）
                        </SelectItem>
                        {CHAT_MODEL_GROUPS.map((group) => (
                          <SelectGroup key={group.provider}>
                            <SelectLabel>{group.provider}</SelectLabel>
                            {group.options.map((option) => (
                              <SelectItem
                                key={option.value}
                                value={option.value}
                              >
                                {option.label}
                                {option.estimatedCost && (
                                  <span className="ml-2 text-muted-foreground">
                                    {option.estimatedCost}/回
                                  </span>
                                )}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormDescription>
                      ClaudeまたはGeminiのAPIキーが設定されている間は、どのモデルを選んでも実際にはそのAI（環境変数
                      CLAUDE_MODEL / GEMINI_MODEL
                      のモデル）で動きます。表示の料金はそのモデルを使った場合の目安です。
                    </FormDescription>
                    <FormDescription>
                      インタビューで使うAIを選びます。料金は1人あたりの目安です。
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="estimated_duration"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>回答にかかる時間の目安（分）</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        placeholder="例: 15"
                        min={1}
                        max={180}
                        value={field.value ?? ""}
                        onChange={(e) => {
                          const val = e.target.value;
                          field.onChange(
                            val === "" ? null : Number.parseInt(val, 10)
                          );
                        }}
                      />
                    </FormControl>
                    <FormDescription>
                      設定するとインタビュー中に残り時間が表示されます。未設定の場合は時間制限なしです。
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="themes"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>聞きたいテーマ</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder="聞きたいテーマを1行に1つ入力"
                        className="min-h-[100px] resize-y"
                        value={arrayToText(field.value)}
                        onChange={(e) => {
                          field.onChange(textToArray(e.target.value));
                        }}
                      />
                    </FormControl>
                    <FormDescription>
                      聞きたいテーマを1行ずつ入力してください
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <PromptOverridesFields form={form} mode={form.watch("mode")} />

              <div className="flex gap-2">
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? "保存中..." : "保存"}
                </Button>
              </div>
            </form>
          </Form>
        </CardContent>
      </Card>
    </div>
  );
}
