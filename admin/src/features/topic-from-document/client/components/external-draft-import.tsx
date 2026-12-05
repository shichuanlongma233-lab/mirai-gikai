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
  EXTERNAL_PROMPT_TEMPLATES,
  EXTERNAL_PROMPT_THEMES,
} from "../../shared/utils/external-draft-prompts";

/**
 * 自分の端末のAI（ChatGPT・Claude など）で作った資料を取り込む画面。
 * 共通の説明 → ①お願い文の一覧から選んでコピー → ②手元のAIと話す → ③できた答えをここに貼る。
 * アプリのAIは使わない（質問まで作ってあれば）。
 */
export function ExternalDraftImportCard({
  disabled,
  onImport,
}: {
  disabled?: boolean;
  onImport: (value: ExternalDraftImport) => void;
}) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [failedId, setFailedId] = useState<string | null>(null);
  const [pasted, setPasted] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleCopy = async (id: string, prompt: string) => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopiedId(id);
      setFailedId(null);
    } catch {
      // コピーできない環境では、全文を開いて手で選んでもらう
      setCopiedId(null);
      setFailedId(id);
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
          <h3 className="text-lg font-semibold">
            ① お願い文を選んでコピーする
          </h3>
          <p className="text-base text-gray-700">
            知りたいことに近いお願い文の「この文をコピー」を押してください。まず調査のテーマを押して開き、知りたいことに近いものを選んでください。迷ったら、それぞれのいちばん上の「まずはここから」で大丈夫です。
          </p>
          {EXTERNAL_PROMPT_THEMES.map((theme) => (
            <details
              key={theme.id}
              className="rounded-md border-2 border-blue-200 bg-white p-4"
            >
              <summary className="cursor-pointer space-y-1">
                <span className="text-xl font-semibold">{theme.title}</span>
                <span className="block text-base text-gray-700">
                  {theme.description}（押すとお願い文の一覧が開きます）
                </span>
              </summary>
              <div className="mt-4">
                <ul className="space-y-3">
                  {EXTERNAL_PROMPT_TEMPLATES.filter(
                    (t) => t.theme === theme.id
                  ).map((t) => {
                    const prompt = buildExternalDraftPrompt(t);
                    const copied = copiedId === t.id;
                    return (
                      <li
                        key={t.id}
                        className="space-y-3 rounded-md border p-4"
                      >
                        <div className="space-y-1">
                          <p className="text-lg font-semibold">{t.title}</p>
                          <p className="text-base text-gray-700">
                            {t.description}
                          </p>
                          <p className="text-sm text-gray-600">
                            AIに聞かれること:{" "}
                            {t.adminQuestions.map((q) => q.label).join("・")}
                          </p>
                        </div>
                        <Button
                          type="button"
                          size="lg"
                          variant={copied ? "outline" : "default"}
                          onClick={() => handleCopy(t.id, prompt)}
                          disabled={disabled}
                          className="h-14 w-full text-lg sm:w-auto sm:px-8"
                        >
                          {copied ? (
                            <Check className="h-5 w-5" />
                          ) : (
                            <ClipboardCopy className="h-5 w-5" />
                          )}
                          {copied ? "コピーしました" : "この文をコピー"}
                        </Button>
                        {failedId === t.id && (
                          <p className="text-base text-red-700">
                            自動でコピーできませんでした。下の「全文を見る」を開いて、文を全部選んでコピーしてください。
                          </p>
                        )}
                        <details open={failedId === t.id} className="text-sm">
                          <summary className="cursor-pointer text-gray-600">
                            全文を見る
                          </summary>
                          <Textarea
                            readOnly
                            value={prompt}
                            rows={12}
                            onFocus={(e) => e.currentTarget.select()}
                            className="mt-2 font-mono text-xs"
                          />
                        </details>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </details>
          ))}
        </section>

        <section className="space-y-3">
          <h3 className="text-lg font-semibold">② 自分のAIに貼って答える</h3>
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
