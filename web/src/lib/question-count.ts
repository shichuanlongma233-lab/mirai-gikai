import "server-only";

import {
  parseQuestionCount,
  QUESTION_COUNT_COOKIE,
  type QuestionCount,
} from "@mirai-gikai/shared/pillars";
import { cookies } from "next/headers";

/** 回答者が始める前に選んだ質問数（選んでいなければ null） */
export async function getChosenQuestionCount(): Promise<QuestionCount | null> {
  const cookieStore = await cookies();
  return parseQuestionCount(cookieStore.get(QUESTION_COUNT_COOKIE)?.value);
}
