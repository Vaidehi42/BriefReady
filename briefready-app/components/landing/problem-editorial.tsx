const words = [
  { word: 'Build', status: 'Missing', title: 'Who does what?', body: 'Design, copy, photos and hosting responsibilities are not assigned.', color: 'bg-[#FEE2E2] text-[#991B1B]' },
  { word: 'a', status: 'Context', title: 'One website?', body: 'A singular request gives context, not a complete scope.', color: 'bg-[#DBEAFE] text-[#1E40AF]' },
  { word: 'modern', status: 'Unclear', title: 'Modern to whom?', body: 'A preference, not a specification. Ask for examples.', color: 'bg-[#FEF3C7] text-[#92400E]' },
  { word: 'website', status: 'Confirmed', title: 'Project type', body: 'A website is requested. Its pages and features remain unspecified.', color: 'bg-[#D1FAE5] text-[#065F46]' },
  { word: 'quickly', status: 'Unclear', title: 'By when?', body: 'A deadline needs an agreed date, not a vague description.', color: 'bg-[#FEF3C7] text-[#92400E]' },
]
export function ProblemEditorial() {
  return <section id="problem" className="bg-white py-20 text-[#0B1F3A] md:py-28" aria-labelledby="editorial-title">
    <div className="mx-auto max-w-7xl px-5 md:px-8">
      <div className="grid gap-7 lg:grid-cols-2 lg:items-center">
        <p className="max-w-xl text-lg leading-relaxed text-[#405A7A]">Requests arrive by chat or email and leave out pages, features, content, deadlines and the definition of done. Guessing fills the gaps with assumptions, not agreements.</p>
      </div>
      <p className="my-14 text-[clamp(2.8rem,7vw,6.8rem)] font-semibold leading-[1.3] tracking-[-.045em] md:my-20"><span className="bg-[linear-gradient(transparent_78%,#93C5FD_78%,#93C5FD_94%,transparent_94%)]">Build</span> a <em style={{fontFamily:'Georgia, serif'}} className="bg-[linear-gradient(transparent_78%,#FDE047_78%,#FDE047_94%,transparent_94%)] font-normal">modern</em> <span className="bg-[linear-gradient(transparent_78%,#93C5FD_78%,#93C5FD_94%,transparent_94%)]">website</span> <em style={{fontFamily:'Georgia, serif'}} className="bg-[linear-gradient(transparent_78%,#FDE047_78%,#FDE047_94%,transparent_94%)] font-normal">quickly.</em></p>
      <div className="grid border-y border-[#CBD9EB] sm:grid-cols-2 lg:grid-cols-5">
        {words.map(w => <article key={w.word} className="border-b border-[#CBD9EB] py-6 sm:px-4 lg:border-b-0 lg:border-r lg:last:border-r-0"><p className="font-mono text-sm text-[#526C8C]">“{w.word}”</p><span className={`mt-3 inline-block rounded px-2 py-1 font-mono text-xs uppercase ${w.color}`}>{w.status}</span><h3 className="mt-4 text-lg font-semibold">{w.title}</h3><p className="mt-2 text-sm leading-relaxed text-[#405A7A]">{w.body}</p></article>)}
      </div>
      <div className="mt-10 flex flex-wrap items-center gap-3"><span className="eyebrow mr-2">Never mentioned</span>{['Budget','Deadline','Platform','Revisions','Definition of done'].map(t=><span key={t} className="rounded-full border border-dashed border-[#DC2626]/50 bg-white px-3 py-1.5 text-sm text-[#991B1B]">{t}</span>)}<p className="text-sm text-[#405A7A]">Ask before assuming.</p></div>
    </div>
  </section>
}
