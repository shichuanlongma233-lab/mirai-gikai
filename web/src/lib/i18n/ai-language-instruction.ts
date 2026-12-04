import type { Locale } from "./locales";

const LANGUAGE_NAMES: Record<Exclude<Locale, "ja">, string> = {
  en: "英語（English）",
  zh: "簡体字中国語（简体中文）",
  ko: "韓国語（한국어）",
};

/**
 * インタビュー用システムプロンプトの末尾に足す、回答者の言語の指示。
 * 回答者が最初に選んだ言語のまま、途中で切り替えないようにする。
 *
 * 質問やクイックリプライは日本語で登録されているため、日本語以外では AI がその場で訳して使う。
 */
export function buildAiLanguageInstruction(locale: Locale): string {
  if (locale === "ja") {
    return `

## 重要: 回答者の言語
回答者は日本語を選んでいます。回答者に見せる文章（text、quick_replies、topic_title、レポートの各項目）はすべて日本語で書いてください。回答者が途中で別の言語で書いてきても、日本語のまま続けてください。`;
  }
  const language = LANGUAGE_NAMES[locale];

  return `

## 重要: 回答者の言語
回答者は${language}を選んでいます。以下を必ず守ってください。
- 回答者に見せる文章（text、quick_replies、topic_title、レポートの各項目）はすべて${language}で書く。日本語で書かない。
- 事前定義の質問文・クイックリプライ・テーマ・資料は日本語で登録されているので、意味を変えずに${language}へ自然に訳して使う。
- 固有名詞は、初出時に${language}の訳に続けて日本語の原文を括弧で添える。
- 回答者が途中で別の言語で書いてきても、それまでのやりとりが日本語でも、${language}のまま続ける。言語を切り替えない。`;
}
