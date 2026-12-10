import { BACKGROUND_MAX } from "./prompts";

/** 聞き手に渡す資料の本文と背景知識の元になる項目 */
export interface BackgroundSource {
  bill_content?: { content?: string | null } | null;
  knowledge_source?: string | null;
}

/**
 * 聞き手に渡す「資料の本文と背景知識」を作る。
 * 背景知識（管理者の追加指示を含む）を先に置き、長すぎるときは本文の後ろを省く。
 */
export function buildBackground(source: BackgroundSource | null): string {
  const knowledge = source?.knowledge_source?.trim() ?? "";
  const content = source?.bill_content?.content?.trim() ?? "";
  const parts = [
    knowledge ? `【背景知識・管理者のメモ】\n${knowledge}` : "",
    content ? `【資料の本文】\n${content}` : "",
  ].filter(Boolean);
  return parts.join("\n\n").slice(0, BACKGROUND_MAX);
}
