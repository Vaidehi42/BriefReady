import Link from 'next/link'
import { cn } from '@/lib/utils'

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={cn('size-6 shrink-0', className)}>
      <rect x="3.5" y="2.5" width="13" height="17" rx="1.5" fill="none" stroke="currentColor" strokeOpacity="0.45" />
      <rect x="7.5" y="4.5" width="13" height="17" rx="1.5" fill="currentColor" />
      <path d="M10.5 10.5h7M10.5 13.5h7M10.5 16.5h4" stroke="var(--logo-ink, #0b1f3a)" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  )
}

export function Logo({ className, href = '/', collapsed = false }: { className?: string; href?: string; collapsed?: boolean }) {
  return (
    <Link
      href={href}
      aria-label="BriefReady home"
      className={cn('inline-flex items-center gap-2 text-[15px] font-semibold tracking-tight', className)}
    >
      <LogoMark />
      {!collapsed && (
        <span>
          Brief<span className="font-normal opacity-70">Ready</span>
        </span>
      )}
    </Link>
  )
}
