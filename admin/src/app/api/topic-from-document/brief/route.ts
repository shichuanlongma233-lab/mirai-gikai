import { requireAdmin } from "@/features/auth/server/lib/auth-server";
import { handleBriefQuestions } from "@/features/topic-from-document/server/services/handle-brief-questions";

// 資料の読み込みと LLM 生成に時間がかかるため長めにとる
export const maxDuration = 180;

/**
 * 資料を読み、下書きを作る前に管理者へたずねる質問を作る。
 */
export async function POST(req: Request) {
  try {
    await requireAdmin();
  } catch {
    return new Response("Unauthorized", { status: 401 });
  }

  return handleBriefQuestions(await req.formData());
}
