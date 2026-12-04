import "server-only";

import {
  PROFILE_COOKIE,
  parseProfile,
  type RespondentProfile,
} from "@mirai-gikai/shared/respondent-profile";
import { cookies, headers } from "next/headers";
import {
  DEFAULT_LOCALE,
  LANGUAGE_GATE_COOKIE,
  LOCALE_CHOSEN_COOKIE,
  LOCALE_COOKIE,
  type Locale,
  MULTILINGUAL_ENABLED,
  resolveLocale,
} from "./locales";

/** リクエストの Cookie / Accept-Language から回答者の言語を決める */
export async function getRequestLocale(): Promise<Locale> {
  if (!MULTILINGUAL_ENABLED) return DEFAULT_LOCALE;
  const [cookieStore, headerList] = await Promise.all([cookies(), headers()]);
  return resolveLocale({
    cookieValue: cookieStore.get(LOCALE_COOKIE)?.value,
    acceptLanguage: headerList.get("accept-language"),
  });
}

/** 回答者がすでに自分で言語を選んだか（最初の言語選択画面を出すかどうか） */
export async function hasChosenLocale(): Promise<boolean> {
  // 日本語だけのときは、選んだものとして扱う（国・年代の質問はそのまま出す）
  if (!MULTILINGUAL_ENABLED) return true;
  const cookieStore = await cookies();
  return cookieStore.get(LOCALE_CHOSEN_COOKIE)?.value === "1";
}

/** このブラウザを開いてから、最初の言語選択を済ませたか */
export async function hasPassedLanguageGate(): Promise<boolean> {
  if (!MULTILINGUAL_ENABLED) return true;
  const cookieStore = await cookies();
  return cookieStore.get(LANGUAGE_GATE_COOKIE)?.value === "1";
}

/** 回答者がすでに国・年代の質問に答えたか（答えない を選んだ場合も含む） */
export async function getRespondentProfile(): Promise<RespondentProfile | null> {
  const cookieStore = await cookies();
  return parseProfile(cookieStore.get(PROFILE_COOKIE)?.value);
}
