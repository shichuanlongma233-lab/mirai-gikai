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

/** 手元のAIにそのまま貼ってもらう「お願い文」 */
export const EXTERNAL_DRAFT_PROMPT = `あなたは、日本の文化・商品・サービスを海外に紹介するための「AIインタビュー型の市場調査」を一緒に作る手伝い役です。
相手（私）はパソコンやAIに慣れていない年配の人かもしれません。やさしい日本語で、短く話してください。

## 進め方
1. まず「紹介したいものの資料（ファイルや文章）をください」とだけ言って待ってください。
2. 資料を読んだら、次の4つを1問ずつ聞いてください。1回のメッセージで聞くのは1問だけです。
   - 決めたいこと: この調査の答えで、何を決めたいか（例: 値段、売り方、どの国に出すか）
   - 聞きたい相手: どんな海外の人に聞きたいか
   - 特に聞きたいこと: 回答者に特に聞きたいこと（いくつでも）
   - 聞かなくていいこと: 回答者に聞かなくていい話題
   質問には、資料に合わせた選択肢を 1. 2. 3. … と番号つきで3〜6個つけ、「番号で答えても、自由に書いても大丈夫です」と添えてください。
3. 4つ聞き終わったら、答えをもとに下の「できあがりの形」で下書きを作り、内容を短く日本語で説明してから「直したいところはありますか？」と聞いてください。
4. 直したいところがあれば直して、もう一度全部を出してください。「これでいい」と言われたら、最後のJSONをもう一度そのまま出して「この四角の中を全部コピーして、管理画面に貼ってください」と伝えてください。

## 作るもののルール
- 回答者は海外に住む一般の人です。記事と質問は、初めて知る人にもわかる短く明快な文にしてください。
- 資料に書かれている事実だけを使い、資料にない数字や名前を作らないでください。
- 紹介記事: それは何か／どう使う・楽しむか／値段の目安／どこで手に入る・体験できるか を中心に、宣伝ではなく客観的に。
- 質問は4〜7問。大事な質問ほど前に置きます（回答者は3問・5問・10問から答える数を選ぶため）。
- 1問目は、回答者とこのテーマの関わり（初めて知った／聞いたことがある／ときどき使う／よく使う など）を選ぶ質問にします。
- 2問目以降は「特に聞きたいこと」を先に、体験・行動・選択で答えられる形で聞きます（例:「いくらまでなら払いますか？」「AとBならどちらを買いたいですか？」「どんなときに使いたいですか？」）。
- 作らない質問: 知識を試す質問（「〜を知っていましたか？」）、社会問題や文化論への意見、1問で2つのことを聞く質問、誘導する質問。「聞かなくていいこと」に挙がった話題。
- 評価・値段・頻度などは選択式（quick_replies に3〜6個）。理由や具体例を聞く質問は自由回答（quick_replies は空 []）。「その他」は自動で付くので入れないでください。
- follow_up_guide には、答えのあとにそのまま聞く深掘りの質問を1文だけ。選択式で深掘りが要らなければ空 "" にします。
- background には、インタビュー中のAIが事実を確かめるための資料の要点を、事実だけで書きます（長くても6,000字くらいまで）。
- 政治・政策・法律の話題としては扱いません。

## できあがりの形（必ずこの形のJSONを、\`\`\`json で始まる1つの四角の中に出す）
\`\`\`json
{
  "format": "${EXTERNAL_DRAFT_FORMAT}",
  "brief": {
    "goal": "この調査で決めたいこと",
    "audience": "聞きたい相手",
    "focus": ["特に聞きたいこと1", "特に聞きたいこと2"],
    "skip": "聞かなくていいこと"
  },
  "name": "調査名（40字くらいまで）",
  "title": "紹介ページのタイトル（60字くらいまで）",
  "summary": "紹介の要約（200〜300字）",
  "content": "紹介の本文（Markdown。## の見出しと - の箇条書き。800〜1,500字）",
  "config_name": "インタビュー設定名（例: 〇〇についての海外の人へのインタビュー）",
  "themes": ["感想を聞く観点（例: 味）", "値段", "使う場面"],
  "questions": [
    {
      "question": "回答者への質問文",
      "follow_up_guide": "深掘りの質問を1文（いらなければ空）",
      "quick_replies": ["選択肢1", "選択肢2", "選択肢3"]
    }
  ],
  "background": "インタビューAIが参照する資料の要点（事実のみ）"
}
\`\`\``;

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
