"use client";

import { Globe } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { writeLocaleCookie } from "./i18n-provider";
import {
  LANGUAGE_GATE_ATTRIBUTE,
  LANGUAGE_GATE_COOKIE,
  LANGUAGE_GATE_STORAGE_KEY,
  LOCALE_LABELS,
  LOCALES,
  type Locale,
  MULTILINGUAL_ENABLED,
} from "./locales";

/** どの言語の人にも読めるよう、見出しは全言語で並べる */
const HEADINGS: Record<Locale, string> = {
  ja: "言語を選んでください",
  en: "Choose your language",
  zh: "请选择语言",
  ko: "언어를 선택하세요",
};

/**
 * 表示の前に、このタブで言語をもう選んだかを見る（選んでいれば言語選択を隠し、サーバー用の Cookie も付け直す）。
 * 画面が描かれる前に動くので、選択画面が一瞬見えることはない。
 */
const GATE_SCRIPT = `try{if(sessionStorage.getItem(${JSON.stringify(LANGUAGE_GATE_STORAGE_KEY)})==="1"){document.documentElement.setAttribute(${JSON.stringify(LANGUAGE_GATE_ATTRIBUTE)},"");document.cookie=${JSON.stringify(`${LANGUAGE_GATE_COOKIE}=1; path=/; samesite=lax`)}}}catch(e){}`;

/**
 * 回答者がサイトやインタビューを開いたとき、いちばん最初に出す全画面の言語選択。
 * 前に選んだことがあっても、新しく開くたびに必ず出す（同じタブの中で進むときは出さない）。
 * 選ぶと Cookie に保存し、画面をその言語で出し直す。
 * チャット中は出さない（途中で言語が変わらないように。言語を選ぶ前のチャットは紹介ページへ戻す）。
 */
function LanguageChooserInner({ suggested }: { suggested: Locale }) {
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();
  const [selected, setSelected] = useState<Locale | null>(null);

  const choose = (locale: Locale) => {
    setSelected(locale);
    writeLocaleCookie(locale, { chosen: true });
    // biome-ignore lint/suspicious/noDocumentCookie: Cookie Store API は Safari の対応が限られるため
    document.cookie = `${LANGUAGE_GATE_COOKIE}=1; path=/; samesite=lax`;
    try {
      sessionStorage.setItem(LANGUAGE_GATE_STORAGE_KEY, "1");
    } catch {
      // sessionStorage が使えないブラウザでは、開くたびに選んでもらう
    }
    startTransition(() => router.refresh());
  };

  // 選んだ言語で出し直し終わってから閉じる（前の言語の画面を見せない）
  useEffect(() => {
    if (selected && !isPending) {
      document.documentElement.setAttribute(LANGUAGE_GATE_ATTRIBUTE, "");
    }
  }, [selected, isPending]);

  if (pathname.endsWith("/interview/chat")) return null;

  // ブラウザの言語設定に合う言語を先頭に出す
  const ordered = [suggested, ...LOCALES.filter((l) => l !== suggested)];

  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: GATE_SCRIPT }} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="language-chooser-title"
        className="language-gate fixed inset-0 z-[60] flex items-center justify-center bg-white/95 px-4 backdrop-blur-sm"
      >
        <div className="flex w-full max-w-sm flex-col items-center gap-6">
          <Globe className="size-10 text-primary" aria-hidden />
          <div
            id="language-chooser-title"
            className="flex flex-col items-center gap-1 text-center"
          >
            {ordered.map((l) => (
              <p
                key={l}
                lang={l}
                className={
                  l === suggested
                    ? "text-xl font-bold text-gray-900"
                    : "text-sm text-gray-500"
                }
              >
                {HEADINGS[l]}
              </p>
            ))}
          </div>
          <div className="flex w-full flex-col gap-3">
            {ordered.map((l) => (
              <button
                key={l}
                type="button"
                lang={l}
                disabled={isPending}
                onClick={() => choose(l)}
                className={`w-full rounded-xl border px-4 py-3 text-lg font-medium transition-colors disabled:opacity-60 ${
                  selected === l
                    ? "border-primary bg-primary text-white"
                    : "border-gray-300 bg-white text-gray-900 hover:border-primary"
                }`}
              >
                {LOCALE_LABELS[l]}
              </button>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

/** 多言語をやめている間（MULTILINGUAL_ENABLED = false）は表示しない */
export function LanguageChooser({ suggested }: { suggested: Locale }) {
  if (!MULTILINGUAL_ENABLED) return null;
  return <LanguageChooserInner suggested={suggested} />;
}
