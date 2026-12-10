import { CircleCheck, CircleHelp, Lightbulb, TriangleAlert } from 'lucide-react'
import { cn } from '@/lib/utils'
import { STATUS_META, type Status } from '@/lib/status'

export const STATUS_ICON = {
  confirmed: CircleCheck,
  unclear: CircleHelp,
  missing: TriangleAlert,
  suggested: Lightbulb,
} satisfies Record<Status, typeof CircleCheck>

export function StatusBadge({ status, className }: { status: Status; className?: string }) {
  const meta = STATUS_META[status]
  const Icon = STATUS_ICON[status]
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-[3px] px-1.5 py-0.5 text-[11px] font-medium leading-4',
        meta.soft,
        meta.text,
        className,
      )}
    >
      <Icon className="size-3" aria-hidden="true" />
      {meta.label}
    </span>
  )
}

export function SampleDataTag({ className, label = 'Sample data' }: { className?: string; label?: string }) {
  return (
    <span
      className={cn(
        'eyebrow inline-flex items-center gap-1.5 rounded-[3px] border border-dashed border-current/30 px-1.5 py-0.5 opacity-80',
        className,
      )}
    >
      {label}
    </span>
  )
}
