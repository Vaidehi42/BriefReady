import type { AnalyzeResponse } from './api'
import type { DeliverableEntry } from './export'

export type DependencyNodeKind = 'requirement' | 'clarification' | 'deliverable' | 'contradiction'
export type DependencyNodeStatus = 'Confirmed' | 'Unclear' | 'Missing' | 'Suggested' | 'Open' | 'Resolved' | 'Complete' | 'Pending'

export interface DependencyNode {
  id: string
  kind: DependencyNodeKind
  label: string
  status: DependencyNodeStatus
  detail: string
  requirementId: string | null
}

export interface DependencyEdge {
  id: string
  from: string
  to: string
  label: string
  inferred: boolean
}

function tokens(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 3),
  )
}

function overlap(a: string, b: string): number {
  const ta = tokens(a)
  const tb = tokens(b)
  if (ta.size === 0 || tb.size === 0) return 0
  let hits = 0
  for (const token of ta) if (tb.has(token)) hits += 1
  return hits / Math.min(ta.size, tb.size)
}

export function buildDependencyGraph(
  analysis: AnalyzeResponse,
  deliverables: DeliverableEntry[],
  resolvedContradictions: Record<string, boolean> = {},
): { nodes: DependencyNode[]; edges: DependencyEdge[] } {
  const nodes: DependencyNode[] = []
  const edges: DependencyEdge[] = []

  for (const item of analysis.items) {
    nodes.push({
      id: `req:${item.id}`,
      kind: 'requirement',
      label: item.text,
      status: item.status,
      detail: `${item.category}${item.source_quote ? ` — “${item.source_quote}”` : ''}`,
      requirementId: item.id,
    })
  }

  for (const question of analysis.questions) {
    const nodeId = `q:${question.id}`
    nodes.push({
      id: nodeId,
      kind: 'clarification',
      label: question.question,
      status: question.priority_label === 'High' ? 'Missing' : 'Unclear',
      detail: `${question.priority_label} priority (${question.priority_score}/9)`,
      requirementId: question.linked_item_id ?? null,
    })
    if (question.linked_item_id && analysis.items.some((i) => i.id === question.linked_item_id)) {
      edges.push({
        id: `e:q:${question.id}`,
        from: nodeId,
        to: `req:${question.linked_item_id}`,
        label: 'Clarifies',
        inferred: false,
      })
    } else {
      const best = analysis.items
        .map((item) => ({ item, score: overlap(question.question, item.text) }))
        .filter((e) => e.score >= 0.35)
        .sort((a, b) => b.score - a.score)[0]
      if (best) {
        edges.push({
          id: `e:q:${question.id}`,
          from: nodeId,
          to: `req:${best.item.id}`,
          label: 'Suggested link',
          inferred: true,
        })
      }
    }
  }

  for (const contradiction of analysis.contradictions) {
    const nodeId = `c:${contradiction.id}`
    nodes.push({
      id: nodeId,
      kind: 'contradiction',
      label: contradiction.topic,
      status: resolvedContradictions[contradiction.id] ? 'Resolved' : 'Open',
      detail: `“${contradiction.quote_a}” vs “${contradiction.quote_b}”`,
      requirementId: null,
    })
    const linked = analysis.items.filter(
      (item) =>
        (item.source_quote && (contradiction.quote_a.includes(item.source_quote) || contradiction.quote_b.includes(item.source_quote))) ||
        overlap(item.text, contradiction.topic) >= 0.5,
    )
    for (const item of linked.slice(0, 4)) {
      edges.push({
        id: `e:c:${contradiction.id}:${item.id}`,
        from: nodeId,
        to: `req:${item.id}`,
        label: 'Conflicts with',
        inferred: !item.source_quote,
      })
    }
  }

  deliverables.forEach((deliverable, index) => {
    const nodeId = `d:${index}`
    nodes.push({
      id: nodeId,
      kind: 'deliverable',
      label: deliverable.label,
      status: deliverable.checked ? 'Complete' : 'Pending',
      detail: `${deliverable.source === 'confirmed' ? 'Confirmed' : 'User added'} deliverable`,
      requirementId: null,
    })
    const related = analysis.items
      .map((item) => ({ item, score: overlap(deliverable.label, `${item.text} ${item.category}`) }))
      .filter((e) => e.score >= 0.4)
      .sort((a, b) => b.score - a.score)
      .slice(0, 4)
    for (const rel of related) {
      edges.push({
        id: `e:d:${index}:${rel.item.id}`,
        from: nodeId,
        to: `req:${rel.item.id}`,
        label: rel.item.status === 'Confirmed' ? 'Supported by' : 'Suggested link',
        inferred: rel.item.status !== 'Confirmed',
      })
    }
  })

  return { nodes, edges }
}
