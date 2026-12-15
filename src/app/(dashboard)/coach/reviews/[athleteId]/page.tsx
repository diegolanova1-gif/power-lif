import Link from 'next/link'
import { notFound } from 'next/navigation'
import { AlertTriangle, ArrowLeft, BarChart, CheckCircle2, ChevronRight, Circle, MessageSquare, Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { createClient } from '@/lib/supabase/server'
import { ReviewCard, type ReviewItem } from '@/components/coach/review-card'
import { SkippedDayCard, type SkippedDayItem } from '@/components/coach/skipped-day-card'
import { MarkNotifiedButton } from '@/components/coach/mark-notified-button'
import { CoachMessageForm } from '@/components/coach/coach-message-form'
import { ScrollIntoView } from '@/components/coach/scroll-into-view'
import { MEDIA_BUCKET, SIGNED_URL_TTL_SECONDS, signedUrlMap, type MediaType } from '@/lib/media'
import { exerciseCompliance, repsShortfall, sessionCompliance, type ComplianceStatus } from '@/lib/calculations/compliance'
import { weekdayName, weekdayShort } from '@/lib/weekdays'
import { cn } from '@/lib/utils'
import { formatDuration, formatReps, scheduleForWeek, type RoutineStructure } from '@/lib/validations/routine'
import { performedAt } from '@/lib/performed-at'

const TABS = [
  { value: 'pending', label: 'Pendientes' },
  { value: 'reviewed', label: 'Revisadas' },
] as const

export default async function AthleteReviewsPage({
  params,
  searchParams,
}: {
  params: Promise<{ athleteId: string }>
  searchParams: Promise<{ status?: string; week?: string; day?: string }>
}) {
  const { athleteId } = await params
  const sp = await searchParams
  const status = sp.status === 'reviewed' ? 'reviewed' : 'pending'
  const selected = Number(sp.week) > 0 && Number(sp.day) > 0 ? { week: Number(sp.week), day: Number(sp.day) } : null
  const base = `/coach/reviews/${athleteId}`
  const supabase = await createClient()
  const { data: claimsData } = await supabase.auth.getClaims()
  const coachId = claimsData?.claims?.sub ?? ''

  let query = supabase
    .from('exercise_feedback')
    .select(`
      id, athlete_id, athlete_routine_id, exercise_id, week, day, note, reason, coach_reply, reviewed_at, updated_at,
      exercise:exercises(name),
      media:exercise_media(id, storage_path, media_type, created_at, deleted_at)
    `)
    .eq('athlete_id', athleteId)
    .order('updated_at', { ascending: false })
    .limit(50)

  // Día elegido en el calendario: todo lo de esa sesión, revisado o no
  if (selected) query = query.eq('week', selected.week).eq('day', selected.day)
  else query = status === 'pending' ? query.is('reviewed_at', null) : query.not('reviewed_at', 'is', null)

  const [{ data: link }, { data: rawRows, error }, { data: assignment }, { data: skippedRows }] = await Promise.all([
    supabase
      .from('coach_athletes')
      .select('profiles:athlete_id(id, full_name)')
      .eq('coach_id', coachId)
      .eq('athlete_id', athleteId)
      .maybeSingle(),
    query,
    // Rutina vigente (o la última) para saber si terminó cada día y semana
    supabase
      .from('athlete_routines')
      .select('id, routine_id, structure, current_week, current_day, status')
      .eq('athlete_id', athleteId)
      .order('status', { ascending: true })
      .order('assigned_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('skipped_days')
      .select('id, week, day, reason, created_at, reviewed_at')
      .eq('athlete_id', athleteId)
      .order('created_at', { ascending: false })
      .limit(50),
  ])
  const athlete = link?.profiles as unknown as { id: string; full_name: string | null } | null
  if (!athlete) notFound()
  const athleteName = athlete.full_name || 'Alumno'

  const rows = rawRows?.map(r => ({
    ...r,
    media: (r.media as { id: string; storage_path: string; media_type: MediaType; created_at: string; deleted_at: string | null }[]).filter(m => !m.deleted_at),
  }))
  const paths = rows?.flatMap(r => r.media.map(m => m.storage_path)) ?? []
  const currentStructure = (assignment?.structure as RoutineStructure | null) ?? null

  // Lo que el alumno realmente registró en cada ejercicio revisado + lo pautado
  const routineIds = [...new Set((rows ?? []).map(r => r.athlete_routine_id as string).filter(Boolean))]
  const exerciseIds = [...new Set((rows ?? []).map(r => r.exercise_id as string).filter(Boolean))]
  const [{ data: signed }, { data: sentRows }, { data: loggedSets }, { data: routineRows }, { data: allSets }, { data: pendingFeedback }, { data: notDoneRows }] = await Promise.all([
    paths.length
      ? supabase.storage.from(MEDIA_BUCKET).createSignedUrls(paths, SIGNED_URL_TTL_SECONDS)
      : Promise.resolve({ data: [] }),
    selected && assignment
      ? supabase
          .from('coach_messages')
          .select('id, day, body, created_at, read_at')
          .eq('athlete_routine_id', assignment.id)
          .eq('week', selected.week)
          .is('feedback_id', null)
          .is('kind', null)
          .or(`day.eq.${selected.day},day.is.null`)
          .order('created_at', { ascending: true })
      : Promise.resolve({ data: [] }),
    routineIds.length
      ? supabase
          .from('sets_log')
          .select('athlete_routine_id, exercise_id, week, day, set_number, reps, duration_seconds, weight_kg, rpe, substituted_exercise_id')
          .in('athlete_routine_id', routineIds)
          .in('exercise_id', exerciseIds)
          .order('set_number', { ascending: true })
      : Promise.resolve({ data: [] }),
    routineIds.length ? supabase.from('athlete_routines').select('id, structure').in('id', routineIds) : Promise.resolve({ data: [] }),
    assignment
      ? supabase
          .from('sets_log')
          .select('week, day, exercise_id, set_number, reps, duration_seconds, weight_kg, rpe, substituted_exercise_id, completed_at, performed_on')
          .eq('athlete_routine_id', assignment.id)
          .order('set_number', { ascending: true })
      : Promise.resolve({ data: [] }),
    assignment
      ? supabase.from('exercise_feedback').select('week, day').eq('athlete_routine_id', assignment.id).is('reviewed_at', null)
      : Promise.resolve({ data: [] }),
    assignment
      ? supabase.from('exercise_feedback').select('week, day, exercise_id').eq('athlete_routine_id', assignment.id).eq('reason', 'not_done')
      : Promise.resolve({ data: [] }),
  ])
  const urlByPath = signedUrlMap(signed)
  const notDoneKeys = new Set((notDoneRows ?? []).map(f => `${f.week}-${f.day}-${f.exercise_id}`))

  // Sesión elegida en el calendario: lo pautado y lo registrado ese día
  const selectedPlan = selected && currentStructure ? scheduleForWeek(currentStructure, selected.week).find(d => d.day === selected.day) : undefined
  const sessionSets = selected ? (allSets ?? []).filter(s => s.week === selected.week && s.day === selected.day) : []

  // Un solo pedido de nombres: reemplazos de las observaciones + ejercicios de la sesión elegida
  const nameIds = [...new Set([
    ...(loggedSets ?? []).map(s => s.substituted_exercise_id as string | null),
    ...(selectedPlan?.exercises.map(e => e.exercise_id) ?? []),
    ...sessionSets.flatMap(s => [s.exercise_id as string, s.substituted_exercise_id as string | null]),
  ].filter((id): id is string => !!id))]
  const { data: exerciseNames } = nameIds.length
    ? await supabase.from('exercises').select('id, name').in('id', nameIds)
    : { data: [] }
  const nameOf = new Map((exerciseNames ?? []).map(e => [e.id as string, e.name as string]))
  const substituteName = nameOf
  const structureByRoutine = new Map(
    (routineRows ?? []).map(r => [r.id as string, (r.structure as RoutineStructure | null) ?? null])
  )

  function prescriptionFor(routineId: string, exerciseId: string, week: number, day: number): string | null {
    const structure = structureByRoutine.get(routineId)
    if (!structure?.schedule) return null
    const ex = scheduleForWeek(structure, week).find(d => d.day === day)?.exercises.find(e => e.exercise_id === exerciseId)
    return ex ? formatPrescription(ex) : null
  }

  function formatPrescription(ex: RoutineStructure['schedule'][number]['exercises'][number]) {
    const volume = ex.duration_seconds !== undefined ? formatDuration(ex.duration_seconds) : formatReps(ex)
    const load =
      ex.load_type === 'kg' && ex.load_value !== undefined
        ? `${ex.load_value} kg`
        : ex.load_type === 'percent' && ex.load_value !== undefined
          ? `${ex.load_value}% RM`
          : null
    return [`${ex.sets} × ${volume}`, load].filter(Boolean).join(' · ')
  }

  const skippedItems: SkippedDayItem[] = (skippedRows ?? [])
    .filter(s =>
      selected
        ? s.week === selected.week && s.day === selected.day
        : status === 'pending' ? s.reviewed_at === null : s.reviewed_at !== null
    )
    .map(s => ({
      id: s.id as string,
      athleteName,
      week: s.week as number,
      day: s.day as number,
      reason: s.reason as string | null,
      createdAt: s.created_at as string,
      reviewed: s.reviewed_at !== null,
    }))

  const items: ReviewItem[] = (rows ?? []).map(r => {
    const same = (s: { athlete_routine_id: unknown; exercise_id: unknown; week: unknown; day: unknown }) =>
      s.athlete_routine_id === r.athlete_routine_id && s.exercise_id === r.exercise_id && s.week === r.week && s.day === r.day
    const sets = (loggedSets ?? [])
      .filter(same)
      .map(s => ({
        set_number: s.set_number as number,
        reps: s.reps as number | null,
        duration_seconds: s.duration_seconds as number | null,
        weight_kg: Number(s.weight_kg),
        rpe: s.rpe as number | null,
      }))
    const substituteId = (loggedSets ?? []).find(s => same(s) && s.substituted_exercise_id)?.substituted_exercise_id as string | undefined
    const exercise = r.exercise as unknown as { name: string } | null
    return {
      id: r.id,
      athleteId: r.athlete_id,
      athleteName,
      exerciseName: exercise?.name || 'Ejercicio',
      week: r.week,
      day: r.day,
      sets,
      prescription: prescriptionFor(r.athlete_routine_id as string, r.exercise_id as string, r.week, r.day),
      substitutedName: substituteId ? (substituteName.get(substituteId) ?? null) : null,
      note: r.note,
      reason: r.reason,
      coachReply: r.coach_reply,
      reviewedAt: r.reviewed_at,
      updatedAt: r.updated_at,
      media: [...r.media]
        .sort((a, b) => a.created_at.localeCompare(b.created_at))
        .map(m => ({ id: m.id, storage_path: m.storage_path, media_type: m.media_type, url: urlByPath.get(m.storage_path) ?? null, created_at: m.created_at })),
    }
  })

  // Terminó cada día / semana: todas las series pautadas registradas
  const dayStatus = (week: number, day: number): ComplianceStatus => {
    if (!currentStructure) return 'none'
    const plan = scheduleForWeek(currentStructure, week).find(d => d.day === day)
    const daySets = (allSets ?? []).filter(s => s.week === week && s.day === day)
    if (!plan || (daySets.length === 0 && !plan.exercises.some(ex => notDoneKeys.has(`${week}-${day}-${ex.exercise_id}`)))) return 'none'
    return sessionCompliance(
      plan.exercises.map(ex =>
        exerciseCompliance(
          ex,
          daySets.filter(s => s.exercise_id === ex.exercise_id).map(s => ({ ...s, weight_kg: Number(s.weight_kg) })),
          notDoneKeys.has(`${week}-${day}-${ex.exercise_id}`)
        )
      )
    )
  }
  // Hizo todas las series pero no llegó a las repes / kg pautados en algún ejercicio
  const dayShortfall = (week: number, day: number) => {
    if (!currentStructure) return false
    const plan = scheduleForWeek(currentStructure, week).find(d => d.day === day)
    const daySets = (allSets ?? []).filter(s => s.week === week && s.day === day)
    return !!plan && plan.exercises.some(ex =>
      repsShortfall(ex, daySets.filter(s => s.exercise_id === ex.exercise_id).map(s => ({ ...s, weight_kg: Number(s.weight_kg) })))
    )
  }
  // Día real en que entrenó (el `day` de sets_log es el pautado en la rutina)
  const TZ = 'America/Argentina/Buenos_Aires'
  const WEEKDAY_INDEX: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 }
  const firstSetAt = new Map<string, string>()
  for (const s of allSets ?? []) {
    const key = `${s.week}-${s.day}`
    const at = performedAt(s as { performed_on: string | null; completed_at: string })
    const prev = firstSetAt.get(key)
    if (at && (!prev || new Date(at) < new Date(prev))) firstSetAt.set(key, at)
  }
  const realDay = (week: number, day: number) => {
    const at = firstSetAt.get(`${week}-${day}`)
    if (!at) return null
    const date = new Date(at)
    return {
      weekday: WEEKDAY_INDEX[new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: TZ }).format(date)] ?? day,
      label: new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'numeric', timeZone: TZ }).format(date),
      time: date.getTime(),
    }
  }
  const lastLoggedKey = Math.max(0, ...(allSets ?? []).map(s => (s.week as number) * 10 + (s.day as number)))
  // El puntero current_week de la rutina puede quedar atrasado si el alumno carga sesiones por adelantado:
  // la semana en curso es la mayor entre el puntero y lo realmente registrado
  const loggedWeek = Math.max(
    0,
    ...(allSets ?? []).map(s => s.week as number),
    ...(skippedRows ?? []).map(s => s.week as number),
    ...(pendingFeedback ?? []).map(f => f.week as number)
  )
  const currentWeek = Math.max(assignment?.current_week ?? 1, loggedWeek)
  const trainingDays = currentStructure ? [...currentStructure.schedule].map(d => d.day).sort((a, b) => a - b) : []
  const skippedKeys = new Set((skippedRows ?? []).map(s => `${s.week}-${s.day}`))
  const weeks =
    assignment && currentStructure
      ? Array.from({ length: assignment.status === 'completed' ? Math.max(currentStructure.weeks, loggedWeek) : currentWeek }, (_, i) => i + 1)
          .map(week => {
            const days = scheduleForWeek(currentStructure, week).map(d => d.day).sort((a, b) => a - b)
            const list = (days.length ? days : trainingDays)
              .map(day => {
                const status = dayStatus(week, day)
                const skipped = skippedKeys.has(`${week}-${day}`)
                return {
                  day,
                  status,
                  skipped,
                  shortfall: dayShortfall(week, day),
                  real: realDay(week, day),
                  missed: status === 'none' && !skipped && (week * 10 + day < lastLoggedKey || week < currentWeek),
                }
              })
              .sort((a, b) => (a.real?.time ?? Infinity) - (b.real?.time ?? Infinity) || a.day - b.day)
            return { week, days: list, complete: list.length > 0 && list.every(d => d.status === 'done') }
          })
          .filter(w => w.week === currentWeek || w.days.some(d => d.status !== 'none' || d.skipped))
          .reverse()
      : []

  const pendingByDay = new Map<string, number>()
  for (const r of [...(pendingFeedback ?? []), ...(skippedRows ?? []).filter(s => s.reviewed_at === null)]) {
    const key = `${r.week}-${r.day}`
    pendingByDay.set(key, (pendingByDay.get(key) ?? 0) + 1)
  }

  // Sesión elegida: lo pautado contra lo que registró, ejercicio por ejercicio
  const sessionRows = (selectedPlan?.exercises ?? []).map((ex, i) => {
    const logged = sessionSets.filter(s => s.exercise_id === ex.exercise_id).map(s => ({ ...s, weight_kg: Number(s.weight_kg) }))
    const substitute = logged.find(s => s.substituted_exercise_id)?.substituted_exercise_id as string | undefined
    return {
      key: `${ex.exercise_id}-${i}`,
      name: nameOf.get(substitute ?? ex.exercise_id) ?? 'Ejercicio',
      replaced: substitute ? (nameOf.get(ex.exercise_id) ?? null) : null,
      prescription: formatPrescription(ex),
      notDone: logged.length === 0 && notDoneKeys.has(`${selected!.week}-${selected!.day}-${ex.exercise_id}`),
      status: exerciseCompliance(ex, logged, notDoneKeys.has(`${selected!.week}-${selected!.day}-${ex.exercise_id}`)),
      shortfall: repsShortfall(ex, logged),
      logged,
    }
  })
  const selectedReal = selected ? realDay(selected.week, selected.day) : null
  const extraIds =[...new Set(sessionSets.map(s => s.exercise_id as string))].filter(id => !selectedPlan?.exercises.some(e => e.exercise_id === id))

  const sentMessages = (sentRows ?? []).map(m => ({
    id: m.id as string,
    day: m.day as number | null,
    body: m.body as string,
    createdAt: m.created_at as string,
    read: m.read_at !== null,
  }))

  const total = items.length + skippedItems.length

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start gap-3">
        <Link href="/coach/reviews" className="mt-1.5 text-muted-foreground hover:text-foreground" aria-label="Volver a revisiones">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div className="min-w-0">
          <h1 className="truncate text-3xl font-semibold tracking-tight text-foreground">{athleteName}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {status === 'pending' ? (total > 0 ? `${total} por revisar` : 'Todo al día') : 'Lo que ya respondiste'}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {assignment?.routine_id && (
          <Button size="sm" variant="outline" nativeButton={false} render={<Link href={`/coach/routines/${assignment.routine_id}/edit`} />}>
            <Pencil className="h-4 w-4" />
            Editar su rutina
          </Button>
        )}
        <Button size="sm" variant="outline" nativeButton={false} render={<Link href={`/coach/analytics?athlete=${athleteId}`} />}>
          <BarChart className="h-4 w-4" />
          Estadísticas
        </Button>
      </div>

      {weeks.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-medium text-muted-foreground">Avance de semanas</h2>
          <div className="divide-y divide-border overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
            {weeks.map(w => (
              <div key={w.week} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                <div className="w-28 shrink-0">
                  <p className="text-sm font-medium text-foreground">Semana {w.week}</p>
                  {w.week === currentWeek && assignment?.status !== 'completed' && (
                    <p className="text-xs text-primary">En curso</p>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {w.days.map(d => {
                    const count = pendingByDay.get(`${w.week}-${d.day}`) ?? 0
                    const isSelected = selected?.week === w.week && selected?.day === d.day
                    return (
                      <Link
                        key={d.day}
                        href={isSelected ? base : `${base}?week=${w.week}&day=${d.day}`}
                        scroll={false}
                        className={cn(
                          'flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium shadow-sm ring-1 ring-foreground/15 transition-all duration-100 hover:shadow active:scale-[0.97] active:brightness-90',
                          d.status === 'done' && !d.shortfall && 'bg-success/15 text-success',
                          (d.status === 'partial' || (d.status === 'done' && d.shortfall)) && 'bg-warning/20 text-warning-foreground',
                          d.status === 'none' && (d.skipped || d.missed ? 'bg-destructive/10 text-destructive' : 'bg-muted text-muted-foreground'),
                          isSelected && 'ring-2 ring-primary'
                        )}
                      >
                        {d.status === 'done' && !d.shortfall ? <CheckCircle2 className="h-3 w-3" /> : d.status === 'none' ? <Circle className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
                        {weekdayShort(d.real?.weekday ?? d.day)}
                        {d.real && ` ${d.real.label}`}
                        {d.status === 'partial' && ' · parcial'}
                        {d.status === 'done' && d.shortfall && ' · repes'}
                        {d.status === 'none' && (d.skipped ? ' · no entrenó' : d.missed ? ' · no asistió' : ' · pendiente')}
                        {count > 0 && (
                          <span className="ml-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
                            {count}
                          </span>
                        )}
                        <ChevronRight className="h-3.5 w-3.5 opacity-60" />
                      </Link>
                    )
                  })}
                </div>
                {w.complete && (
                  <span className="ml-auto flex items-center gap-1 text-xs font-medium text-success">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Semana completa
                  </span>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {selected && (
        <section key={`${selected.week}-${selected.day}`} className="flex scroll-mt-16 flex-col gap-2">
          <ScrollIntoView />
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-medium text-foreground">
              Semana {selected.week} · {weekdayName(selectedReal?.weekday ?? selected.day)}
              {selectedReal && ` ${selectedReal.label}`}
              {selectedReal && selectedReal.weekday !== selected.day && (
                <span className="font-normal text-muted-foreground"> (pautado {weekdayName(selected.day)})</span>
              )}
            </h2>
            <div className="flex shrink-0 items-center gap-3">
              {assignment && (pendingByDay.get(`${selected.week}-${selected.day}`) ?? 0) > 0 && (
                <MarkNotifiedButton athleteRoutineId={assignment.id} week={selected.week} day={selected.day} />
              )}
              <Link href={base} scroll={false} className="text-sm text-primary hover:underline">
                Cerrar
              </Link>
            </div>
          </div>
          {sessionRows.length === 0 && extraIds.length === 0 ? (
            <div className="rounded-2xl bg-card px-6 py-8 text-center text-sm text-muted-foreground ring-1 ring-foreground/10">
              Sin ejercicios pautados ni registrados ese día
            </div>
          ) : (
            <div className="divide-y divide-border overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
              {sessionRows.map(r => (
                <div key={r.key} className="flex flex-col gap-2 px-4 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-foreground">{r.name}</p>
                      {r.replaced && <p className="text-xs text-muted-foreground">Reemplazó a {r.replaced}</p>}
                      {r.prescription && <p className="text-xs text-muted-foreground">Pautado: {r.prescription}</p>}
                    </div>
                    <span
                      className={cn(
                        'shrink-0 rounded-full px-2 py-0.5 text-xs font-medium',
                        r.status === 'done' && !r.shortfall && 'bg-success/15 text-success',
                        (r.status === 'partial' || (r.status === 'done' && r.shortfall)) && 'bg-warning/20 text-warning-foreground',
                        r.status === 'none' && 'bg-muted text-muted-foreground'
                      )}
                    >
                      {r.notDone ? 'No lo hizo' : r.status === 'none' ? 'Sin registrar' : r.status === 'partial' ? 'Faltaron series' : r.shortfall ? 'No llegó a las repes' : 'Completo'}
                    </span>
                  </div>
                  {r.logged.length > 0 && (
                    <div className="flex flex-col gap-0.5 font-mono text-sm">
                      {r.logged.map(s => (
                        <p key={s.set_number as number} className="text-foreground">
                          <span className="mr-3 font-sans text-muted-foreground">Serie {s.set_number as number}</span>
                          {s.weight_kg} kg × {s.duration_seconds != null ? formatDuration(s.duration_seconds as number) : (s.reps as number)}
                          {s.rpe != null && <span className="ml-2 text-muted-foreground">RPE {s.rpe as number}</span>}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              {extraIds.map(id => (
                <div key={id} className="px-4 py-3 text-sm text-muted-foreground">
                  Extra: {nameOf.get(id) ?? 'Ejercicio'} · {sessionSets.filter(s => s.exercise_id === id).length} series
                </div>
              ))}
            </div>
          )}
          {assignment && (
            <CoachMessageForm
              athleteId={athleteId}
              athleteRoutineId={assignment.id}
              week={selected.week}
              day={selected.day}
              messages={sentMessages}
            />
          )}
          <h3 className="mt-2 text-sm font-medium text-muted-foreground">Notas, videos y fotos del día</h3>
        </section>
      )}

      {!selected && <div className="inline-flex w-fit rounded-lg bg-muted p-1">
        {TABS.map(tab => (
          <Link
            key={tab.value}
            href={tab.value === 'pending' ? `/coach/reviews/${athleteId}` : `/coach/reviews/${athleteId}?status=reviewed`}
            className={cn(
              'rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
              status === tab.value ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {tab.label}
          </Link>
        ))}
      </div>}

      {error ? (
        <div className="rounded-2xl bg-card px-6 py-12 text-center text-destructive ring-1 ring-foreground/10">{error.message}</div>
      ) : total === 0 ? (
        <div className="rounded-2xl bg-card px-6 py-14 text-center ring-1 ring-foreground/10">
          {status === 'pending' ? (
            <CheckCircle2 className="mx-auto mb-3 h-10 w-10 text-success" />
          ) : (
            <MessageSquare className="mx-auto mb-3 h-10 w-10 text-muted-foreground/40" />
          )}
          <p className="font-medium text-foreground">
            {selected ? 'Sin notas ni videos ese día' : status === 'pending' ? 'Sin pendientes' : 'Todavía no revisaste nada de este alumno'}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-border overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
          {skippedItems.map(item => (
            <SkippedDayCard key={`${item.id}-${item.reviewed}`} item={item} />
          ))}
          {items.map((item, i) => (
            <ReviewCard key={`${item.id}-${item.reviewedAt}`} item={item} defaultOpen={status === 'pending' && i === 0} />
          ))}
        </div>
      )}
    </div>
  )
}
