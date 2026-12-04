import "server-only";

import { generateObject } from "ai";
import { AI_MODELS } from "@/lib/ai/models";
import { type BriefQuestion, briefQuestionsSchema } from "../../shared/schemas";
import { normalizeBriefQuestions } from "../../shared/utils/brief-answers";
import { buildBriefQuestionsPrompt } from "../utils/build-brief-questions-prompt";
import { readDocumentsFromForm } from "./read-documents-from-form";

const BRIEF_TIMEOUT_MS = 120_000;

export type BriefQuestionsResponse =
  | { success: true; questions: BriefQuestion[] }
  | { success: false; error: string };

function json(body: BriefQuestionsResponse, status = 200) {
  return Response.json(body, { status });
}

/**
 * 資料を読み、下書きを作る前に管理者へたずねる質問を作る。
 */
export async function handleBriefQuestions(
  formData: FormData
): Promise<Response> {
  const read = await readDocumentsFromForm(formData);
  if (!read.ok) return json({ success: false, error: read.error }, read.status);

  try {
    const { system, user } = buildBriefQuestionsPrompt(read.documentText);
    const { object } = await generateObject({
      model: AI_MODELS.gpt5_2,
      schema: briefQuestionsSchema,
      system,
      messages: [{ role: "user", content: user }],
      abortSignal: AbortSignal.timeout(BRIEF_TIMEOUT_MS),
      maxRetries: 1,
    });
    const questions = normalizeBriefQuestions(object.questions);
    if (questions.length === 0) {
      return json(
        { success: false, error: "AIが質問を作れませんでした。" },
        500
      );
    }
    return json({ success: true, questions });
  } catch (error) {
    console.error("Brief questions generation error:", error);
    return json(
      {
        success: false,
        error:
          "AIが資料を読めませんでした。時間をおいてもう一度お試しください。",
      },
      500
    );
  }
}
