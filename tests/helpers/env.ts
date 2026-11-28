export type AiEnvKey = "DEEPSEEK_API_KEY" | "GEMINI_API_KEY" | "OPENAI_API_KEY";

const AI_ENV_KEYS: readonly AiEnvKey[] = [
  "DEEPSEEK_API_KEY",
  "GEMINI_API_KEY",
  "OPENAI_API_KEY",
];

export async function withAiEnv<T>(
  overrides: Partial<Record<AiEnvKey, string | undefined>>,
  fn: () => Promise<T> | T,
): Promise<T> {
  const originals: Partial<Record<AiEnvKey, string | undefined>> = {};

  for (const key of AI_ENV_KEYS) {
    originals[key] = process.env[key];
    delete process.env[key];
  }

  for (const key of AI_ENV_KEYS) {
    const val = overrides[key];
    if (val !== undefined) {
      process.env[key] = val;
    }
  }

  try {
    return await fn();
  } finally {
    for (const key of AI_ENV_KEYS) {
      const orig = originals[key];
      if (orig === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = orig;
      }
    }
  }
}
