/**
 * Клиент Google Gemini (REST, generateContent). Ключ используется только на сервере.
 * Поддерживается цепочка резервных моделей: при перегрузке (429/503) или недоступности (404)
 * запрос автоматически уходит в следующую модель.
 */
import "server-only";
import { config } from "@/lib/config";

export interface GeminiContent {
  role: "user" | "model";
  parts: { text: string }[];
}

export interface GenerateOptions {
  model?: string;
  system: string;
  contents: GeminiContent[];
  temperature?: number;
  maxOutputTokens?: number;
  json?: Record<string, unknown>; // responseSchema
  /** общий бюджет времени на всю цепочку моделей */
  timeoutMs?: number;
  /** таймаут одной попытки (одной модели) */
  attemptTimeoutMs?: number;
}

export class GeminiError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
  }
}

export function isGeminiConfigured() {
  return Boolean(config.geminiApiKey);
}

const RETRYABLE = new Set([404, 408, 429, 500, 502, 503, 504]);

/**
 * «Предохранитель»: модель, ответившая 429/503/таймаутом, пропускается следующие 90 секунд —
 * пользователь не ждёт, пока перегруженная модель снова откажет.
 */
const COOLDOWN_MS = 90_000;
const cooldown = new Map<string, number>();
const coolingDown = (model: string) => (cooldown.get(model) ?? 0) > Date.now();

type Part = { text?: string; thought?: boolean };

async function callModel(model: string, key: string, opts: GenerateOptions, withThinking: boolean, timeoutMs: number) {
  const level = config.geminiThinkingLevel;
  return fetch(`${config.geminiApiBase}/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: opts.system }] },
      contents: opts.contents,
      generationConfig: {
        temperature: opts.temperature ?? 0.3,
        maxOutputTokens: opts.maxOutputTokens ?? 2048,
        ...(withThinking && level ? { thinkingConfig: { thinkingLevel: level } } : {}),
        ...(opts.json ? { responseMimeType: "application/json", responseSchema: opts.json } : {}),
      },
      safetySettings: [
        { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_MEDIUM_AND_ABOVE" },
        { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_MEDIUM_AND_ABOVE" },
        { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_MEDIUM_AND_ABOVE" },
        { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_MEDIUM_AND_ABOVE" },
      ],
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });
}

export async function generate(opts: GenerateOptions): Promise<{ text: string; model: string }> {
  const key = config.geminiApiKey;
  if (!key) throw new GeminiError("GEMINI_API_KEY не задан");
  const all = [...new Set([opts.model ?? config.geminiModel, ...config.geminiFallbackModels])];
  // модели «на паузе» уходят в конец цепочки, но остаются последним шансом
  const chain = [...all.filter((m) => !coolingDown(m)), ...all.filter(coolingDown)];
  const deadline = Date.now() + (opts.timeoutMs ?? 30_000);
  let lastError: GeminiError | null = null;

  for (const model of chain) {
    if (lastError) console.warn(`[gemini] fallback → ${model}: ${lastError.message.slice(0, 200)}`);
    const left = deadline - Date.now();
    if (left < 1500) break;
    const attemptTimeout = Math.min(left, opts.attemptTimeoutMs ?? 12_000);
    try {
      let res = await callModel(model, key, opts, true, attemptTimeout);
      // старые модели не знают thinkingConfig — повторяем без него
      if (res.status === 400 && config.geminiThinkingLevel) {
        const body = await res.text().catch(() => "");
        if (/thinking|invalid argument/i.test(body)) res = await callModel(model, key, opts, false, Math.max(1500, deadline - Date.now()));
        else {
          lastError = new GeminiError(`Gemini ${model}: HTTP 400 ${body.slice(0, 200)}`, 400);
          throw lastError;
        }
      }

      if (!res.ok) {
        const body = await res.text().catch(() => "");
        lastError = new GeminiError(`Gemini ${model}: HTTP ${res.status} ${body.slice(0, 160)}`, res.status);
        if (res.status === 429 || res.status >= 500) cooldown.set(model, Date.now() + COOLDOWN_MS);
        if (RETRYABLE.has(res.status)) continue;
        throw lastError;
      }

      const data = (await res.json()) as {
        candidates?: { content?: { parts?: Part[] }; finishReason?: string }[];
        promptFeedback?: { blockReason?: string };
      };
      const parts = data.candidates?.[0]?.content?.parts ?? [];
      const text = parts
        .filter((p) => typeof p.text === "string" && !p.thought)
        .map((p) => p.text)
        .join("")
        .trim();
      if (!text) {
        lastError = new GeminiError(`Gemini ${model}: пустой ответ (${data.candidates?.[0]?.finishReason ?? data.promptFeedback?.blockReason ?? "unknown"})`);
        continue;
      }
      cooldown.delete(model);
      return { text, model };
    } catch (e) {
      if (e instanceof GeminiError && e.status && !RETRYABLE.has(e.status)) throw e;
      const name = (e as Error).name;
      if (name === "TimeoutError" || name === "AbortError") cooldown.set(model, Date.now() + COOLDOWN_MS);
      lastError = e instanceof GeminiError ? e : new GeminiError(`Gemini ${model}: ${(e as Error).message}`);
    }
  }
  if (lastError) console.warn(`[gemini] all models failed: ${lastError.message.slice(0, 200)}`);
  throw lastError ?? new GeminiError("Gemini: все модели недоступны");
}

/** Безопасный разбор JSON-ответа модели. */
export function parseJson<T>(text: string): T | null {
  try {
    return JSON.parse(text) as T;
  } catch {
    const m = text.match(/\{[\s\S]*\}/);
    if (!m) return null;
    try {
      return JSON.parse(m[0]) as T;
    } catch {
      return null;
    }
  }
}
