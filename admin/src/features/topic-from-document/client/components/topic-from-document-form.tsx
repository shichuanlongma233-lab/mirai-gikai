"use client";

import {
  ArrowDown,
  ArrowUp,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dropzone } from "@/components/ui/dropzone";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  arrayToText,
  textToArray,
} from "@/features/interview-config/shared/utils/array-text-conversion";
import { routes } from "@/lib/routes";
import { createTopicFromDraft } from "../../server/actions/create-topic-from-draft";
import type { BriefQuestionsResponse } from "../../server/services/handle-brief-questions";
import type { TopicDraftGenerationResponse } from "../../server/services/handle-topic-draft-generation";
import type { BriefQuestion, TopicDraft } from "../../shared/schemas";
import {
  type BriefAnswer,
  focusPointsFromBrief,
  formatBriefAnswers,
  knowledgeSourceWithBrief,
} from "../../shared/utils/brief-answers";
import {
  DOCUMENT_ACCEPT,
  MAX_DOCUMENT_FILE_SIZE,
  MAX_KNOWLEDGE_SOURCE_LENGTH,
} from "../../shared/utils/document-file";
import {
  briefAsAnswers,
  type ExternalDraftImport,
} from "../../shared/utils/external-draft";
import { BriefInterview } from "./brief-interview";
import { ExternalDraftImportCard } from "./external-draft-import";

const MAX_FILES = 5;

/**
 * アプリのAI（Gemini 無料枠）で資料を読み、管理者に質問して下書きを作る流れを出すか。
 * 2026-12 から資料づくりは管理者の手元のAIで行うため、画面には出さない。
 * 戻すときは true にする。
 */
const SHOW_APP_AI_FLOW = false;

/** 画面で編集する質問。並べ替え・削除のために一意な key を持たせる */
type EditableQuestion = {
  key: string;
  question: string;
  follow_up_guide: string;
  quickRepliesText: string;
};

type EditableDraft = Omit<TopicDraft, "themes" | "questions"> & {
  themesText: string;
  questions: EditableQuestion[];
};

function toEditableDraft(draft: TopicDraft): EditableDraft {
  return {
    name: draft.name,
    title: draft.title,
    summary: draft.summary,
    content: draft.content,
    config_name: draft.config_name,
    themesText: arrayToText(draft.themes),
    questions: draft.questions.map((q) => ({
      key: crypto.randomUUID(),
      question: q.question,
      follow_up_guide: q.follow_up_guide,
      quickRepliesText: arrayToText(q.quick_replies),
    })),
  };
}

function moveItem<T>(items: T[], from: number, to: number): T[] {
  if (to < 0 || to >= items.length) return items;
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export function TopicFromDocumentForm() {
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  const [pastedText, setPastedText] = useState("");
  const [instructions, setInstructions] = useState("");
  const [focusPoints, setFocusPoints] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [isReading, setIsReading] = useState(false);
  const [briefQuestions, setBriefQuestions] = useState<BriefQuestion[] | null>(
    null
  );
  const [isSaving, startSaving] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<EditableDraft | null>(null);
  const [knowledgeSource, setKnowledgeSource] = useState("");
  const [truncated, setTruncated] = useState(false);

  const isBusy = isGenerating || isReading;
  const canGenerate =
    !isBusy && (files.length > 0 || pastedText.trim().length > 0);

  /** 資料のフォーム値。material を渡すとファイルの代わりにその文章を資料にする */
  const documentFormData = (material?: string) => {
    const formData = new FormData();
    if (material === undefined) {
      for (const file of files) formData.append("files", file);
    }
    formData.append("text", material ?? pastedText);
    return formData;
  };

  /**
   * 自分のAIで作ったものを取り込む。
   * 質問まで作ってあればそのまま確認画面へ（アプリのAIは使わない）。
   * 質問がなければ、取り込んだ方針と資料からアプリのAIで下書きだけ作る。
   */
  const handleExternalImport = (value: ExternalDraftImport) => {
    const focus = (value.brief.focus ?? []).join("\n");
    setFocusPoints(focus);
    setBriefQuestions(null);
    const { questions, answers } = briefAsAnswers(value.brief);
    const briefText = formatBriefAnswers(questions, answers);
    if (value.draft) {
      setError(null);
      setDraft(toEditableDraft(value.draft));
      // 管理者の答え（方針）も、インタビュー中のAIが読む背景知識に入れる
      setKnowledgeSource(
        knowledgeSourceWithBrief(
          briefText,
          value.background,
          MAX_KNOWLEDGE_SOURCE_LENGTH
        )
      );
      setTruncated(false);
      toast.success("取り込みました。下で内容を確かめてください");
      setTimeout(() => {
        document
          .getElementById("draft-review")
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 100);
      return;
    }
    void handleGenerate({
      brief: briefText,
      focus,
      material: value.background,
    });
  };

  /** AIに資料を読んでもらい、管理者への質問を作ってもらう */
  const handleReadDocument = async () => {
    setError(null);
    setIsReading(true);
    try {
      const res = await fetch("/api/topic-from-document/brief", {
        method: "POST",
        body: documentFormData(),
      });
      const result = (await res
        .json()
        .catch(() => null)) as BriefQuestionsResponse | null;
      if (!result) {
        setError(`資料を読めませんでした（${res.status}）`);
        return;
      }
      if (!result.success) {
        setError(result.error);
        return;
      }
      setDraft(null);
      setBriefQuestions(result.questions);
    } catch {
      setError("通信エラーが発生しました。もう一度お試しください。");
    } finally {
      setIsReading(false);
    }
  };

  /** 管理者の答えから「特に聞きたいこと」を埋め、下書きを作る */
  const handleBriefFinish = (answers: BriefAnswer[]) => {
    if (!briefQuestions) return;
    const brief = formatBriefAnswers(briefQuestions, answers);
    const focusFromBrief = focusPointsFromBrief(briefQuestions, answers);
    const focus = focusPoints.trim() ? focusPoints : focusFromBrief;
    if (!focusPoints.trim() && focusFromBrief) setFocusPoints(focusFromBrief);
    void handleGenerate({ brief, focus });
  };

  const handleGenerate = async (
    opts: { brief?: string; focus?: string; material?: string } = {}
  ) => {
    setError(null);
    setDraft(null);
    setIsGenerating(true);
    try {
      const formData = documentFormData(opts.material);
      formData.append("instructions", instructions);
      formData.append("focus_points", opts.focus ?? focusPoints);
      formData.append("brief", opts.brief ?? "");

      const res = await fetch("/api/topic-from-document/generate", {
        method: "POST",
        body: formData,
      });
      const result = (await res
        .json()
        .catch(() => null)) as TopicDraftGenerationResponse | null;
      if (!result) {
        setError(`生成に失敗しました（${res.status}）`);
        return;
      }
      if (!result.success) {
        setError(result.error);
        return;
      }
      setDraft(toEditableDraft(result.draft));
      setKnowledgeSource(result.knowledgeSource);
      setTruncated(result.truncated);
    } catch {
      setError("生成中に通信エラーが発生しました");
    } finally {
      setIsGenerating(false);
    }
  };

  const updateDraft = (patch: Partial<EditableDraft>) =>
    setDraft((prev) => (prev ? { ...prev, ...patch } : prev));

  const updateQuestion = (key: string, patch: Partial<EditableQuestion>) =>
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            questions: prev.questions.map((q) =>
              q.key === key ? { ...q, ...patch } : q
            ),
          }
        : prev
    );

  const handleSave = () => {
    if (!draft) return;
    setError(null);
    startSaving(async () => {
      const result = await createTopicFromDraft({
        name: draft.name,
        title: draft.title,
        summary: draft.summary,
        content: draft.content,
        config_name: draft.config_name,
        themes: textToArray(draft.themesText),
        questions: draft.questions.map((q) => ({
          question: q.question,
          follow_up_guide: q.follow_up_guide,
          quick_replies: textToArray(q.quickRepliesText),
        })),
        knowledge_source: knowledgeSource,
        focus_points: focusPoints,
      });
      if (!result.success) {
        setError(result.error);
        return;
      }
      toast.success("調査とインタビュー設定を作成しました");
      router.push(
        routes.billInterviewEdit(result.data.billId, result.data.configId)
      );
    });
  };

  return (
    <div className="space-y-6">
      <ExternalDraftImportCard
        disabled={isBusy}
        onImport={handleExternalImport}
      />

      {SHOW_APP_AI_FLOW && (
        <details className="rounded-md border bg-white p-4">
          <summary className="cursor-pointer text-base text-gray-700">
            自分のAIがないときは、ここを押すと、このアプリのAIで作れます
          </summary>
          <div className="mt-4 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-xl">資料を入れる</CardTitle>
              </CardHeader>
              <CardContent className="space-y-5">
                <p className="text-base text-gray-700">
                  紹介したいもの（商品・文化など）の資料を入れて、下の大きなボタンを押してください。AIが資料を読んで、どんな調査にしたいかをいくつか質問します。答えると、AIが海外の人へのインタビューの質問を作ります。
                </p>
                <Dropzone
                  onFilesAccepted={setFiles}
                  maxFiles={MAX_FILES}
                  maxSize={MAX_DOCUMENT_FILE_SIZE}
                  accept={DOCUMENT_ACCEPT}
                  disabled={isBusy}
                />
                <details className="text-base">
                  <summary className="cursor-pointer text-gray-700">
                    ファイルがないときは、ここを押して文章を貼り付けられます
                  </summary>
                  <Textarea
                    id="pasted-text"
                    aria-label="資料の文章"
                    value={pastedText}
                    onChange={(e) => setPastedText(e.target.value)}
                    placeholder="Webページの本文やメモなど"
                    rows={6}
                    disabled={isBusy}
                    className="mt-2"
                  />
                </details>
                <Button
                  type="button"
                  size="lg"
                  onClick={handleReadDocument}
                  disabled={!canGenerate}
                  className="h-16 w-full text-xl"
                >
                  {isReading ? (
                    <Loader2 className="h-6 w-6 animate-spin" />
                  ) : (
                    <Sparkles className="h-6 w-6" />
                  )}
                  {isReading
                    ? "AIが資料を読んでいます...（30秒ほど）"
                    : "AIに資料を読んでもらう"}
                </Button>

                <details className="text-sm">
                  <summary className="cursor-pointer text-gray-600">
                    くわしい設定（質問に答えずに作る・AIへの指示を書く）
                  </summary>
                  <div className="mt-3 space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="focus-points">
                        特に聞きたいこと（任意）
                      </Label>
                      <Textarea
                        id="focus-points"
                        value={focusPoints}
                        onChange={(e) => setFocusPoints(e.target.value)}
                        placeholder={
                          "例: 価格が高いと感じるか、いくらなら買うか\n贈り物にしたいと思うか\n使い方がわかりにくい点はないか"
                        }
                        rows={3}
                        disabled={isBusy}
                      />
                      <p className="text-sm text-gray-500">
                        AIの質問に答えると、ここは自動で埋まります。インタビュー中もAIがここを重点的に聞きます。回答者には見えません。
                      </p>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="instructions">
                        AIへの追加の指示（任意）
                      </Label>
                      <Textarea
                        id="instructions"
                        value={instructions}
                        onChange={(e) => setInstructions(e.target.value)}
                        placeholder="例: 20〜30代の欧米の人向けに作ってほしい／質問は6問にしてほしい"
                        rows={3}
                        disabled={isBusy}
                      />
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => handleGenerate()}
                      disabled={!canGenerate}
                    >
                      {isGenerating && !briefQuestions ? (
                        <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                      ) : (
                        <Sparkles className="h-4 w-4 mr-1" />
                      )}
                      AIの質問に答えずに下書きを作る
                    </Button>
                  </div>
                </details>
              </CardContent>
            </Card>

            {briefQuestions && (
              <div className="space-y-3">
                <h2 className="text-xl font-semibold">AIからの質問に答える</h2>
                <BriefInterview
                  key={briefQuestions.map((q) => q.question).join("|")}
                  questions={briefQuestions}
                  disabled={isBusy}
                  onFinish={handleBriefFinish}
                />
              </div>
            )}
          </div>
        </details>
      )}

      {isGenerating && (
        <div className="flex items-center gap-3 rounded-md bg-blue-50 p-5 text-lg text-blue-900">
          <Loader2 className="h-6 w-6 animate-spin" />
          AIがインタビューの質問を作っています...（1〜2分かかります）
        </div>
      )}

      {error && (
        <div className="whitespace-pre-wrap rounded-md bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {draft && (
        <>
          <div id="draft-review" />
          {truncated && (
            <div className="rounded-md bg-yellow-50 p-4 text-sm text-yellow-800">
              資料が長いため、後半の一部を省いて生成しました。
            </div>
          )}

          <Card>
            <CardHeader>
              <CardTitle>調査の紹介ページを確認する</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="name">調査名</Label>
                <Input
                  id="name"
                  value={draft.name}
                  onChange={(e) => updateDraft({ name: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="title">紹介ページのタイトル</Label>
                <Input
                  id="title"
                  value={draft.title}
                  onChange={(e) => updateDraft({ title: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="summary">要約</Label>
                <Textarea
                  id="summary"
                  value={draft.summary}
                  onChange={(e) => updateDraft({ summary: e.target.value })}
                  rows={4}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="content">
                  本文（行頭に # で見出し、- で箇条書き）
                </Label>
                <Textarea
                  id="content"
                  value={draft.content}
                  onChange={(e) => updateDraft({ content: e.target.value })}
                  rows={16}
                  className="font-mono text-sm"
                />
              </div>
              <details className="text-sm">
                <summary className="cursor-pointer text-gray-600">
                  AIへの参考情報（読み込んだ資料の本文。インタビューAIが参照します）
                </summary>
                <Textarea
                  value={knowledgeSource}
                  onChange={(e) => setKnowledgeSource(e.target.value)}
                  rows={10}
                  className="mt-2 font-mono text-xs"
                />
              </details>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>インタビューの質問を確認する</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="config-name">インタビュー設定名</Label>
                <Input
                  id="config-name"
                  value={draft.config_name}
                  onChange={(e) => updateDraft({ config_name: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="themes">テーマ（1行に1つ）</Label>
                <Textarea
                  id="themes"
                  value={draft.themesText}
                  onChange={(e) => updateDraft({ themesText: e.target.value })}
                  rows={4}
                />
              </div>

              <div className="space-y-4">
                {draft.questions.map((q, index) => (
                  <div key={q.key} className="space-y-2 rounded-md border p-4">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-sm">
                        Q{index + 1}
                      </span>
                      <div className="flex gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label="上へ"
                          disabled={index === 0}
                          onClick={() =>
                            updateDraft({
                              questions: moveItem(
                                draft.questions,
                                index,
                                index - 1
                              ),
                            })
                          }
                        >
                          <ArrowUp className="h-4 w-4" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label="下へ"
                          disabled={index === draft.questions.length - 1}
                          onClick={() =>
                            updateDraft({
                              questions: moveItem(
                                draft.questions,
                                index,
                                index + 1
                              ),
                            })
                          }
                        >
                          <ArrowDown className="h-4 w-4" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label="削除"
                          onClick={() =>
                            updateDraft({
                              questions: draft.questions.filter(
                                (item) => item.key !== q.key
                              ),
                            })
                          }
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                    <Label htmlFor={`question-${q.key}`}>質問文</Label>
                    <Textarea
                      id={`question-${q.key}`}
                      value={q.question}
                      onChange={(e) =>
                        updateQuestion(q.key, { question: e.target.value })
                      }
                      rows={2}
                    />
                    <Label htmlFor={`guide-${q.key}`}>
                      深掘りの質問（答えのあとに聞く1文。選択式で空欄なら深掘りしない）
                    </Label>
                    <Textarea
                      id={`guide-${q.key}`}
                      value={q.follow_up_guide}
                      onChange={(e) =>
                        updateQuestion(q.key, {
                          follow_up_guide: e.target.value,
                        })
                      }
                      rows={3}
                    />
                    <Label htmlFor={`replies-${q.key}`}>
                      選択肢ボタン（1行に1つ。空欄なら自由回答）
                    </Label>
                    <Textarea
                      id={`replies-${q.key}`}
                      value={q.quickRepliesText}
                      onChange={(e) =>
                        updateQuestion(q.key, {
                          quickRepliesText: e.target.value,
                        })
                      }
                      rows={3}
                    />
                  </div>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    updateDraft({
                      questions: [
                        ...draft.questions,
                        {
                          key: crypto.randomUUID(),
                          question: "",
                          follow_up_guide: "",
                          quickRepliesText: "",
                        },
                      ],
                    })
                  }
                >
                  <Plus className="h-4 w-4 mr-1" />
                  質問を追加
                </Button>
              </div>
            </CardContent>
          </Card>

          <div className="flex items-center gap-4">
            <Button type="button" onClick={handleSave} disabled={isSaving}>
              {isSaving ? "作成中..." : "この内容で調査とインタビューを作成"}
            </Button>
            <p className="text-sm text-gray-600">
              調査は下書きで作成されます。調査一覧で公開の状態を「公開中」にすると、回答者がインタビューに答えられるようになります。作成後にインタビュー設定画面へ移動します。
            </p>
          </div>
        </>
      )}
    </div>
  );
}
