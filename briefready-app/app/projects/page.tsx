import type { Metadata } from 'next'
import { ProjectSelectionScreen } from '@/components/projects/project-selection-screen'

export const metadata: Metadata = {
  title: 'Select a project — BriefReady',
  description: 'Choose a project to open in your BriefReady workspace or start a new analysis.',
}

export default function ProjectsPage() {
  return <ProjectSelectionScreen />
}
