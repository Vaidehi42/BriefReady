// BACKEND · Gemini client. The only file that talks to the model provider.
// GEMINI_API_KEY is read from the server environment and never sent to the
// browser. To switch provider, change this file only.

const DEFAULT_MODEL = 'gemini-3.5-flash-lite'
const TIMEOUT_MS = 30_000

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
  const fallbacks = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-flash-latest']
  return [preferred, ...fallbacks.filter((model) => model !== preferred)]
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
  for (const model of models()) {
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
      continue
    }
    // Unknown model name: try the next one. Anything else is a real failure.
    if (res.status === 404) {
      lastError = `Model ${model} not found.`
      continue
    }
    if (!res.ok) {
      throw new GeminiError(`Gemini returned HTTP ${res.status}.`, res.status === 429 ? 429 : 502)
    }
    const data = await res.json()
    const text: string =
      data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || '').join('') ?? ''
    if (!text.trim()) throw new GeminiError('Empty response from Gemini.', 502)
    return text
  }
  throw new GeminiError(lastError, 502)
}

export function geminiModel(): string {
  return process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL
}
