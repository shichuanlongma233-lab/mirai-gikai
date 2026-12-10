import type { BriefQuestion, BriefQuestionKind } from "../schemas";

/** 1問への答え（選んだ選択肢と、自分で書いた言葉） */
export type BriefAnswer = {
  selected: string[];
  note: string;
};

const KIND_LABELS: Record<BriefQuestionKind, string> = {
  goal: "この調査で決めたいこと",
  audience: "聞きたい相手",
  focus: "回答者に特に聞きたいこと",
  skip: "聞かなくていいこと",
};

function answerText(answer: BriefAnswer | undefined): string {
  if (!answer) return "";
  const parts = [...answer.selected, answer.note.trim()].filter(
    (t) => t.length > 0
  );
  return parts.join("、");
}

/** 質問と答えを、下書きを作るAIに渡す「調査の方針」の文にする。答えのない質問は省く */
export function formatBriefAnswers(
  questions: BriefQuestion[],
  answers: BriefAnswer[]
): string {
  return questions
    .map((q, i) => {
      const text = answerText(answers[i]);
      return text ? `- ${KIND_LABELS[q.kind]}: ${text}` : null;
    })
    .filter((line): line is string => line !== null)
    .join("\n");
}

/** 「特に聞きたいこと」に入れる文（focus の質問への答えを1行ずつ） */
export function focusPointsFromBrief(
  questions: BriefQuestion[],
  answers: BriefAnswer[]
): string {
  return questions
    .flatMap((q, i) => {
      if (q.kind !== "focus") return [];
      const a = answers[i];
      if (!a) return [];
      return [...a.selected, a.note.trim()];
    })
    .filter((t) => t.length > 0)
    .join("\n");
}

/** AIが作った質問を整える（空の質問・選択肢を除き、選択肢は6件まで・重複なし） */
export function normalizeBriefQuestions(
  questions: BriefQuestion[]
): BriefQuestion[] {
  return questions
    .map((q) => ({
      kind: q.kind,
      question: q.question.trim(),
      choices: [...new Set(q.choices.map((c) => c.trim()))]
        .filter((c) => c.length > 0)
        .slice(0, 6),
    }))
    .filter((q) => q.question.length > 0 && q.choices.length > 0);
}

/**
 * インタビュー中のAIが読む「背景知識」の先頭に、調査の方針（管理者の答え）を足す。
 * みらい議会方式では背景知識がそのままAIへの指示になるため、
 * 「決めたいこと」「聞きたい相手」「聞かなくていいこと」もAIに届くようにする。
 */
export function knowledgeSourceWithBrief(
  briefText: string,
  material: string,
  max: number
): string {
  const brief = briefText.trim();
  const body = material.trim();
  if (!brief) return body.slice(0, max);
  if (body.startsWith(BRIEF_HEADING)) return body.slice(0, max);
  const head = `${BRIEF_HEADING}\n${brief}`;
  return (body ? `${head}\n\n${body}` : head).slice(0, max);
}

const BRIEF_HEADING = "【調査の方針（管理者の答え）】";
