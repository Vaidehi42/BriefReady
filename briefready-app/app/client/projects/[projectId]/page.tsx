import { ClientDashboard } from '@/components/client/client-dashboard'

export default async function ClientProjectPage({
  params,
}: {
  params: Promise<{ projectId: string }>
}) {
  const { projectId } = await params
  return <ClientDashboard projectId={projectId} />
}
