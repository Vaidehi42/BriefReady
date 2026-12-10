'use client'

import type { AnalyzeResponse, IndustryId } from './api'

interface ReferenceEngine {
  industry: {
    catalog: () => Array<{ id: IndustryId; name: string }>
  }
  pipeline: {
    analyze: (text: string, opts?: { today?: string; industryOverride?: IndustryId }) => AnalyzeResponse
    MAX_INPUT_CHARS: number
  }
  sample: {
    TEXT: string
    EXAMPLES: Array<{ label: string; text: string }>
    run: () => AnalyzeResponse
  }
}

let initialized = false

function getBR(): ReferenceEngine {
  if (typeof window === 'undefined') {
    throw new Error('Deterministic engine must be called in the browser.')
  }
  if (!initialized) {
    ;(globalThis as unknown as { BR?: unknown }).BR = (globalThis as unknown as { BR?: unknown }).BR || {}
    require('./engine/util.js')
    require('./engine/dates.js')
    require('./engine/vocab.js')
    require('./engine/industry.js')
    require('./engine/extractor.js')
    require('./engine/checks.js')
    require('./engine/gate.js')
    require('./engine/scoring.js')
    require('./engine/brief.js')
    require('./engine/pipeline.js')
    require('./engine/sample.js')
    initialized = true
  }
  const br = (globalThis as unknown as { BR?: ReferenceEngine }).BR
  if (!br?.pipeline?.analyze) {
    throw new Error('Deterministic engine failed to initialize.')
  }
  return br
}

export function analyzeDeterministic(text: string, today?: string, industryOverride?: IndustryId): AnalyzeResponse {
  const br = getBR()
  const result = br.pipeline.analyze(text, { ...(today ? { today } : {}), ...(industryOverride ? { industryOverride } : {}) })
  return {
    ...result,
    analysis_mode: 'deterministic',
  }
}

export function getDeterministicSample(): AnalyzeResponse {
  const br = getBR()
  const result = br.sample.run()
  return {
    ...result,
    analysis_mode: 'deterministic',
  }
}

export function getDeterministicExamples(): Array<{ label: string; text: string }> {
  if (typeof window === 'undefined') return []
  const br = getBR()
  return br.sample?.EXAMPLES ?? []
}

export function getIndustryOptions(): Array<{ id: IndustryId; name: string }> {
  return getBR().industry.catalog()
}

