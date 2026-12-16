/** Stable identity helpers for clarification questions across analysis and client sharing. */

export function questionStableId(question: { id?: string | null; qkey?: string | null } | null | undefined): string {
  if (!question) return ''
  if (question.qkey) return `q:${question.qkey}`
  return question.id ?? ''
}

export function questionMatchesId(
  question: { id?: string | null; qkey?: string | null } | null | undefined,
  id: string | null | undefined,
): boolean {
  if (!question || !id) return false
  if (question.id === id) return true
  if (!question.qkey) return false
  return id === `q:${question.qkey}` || id === question.qkey
}

export function responseMatchesQuestion(
  response: { questionId?: string | null; questionText?: string | null },
  question: { id?: string | null; qkey?: string | null; question?: string | null },
  displayText?: string | null,
): boolean {
  if (questionMatchesId(question, response.questionId)) return true
  const text = (response.questionText ?? '').trim()
  if (!text) return false
  return text === (question.question ?? '').trim() || (Boolean(displayText) && text === (displayText ?? '').trim())
}
