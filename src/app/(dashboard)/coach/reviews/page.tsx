import Link from 'next/link'
import { CheckCircle2, ChevronRight, Video } from 'lucide-react'
import { formatDistanceToNowStrict } from 'date-fns'
import { es } from 'date-fns/locale'
import { createClient } from '@/lib/supabase/server'
import { cn } from '@/lib/utils'
import { requireUser } from '@/lib/supabase/require-user'

export default async function ReviewsPage() {
  const supabase = await createClient()
  const user = await requireUser(supabase)

  const [{ data: links, error }, { data: feedback }, { data: skipped }] = await Promise.all([
    supabase.from('coach_athletes').select('profiles:athlete_id(id, full_name)').eq('coach_id', user.id),
    supabase.from('exercise_feedback').select('athlete_id, updated_at, media:exercise_media(media_type, deleted_at)').is('reviewed_at', null),
    supabase.from('skipped_days').select('athlete_id, created_at').is('reviewed_at', null),
  ])

  // Por alumno: cuántos pendientes, cuántos traen video y desde cuándo espera el más viejo
  const pending = new Map<string, { count: number; videos: number; oldest: string }>()
  const add = (id: string, at: string, video: boolean) => {
    const p = pending.get(id) ?? { count: 0, videos: 0, oldest: at }
    pending.set(id, { count: p.count + 1, videos: p.videos + (video ? 1 : 0), oldest: at < p.oldest ? at : p.oldest })
  }
  for (const r of feedback ?? []) {
    const media = r.media as { media_type: string; deleted_at: string | null }[] | null
    add(r.athlete_id as string, r.updated_at as string, !!media?.some(m => m.media_type === 'video' && !m.deleted_at))
  }
  for (const r of skipped ?? []) add(r.athlete_id as string, r.created_at as string, false)

  const athletes = (links ?? [])
    .map(l => l.profiles as unknown as { id: string; full_name: string | null } | null)
    .filter((a): a is { id: string; full_name: string | null } => !!a)
    .map(a => ({ id: a.id, name: a.full_name || 'Alumno', count: pending.get(a.id)?.count ?? 0, videos: pending.get(a.id)?.videos ?? 0, oldest: pending.get(a.id)?.oldest ?? null }))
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
              <div className="min-w-0 flex-1">
                <p className={cn('truncate font-medium', a.count > 0 ? 'text-foreground' : 'text-muted-foreground')}>{a.name}</p>
                {a.oldest && (
                  <p className="text-xs text-muted-foreground" suppressHydrationWarning>
                    Esperando {formatDistanceToNowStrict(new Date(a.oldest), { locale: es })}
                  </p>
                )}
              </div>
              {a.videos > 0 && (
                <span className="flex items-center gap-1 text-xs text-muted-foreground" title={`${a.videos} con video`}>
                  <Video className="h-4 w-4" />
                  {a.videos}
                </span>
              )}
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
