import type { Metadata } from 'next'
import { WorkspaceShell } from '@/components/workspace/workspace-shell'

export const metadata: Metadata = {
  title: 'Analysis workspace — BriefReady',
  description: 'Evidence Explorer, contradictions, clarification questions, structured brief and deliverables for a client project.',
}

export default function WorkspacePage() {
  return <WorkspaceShell />
}
