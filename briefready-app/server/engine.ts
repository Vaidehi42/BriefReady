// BACKEND · Loads the BriefReady rule engine (lib/engine/*.js) on the server.
//
// The same engine files also run in the browser for Offline Analysis, so both
// modes share one Evidence Gate, one scoring table and one brief builder.

import type { AiCandidates, AnalyzeResponse, IndustryId } from '@/lib/api'

interface Engine {
  industry: {
    detect: (text: string, override?: string) => {
      primary_industry: IndustryId
      secondary_industries: IndustryId[]
      detection_method: 'automatic' | 'manual'
      knowledge_pack_version: string
    }
    isIndustryId: (id: string) => id is IndustryId
    promptContext: (text: string, override?: string) => unknown
  }
  pipeline: {
    analyze: (text: string, opts?: { today?: string; industryOverride?: IndustryId }) => AnalyzeResponse
    analyzeWithCandidates: (text: string, ai: AiCandidates, opts?: { today?: string; industryOverride?: IndustryId }) => AnalyzeResponse
    MAX_INPUT_CHARS: number
  }
}

let loaded = false

export function getEngine(): Engine {
  if (!loaded) {
    // Order matters: each file registers itself on globalThis.BR.
    require('../lib/engine/util.js')
    require('../lib/engine/dates.js')
    require('../lib/engine/vocab.js')
    require('../lib/engine/industry.js')
    require('../lib/engine/extractor.js')
    require('../lib/engine/checks.js')
    require('../lib/engine/gate.js')
    require('../lib/engine/scoring.js')
    require('../lib/engine/brief.js')
    require('../lib/engine/pipeline.js')
    loaded = true
  }
  const br = (globalThis as unknown as { BR?: Engine }).BR
  if (!br?.pipeline?.analyzeWithCandidates) throw new Error('BriefReady engine failed to load on the server.')
  return br
}
