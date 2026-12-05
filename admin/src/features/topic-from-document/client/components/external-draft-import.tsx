"use client";

import { Check, ClipboardCopy, Download } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  EXTERNAL_DRAFT_PROMPT,
  type ExternalDraftImport,
  parseExternalDraft,
} from "../../shared/utils/external-draft";

/**
 * 自分の端末のAI（ChatGPT・Claude など）で作った資料を取り込む画面。
 * ①お願い文をコピー → ②手元のAIに貼って質問に答える → ③できた答えをここに貼る。
 * アプリのAIは使わない（質問まで作ってあれば）。
 */
export function ExternalDraftImportCard({
  disabled,
  onImport,
}: {
  disabled?: boolean;
  onImport: (value: ExternalDraftImport) => void;
}) {
  const [copied, setCopied] = useState(false);
  const [showPrompt, setShowPrompt] = useState(false);
  const [pasted, setPasted] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(EXTERNAL_DRAFT_PROMPT);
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
        <CardTitle className="text-xl">
          自分のAIで作った資料を取り込む
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-8">
        <section className="space-y-3">
          <h3 className="text-lg font-semibold">① お願い文をコピーする</h3>
          <p className="text-base text-gray-700">
            下のボタンを押すと、AIへのお願い文がコピーされます。
          </p>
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
                value={EXTERNAL_DRAFT_PROMPT}
                rows={10}
                onFocus={(e) => e.currentTarget.select()}
                className="font-mono text-xs"
              />
            </div>
          )}
        </section>

        <section className="space-y-3">
          <h3 className="text-lg font-semibold">② 自分のAIに貼って答える</h3>
          <p className="text-base text-gray-700">
            ChatGPT や Claude
            などを開いて、コピーしたお願い文を貼って送ってください。AIが「資料をください」と言うので、資料（ファイルや文章）を渡します。そのあとAIが1つずつ質問するので、番号か言葉で答えてください。
          </p>
          <p className="text-base text-gray-700">
            最後にAIが四角い枠に入った文字（
            <code>{"{"}</code>{" "}
            から始まるもの）を出します。枠の右上の「コピー」を押してください。
          </p>
        </section>

        <section className="space-y-3">
          <h3 className="text-lg font-semibold">③ できたものをここに貼る</h3>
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
