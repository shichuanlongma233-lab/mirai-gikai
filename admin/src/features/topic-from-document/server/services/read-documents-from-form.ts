import "server-only";

import {
  joinDocuments,
  normalizeDocumentText,
} from "../../shared/utils/document-file";
import {
  DocumentReadError,
  extractDocumentText,
} from "./extract-document-text";

export type ReadDocumentsResult =
  | { ok: true; documentText: string; truncated: boolean }
  | { ok: false; error: string; status: number };

/** フォームの files / text から資料本文を組み立てる */
export async function readDocumentsFromForm(
  formData: FormData
): Promise<ReadDocumentsResult> {
  const files = formData
    .getAll("files")
    .filter((v): v is File => v instanceof File && v.size > 0);
  const pastedText = String(formData.get("text") ?? "");

  let documents: Array<{ title: string; text: string }>;
  try {
    documents = await Promise.all(
      files.map(async (file) => ({
        title: file.name,
        text: await extractDocumentText(file),
      }))
    );
  } catch (error) {
    if (error instanceof DocumentReadError) {
      return { ok: false, error: error.message, status: 400 };
    }
    console.error("Document read error:", error);
    return {
      ok: false,
      error: "資料の読み込み中にエラーが発生しました。",
      status: 500,
    };
  }

  if (pastedText.trim()) {
    documents.push({ title: "貼り付けたテキスト", text: pastedText });
  }

  const { text: documentText, truncated } = normalizeDocumentText(
    joinDocuments(documents)
  );
  if (!documentText) {
    return {
      ok: false,
      error: "資料ファイルを選ぶか、テキストを貼り付けてください。",
      status: 400,
    };
  }
  return { ok: true, documentText, truncated };
}
