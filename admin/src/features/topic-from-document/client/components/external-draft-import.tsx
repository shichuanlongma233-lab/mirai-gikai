"use client";

import { Check, ClipboardCopy, Download } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  type ExternalDraftImport,
  parseExternalDraft,
} from "../../shared/utils/external-draft";
import {
  buildExternalDraftPrompt,
  DEFAULT_EXTERNAL_PROMPT_TEMPLATE_ID,
  EXTERNAL_PROMPT_TEMPLATES,
  findExternalPromptTemplate,
} from "../../shared/utils/external-draft-prompts";

/**
 * 自分の端末のAI（ChatGPT・Claude など）で作った資料を取り込む画面。
 * ①調査の種類を選ぶ → ②お願い文をコピー → ③手元のAIと話す → ④できた答えをここに貼る。
 * アプリのAIは使わない（質問まで作ってあれば）。
 */
export function ExternalDraftImportCard({
  disabled,
  onImport,
}: {
  disabled?: boolean;
  onImport: (value: ExternalDraftImport) => void;
}) {
  const [templateId, setTemplateId] = useState(
    DEFAULT_EXTERNAL_PROMPT_TEMPLATE_ID
  );
  const [copied, setCopied] = useState(false);
  const [showPrompt, setShowPrompt] = useState(false);
  const [pasted, setPasted] = useState("");
  const [error, setError] = useState<string | null>(null);

  const template = findExternalPromptTemplate(templateId);
  const prompt = buildExternalDraftPrompt(template);

  const selectTemplate = (id: string) => {
    setTemplateId(id);
    setCopied(false);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      setShowPrompt(false);
    } catch {
      // コピーできない環境では、文を表示して手で選んでもらう
      setShowPrompt(true);
    }
  };

  const handleImport = () => {
    const result = parseExternalDraft(pasted);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError(null);
    onImport(result.value);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">作り方</CardTitle>
      </CardHeader>
      <CardContent className="space-y-8">
        <div className="space-y-3 rounded-md bg-blue-50 p-5 text-base leading-relaxed text-blue-950">
          <p className="text-lg font-semibold">この画面でできること</p>
          <p>
            ふだん使っているAI（ChatGPT や Claude
            など）と話しながら、海外の人へのインタビューを作れます。このアプリのAIは使わないので、何回やり直しても大丈夫です。
          </p>
          <p>
            AIに渡す「お願い文」を用意してあります。お願い文を渡すと、AIは次のように進めてくれます。
          </p>
          <ol className="list-decimal space-y-1 pl-6">
            <li>紹介したいものの資料をください、と言います。</li>
            <li>
              資料を読んで、あなたにいくつかのことを1つずつ聞きます。番号を選ぶだけで答えられます。わからないときは「わからない」で大丈夫です。
            </li>
            <li>
              答えをもとに、紹介文とインタビューの質問を作って見せてくれます。直したいところは、ふつうの言葉で頼めば直してくれます。
            </li>
            <li>
              「これでいい」と言うと、四角い枠に入った文字を出します。それをこの画面に貼れば完成です。
            </li>
          </ol>
          <p>
            AIは、海外の人が「実際にしたこと」（最後に買ったのはいつ・いくらか
            など）を聞く質問を中心に作ります。「買いたいですか？」と聞くと、気をつかって良い返事をされやすいためです。
          </p>
        </div>

        <section className="space-y-3">
          <h3 className="text-lg font-semibold">① 調査の種類を選ぶ</h3>
          <p className="text-base text-gray-700">
            知りたいことに近いものを1つ押してください。迷ったら「まずはここから」で大丈夫です。
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            {EXTERNAL_PROMPT_TEMPLATES.map((t) => {
              const selected = t.id === template.id;
              return (
                <Button
                  key={t.id}
                  type="button"
                  variant={selected ? "default" : "outline"}
                  aria-pressed={selected}
                  disabled={disabled}
                  onClick={() => selectTemplate(t.id)}
                  className="h-auto min-h-20 flex-col items-start justify-start gap-1 whitespace-normal px-5 py-4 text-left"
                >
                  <span className="flex items-center gap-2 text-lg font-semibold">
                    {selected && <Check className="h-5 w-5 shrink-0" />}
                    {t.title}
                  </span>
                  <span className="text-sm font-normal">{t.description}</span>
                </Button>
              );
            })}
          </div>
          <div className="space-y-2 rounded-md border p-4 text-base">
            <p className="font-semibold">
              「{template.title}」では、AIがあなたに次のことを聞きます
            </p>
            <ol className="list-decimal space-y-1 pl-6">
              {template.adminQuestions.map((q) => (
                <li key={q.label}>{q.label}</li>
              ))}
            </ol>
            <details className="text-sm">
              <summary className="cursor-pointer text-gray-600">
                お願い文の全文を見る
              </summary>
              <Textarea
                readOnly
                value={prompt}
                rows={12}
                className="mt-2 font-mono text-xs"
              />
            </details>
          </div>
        </section>

        <section className="space-y-3">
          <h3 className="text-lg font-semibold">② お願い文をコピーする</h3>
          <Button
            type="button"
            size="lg"
            variant={copied ? "outline" : "default"}
            onClick={handleCopy}
            disabled={disabled}
            className="h-16 w-full text-xl"
          >
            {copied ? (
              <Check className="h-6 w-6" />
            ) : (
              <ClipboardCopy className="h-6 w-6" />
            )}
            {copied ? "コピーしました" : "お願い文をコピーする"}
          </Button>
          {showPrompt && (
            <div className="space-y-2">
              <p className="text-base text-red-700">
                自動でコピーできませんでした。下の文を全部選んでコピーしてください。
              </p>
              <Textarea
                readOnly
                value={prompt}
                rows={10}
                onFocus={(e) => e.currentTarget.select()}
                className="font-mono text-xs"
              />
            </div>
          )}
        </section>

        <section className="space-y-3">
          <h3 className="text-lg font-semibold">③ 自分のAIに貼って答える</h3>
          <p className="text-base text-gray-700">
            ChatGPT や Claude
            などを開いて、新しい会話を始めます。入力欄を押して貼り付け（Ctrl +
            V）、送ってください。AIが「資料をください」と言うので、資料（ファイルや文章）を渡します。そのあとAIが1つずつ質問するので、番号か言葉で答えてください。
          </p>
          <p className="text-base text-gray-700">
            最後にAIが四角い枠に入った文字（<code>{"{"}</code>
            から始まるもの）を出します。枠の右上の「コピー」を押してください。
          </p>
        </section>

        <section className="space-y-3">
          <h3 className="text-lg font-semibold">④ できたものをここに貼る</h3>
          <Label htmlFor="external-draft" className="sr-only">
            AIが作ったもの
          </Label>
          <Textarea
            id="external-draft"
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
            placeholder="ここを押して、貼り付け（Ctrl + V）"
            rows={8}
            disabled={disabled}
            className="text-base"
          />
          <Button
            type="button"
            size="lg"
            onClick={handleImport}
            disabled={disabled || pasted.trim().length === 0}
            className="h-16 w-full text-xl"
          >
            <Download className="h-6 w-6" />
            貼ったものを取り込む
          </Button>
          {error && (
            <div className="rounded-md bg-red-50 p-4 text-base text-red-800">
              {error}
            </div>
          )}
        </section>
      </CardContent>
    </Card>
  );
}
