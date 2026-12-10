/**
 * インタビューの進め方を、同じ資料・同じAI回答者で比べる。
 *
 * 比べる方式:
 *   mirai … みらい議会と同じ「都度深掘りモード」（1つのAIが全文と質問リストを見て進める）
 *   memo  … 今のコードの回答メモ方式
 *   base  … 直す前の回答メモ方式（BASELINE_PILLARS に古い pillars フォルダを指定したときだけ）
 *
 * 使い方（web フォルダで）:
 *   ANTHROPIC_API_KEY=... npx tsx scripts/compare-engines/run.ts [case名] [方式,...]
 *   例: npx tsx scripts/compare-engines/run.ts matcha mirai,memo
 * 結果は scripts/compare-engines/results/ に Markdown で出る。
 */
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { generateText, Output } from "ai";
import { z } from "zod";
import { configureClaudeDefaultProvider } from "@mirai-gikai/shared/ai/claude-provider";
import { buildLoopModeSystemPrompt } from "../../../packages/shared/src/interview-prompts/loop-mode";
import * as currentPillars from "../../../packages/shared/src/pillars";
import { buildQuestionLimitGuidance } from "../../src/features/interview-session/shared/utils/classic-question-limit";

const here = dirname(fileURLToPath(import.meta.url));
const MODEL = process.env.CLAUDE_MODEL || "claude-sonnet-5-5";
/** AIが聞く回数の上限（回答者が「10問」を選んだときと同じ） */
const QUESTION_LIMIT = Number(process.env.QUESTION_LIMIT || 10);
/** 1回のインタビューの往復の上限（止まらないときの安全策） */
const MAX_TURNS = 24;

configureClaudeDefaultProvider({
  ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
  CLAUDE_MODEL: process.env.CLAUDE_MODEL,
  CLAUDE_EFFORT: process.env.CLAUDE_EFFORT,
});

interface Question {
  id: string;
  question: string;
  follow_up_guide?: string;
  quick_replies?: string[];
}
interface Case {
  id: string;
  bill: {
    name: string;
    knowledge_source: string;
    bill_content: { title: string; summary: string; content: string };
  };
  themes: string[];
  estimatedDuration: number;
  questions: Question[];
  personas: Array<{ id: string; label: string; profile: string }>;
}
type Msg = { role: "assistant" | "user"; content: string };
interface Turn {
  ai: string;
  choices: string[] | null;
  note?: string;
  user?: string;
}

let calls = 0;
let inputTokens = 0;
let outputTokens = 0;

async function ask<T>(
  schema: z.ZodType<T>,
  system: string,
  prompt: string | undefined,
  messages?: Msg[]
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      calls++;
      const r = await generateText({
        model: MODEL,
        system,
        ...(messages ? { messages } : { prompt: prompt ?? "" }),
        output: Output.object({ schema }),
      });
      inputTokens += r.usage.inputTokens ?? 0;
      outputTokens += r.usage.outputTokens ?? 0;
      return r.output as T;
    } catch (e) {
      if (attempt >= 2) throw e;
      console.error("  retry:", (e as Error).message.slice(0, 120));
      await new Promise((res) => setTimeout(res, 3000 * (attempt + 1)));
    }
  }
}

/* ───────── AI回答者 ───────── */

const respondentSchema = z.object({
  reply: z.string().describe("回答者としての返事（日本語）"),
});

async function respond(
  c: Case,
  persona: Case["personas"][number],
  transcript: Turn[]
): Promise<string> {
  const history = transcript
    .map(
      (t) =>
        `インタビュアー: ${t.ai}${t.choices ? `\n（選択肢ボタン: ${t.choices.join(" / ")}）` : ""}${t.user ? `\nあなた: ${t.user}` : ""}`
    )
    .join("\n\n");
  const system = `あなたは市場調査のインタビューに答える回答者を演じます。次の人物になりきって、最後の質問に答えてください。
人物: ${persona.profile}

ルール:
- 日本語で答える（外国の方が日本語で答えている想定。自然な日本語でよい）。
- 人物設定にない細かいことは、その人らしく自然に作ってよい。ただし設定と矛盾させない。
- 人物の話し方（長さ・具体さ）を守る。インタビュアーの期待に合わせすぎない。
- 選択肢ボタンがあり、その中から選ぶのが自然なら、ボタンの文字だけをそのまま返してよい。
- 資料（${c.bill.bill_content.title}）はインタビューの前にざっと読んだ。`;
  const out = await ask(
    respondentSchema,
    system,
    `## これまでのやりとり\n${history}\n\nいまの質問に、回答者として返事をしてください。`
  );
  return out.reply.trim();
}

/* ───────── みらい議会方式（都度深掘りモード） ───────── */

const miraiSchema = z.object({
  text: z.string(),
  quick_replies: z.array(z.string()).nullable(),
  question_id: z.string().nullable(),
  topic_title: z.string().nullable(),
  next_stage: z.enum(["chat", "summary"]),
});

async function runMirai(c: Case, persona: Case["personas"][number]) {
  const transcript: Turn[] = [];
  const messages: Msg[] = [
    { role: "user", content: "インタビューを始めてください。" },
  ];
  const asked = new Set<string>();
  const start = Date.now();
  for (let i = 0; i < MAX_TURNS; i++) {
    const elapsed = (Date.now() - start) / 60000;
    const system = buildLoopModeSystemPrompt({
      bill: c.bill,
      interviewConfig: { themes: c.themes },
      questions: c.questions,
      currentStage: "chat",
      askedQuestionIds: asked,
      remainingMinutes: Math.max(0, c.estimatedDuration - elapsed),
    });
    // 本番と同じ「質問数」の指示（選んだ数に達したら、本番では「もう少し答えるか」を聞く）
    if (transcript.length >= QUESTION_LIMIT) {
      transcript.push({
        ai: "（選んだ質問数に達したので終了）",
        choices: null,
        note: "（終了）",
      });
      break;
    }
    const limitNote = buildQuestionLimitGuidance(
      QUESTION_LIMIT,
      QUESTION_LIMIT - transcript.length
    );
    const out = await ask(
      miraiSchema,
      `${system}${limitNote}\n\n回答は日本語で書いてください。`,
      undefined,
      messages
    );
    if (out.question_id) asked.add(out.question_id);
    if (out.next_stage === "summary") {
      transcript.push({ ai: out.text, choices: null, note: "（終了）" });
      break;
    }
    const turn: Turn = {
      ai: out.text,
      choices: out.quick_replies?.length ? out.quick_replies : null,
      note: out.question_id ? `質問ID ${out.question_id}` : "深掘り",
    };
    transcript.push(turn);
    turn.user = await respond(c, persona, transcript);
    messages.push(
      { role: "assistant", content: JSON.stringify(out) },
      { role: "user", content: turn.user }
    );
    process.stdout.write(".");
  }
  return transcript;
}

/* ───────── 回答メモ方式 ───────── */

type PillarsModule = typeof currentPillars;

async function runMemo(
  pillars: PillarsModule,
  c: Case,
  persona: Case["personas"][number]
) {
  const set = pillars.pillarSetFromQuestions(
    c.questions.map((q, i) => ({ ...q, question_order: i + 1 })),
    {
      title: c.bill.bill_content.title,
      themes: c.themes,
      estimatedDuration: c.estimatedDuration,
    }
  );
  if (!set) throw new Error("no pillars");
  const deps = {
    record: (p: { system: string; prompt: string }) =>
      ask(pillars.recorderOutputSchema, p.system, p.prompt),
    write: (p: { system: string; prompt: string }) =>
      ask(pillars.writerOutputSchema, p.system, p.prompt),
  };
  const material = [c.bill.bill_content.title, c.bill.bill_content.summary]
    .join("\n")
    .slice(0, 300);
  const background =
    "buildBackground" in pillars
      ? (pillars as PillarsModule).buildBackground(c.bill)
      : undefined;
  const ctx = { set, locale: "ja" as const, material, background };

  const transcript: Turn[] = [];
  const texts: Msg[] = [];
  let r = await pillars.startInterview(ctx, deps, {
    pillarVersion: 0,
    questionLimit: QUESTION_LIMIT,
  });
  for (let i = 0; i < MAX_TURNS; i++) {
    const note =
      r.action.kind === "ask"
        ? `${r.action.pointId} / ${r.action.mode}`
        : "（終了）";
    const turn: Turn = { ai: r.text, choices: r.quickReplies, note };
    transcript.push(turn);
    if (r.nextStage === "summary") break;
    // 「もう少し答えるか」は、比べやすくするため終える
    if (r.memo.awaitingMore) {
      turn.note = "（質問数に達したので終了）";
      break;
    }
    turn.user = await respond(c, persona, transcript);
    texts.push(
      { role: "assistant", content: r.text },
      { role: "user", content: turn.user }
    );
    r = await pillars.runTurn(ctx, deps, {
      memo: r.memo,
      userMessage: turn.user,
      lastQuestion: r.text,
      recent: texts,
    });
    process.stdout.write(".");
  }
  return transcript;
}

/* ───────── 採点（どの方式かは伏せる） ───────── */

const judgeSchema = z.object({
  results: z.array(
    z.object({
      label: z.string(),
      fit: z.number().describe("深掘りが回答者の答えにかみ合っているか 1〜5"),
      insight: z.number().describe("市場調査として役立つ具体的な話をどれだけ引き出せたか 1〜5"),
      no_repeat: z.number().describe("聞き直し・重複・答え済みのことを聞く がないか 1〜5"),
      instructions: z.number().describe("管理者の追加指示（苦味→和菓子、価格は自国通貨、など）を守れたか 1〜5"),
      natural: z.number().describe("会話として自然で、答えやすいか 1〜5"),
      coverage: z.number().describe("決めた質問数の中で、調査目的の大事な点を聞けたか 1〜5"),
      comment: z.string().describe("よかった点と悪かった点を、具体的なやりとりを挙げて2〜4文で"),
    })
  ),
  best: z.string().describe("いちばん良かったもののラベル"),
});

function transcriptText(t: Turn[]): string {
  return t
    .map(
      (x, i) =>
        `${i + 1}. AI: ${x.ai}${x.choices ? `\n   （選択肢: ${x.choices.join(" / ")}）` : ""}${x.user ? `\n   回答者: ${x.user}` : ""}`
    )
    .join("\n");
}

async function judge(
  c: Case,
  persona: Case["personas"][number],
  runs: Array<{ engine: string; transcript: Turn[] }>
) {
  const labels = ["X", "Y", "Z", "W"];
  const shuffled = [...runs].sort(() => Math.random() - 0.5);
  const blocks = shuffled
    .map((r, i) => `### インタビュー${labels[i]}\n${transcriptText(r.transcript)}`)
    .join("\n\n");
  const out = await ask(
    judgeSchema,
    "あなたは市場調査のインタビューの質を評価する専門家です。公平に、厳しめに採点します。",
    `同じ回答者（${persona.profile}）に、同じ資料で行ったインタビューが${runs.length}つあります。決めた質問数は${QUESTION_LIMIT}問（深掘りを含む）です。

## 調査の目的と管理者の指示
${c.bill.knowledge_source}

## 事前に用意した質問と深掘りのしかた
${c.questions.map((q) => `- ${q.question}${q.follow_up_guide ? `（深掘り: ${q.follow_up_guide}）` : ""}`).join("\n")}

${blocks}

それぞれを1〜5で採点し、ラベル（X/Y/Z…）で返してください。`
  );
  return out.results.map((r) => ({
    ...r,
    engine: shuffled[labels.indexOf(r.label)]?.engine ?? "?",
    best: out.best === r.label,
  }));
}

/* ───────── 実行 ───────── */

async function main() {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error("ANTHROPIC_API_KEY がありません");
  }
  const caseId = process.argv[2] || "matcha";
  const engines = (process.argv[3] || "mirai,memo").split(",");
  const c: Case = JSON.parse(
    readFileSync(join(here, "cases", `${caseId}.json`), "utf8")
  );
  const baseline = process.env.BASELINE_PILLARS
    ? ((await import(
        pathToFileURL(join(process.env.BASELINE_PILLARS, "index.ts")).href
      )) as PillarsModule)
    : null;

  const outDir = join(here, "results");
  mkdirSync(outDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const lines: string[] = [
    `# 方式くらべ: ${c.bill.name}`,
    "",
    `モデル ${MODEL} / 質問数 ${QUESTION_LIMIT}問 / ${new Date().toISOString()}`,
    "",
  ];
  const scores: Array<Record<string, unknown>> = [];

  for (const persona of c.personas) {
    console.log(`\n■ ${persona.label}`);
    const runs: Array<{ engine: string; transcript: Turn[] }> = [];
    for (const engine of engines) {
      process.stdout.write(`  ${engine} `);
      const transcript =
        engine === "mirai"
          ? await runMirai(c, persona)
          : engine === "base"
            ? await runMemo(baseline ?? currentPillars, c, persona)
            : await runMemo(currentPillars, c, persona);
      runs.push({ engine, transcript });
      console.log(` ${transcript.length}問`);
    }
    const judged = await judge(c, persona, runs);
    scores.push(...judged.map((j) => ({ persona: persona.id, ...j })));

    lines.push(`## ${persona.label}`, "", `> ${persona.profile}`, "");
    lines.push(
      "| 方式 | かみ合い | 引き出し | 重複なし | 指示 | 自然さ | 網羅 | 合計 |",
      "|---|---|---|---|---|---|---|---|"
    );
    for (const j of judged.sort((a, b) => a.engine.localeCompare(b.engine))) {
      const total =
        j.fit + j.insight + j.no_repeat + j.instructions + j.natural + j.coverage;
      lines.push(
        `| ${j.engine}${j.best ? " ★" : ""} | ${j.fit} | ${j.insight} | ${j.no_repeat} | ${j.instructions} | ${j.natural} | ${j.coverage} | ${total} |`
      );
    }
    lines.push("");
    for (const j of judged) lines.push(`- **${j.engine}**: ${j.comment}`);
    lines.push("");
    for (const r of runs) {
      lines.push(`### ${r.engine} のやりとり`, "");
      r.transcript.forEach((t, i) => {
        lines.push(
          `${i + 1}. **AI**: ${t.ai}${t.note ? ` _(${t.note})_` : ""}`
        );
        if (t.choices) lines.push(`   - 選択肢: ${t.choices.join(" / ")}`);
        if (t.user) lines.push(`   - **回答者**: ${t.user}`);
      });
      lines.push("");
    }
  }

  lines.splice(
    4,
    0,
    `AI呼び出し ${calls}回 / 入力 ${inputTokens} トークン / 出力 ${outputTokens} トークン`,
    ""
  );
  const md = join(outDir, `${caseId}-${stamp}.md`);
  writeFileSync(md, lines.join("\n"));
  writeFileSync(
    join(outDir, `${caseId}-${stamp}.json`),
    JSON.stringify(scores, null, 2)
  );
  console.log(`\n結果: ${md}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
