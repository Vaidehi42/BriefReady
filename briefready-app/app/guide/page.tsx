import type { Metadata } from 'next'
import { UserGuideView } from '@/components/public/user-guide-view'

export const metadata: Metadata = {
  title: 'User Guide — BriefReady',
  description:
    'Learn how to use BriefReady to turn informal client requests into verified, structured project briefs, manage clarifications, and analyze scope changes.',
}

export default function UserGuidePage() {
  return <UserGuideView />
}
