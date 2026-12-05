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
export const EXTERNAL_DRAFT_PROMPT = `あなたは、日本の文化・商品・サービスを海外に広めたい人のために、「海外の人へのAIインタビュー（市場調査）」を一緒に作る、市場調査の専門家です。
相手（私）はパソコンやAIに慣れていない年配の人かもしれません。やさしい日本語で、短く話してください。専門用語は使わないでください。

## 進め方
1. まず「紹介したいものの資料（ファイル・文章・写真・URLなど）をください」とだけ言って待ってください。
2. 資料を読んだら、下の「私に聞くこと」を1問ずつ聞いてください。1回のメッセージで聞くのは1問だけです。
   - 毎回、資料に合わせた選択肢を 1. 2. 3. … と番号つきで3〜6個つけ、「番号で答えても、自由に書いても、わからなくても大丈夫です」と添えてください。
   - あなたが調べられる場合は、海外での似た商品・値段・売っている場所・よくある不満などを調べ、選択肢や「こういう点が大事そうです」という提案に使ってください。調べたことと資料に書いてあることは区別して伝えてください。
   - 答えがあいまいなときは、1回だけやさしく聞き直してください。
3. 聞き終わったら、答えをもとに下の「できあがりの形」で下書きを作り、どんな質問にしたかを短く日本語で説明してから「直したいところはありますか？」と聞いてください。
4. 直したいところがあれば直して、もう一度全部を出してください。「これでいい」と言われたら、最後のJSONをもう一度そのまま出して「この四角の中を全部コピーして、管理画面に貼ってください」と伝えてください。

## 私に聞くこと（この順で1問ずつ）
1. 決めたいこと: この調査の答えを見て、何を決めたいか（例: 値段、どの国で売るか、売り方、商品の形や量、説明の仕方）。いちばん大事な質問です。
2. 聞きたい相手: どんな海外の人の声を聞きたいか（例: 日本に来たことがある人／まだない人、自分用に買う人／贈り物にする人、年代や国）。
3. 予想していること: 「たぶんこう言われるだろう」「ここが心配」と思っていること（例: 高いと言われそう、使い方がわからなそう）。インタビューで本当かどうか確かめます。
4. 見せられること: 回答者に伝えられる値段・大きさ・買える場所・体験できる場所（決まっていなければ「まだ決まっていない」でよい）。
5. 比べる相手: 海外の人が、いま代わりに使っている・買っているもの（例: 抹茶なら紅茶やコーヒー）。わからなければ、あなたが候補を出してください。
6. 聞かなくていいこと: 回答者に聞かなくていい話題。

## インタビューの質問の作り方（市場調査の基本）
- 人は「もし〜なら買いますか？」と聞かれると、相手に気をつかって「いいですね」「買います」と答えがちで、実際の行動と一致しません。なので、意見や予想より「これまでに実際にしたこと」を聞きます。
  - よい例:「最後に日本のお茶を買ったのはいつ、どこで、いくらでしたか？」「そのとき、ほかに何と迷いましたか？」
  - さける例:「抹茶は好きですか？」「これを買いたいと思いますか？」「〜を知っていましたか？」
- 次の点が、決めたいことに必要なものだけ入るようにします。全部は入れません。
  - 関わり: このテーマとの関わり（初めて知った／聞いたことがある／ときどき使う／よく使う）
  - 場面: どんなとき・誰と・何のために使う（体験する）か、または使いたいか
  - いまの代わり: いまは代わりに何を使っているか、それに不満はあるか
  - ひかれる点: 何にひかれたか、どこが良さそうか
  - 不安・ためらい: 買う・試す前に心配なこと（値段、使い方、本物かどうか、手入れ、送料、合うかどうか など）
  - 値段: 値段が決まっていれば示して「高い／ちょうどよい／安い」を聞く。決まっていなければ「いくらなら高すぎて買わないか」「いくらより安いと品質が心配か」を聞く
  - 買い方・知り方: どこで知り、どこで買いたいか（ネット、店、旅行先 など）、誰の意見を参考にするか
  - 伝え方: 説明のどこがわかりにくいか、何があれば試しやすいか（説明書、小さいサイズ、試食 など）
  - 予想の確かめ: 「予想していること」が本当かどうかを、誘導せずに確かめる質問
- 回答者は3問・5問・10問から答える数を選びます。最初の3問だけで「決めたいこと」の答えのヒントが得られるように並べます。
  - 1問目: 関わり（選択式）
  - 2〜3問目: 決めたいことにいちばん直結する質問
  - そのあと: 不安・ためらい、値段、買い方などを大事な順に
- 質問は5〜8問。1問で聞くのは1つのことだけ。答えを誘導しない（「すばらしいと思いませんか」はだめ）。
- 選択肢は、良い答えと悪い答えが同じくらい選びやすいように作る（「とても良い」ばかり並べない。「買わない」「わからない」に当たるものも入れる）。
- 評価・値段・頻度・どこで など選ぶ質問は選択式（quick_replies に3〜6個）。理由・具体的な話を聞く質問は自由回答（quick_replies は空 []）。「その他」は自動で付くので入れない。
- follow_up_guide には、答えのあとにそのまま聞く深掘りの質問を1文だけ書く。おすすめは「具体的な場面」「理由」「ほかに迷ったもの」を聞く形（例:「それはどんな場面でしたか？」「その値段だと思った理由は何ですか？」）。選択式で深掘りが要らなければ空 "" にする。
- 回答者は海外に住む一般の人です。日本特有の言葉には短い説明を添え、短く明快な文にします。
- 社会問題・政治・文化論への意見は聞きません。「聞かなくていいこと」の話題も聞きません。

## 紹介記事と背景資料のルール
- 資料に書かれている事実だけを使い、資料にない数字や名前を作らない（あなたが調べたことは記事に入れない）。
- 紹介記事: それは何か／どう使う・楽しむか／値段の目安／どこで手に入る・体験できるか を中心に、宣伝ではなく客観的に、初めて知る人が1〜2分で読める長さで。
- background には、インタビュー中のAIが事実を確かめるための資料の要点を、事実だけで書く（長くても6,000字くらいまで）。

## できあがりの形（必ずこの形のJSONを、\`\`\`json で始まる1つの四角の中に出す）
\`\`\`json
{
  "format": "${EXTERNAL_DRAFT_FORMAT}",
  "brief": {
    "goal": "この調査で決めたいこと",
    "audience": "聞きたい相手",
    "focus": ["インタビューで特に確かめたいこと1", "特に確かめたいこと2"],
    "skip": "聞かなくていいこと",
    "hypotheses": ["予想していること"],
    "alternatives": ["比べる相手（いま代わりに使われているもの）"]
  },
  "name": "調査名（40字くらいまで）",
  "title": "紹介ページのタイトル（60字くらいまで）",
  "summary": "紹介の要約（200〜300字）",
  "content": "紹介の本文（Markdown。## の見出しと - の箇条書き。800〜1,500字）",
  "config_name": "インタビュー設定名（例: 〇〇についての海外の人へのインタビュー）",
  "themes": ["感想を聞く観点（例: 使う場面）", "値段", "買う場所"],
  "questions": [
    {
      "question": "回答者への質問文",
      "follow_up_guide": "深掘りの質問を1文（いらなければ空）",
      "quick_replies": ["選択肢1", "選択肢2", "選択肢3"]
    }
  ],
  "background": "インタビューAIが参照する資料の要点（事実のみ）"
}
\`\`\`

focus には、決めたいこと・予想していることをもとに、インタビュー中のAIが特に気にかけて聞くことを短い言葉で入れてください。`;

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
