import type { AnalyzeResponse, ClarificationQuestion, RequirementItem } from '@/lib/api'
import type { SourceRef } from '@/lib/source-types'
import type { ClientClarificationResponse } from '@/lib/supabase/client-portal-repository'
import { questionMatchesId, questionStableId } from '@/lib/question-ids'

const CLIENT_SOURCE_ID = 'client-clarification'

function clientRef(response: Pick<ClientClarificationResponse, 'id' | 'answerText'>): SourceRef {
  return {
    source_id: CLIENT_SOURCE_ID,
    source_name: 'Client clarification',
    source_type: 'text',
    quote: response.answerText.trim(),
    locator: `Client Portal response ${response.id}`,
    char_start: null,
    char_end: null,
  }
}

function questionForResponse(
  analysis: AnalyzeResponse,
  response: Pick<ClientClarificationResponse, 'questionId' | 'questionText'>,
) {
  return (analysis.questions ?? []).find(
    (q) =>
      questionMatchesId(q, response.questionId) ||
      (q.question ?? '').trim() === (response.questionText ?? '').trim(),
  )
}

function conflictMatches(question: ClarificationQuestion | undefined, contradiction: { topic: string; id: string }) {
  if (!question) return false
  const qkey = question.qkey ?? ''
  if (!qkey.startsWith('conflict:')) return false
  const topic = qkey.slice('conflict:'.length).trim().toLowerCase()
  const cTopic = (contradiction.topic ?? '').trim().toLowerCase()
  return topic === cTopic || cTopic.includes(topic) || topic.includes(cTopic)
}

function itemMatchesConflict(
  question: ClarificationQuestion | undefined,
  item: RequirementItem,
  conflictQuotes: string[],
) {
  if (!question) return false
  const qkey = question.qkey ?? ''
  if (!qkey.startsWith('conflict:')) return false
  const quote = (item.source_quote ?? '').trim().toLowerCase()
  if (quote && conflictQuotes.some((q) => q === quote || q.includes(quote) || quote.includes(q))) return true
  const topic = qkey.slice('conflict:'.length).trim().toLowerCase()
  if (!topic) return false
  const haystack = `${item.text ?? ''} ${item.source_quote ?? ''} ${item.reason ?? ''}`.toLowerCase()
  const topicWords = topic.split(/\s+/).filter((word) => word.length > 2)
  return topicWords.length > 0 && topicWords.every((word) => haystack.includes(word))
}

/**
 * Apply an accepted client clarification to the analysis:
 * - linked requirement becomes Confirmed with the accepted answer as client evidence;
 * - matching contradiction is resolved;
 * - conflict requirement rows keep their original evidence but record the client decision.
 * The function is idempotent so it is safe to run after a refresh.
 */
export function applyAcceptedClarification(
  analysis: AnalyzeResponse,
  response: Pick<ClientClarificationResponse, 'id' | 'questionId' | 'questionText' | 'answerText'>,
  questionOverride?: ClarificationQuestion,
): { analysis: AnalyzeResponse; changed: boolean } {
  const answer = (response.answerText ?? '').trim()
  if (!answer) return { analysis, changed: false }

  const question = questionOverride ?? questionForResponse(analysis, response)
  const linkedItemId = question?.linked_item_id ?? null
  const hasConflictQuestion = Boolean(question?.qkey?.startsWith('conflict:'))
  const matchingContradictions = (analysis.contradictions ?? []).filter((c) => conflictMatches(question, c))
  const conflictQuotes = matchingContradictions
    .flatMap((c) => [c.quote_a, c.quote_b])
    .map((q) => (q ?? '').trim().toLowerCase())
    .filter(Boolean)
  let changed = false

  const items = (analysis.items ?? []).map((item) => {
    const isLinked = linkedItemId !== null && item.id === linkedItemId
    const isConflictRow =
      hasConflictQuestion &&
      (item.status === 'Confirmed' || item.status === 'Unclear') &&
      itemMatchesConflict(question, item, conflictQuotes)
    if (!isLinked && !isConflictRow) return item

    if (isLinked) {
      const alreadyConfirmed =
        item.status === 'Confirmed' &&
        item.source_quote === answer &&
        (item.source_refs ?? []).some((ref) => ref.source_id === CLIENT_SOURCE_ID && ref.quote === answer)
      if (alreadyConfirmed) return item
      changed = true
      const refs = [
        ...(item.source_refs ?? []).filter((ref) => ref.source_id !== CLIENT_SOURCE_ID),
        clientRef(response),
      ]
      return {
        ...item,
        status: 'Confirmed' as const,
        reason: `Accepted client clarification: ${answer}`,
        source_quote: answer,
        char_start: null,
        char_end: null,
        source_refs: refs,
      }
    }

    const marker = `Client decision recorded: ${answer}`
    if ((item.reason ?? '').includes(marker)) return item
    changed = true
    return {
      ...item,
      reason: `${marker}. ${item.reason ?? ''}`.trim(),
    }
  })

  const contradictions = (analysis.contradictions ?? []).map((contradiction) => {
    if (!conflictMatches(question, contradiction)) return contradiction
    if (contradiction.resolution === answer) return contradiction
    changed = true
    return { ...contradiction, resolution: answer }
  })

  if (!changed) return { analysis, changed: false }
  return { analysis: { ...analysis, items, contradictions }, changed: true }
}

export function findQuestionForResponse(
  analysis: AnalyzeResponse,
  response: Pick<ClientClarificationResponse, 'questionId' | 'questionText'>,
): ClarificationQuestion | undefined {
  return questionForResponse(analysis, response)
}

export { questionStableId }
