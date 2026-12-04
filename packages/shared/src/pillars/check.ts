/**
 * 聞き手の文の最終チェック（プログラムで行う）。
 * 通らなければ1回だけ書き直してもらう。
 */

export const MAX_TEXT_LENGTH = 300;
/** 1回のインタビューで書き直してよい回数 */
export const MAX_REWRITES_PER_INTERVIEW = 3;
/** これ以上似ていたら「前と同じ質問」とみなす */
const DUPLICATE_SIMILARITY = 0.7;

export type CheckProblem =
  | "empty"
  | "too_long"
  | "multiple_questions"
  | "duplicate"
  | "wrong_language";

export const CHECK_FIX_HINTS: Record<CheckProblem, string> = {
  empty: "文が空でした。質問を1つ書く。",
  too_long: `長すぎます。${MAX_TEXT_LENGTH}字以内、3文以内にする。`,
  multiple_questions: "質問が2つ以上入っています。質問を1つだけにする。",
  duplicate:
    "前にした質問とほぼ同じです。同じ聞き方をせず、今回の点だけを別の言い方で聞く。",
  wrong_language:
    "回答者が選んだ言語ではない言葉で書かれていました。ルールで指定した言語だけで書き直す（資料や直近のやりとりの言語に合わせない）。",
};

/** 回答者が選べる言語（engine の EngineLocale と同じ） */
type TextLocale = "ja" | "en" | "zh" | "ko";

const KANA = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;
const HAN = /\p{Script=Han}/u;
const HANGUL = /\p{Script=Hangul}/u;
const LATIN = /\p{Script=Latin}/u;

/**
 * 文が回答者の言語で書かれていないか（文字の種類の割合で見る）。
 * 固有名詞の原文（例: Kutani ware (九谷焼)）くらいは混ざってもよい。
 */
export function isWrongLanguage(text: string, locale: TextLocale): boolean {
  const letters = Array.from(text).filter((c) => /\p{L}/u.test(c));
  if (letters.length < 4) return false;
  const ratio = (re: RegExp) =>
    letters.filter((c) => re.test(c)).length / letters.length;
  const kana = ratio(KANA);
  const han = ratio(HAN);
  const hangul = ratio(HANGUL);
  const latin = ratio(LATIN);
  switch (locale) {
    case "ja":
      // 日本語の文には必ずかなが入る（かながない＝中国語・英語・韓国語）
      return kana < 0.1 || hangul > 0.1;
    case "en":
      return latin < 0.6;
    case "zh":
      return han < 0.5 || kana > 0.1 || hangul > 0.1;
    case "ko":
      return hangul < 0.5;
  }
}

/** 疑問符の数（全角・半角） */
export function countQuestionMarks(text: string): number {
  return (text.match(/[?？]/gu) ?? []).length;
}

function bigrams(text: string): Set<string> {
  const t = text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s\p{P}]+/gu, "");
  const out = new Set<string>();
  for (let i = 0; i < t.length - 1; i++) out.add(t.slice(i, i + 2));
  return out;
}

/** 2つの文の似ている度合い（0〜1、文字の2つ組の重なり） */
export function similarity(a: string, b: string): number {
  const x = bigrams(a);
  const y = bigrams(b);
  if (x.size === 0 || y.size === 0) return 0;
  let inter = 0;
  for (const g of x) if (y.has(g)) inter++;
  return inter / (x.size + y.size - inter);
}

/** 文の最後の質問部分（あいさつ・相づちを除いて比べるため） */
export function lastSentence(text: string): string {
  const parts = text
    .trim()
    .split(/(?<=[。.!！?？])\s*/u)
    .filter((p) => p.trim().length > 0);
  return parts[parts.length - 1] ?? text;
}

export function checkWriterText(
  text: string,
  askedTexts: string[],
  locale?: TextLocale
): CheckProblem | null {
  const t = text.trim();
  if (!t) return "empty";
  if (locale && isWrongLanguage(t, locale)) return "wrong_language";
  if (t.length > MAX_TEXT_LENGTH) return "too_long";
  if (countQuestionMarks(t) > 1) return "multiple_questions";
  const q = lastSentence(t);
  if (askedTexts.some((prev) => similarity(lastSentence(prev), q) >= DUPLICATE_SIMILARITY)) {
    return "duplicate";
  }
  return null;
}
