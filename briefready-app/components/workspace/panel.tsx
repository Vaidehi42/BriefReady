import { ArrowUpRight } from 'lucide-react'
import { cn } from '@/lib/utils'

export function Panel({
  title,
  meta,
  action,
  children,
  className,
  bodyClassName,
}: {
  title: string
  meta?: React.ReactNode
  action?: { label: string; onClick: () => void }
  children: React.ReactNode
  className?: string
  bodyClassName?: string
}) {
  return (
    <section className={cn('flex flex-col rounded-lg border border-border bg-card shadow-hairline', className)}>
      <header className="flex items-center gap-3 border-b border-border px-4 py-2.5">
        <h2 className="text-[13px] font-semibold text-navy">{title}</h2>
        {meta && <span className="font-mono text-[11px] text-muted-foreground">{meta}</span>}
        {action && (
          <button
            type="button"
            onClick={action.onClick}
            className="group ml-auto inline-flex items-center gap-0.5 rounded-sm text-xs font-medium text-primary"
          >
            {action.label}
            <ArrowUpRight
              className="size-3.5 transition-transform group-hover:-translate-y-px group-hover:translate-x-px"
              aria-hidden="true"
            />
          </button>
        )}
      </header>
      <div className={cn('flex-1', bodyClassName)}>{children}</div>
    </section>
  )
}

export function ToolbarButton({
  children,
  onClick,
  variant = 'ghost',
  className,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'ghost' | 'primary' }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[13px] font-medium transition-colors active:translate-y-px',
        variant === 'primary'
          ? 'bg-navy text-primary-foreground hover:bg-primary dark:bg-primary dark:hover:bg-primary/90'
          : 'border border-border bg-card text-foreground shadow-hairline hover:bg-accent',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  )
}
