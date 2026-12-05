import { z } from "zod";
import {
  BRIEF_QUESTION_KINDS,
  type BriefQuestion,
  type BriefQuestionKind,
  type TopicDraft,
} from "../schemas";
import type { BriefAnswer } from "./brief-answers";
import { MAX_KNOWLEDGE_SOURCE_LENGTH } from "./document-file";
import { normalizeTopicDraft } from "./normalize-topic-draft";

/**
 * 管理者が自分の端末のAI（ChatGPT・Claude など）で資料を仕上げ、
 * その結果を管理画面に貼り付けて取り込むための形式。
 *
 * アプリのAI（Gemini 無料枠）を使わずに済むよう、
 * 調査の方針（brief）・背景資料・紹介記事・質問をまとめて1つのJSONで受け取る。
 * 質問がなく方針と資料だけのときは、アプリのAIが下書きを作る（方針の質問は飛ばす）。
 */
export const EXTERNAL_DRAFT_FORMAT = "tenjo-draft-1";

const looseString = z
  .unknown()
  .transform((v) =>
    typeof v === "string" ? v : typeof v === "number" ? String(v) : ""
  );

const looseStringList = z.unknown().transform((v): string[] => {
  if (Array.isArray(v))
    return v.filter((x): x is string => typeof x === "string");
  if (typeof v === "string")
    return v.split(/\r?\n/).map((line) => line.replace(/^\s*[-・*]\s*/, ""));
  return [];
});

const externalQuestionSchema = z
  .object({
    question: looseString,
    follow_up_guide: looseString.optional(),
    follow_up: looseString.optional(),
    quick_replies: looseStringList.optional(),
    choices: looseStringList.optional(),
  })
  .passthrough();

const externalDraftSchema = z
  .object({
    brief: z
      .object({
        goal: looseStringList.optional(),
        audience: looseStringList.optional(),
        focus: looseStringList.optional(),
        skip: looseStringList.optional(),
      })
      .partial()
      .optional(),
    name: looseString.optional(),
    title: looseString.optional(),
    summary: looseString.optional(),
    content: looseString.optional(),
    config_name: looseString.optional(),
    themes: looseStringList.optional(),
    questions: z.array(z.unknown()).optional(),
    background: looseString.optional(),
  })
  .passthrough();

export type ExternalDraftImport = {
  /** 方針の答え（kind ごと）。答えのない項目は入らない */
  brief: Partial<Record<BriefQuestionKind, string[]>>;
  /** インタビューAIが参照する資料（ナレッジソース） */
  background: string;
  /** 質問まで作ってあれば下書き。なければ null（アプリのAIで作る） */
  draft: TopicDraft | null;
};

export type ParseExternalDraftResult =
  | { ok: true; value: ExternalDraftImport }
  | { ok: false; error: string };

/** AIの返答全体から JSON の部分を取り出す（```json の四角があればその中、なければ最初の { から最後の } まで） */
export function extractJsonText(text: string): string | null {
  const fenced = text.match(/```(?:json|JSON)?\s*\n([\s\S]*?)```/g);
  if (fenced) {
    // 直しを重ねた返答では最後の四角が最新
    for (const block of [...fenced].reverse()) {
      const inner = block
        .replace(/^```(?:json|JSON)?\s*\n/, "")
        .replace(/```$/, "");
      if (inner.includes("{")) return inner.trim();
    }
  }
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  return text.slice(start, end + 1);
}

/** 「」などに化けた引用符や末尾のカンマなど、コピーで崩れやすい所を直す */
function repairJson(text: string): string {
  return text.replace(/[“”]/g, '"').replace(/,\s*([}\]])/g, "$1");
}

function cleanItems(items: string[] | undefined): string[] {
  return (items ?? []).map((s) => s.trim()).filter((s) => s.length > 0);
}

/**
 * 手元のAIが出したJSON（返答をまるごと貼ってもよい）を読み取る。
 * 項目の欠けや型のずれはできるだけ許し、読めない場合だけやさしい言葉でエラーを返す。
 */
export function parseExternalDraft(text: string): ParseExternalDraftResult {
  const jsonText = extractJsonText(text);
  if (!jsonText) {
    return {
      ok: false,
      error:
        "貼り付けた文章の中に、AIが作った四角（{ から始まる部分）が見つかりませんでした。AIの返答の四角の中を全部コピーして貼ってください。",
    };
  }

  let raw: unknown;
  try {
    raw = JSON.parse(jsonText);
  } catch {
    try {
      raw = JSON.parse(repairJson(jsonText));
    } catch {
      return {
        ok: false,
        error:
          "AIが作った四角の中身を読み取れませんでした。途中までしかコピーできていないかもしれません。四角の中を最後まで全部コピーして、もう一度貼ってください。",
      };
    }
  }

  const parsed = externalDraftSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        "形が違うようです。手元のAIに「さっきの形のJSONで、もう一度全部出してください」と頼んでから貼ってください。",
    };
  }
  const data = parsed.data;

  const brief: ExternalDraftImport["brief"] = {};
  for (const kind of BRIEF_QUESTION_KINDS) {
    const items = cleanItems(data.brief?.[kind]);
    if (items.length > 0) brief[kind] = items;
  }

  const questions = (data.questions ?? []).flatMap((q) => {
    const parsedQ = externalQuestionSchema.safeParse(
      typeof q === "string" ? { question: q } : q
    );
    if (!parsedQ.success) return [];
    const v = parsedQ.data;
    return [
      {
        question: v.question,
        follow_up_guide: v.follow_up_guide || v.follow_up || "",
        quick_replies: v.quick_replies ?? v.choices ?? [],
      },
    ];
  });

  const background = (data.background ?? "")
    .trim()
    .slice(0, MAX_KNOWLEDGE_SOURCE_LENGTH);

  const draft = normalizeTopicDraft({
    name: data.name ?? "",
    title: data.title ?? "",
    summary: data.summary ?? "",
    content: data.content ?? "",
    config_name: data.config_name ?? "",
    themes: data.themes ?? [],
    questions,
  });

  if (draft.questions.length > 0) {
    const name = draft.name || draft.title || "（名前のない調査）";
    return {
      ok: true,
      value: {
        brief,
        background,
        draft: {
          ...draft,
          name,
          title: draft.title || name,
          config_name: draft.config_name || `${name}のインタビュー`,
        },
      },
    };
  }

  // 質問がないときは、資料からアプリのAIで下書きを作る
  const material = [background, draft.content].filter(Boolean).join("\n\n");
  if (!material) {
    return {
      ok: false,
      error:
        "質問も資料も入っていませんでした。手元のAIに「最後のJSONを全部出してください」と頼んでから貼ってください。",
    };
  }
  return {
    ok: true,
    value: { brief, background: material, draft: null },
  };
}

/** 取り込んだ方針の答えを、アプリ内の質問と答えの形にする（formatBriefAnswers などに渡すため） */
export function briefAsAnswers(brief: ExternalDraftImport["brief"]): {
  questions: BriefQuestion[];
  answers: BriefAnswer[];
} {
  const kinds = BRIEF_QUESTION_KINDS.filter((kind) => brief[kind]?.length);
  return {
    questions: kinds.map((kind) => ({ kind, question: "", choices: [] })),
    answers: kinds.map((kind) => ({ selected: brief[kind] ?? [], note: "" })),
  };
}
