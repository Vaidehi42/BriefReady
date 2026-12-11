import {
  INTERVIEW_INSIGHTS,
  RESEARCH_SECTION_META,
  RESEARCH_STATS,
  SURVEY_FINDINGS,
} from '@/lib/research-data'

export function ResearchValidation() {
  return (
    <section
      id="research"
      aria-labelledby="research-heading"
      className="border-t border-white/10 bg-background py-12 md:py-16"
    >
      <div className="mx-auto max-w-6xl px-6">
        {/* Heading */}
        <div className="max-w-2xl">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#60A5FA]">
            {RESEARCH_SECTION_META.eyebrow}
          </p>
          <h2
            id="research-heading"
            className="mt-2 text-2xl font-semibold tracking-tight text-foreground md:text-3xl"
          >
            {RESEARCH_SECTION_META.heading}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {RESEARCH_SECTION_META.supportingText}
          </p>
        </div>

        {/* 1. Research Statistics */}
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {RESEARCH_STATS.map((stat) => (
            <div
              key={stat.value}
              className="rounded-xl border border-white/10 bg-white/[0.02] p-5"
            >
              <p className="font-mono text-3xl font-semibold tracking-tight text-foreground md:text-4xl">
                {stat.value}
              </p>
              <p className="mt-2 text-xs leading-relaxed text-foreground/90">
                {stat.description}
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">{stat.sampleNote}</p>
            </div>
          ))}
        </div>

        {/* 2. Survey Findings + 3. Interview Insights */}
        <div className="mt-8 grid gap-6 lg:grid-cols-12">
          {/* Horizontal Bar Chart */}
          <div className="rounded-xl border border-white/10 bg-white/[0.02] p-5 lg:col-span-7">
            <h3 className="text-sm font-semibold text-foreground">
              {RESEARCH_SECTION_META.surveyTitle}
            </h3>
            <div className="mt-4 space-y-3.5">
              {SURVEY_FINDINGS.map((item) => {
                const pct = Math.round((item.count / item.total) * 100)
                return (
                  <div key={item.label} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-3 text-xs">
                      <span className="text-foreground/90">{item.label}</span>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {item.count}/{item.total}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-[#3B82F6] transition-all duration-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
            <p className="mt-4 border-t border-white/10 pt-3 text-[11px] text-muted-foreground">
              {RESEARCH_SECTION_META.surveyFootnote}
            </p>
          </div>

          {/* Freelancer Interview Insights */}
          <div className="flex flex-col gap-4 lg:col-span-5">
            {INTERVIEW_INSIGHTS.map((insight) => (
              <div
                key={insight.role}
                className="flex flex-1 flex-col justify-between rounded-xl border border-white/10 bg-white/[0.02] p-5"
              >
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#60A5FA]">
                    {insight.role}
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-foreground/90">
                    {insight.finding}
                  </p>
                </div>
                <div className="mt-3 border-t border-white/10 pt-3">
                  <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                    Key insight
                  </p>
                  <p className="mt-0.5 text-xs font-medium text-foreground">
                    {insight.keyInsight}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 4. Research Takeaway */}
        <div className="mt-6 rounded-xl border border-[#3B82F6]/30 bg-[#3B82F6]/[0.06] px-6 py-5">
          <p className="text-lg font-semibold tracking-tight text-foreground md:text-xl">
            {RESEARCH_SECTION_META.takeawayHeading}
          </p>
          <p className="mt-1.5 max-w-3xl text-xs leading-relaxed text-muted-foreground md:text-sm">
            {RESEARCH_SECTION_META.takeawayBody}
          </p>
        </div>

        {/* 5. Methodology Note */}
        <p className="mt-4 text-[11px] text-muted-foreground">
          {RESEARCH_SECTION_META.methodologyNote}
        </p>
      </div>
    </section>
  )
}
