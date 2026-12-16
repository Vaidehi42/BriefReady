// BACKEND · Gemini client. The only file that talks to the model provider.
// GEMINI_API_KEY is read from the server environment and never sent to the
// browser. To switch provider, change this file only.

const DEFAULT_MODEL = 'gemini-3.5-flash-lite'
const DEFAULT_FALLBACKS = ['gemini-3.5-flash-lite', 'gemini-2.5-flash-lite', 'gemini-flash-latest']
const TIMEOUT_MS = 30_000
const MAX_ATTEMPTS_PER_MODEL = 2
const BASE_BACKOFF_MS = 250

export class GeminiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message)
  }
}

export function geminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim())
}

function models(): string[] {
  const preferred = process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL
  const configured = (process.env.GEMINI_FALLBACK_MODELS ?? '')
    .split(',')
    .map((model) => model.trim())
    .filter(Boolean)
  const fallbacks = configured.length > 0 ? configured : DEFAULT_FALLBACKS
  return [preferred, ...fallbacks.filter((model) => model !== preferred)]
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function retryableStatus(status: number): boolean {
  return status === 429 || status === 500 || status === 502 || status === 503 || status === 504
}

export async function generateText(opts: {
  system?: string
  prompt: string
  json?: boolean
}): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY?.trim()
  if (!apiKey) throw new GeminiError('No Gemini API key configured on the server.', 503)

  const body = JSON.stringify({
    ...(opts.system ? { systemInstruction: { parts: [{ text: opts.system }] } } : {}),
    contents: [{ role: 'user', parts: [{ text: opts.prompt }] }],
    generationConfig: {
      temperature: 0,
      ...(opts.json ? { responseMimeType: 'application/json' } : {}),
    },
  })

  let lastError = 'Gemini request failed.'
  let lastStatus = 502
  for (const model of models()) {
    for (let attempt = 1; attempt <= MAX_ATTEMPTS_PER_MODEL; attempt++) {
      let res: Response
      try {
        res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          body,
          signal: AbortSignal.timeout(TIMEOUT_MS),
        })
      } catch (err) {
        lastError = err instanceof Error ? err.message : 'Network error'
        lastStatus = 503
        if (attempt < MAX_ATTEMPTS_PER_MODEL) {
          await sleep(BASE_BACKOFF_MS * 2 ** (attempt - 1))
          continue
        }
        break
      }

      // Unknown model name: try the next model immediately.
      if (res.status === 404) {
        lastError = `Model ${model} is not available.`
        lastStatus = 502
        break
      }
      if (res.status === 429 || retryableStatus(res.status)) {
        lastError = `Gemini returned HTTP ${res.status}.`
        lastStatus = res.status === 429 ? 429 : 503
        if (attempt < MAX_ATTEMPTS_PER_MODEL) {
          await sleep(BASE_BACKOFF_MS * 2 ** (attempt - 1))
          continue
        }
        // Try the next configured model after a transient failure or rate limit.
        break
      }
      if (!res.ok) {
        throw new GeminiError(`Gemini returned HTTP ${res.status}.`, 502)
      }

      let data: unknown
      try {
        data = await res.json()
      } catch {
        lastError = 'Gemini returned invalid JSON.'
        lastStatus = 502
        if (attempt < MAX_ATTEMPTS_PER_MODEL) {
          await sleep(BASE_BACKOFF_MS * 2 ** (attempt - 1))
          continue
        }
        break
      }
      const text: string =
        (data as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> })?.candidates?.[0]?.content?.parts
          ?.map((p) => p.text || '')
          .join('') ?? ''
      if (!text.trim()) {
        lastError = 'Empty response from Gemini.'
        lastStatus = 502
        if (attempt < MAX_ATTEMPTS_PER_MODEL) {
          await sleep(BASE_BACKOFF_MS * 2 ** (attempt - 1))
          continue
        }
        break
      }
      return text
    }
  }
  throw new GeminiError(lastError, lastStatus)
}

export function geminiModel(): string {
  return process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL
}
