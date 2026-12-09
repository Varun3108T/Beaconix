import { z } from "zod";

export type SupportedAiProvider = "openai" | "anthropic" | "gemini";

export interface AiServerConfig {
  provider: SupportedAiProvider;
  apiKey: string;
  model: string;
  timeoutMs: number;
}

export class AiServiceError extends Error {
  readonly code:
    | "AI_NOT_CONFIGURED"
    | "AI_PROVIDER_ERROR"
    | "AI_TIMEOUT"
    | "AI_INVALID_OUTPUT";
  readonly status: number;

  constructor(
    code:
      | "AI_NOT_CONFIGURED"
      | "AI_PROVIDER_ERROR"
      | "AI_TIMEOUT"
      | "AI_INVALID_OUTPUT",
    message: string,
    status: number
  ) {
    super(message);
    this.name = "AiServiceError";
    this.code = code;
    this.status = status;
  }
}

const DEFAULT_MODELS: Record<SupportedAiProvider, string> = {
  openai: "gpt-4o-mini",
  anthropic: "claude-3-5-haiku-latest",
  gemini: "gemini-2.0-flash",
};

/**
 * Reads server-only AI provider settings from environment variables.
 * Never call from browser/client code.
 */
export function getAiServerConfig(
  env: Record<string, string | undefined> = process.env
): AiServerConfig {
  if (typeof window !== "undefined") {
    throw new Error("AI server config must never be read in the browser.");
  }

  const rawProvider = (env.AI_PROVIDER ?? "openai").trim().toLowerCase();
  const apiKey = (env.AI_API_KEY ?? "").trim();

  if (!apiKey) {
    throw new AiServiceError(
      "AI_NOT_CONFIGURED",
      "AI assistance is not configured on this server yet.",
      503
    );
  }

  if (
    rawProvider !== "openai" &&
    rawProvider !== "anthropic" &&
    rawProvider !== "gemini"
  ) {
    throw new AiServiceError(
      "AI_NOT_CONFIGURED",
      "Unsupported AI_PROVIDER. Expected 'openai', 'anthropic', or 'gemini'.",
      503
    );
  }

  const model = (env.AI_MODEL ?? "").trim() || DEFAULT_MODELS[rawProvider];

  return {
    provider: rawProvider,
    apiKey,
    model,
    timeoutMs: 20_000,
  };
}

/**
 * Extracts a JSON object from raw model text (handles markdown ```json fences safely).
 */
export function extractJsonFromText(raw: string): unknown {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;

  try {
    return JSON.parse(candidate);
  } catch {
    const firstBrace = candidate.indexOf("{");
    const lastBrace = candidate.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
    }
    throw new Error("Model response did not contain valid JSON.");
  }
}

async function callProviderRawText(
  config: AiServerConfig,
  systemPrompt: string,
  userPrompt: string,
  fetchFn: typeof fetch = fetch
): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);

  try {
    if (config.provider === "openai") {
      const res = await fetchFn("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${config.apiKey}`,
        },
        body: JSON.stringify({
          model: config.model,
          temperature: 0.2,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        throw new AiServiceError(
          "AI_PROVIDER_ERROR",
          "AI provider could not complete the request right now.",
          502
        );
      }

      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = json.choices?.[0]?.message?.content;
      if (!content) {
        throw new AiServiceError(
          "AI_INVALID_OUTPUT",
          "AI provider returned an empty response.",
          502
        );
      }
      return content;
    }

    if (config.provider === "anthropic") {
      const res = await fetchFn("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": config.apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: config.model,
          max_tokens: 1200,
          temperature: 0.2,
          system: systemPrompt,
          messages: [{ role: "user", content: userPrompt }],
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        throw new AiServiceError(
          "AI_PROVIDER_ERROR",
          "AI provider could not complete the request right now.",
          502
        );
      }

      const json = (await res.json()) as {
        content?: Array<{ type?: string; text?: string }>;
      };
      const text = json.content?.find((c) => c.type === "text")?.text;
      if (!text) {
        throw new AiServiceError(
          "AI_INVALID_OUTPUT",
          "AI provider returned an empty response.",
          502
        );
      }
      return text;
    }

    // Google Gemini REST API
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      config.model
    )}:generateContent?key=${encodeURIComponent(config.apiKey)}`;

    const res = await fetchFn(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: "user", parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: "application/json",
        },
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new AiServiceError(
        "AI_PROVIDER_ERROR",
        "AI provider could not complete the request right now.",
        502
      );
    }

    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      throw new AiServiceError(
        "AI_INVALID_OUTPUT",
        "AI provider returned an empty response.",
        502
      );
    }
    return text;
  } catch (err) {
    if (err instanceof AiServiceError) throw err;
    if (err instanceof Error && err.name === "AbortError") {
      throw new AiServiceError(
        "AI_TIMEOUT",
        "AI request timed out. Please try again.",
        504
      );
    }
    throw new AiServiceError(
      "AI_PROVIDER_ERROR",
      "Unable to reach the AI provider right now.",
      502
    );
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Calls the configured AI provider and validates the structured JSON output with Zod.
 */
export async function generateStructuredJson<TSchema extends z.ZodTypeAny>(params: {
  config: AiServerConfig;
  systemPrompt: string;
  userPrompt: string;
  schema: TSchema;
  fetchFn?: typeof fetch;
}): Promise<z.infer<TSchema>> {
  const rawText = await callProviderRawText(
    params.config,
    params.systemPrompt,
    params.userPrompt,
    params.fetchFn
  );

  let parsedJson: unknown;
  try {
    parsedJson = extractJsonFromText(rawText);
  } catch {
    throw new AiServiceError(
      "AI_INVALID_OUTPUT",
      "AI returned an invalid format. Please try rephrasing your input.",
      502
    );
  }

  const validated = params.schema.safeParse(parsedJson);
  if (!validated.success) {
    throw new AiServiceError(
      "AI_INVALID_OUTPUT",
      "AI draft did not match the expected structure. Please retry.",
      502
    );
  }

  return validated.data;
}
