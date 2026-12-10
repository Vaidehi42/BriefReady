import { StatusBadge } from '@/components/brand/status-badge'
import { SAMPLE_REQUIREMENTS } from '@/lib/sample-data'

const ROWS = ['R-02', 'R-05', 'R-10', 'R-12'].map((id) => SAMPLE_REQUIREMENTS.find((r) => r.id === id)!)

export function HeroFallback() {
  return (
    <div aria-hidden="true" className="relative mx-auto h-[380px] w-full max-w-[460px] shrink-0 sm:h-[420px] lg:mx-0">
      <div className="absolute left-0 top-6 w-[62%] -rotate-[5deg] rounded-md border border-highlight/15 bg-highlight/[0.06] p-4 backdrop-blur-sm">
        <p className="eyebrow mb-3 text-muted-foreground">client-email.txt</p>
        <p className="text-[13px] leading-6 text-muted-foreground">
          Customers keep asking to order cakes online, so{' '}
          <span className="rounded-[2px] bg-highlight/15 text-foreground underline decoration-highlight/50 underline-offset-4">
            we want online ordering for custom cakes
          </span>{' '}
          with a 30% deposit. We also want to show our menu… Maybe a blog? Not sure.
        </p>
      </div>

      <div className="light absolute bottom-0 right-0 w-[78%] rotate-[2deg] rounded-md border border-border bg-card p-4 text-foreground shadow-[0_30px_60px_-20px_rgb(0_0_0/0.55)]">
        <div className="mb-3 flex items-center justify-between border-b border-border pb-2.5">
          <p className="text-[13px] font-semibold text-navy">Structured brief</p>
          <p className="font-mono text-[10px] text-muted-foreground">4 of 14</p>
        </div>
        <ul className="flex flex-col">
          {ROWS.map((r) => (
            <li key={r.id} className="flex items-center gap-2.5 border-b border-dashed border-border py-2 last:border-b-0">
              <span className="font-mono text-[10px] text-muted-foreground">{r.id}</span>
              <span className="flex-1 truncate text-[12px]">{r.title}</span>
              <StatusBadge status={r.status} />
            </li>
          ))}
        </ul>
      </div>

      <svg className="absolute left-[30%] top-[46%] h-24 w-28 text-highlight/50" viewBox="0 0 112 96" fill="none">
        <path d="M2 2 C 40 10, 60 60, 108 90" stroke="currentColor" strokeDasharray="3 4" />
        <circle cx="108" cy="90" r="3" fill="currentColor" />
      </svg>
    </div>
  )
}
