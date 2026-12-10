// BACKEND · The analysis pipeline behind POST /api/analyze.
//
//   Smart Analysis (mode "ai"):
//     1. extractCandidates()  Gemini proposes requirements + verbatim quotes
//     2. Evidence Gate        a "Confirmed" item whose quote is not really in
//                             the request is downgraded to Unclear; contradictions
//                             need two real quotes or they are dropped
//     3. rule checks          dates, vague words, hedges, either/or answers,
//                             missing decisions (the same checks as offline mode)
//     4. scoring + brief      question priority P = S + D + R, editable brief
//
//   Offline Analysis (mode "deterministic"): steps 2-4 only, no model.
//
// AI proposes. Verification checks. Humans decide.

import type { AnalyzeResponse, IndustryId } from '@/lib/api'
import { getEngine } from './engine'
import { extractCandidates } from './extraction'
import { geminiModel } from './gemini'

export type AnalysisModeRequest = 'ai' | 'deterministic'

export async function runAnalysis(
  text: string,
  mode: AnalysisModeRequest,
  industryOverride?: IndustryId,
): Promise<AnalyzeResponse> {
  const engine = getEngine()
  if (mode === 'deterministic') {
    return { ...engine.pipeline.analyze(text, { industryOverride }), analysis_mode: 'deterministic' }
  }
  const industryContext = engine.industry.promptContext(text, industryOverride)
  const candidates = await extractCandidates(text, industryContext)
  const result = engine.pipeline.analyzeWithCandidates(text, candidates, { industryOverride })
  return {
    ...result,
    analysis_mode: 'ai',
    engine: `Gemini (${geminiModel()}) candidate extraction + BriefReady Evidence Gate`,
  }
}
