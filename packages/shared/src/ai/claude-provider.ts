import { createAnthropic } from "@ai-sdk/anthropic";

/**
 * Claude（Anthropic）の API キーだけで動かすための設定。
 *
 * 環境変数 ANTHROPIC_API_KEY が設定されているときは、AI SDK の既定プロバイダーを
 * Claude に差し替え、どのモデル指定でも Claude で動くようにする。
 * Gemini より優先する。Gemini に戻すときは AI_PROVIDER=gemini にするか、
 * ANTHROPIC_API_KEY を消す（AI_PROVIDER=gateway なら両方とも使わない）。
 */

/** Claude 以外のモデルが指定されたときに使う既定のモデル（CLAUDE_MODEL で変更可） */
export const DEFAULT_CLAUDE_MODEL = "claude-sonnet-5-5";

type Effort = "low" | "medium" | "high" | "xhigh" | "max";

/** 既定の考える深さ。インタビューの会話は速さと料金を優先して low にする（CLAUDE_EFFORT で変更可） */
export const DEFAULT_CLAUDE_EFFORT: Effort = "low";

export type ClaudeProviderEnv = {
  ANTHROPIC_API_KEY?: string;
  CLAUDE_MODEL?: string;
  CLAUDE_EFFORT?: string;
  AI_PROVIDER?: string;
};

export function toEffort(value: string | undefined): Effort {
  const v = value?.trim();
  return v === "low" ||
    v === "medium" ||
    v === "high" ||
    v === "xhigh" ||
    v === "max"
    ? v
    : DEFAULT_CLAUDE_EFFORT;
}

type CallOptions = {
  providerOptions?: Record<string, Record<string, unknown> | undefined>;
};

/** 呼び出し側で effort の指定が無ければ、既定の effort を足す */
export function withDefaultEffort<T extends CallOptions>(
  options: T,
  effort: Effort
): T {
  const anthropic = options.providerOptions?.anthropic ?? {};
  if ("effort" in anthropic) {
    return options;
  }
  return {
    ...options,
    providerOptions: {
      ...options.providerOptions,
      anthropic: { ...anthropic, effort },
    },
  };
}

/**
 * Gateway 形式のモデル ID を Claude のモデル ID にする。
 * Gateway 形式（"anthropic/claude-haiku-4.5" など）は ID の書き方が違うため、
 * すべて既定モデルに寄せる。"claude-" で始まる素の ID だけはそのまま使う。
 */
export function toClaudeModelId(modelId: string, fallbackModel: string): string {
  if (modelId.startsWith("claude-")) {
    return modelId;
  }
  return fallbackModel;
}

/** Claude に差し替えるかどうか */
export function shouldUseClaude(env: ClaudeProviderEnv): boolean {
  return (
    Boolean(env.ANTHROPIC_API_KEY?.trim()) &&
    env.AI_PROVIDER !== "gateway" &&
    env.AI_PROVIDER !== "gemini"
  );
}

let configured = false;

/**
 * 条件を満たすとき、AI SDK の既定プロバイダーを Claude にする。
 * サーバー側でだけ動かし、何度呼んでも1回だけ設定する。
 */
export function configureClaudeDefaultProvider(
  env: ClaudeProviderEnv = (globalThis as { process?: { env: ClaudeProviderEnv } })
    .process?.env ?? {}
): void {
  if (configured || typeof window !== "undefined" || !shouldUseClaude(env)) {
    return;
  }
  configured = true;

  const anthropic = createAnthropic({
    apiKey: env.ANTHROPIC_API_KEY?.trim(),
  });
  const fallbackModel = env.CLAUDE_MODEL?.trim() || DEFAULT_CLAUDE_MODEL;
  const effort = toEffort(env.CLAUDE_EFFORT);

  (globalThis as { AI_SDK_DEFAULT_PROVIDER?: unknown }).AI_SDK_DEFAULT_PROVIDER =
    {
      specificationVersion: "v3",
      languageModel: (modelId: string) => {
        const base = anthropic.languageModel(
          toClaudeModelId(modelId, fallbackModel)
        );
        return {
          specificationVersion: base.specificationVersion,
          provider: base.provider,
          modelId: base.modelId,
          supportedUrls: base.supportedUrls,
          doGenerate: (options: Parameters<typeof base.doGenerate>[0]) =>
            base.doGenerate(withDefaultEffort(options, effort)),
          doStream: (options: Parameters<typeof base.doStream>[0]) =>
            base.doStream(withDefaultEffort(options, effort)),
        };
      },
      embeddingModel: (modelId: string) => anthropic.embeddingModel(modelId),
      imageModel: (modelId: string) => anthropic.imageModel(modelId),
    };
}
