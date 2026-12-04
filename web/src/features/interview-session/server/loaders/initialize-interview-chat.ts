import "server-only";

import type { RespondentProfile } from "@mirai-gikai/shared/respondent-profile";
import type { LanguageModel } from "ai";
import { getChatSupabaseUser } from "@/features/chat/server/utils/supabase-server";
import { generateInitialQuestion } from "@/features/interview-session/server/services/generate-initial-question";
import type { Locale } from "@/lib/i18n/locales";
import { getRespondentProfile } from "@/lib/i18n/server";
import type { InterviewMessage, InterviewSession } from "../../shared/types";
import { isSessionInOtherLanguage } from "../../shared/utils/is-session-in-other-language";
import {
  createInterviewSessionRecord,
  findActiveInterviewSession,
  findInterviewMessagesBySessionId,
  updateInterviewSessionArchived,
} from "../repositories/interview-session-repository";
import type { GetUserFn } from "../utils/verify-session-ownership";

type InitializeInterviewChatDeps = {
  getUser?: GetUserFn;
  model?: LanguageModel;
  /** 回答者が選んだ言語（最初の質問の言語） */
  locale?: Locale;
  /** 回答者が始める前に選んだ質問数（選んでいなければ null） */
  questionLimit?: number | null;
  /** 言語選択の直後に答えてもらった国・年代（テストで差し替え用） */
  getProfile?: () => Promise<RespondentProfile | null>;
};

type InitializeInterviewChatResult = {
  session: InterviewSession;
  messages: InterviewMessage[];
};

/**
 * インタビューチャットの初期化処理
 * セッション取得/作成、メッセージ履歴取得、最初の質問生成を行う
 */
export async function initializeInterviewChat(
  billId: string,
  interviewConfigId: string,
  deps?: InitializeInterviewChatDeps
): Promise<InitializeInterviewChatResult> {
  // 認証
  const getUser = deps?.getUser ?? getChatSupabaseUser;
  const {
    data: { user },
    error: getUserError,
  } = await getUser();

  if (getUserError || !user) {
    throw new Error(
      `Failed to get user: ${getUserError?.message || "User not found"}`
    );
  }

  // セッション取得または作成
  let session = await findActiveInterviewSession(interviewConfigId, user.id);
  let messages = session
    ? await findInterviewMessagesBySessionId(session.id)
    : [];

  // 途中のインタビューが別の言語で進んでいたら、続きにせず選んだ言語で始め直す
  // （表示はすべて最初に選んだ言語に合わせる）
  if (
    session &&
    !session.completed_at &&
    deps?.locale &&
    isSessionInOtherLanguage(messages, deps.locale)
  ) {
    await updateInterviewSessionArchived(session.id);
    session = null;
    messages = [];
  }

  if (!session) {
    // 国・年代は回答と一緒に記録する（集計用、答えていなければ null）
    const profile = await (deps?.getProfile ?? getRespondentProfile)().catch(
      () => null
    );
    session = await createInterviewSessionRecord({
      interviewConfigId,
      userId: user.id,
      respondentCountry: profile?.country ?? null,
      respondentAgeRange: profile?.ageRange ?? null,
    });
  }

  // メッセージ履歴が空の場合、最初の質問を生成
  if (messages.length === 0) {
    const initialQuestion = await generateInitialQuestion({
      sessionId: session.id,
      billId,
      interviewConfigId,
      userId: user.id,
      locale: deps?.locale,
      questionLimit: deps?.questionLimit ?? null,
      deps: { model: deps?.model },
    });

    if (initialQuestion) {
      messages = [initialQuestion];
    }
  }

  return {
    session,
    messages,
  };
}
