import type { createServerClient } from '@supabase/ssr'
import { calculateStreak, calculateWeeklyAdherence, type StreakSetLog, type AthleteRoutine } from '@/lib/calculations/adherence'
import { detectAdherenceDrop, detectStreakBroken, detectOneRMStalled, detectNewPR, toneOf, type AthleteAlert, type NewsItem } from '@/lib/calculations/alerts'
import { mondayOf } from '@/lib/schedule-dates'
import { nextDayIndex, plannedDays } from '@/lib/next-day'
import { weekdayName } from '@/lib/weekdays'
import type { RoutineStructure } from '@/lib/validations/routine'

type Supabase = ReturnType<typeof createServerClient>

const COMPETITION_LIFTS: Record<string, string> = { squat: 'Sentadilla', bench: 'Banca', deadlift: 'Peso muerto' }

export interface AthleteAlertSummary {
  athleteId: string
  athleteName: string
  alerts: AthleteAlert[]
}

/**
 * Para cada alumno del coach con rutina activa: racha rota, adherencia
 * cayendo o 1RM estancado en algún levantamiento de competencia. Solo
 * devuelve a quienes tienen al menos una alerta — pensado para un cartel
 * "necesitan atención" en el dashboard, no para mostrar a todos.
 */
export async function getAthleteAlerts(supabase: Supabase, coachId: string): Promise<AthleteAlertSummary[]> {
  const { data: links } = await supabase
    .from('coach_athletes')
    .select('athlete_id, profiles:athlete_id(full_name)')
    .eq('coach_id', coachId)

  const athletes = (links ?? []).map(l => ({
    id: l.athlete_id as string,
    name: (l.profiles as unknown as { full_name: string | null } | null)?.full_name ?? 'Alumno',
  }))

  const summaries = await Promise.all(
    athletes.map(async (athlete): Promise<AthleteAlertSummary> => {
      const { data: assigned } = await supabase
        .from('athlete_routines')
        .select('*')
        .eq('athlete_id', athlete.id)
        .in('status', ['active', 'completed'])
        .order('assigned_at', { ascending: false })
        .limit(1)
        .maybeSingle()

      const structure = assigned?.structure as RoutineStructure | null
      if (!assigned || !structure) return { athleteId: athlete.id, athleteName: athlete.name, alerts: [] }

      const [{ data: sets }, { data: estimates }, { data: skipped }, { data: feedback }] = await Promise.all([
        supabase.from('sets_log').select('week, day, exercise_id, completed_at, extra_type').eq('athlete_routine_id', assigned.id),
        supabase
          .from('estimated_1rm')
          .select('estimated_1rm, calculated_at, exercises(category, is_competition_lift)')
          .eq('athlete_id', athlete.id),
        supabase.from('skipped_days').select('week, day').eq('athlete_routine_id', assigned.id),
        supabase
          .from('exercise_feedback')
          .select('week, day, exercise_id, reason, created_at, exercises(name)')
          .eq('athlete_routine_id', assigned.id),
      ])

      // Misma semana que ve el alumno: la calcula por lo registrado, no por current_week (puede quedar atrasado)
      const days = plannedDays(structure)
      const target = days[nextDayIndex(
        days,
        (sets ?? []).filter(s => s.extra_type !== 'freeform'),
        skipped ?? [],
        (feedback ?? []).filter(f => f.reason === 'not_done')
      )]
      const currentWeek = target?.week ?? assigned.current_week
      const routine = { ...assigned, current_week: currentWeek, sessions_per_week: structure.schedule?.length || 4 } as AthleteRoutine

      const alerts: AthleteAlert[] = []

      const streakInfo = calculateStreak((sets ?? []) as StreakSetLog[], structure)
      const monday = mondayOf(new Date())
      const hasPriorTraining = (sets ?? []).some(s => new Date(s.completed_at) < monday)
      if (detectStreakBroken(streakInfo.streak, hasPriorTraining)) {
        alerts.push({ type: 'streak_broken', message: 'Perdió la racha: no llegó al objetivo la semana pasada' })
      }

      // Semanas de programa ya cerradas (sin contar la actual, en curso)
      const weekly = Array.from({ length: Math.max(0, routine.current_week - 1) }, (_, i) => i + 1).map(w => ({
        week: w,
        adherence: calculateWeeklyAdherence(routine, sets ?? [], w),
      }))
      if (detectAdherenceDrop(weekly)) {
        alerts.push({ type: 'adherence_dropping', message: 'Adherencia cayendo 2 semanas seguidas' })
      }

      for (const [category, label] of Object.entries(COMPETITION_LIFTS)) {
        const points = (estimates ?? [])
          .filter(e => {
            const ex = e.exercises as unknown as { category: string; is_competition_lift: boolean } | null
            return ex?.is_competition_lift && ex.category === category
          })
          .map(e => ({ date: e.calculated_at as string, value: Number(e.estimated_1rm) }))
        if (detectOneRMStalled(points)) {
          alerts.push({ type: 'one_rm_stalled', message: `${label}: sin marca nueva en 3+ semanas` })
        }
        const pr = detectNewPR(points)
        if (pr !== null) {
          alerts.push({ type: 'new_pr', date: pr.date, message: `${label}: nueva marca estimada de ${Math.round(pr.value * 10) / 10} kg` })
        }
      }

      if (streakInfo.streak >= 7) {
        alerts.push({ type: 'streak_good', message: `Racha de ${streakInfo.streak} días entrenando` })
      }

      // Sesión/semana completada: todos los ejercicios del día registrados (o marcados "no lo hice").
      // Quedarse corto de repes o no hacer un ejercicio no resta: solo se aclara en el texto.
      const logged = new Map<string, string>()
      for (const st of (sets ?? []).filter(x => x.extra_type !== 'freeform')) {
        const k = `${st.week}-${st.day}-${st.exercise_id}`
        const t = st.completed_at as string
        if (!logged.has(k) || t > logged.get(k)!) logged.set(k, t)
      }
      const fb = new Map<string, { reason: string; at: string; name: string }>()
      for (const f of feedback ?? []) {
        const ex = f.exercises as unknown as { name: string } | null
        fb.set(`${f.week}-${f.day}-${f.exercise_id}`, { reason: f.reason as string, at: f.created_at as string, name: ex?.name ?? 'un ejercicio' })
      }
      const dayState = (d: { week: number; day: number; exerciseIds: string[] }) => {
        let date = ''
        const notDone: string[] = []
        const shortReps: string[] = []
        let done = d.exerciseIds.length > 0
        for (const id of d.exerciseIds) {
          const k = `${d.week}-${d.day}-${id}`
          const f = fb.get(k)
          const at = logged.get(k) ?? (f?.reason === 'not_done' ? f.at : undefined)
          if (!at) { done = false; continue }
          if (at > date) date = at
          if (f?.reason === 'not_done') notDone.push(f.name)
          else if (f?.reason === 'reps_incomplete') shortReps.push(f.name)
        }
        return { done, date, notDone, shortReps }
      }
      const misses = (notDone: string[], shortReps: string[]) => {
        const parts: string[] = []
        if (notDone.length) parts.push(`no hizo ${notDone.join(', ')}`)
        if (shortReps.length) parts.push(`no llegó a las repes en ${shortReps.join(', ')}`)
        return parts.length ? ` (${parts.join('; ')})` : ''
      }

      const byWeek = new Map<number, typeof days>()
      for (const d of days) byWeek.set(d.week, [...(byWeek.get(d.week) ?? []), d])
      for (const [week, weekDays] of byWeek) {
        const states = weekDays.map(dayState)
        if (weekDays.length && states.every(x => x.done)) {
          const date = states.reduce((m, x) => (x.date > m ? x.date : m), '')
          alerts.push({
            type: 'week_complete',
            key: `week-${week}`,
            date,
            message: `Completó la semana ${week} entera${misses(states.flatMap(x => x.notDone), states.flatMap(x => x.shortReps))}`,
          })
          continue
        }
        weekDays.forEach((d, i) => {
          const x = states[i]
          if (!x.done) return
          alerts.push({
            type: 'day_complete',
            key: `day-${week}-${d.day}`,
            date: x.date,
            message: `Completó la sesión del ${weekdayName(d.day).toLowerCase()} (semana ${week})${misses(x.notDone, x.shortReps)}`,
          })
        })
      }

      return { athleteId: athlete.id, athleteName: athlete.name, alerts }
    })
  )

  return summaries.filter(s => s.alerts.length > 0)
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000
const FEEDBACK_LABEL: Record<string, string> = {
  pain: 'reportó dolor/molestia',
  fatigue: 'reportó cansancio',
  other: 'dejó una nota',
  reps_incomplete: 'no llegó a las repes',
  not_done: 'no hizo',
}

/** Noticias de la última semana de todos los alumnos, la más reciente primero. */
export async function getCoachNews(supabase: Supabase, coachId: string): Promise<NewsItem[]> {
  const since = new Date(Date.now() - WEEK_MS)
  const summaries = await getAthleteAlerts(supabase, coachId)
  const { data: links } = await supabase
    .from('coach_athletes')
    .select('athlete_id, profiles:athlete_id(full_name)')
    .eq('coach_id', coachId)
  const names = new Map<string, string>(
    (links ?? []).map(l => [
      l.athlete_id as string,
      (l.profiles as unknown as { full_name: string | null } | null)?.full_name ?? 'Alumno',
    ] as [string, string])
  )
  const athleteIds = [...names.keys()]
  const nowIso = new Date().toISOString()
  const news: NewsItem[] = []

  for (const s of summaries) {
    s.alerts.forEach(a => {
      news.push({ id: `${s.athleteId}-${a.key ?? `${a.type}-${a.message}`}`, athleteId: s.athleteId, athleteName: s.athleteName, type: a.type, message: a.message, date: a.date ?? nowIso, seen: false })
    })
  }

  if (athleteIds.length) {
    const { data: feedback } = await supabase
      .from('exercise_feedback')
      .select('id, athlete_id, reason, note, created_at, exercises(name)')
      .in('athlete_id', athleteIds)
      .gte('created_at', since.toISOString())

    for (const f of feedback ?? []) {
      const ex = f.exercises as unknown as { name: string } | null
      const what = FEEDBACK_LABEL[(f.reason as string) ?? 'other'] ?? 'dejó una nota'
      news.push({
        id: `fb-${f.id}`,
        athleteId: f.athlete_id as string,
        athleteName: names.get(f.athlete_id as string) ?? 'Alumno',
        type: 'feedback_flag',
        message: `${what}${ex ? ` en ${ex.name}` : ''}`,
        date: f.created_at as string,
        seen: false,
      })
    }
  }

  const { data: seenRows } = await (supabase as any)
    .from('coach_news_seen')
    .select('news_id')
    .eq('coach_id', coachId)
  const seen = new Set(((seenRows ?? []) as { news_id: string }[]).map(r => r.news_id))

  return news
    .filter(n => new Date(n.date) >= since)
    .map(n => ({ ...n, seen: seen.has(n.id) }))
    .sort((a, b) => b.date.localeCompare(a.date))
}
