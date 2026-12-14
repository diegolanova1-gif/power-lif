import Link from 'next/link'
import { CheckCircle2, ChevronRight } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { cn } from '@/lib/utils'
import { requireUser } from '@/lib/supabase/require-user'

export default async function ReviewsPage() {
  const supabase = await createClient()
  const user = await requireUser(supabase)

  const [{ data: links, error }, { data: feedback }, { data: skipped }] = await Promise.all([
    supabase.from('coach_athletes').select('profiles:athlete_id(id, full_name)').eq('coach_id', user.id),
    supabase.from('exercise_feedback').select('athlete_id').is('reviewed_at', null),
    supabase.from('skipped_days').select('athlete_id').is('reviewed_at', null),
  ])

  const pending = new Map<string, number>()
  for (const r of [...(feedback ?? []), ...(skipped ?? [])]) {
    const id = r.athlete_id as string
    pending.set(id, (pending.get(id) ?? 0) + 1)
  }

  const athletes = (links ?? [])
    .map(l => l.profiles as unknown as { id: string; full_name: string | null } | null)
    .filter((a): a is { id: string; full_name: string | null } => !!a)
    .map(a => ({ id: a.id, name: a.full_name || 'Alumno', count: pending.get(a.id) ?? 0 }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
  const total = athletes.reduce((sum, a) => sum + a.count, 0)

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-foreground">Revisiones</h1>
        <p className="mt-1 text-sm text-muted-foreground">{total > 0 ? `${total} por revisar` : 'Todo al día'}</p>
      </div>

      {error ? (
        <div className="rounded-2xl bg-card px-6 py-12 text-center text-destructive ring-1 ring-foreground/10">{error.message}</div>
      ) : athletes.length === 0 ? (
        <div className="rounded-2xl bg-card px-6 py-14 text-center ring-1 ring-foreground/10">
          <CheckCircle2 className="mx-auto mb-3 h-10 w-10 text-muted-foreground/40" />
          <p className="font-medium text-foreground">Todavía no tenés alumnos</p>
        </div>
      ) : (
        <div className="divide-y divide-border overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
          {athletes.map(a => (
            <Link key={a.id} href={`/coach/reviews/${a.id}`} className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-muted/50">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted font-medium text-foreground">
                {a.name.charAt(0).toUpperCase()}
              </div>
              <p className={cn('min-w-0 flex-1 truncate font-medium', a.count > 0 ? 'text-foreground' : 'text-muted-foreground')}>{a.name}</p>
              {a.count > 0 && (
                <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-primary px-2 text-xs font-semibold text-primary-foreground">
                  {a.count}
                </span>
              )}
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" />
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
