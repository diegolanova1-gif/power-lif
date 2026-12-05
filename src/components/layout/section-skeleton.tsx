export function SectionSkeleton() {
  return (
    <div className="flex animate-pulse flex-col gap-6" aria-hidden>
      <div className="flex items-start gap-3">
        <div className="mt-1.5 h-5 w-5 rounded bg-muted" />
        <div className="space-y-2">
          <div className="h-8 w-48 rounded-lg bg-muted" />
          <div className="h-4 w-32 rounded bg-muted" />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <div className="h-8 w-32 rounded-lg bg-muted" />
        <div className="h-8 w-28 rounded-lg bg-muted" />
      </div>
      <div className="divide-y divide-border overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
        {[1, 2, 3, 4].map(i => (
          <div key={i} className="flex items-center gap-3 px-4 py-3">
            <div className="h-9 w-9 rounded-full bg-muted" />
            <div className="h-4 w-40 rounded bg-muted" />
          </div>
        ))}
      </div>
    </div>
  )
}
