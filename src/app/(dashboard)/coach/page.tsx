import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Users, Plus, ChevronRight } from 'lucide-react'
import { getCoachNews } from '@/lib/server/alerts'
import { NewsTicker } from '@/components/coach/news-ticker'
import { requireUser } from '@/lib/supabase/require-user'
import { countPendingReviews } from '@/lib/server/pending-reviews'

export default async function CoachDashboard() {
  const cookieStore = await cookies()
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
      },
    }
  )

  const user = await requireUser(supabase)

  const coachId = user.id

  const { data: athletes, error: athletesError } = await supabase
    .from('coach_athletes')
    .select('athlete_id, profiles:athlete_id(full_name, avatar_url)')
    .eq('coach_id', coachId)
  // Nunca mostrar "no tenés alumnos" si en realidad no se pudieron leer
  if (athletesError) throw new Error(`No se pudieron cargar tus alumnos: ${athletesError.message}`)

  const athleteIds = (athletes ?? []).map((a: any) => a.athlete_id as string)

  const [
    news,
    { data: routines },
    pending,
    { data: activeRoutines },
  ] = await Promise.all([
    user ? getCoachNews(supabase, user.id) : Promise.resolve([]),
    supabase.from('routines').select('id').eq('coach_id', coachId),
    // Mismo número que el menú "Revisiones"
    countPendingReviews(supabase),
    athleteIds.length
      ? supabase
          .from('athlete_routines')
          .select('id, athlete_id, status')
          .in('athlete_id', athleteIds)
          .in('status', ['active', 'completed'])
      : Promise.resolve({ data: [] } as any),
  ])

  const unseenNews = news.filter(n => !n.seen)
  const hasAthletes = !!athletes && athletes.length > 0

  // Necesitan atención: rutina activa sin sesiones, sin registrar 7+ días, o revisión pendiente de 48 h+
  const activeByAthlete = new Map<string, string>()
  for (const r of (activeRoutines ?? []) as any[]) {
    if (r.status === 'active') activeByAthlete.set(r.athlete_id, r.id)
  }
  const { data: lastSets } = activeByAthlete.size
    ? await supabase
        .from('sets_log')
        .select('athlete_routine_id, completed_at')
        .in('athlete_routine_id', [...activeByAthlete.values()])
        .order('completed_at', { ascending: false })
        .limit(5000)
    : { data: [] as { athlete_routine_id: string; completed_at: string }[] }
  const { data: overdueFeedback } = await supabase
    .from('exercise_feedback')
    .select('athlete_id')
    .is('reviewed_at', null)
    .lt('created_at', new Date(Date.now() - 48 * 3600 * 1000).toISOString())

  const lastByRoutine = new Map<string, string>()
  for (const s of lastSets ?? []) {
    if (!lastByRoutine.has(s.athlete_routine_id)) lastByRoutine.set(s.athlete_routine_id, s.completed_at)
  }
  const attentionMap = new Map<string, { name: string; reasons: string[] }>()
  const addReason = (athleteId: string, reason: string) => {
    const name = (athletes as any[] | null)?.find(a => a.athlete_id === athleteId)?.profiles?.full_name || 'Sin nombre'
    const entry = attentionMap.get(athleteId) ?? { name, reasons: [] }
    entry.reasons.push(reason)
    attentionMap.set(athleteId, entry)
  }
  const weekAgo = Date.now() - 7 * 24 * 3600 * 1000
  for (const [athleteId, routineId] of activeByAthlete) {
    const last = lastByRoutine.get(routineId)
    if (!last) addReason(athleteId, 'Nunca registró una sesión')
    else if (new Date(last).getTime() < weekAgo) addReason(athleteId, `Sin registrar hace ${Math.floor((Date.now() - new Date(last).getTime()) / (24 * 3600 * 1000))} días`)
  }
  const overdueByAthlete = new Map<string, number>()
  for (const f of overdueFeedback ?? []) overdueByAthlete.set(f.athlete_id, (overdueByAthlete.get(f.athlete_id) ?? 0) + 1)
  for (const [athleteId, n] of overdueByAthlete) {
    addReason(athleteId, `${n} ${n > 1 ? 'revisiones pendientes' : 'revisión pendiente'} hace más de 48 h`)
  }
  const attention = [...attentionMap.entries()]
    .map(([id, v]) => ({ id, ...v }))
    .sort((a, b) => b.reasons.length - a.reasons.length)

  const metrics = [
    { name: 'Revisiones pendientes', value: pending, href: '/coach/reviews', highlight: pending > 0 },
    { name: 'Alumnos', value: athletes?.length || 0, href: '/coach/athletes', highlight: false },
    { name: 'Rutinas activas', value: activeRoutines?.length || 0, href: '/coach/athletes', highlight: false },
    { name: 'Rutinas', value: routines?.length || 0, href: '/coach/routines', highlight: false },
  ]

  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-foreground">Dashboard</h1>
          <p className="mt-1 hidden text-sm text-muted-foreground sm:block">Las novedades de tus alumnos</p>
        </div>
        <Link href="/coach/athletes">
          <Button size="sm" variant="outline">
            <Plus className="h-4 w-4" />
            Nuevo alumno
          </Button>
        </Link>
      </div>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {metrics.map((metric) => (
          <Link
            key={metric.name}
            href={metric.href}
            className="rounded-xl bg-card p-4 ring-1 ring-foreground/10 transition-colors hover:bg-muted/50"
          >
            <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground sm:text-sm">
              {metric.highlight && <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden />}
              {metric.name}
            </p>
            <p className="mt-2 font-mono text-3xl font-semibold tabular-nums tracking-tight text-foreground">
              {metric.value}
            </p>
          </Link>
        ))}
      </section>

      {attention.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="px-1 text-sm font-medium text-muted-foreground">Necesitan atención · {attention.length}</h2>
          <div className="divide-y divide-border overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
            {attention.slice(0, 5).map(a => (
              <Link
                key={a.id}
                href={`/coach/athletes/${a.id}`}
                className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/50"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-foreground">{a.name}</p>
                  <p className="truncate text-sm text-muted-foreground">{a.reasons.join(' · ')}</p>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" />
              </Link>
            ))}
          </div>
        </section>
      )}

      {unseenNews.length > 0 ? (
        <NewsTicker items={unseenNews} />
      ) : (
        hasAthletes && <p className="px-1 text-sm text-muted-foreground">Sin noticias nuevas. <Link href="/coach/news" className="text-primary hover:underline">Ver todas</Link></p>
      )}

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-medium text-muted-foreground">Tus alumnos</h2>
          {hasAthletes && (
            <Link href="/coach/athletes" className="text-sm text-primary hover:underline">
              Ver todos
            </Link>
          )}
        </div>

        {hasAthletes ? (
          <div className="divide-y divide-border overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
            {athletes.slice(0, 6).map((item: any) => (
              <Link
                key={item.athlete_id}
                href={`/coach/athletes/${item.athlete_id}`}
                className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/50"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted">
                  {item.profiles?.avatar_url ? (
                    <img src={item.profiles.avatar_url} alt="" className="h-9 w-9 rounded-full" />
                  ) : (
                    <span className="text-sm font-medium text-foreground">
                      {item.profiles?.full_name?.charAt(0).toUpperCase() || 'U'}
                    </span>
                  )}
                </div>
                <p className="min-w-0 flex-1 truncate font-medium text-foreground">
                  {item.profiles?.full_name || 'Sin nombre'}
                </p>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" />
              </Link>
            ))}
          </div>
        ) : (
          <div className="rounded-xl bg-card px-6 py-10 text-center ring-1 ring-foreground/10">
            <Users className="mx-auto mb-3 h-8 w-8 text-muted-foreground/40" />
            <p className="text-sm text-muted-foreground">Todavía no tenés alumnos.</p>
            <Link href="/coach/athletes">
              <Button variant="link" size="sm" className="mt-1">
                Agregar tu primer alumno
              </Button>
            </Link>
          </div>
        )}
      </section>
    </div>
  )
}
