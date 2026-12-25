// Tiny Groq client (Groq's API is OpenAI-compatible, so we just use fetch).
// askGroq() never throws: it returns null if there is no API key, the call
// fails, times out, or we are rate limited. Callers then use a fallback.
import { config } from '../config';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface AskOptions {
  maxTokens?: number;
  temperature?: number;
  json?: boolean; // ask Groq to reply with a JSON object
  timeoutMs?: number;
}

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';

// When Groq says "too many requests" (HTTP 429) we pause AI calls for a bit.
let pausedUntil = 0;

export function isAiConfigured(): boolean {
  return Boolean(config.groqApiKey);
}

// "Reasoning" models (like openai/gpt-oss-*) think before answering, and that thinking
// also uses tokens. Without extra room, a short answer comes back empty.
const isReasoningModel = () => config.groqModel.includes('gpt-oss');
const REASONING_EXTRA_TOKENS = 300;

export async function askGroq(messages: ChatMessage[], options: AskOptions = {}): Promise<string | null> {
  if (!config.groqApiKey) return null;
  if (Date.now() < pausedUntil) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 8000);

  try {
    const response = await fetch(GROQ_URL, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${config.groqApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: config.groqModel,
        messages,
        max_tokens: (options.maxTokens ?? 200) + (isReasoningModel() ? REASONING_EXTRA_TOKENS : 0),
        temperature: options.temperature ?? 0.7,
        ...(isReasoningModel() ? { reasoning_effort: 'low', include_reasoning: false } : {}),
        ...(options.json ? { response_format: { type: 'json_object' } } : {}),
      }),
    });

    if (response.status === 429) {
      const retryAfter = Number(response.headers.get('retry-after')) || 20;
      pausedUntil = Date.now() + retryAfter * 1000;
      console.warn(`[groq] rate limited, pausing AI for ${retryAfter}s`);
      return null;
    }
    if (!response.ok) {
      console.warn(`[groq] HTTP ${response.status}: ${(await response.text()).slice(0, 200)}`);
      return null;
    }

    const data = (await response.json()) as { choices?: { message?: { content?: string } }[] };
    const text = data.choices?.[0]?.message?.content?.trim();
    return text || null;
  } catch (err) {
    console.warn('[groq] request failed:', (err as Error).message);
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

// Like askGroq but parses a JSON reply. Returns null if anything goes wrong.
export async function askGroqJson<T>(messages: ChatMessage[], options: AskOptions = {}): Promise<T | null> {
  const text = await askGroq(messages, { ...options, json: true });
  if (!text) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    console.warn('[groq] reply was not valid JSON');
    return null;
  }
}
