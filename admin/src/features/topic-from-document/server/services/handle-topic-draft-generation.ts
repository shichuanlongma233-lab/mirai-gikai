import "server-only";

import type { TopicDraft } from "../../shared/schemas";
import { knowledgeSourceWithBrief } from "../../shared/utils/brief-answers";
import {
  MAX_KNOWLEDGE_SOURCE_LENGTH,
  normalizeDocumentText,
} from "../../shared/utils/document-file";
import { generateTopicDraft } from "./generate-topic-draft";
import { readDocumentsFromForm } from "./read-documents-from-form";

export type TopicDraftGenerationResponse =
  | {
      success: true;
      draft: TopicDraft;
      /** トピックのナレッジソースに入れる資料本文（上限で切り詰め済み） */
      knowledgeSource: string;
      /** 資料が長く、一部を切り捨てて生成したか */
      truncated: boolean;
    }
  | { success: false; error: string };

function json(body: TopicDraftGenerationResponse, status = 200) {
  return Response.json(body, { status });
}

/**
 * フォームの値（files / text / instructions / focus_points / brief）から資料本文を組み立て、下書きを生成する。
 */
export async function handleTopicDraftGeneration(
  formData: FormData
): Promise<Response> {
  const instructions = String(formData.get("instructions") ?? "");
  const focusPoints = String(formData.get("focus_points") ?? "").slice(0, 1000);
  const brief = String(formData.get("brief") ?? "").slice(0, 3000);

  const read = await readDocumentsFromForm(formData);
  if (!read.ok) return json({ success: false, error: read.error }, read.status);
  const { documentText, truncated } = read;

  try {
    const draft = await generateTopicDraft({
      documentText,
      instructions,
      focusPoints,
      brief,
    });
    return json({
      success: true,
      draft,
      knowledgeSource: knowledgeSourceWithBrief(
        brief,
        normalizeDocumentText(documentText, MAX_KNOWLEDGE_SOURCE_LENGTH).text,
        MAX_KNOWLEDGE_SOURCE_LENGTH
      ),
      truncated,
    });
  } catch (error) {
    console.error("Topic draft generation error:", error);
    return json(
      {
        success: false,
        error: "AIによる生成に失敗しました。時間をおいて再度お試しください。",
      },
      500
    );
  }
}
