import { createClient } from '@/lib/supabase/server'
import { AthletesList, type AthleteRow } from '@/components/coach/athletes-list'
import type { PlanId } from '@/lib/contact'
import { requireUser } from '@/lib/supabase/require-user'

export default async function AthletesPage() {
  const supabase = await createClient()
  const user = await requireUser(supabase)

  const [
    { data: profile },
    { data: coachAthletes, error: coachAthletesError },
  ] = await Promise.all([
    supabase
      .from('profiles')
      .select('plan, student_limit')
      .eq('id', user.id)
      .single(),
    supabase
      .from('coach_athletes')
      .select(`
        athlete_id,
        profiles:athlete_id (
          id,
          full_name,
          email,
          avatar_url,
          created_at
        )
      `)
      .eq('coach_id', user.id),
  ])

  // Nunca mostrar la lista vacía si en realidad no se pudo leer
  if (coachAthletesError) throw new Error(`No se pudieron cargar tus alumnos: ${coachAthletesError.message}`)

  const athleteIds = coachAthletes?.map((d: any) => d.profiles?.id).filter(Boolean) || []

  const [{ data: routines }, { data: sessions }, { data: pendingFeedback }, { data: pendingSkipped }] = athleteIds.length > 0
    ? await Promise.all([
        supabase
          .from('athlete_routines')
          .select('id, athlete_id, routine_id, status, routines(name)')
          .in('athlete_id', athleteIds)
          .in('status', ['active', 'completed']),
        supabase
          .from('sets_log')
          .select('athlete_id, completed_at')
          .in('athlete_id', athleteIds)
          .order('completed_at', { ascending: false })
          .limit(athleteIds.length * 10),
        supabase.from('exercise_feedback').select('athlete_id').in('athlete_id', athleteIds).is('reviewed_at', null),
        supabase.from('skipped_days').select('athlete_id').in('athlete_id', athleteIds).is('reviewed_at', null),
      ])
    : [{ data: [] as any[] }, { data: [] as any[] }, { data: [] as any[] }, { data: [] as any[] }]

  const pendingByAthlete = new Map<string, number>()
  ;[...(pendingFeedback || []), ...(pendingSkipped || [])].forEach((r: any) => {
    pendingByAthlete.set(r.athlete_id, (pendingByAthlete.get(r.athlete_id) ?? 0) + 1)
  })

  const lastSessions = new Map<string, string>()
  ;(sessions || []).forEach((s: any) => {
    if (!lastSessions.has(s.athlete_id)) {
      lastSessions.set(s.athlete_id, s.completed_at)
    }
  })

  const athletes: AthleteRow[] = (coachAthletes || []).map((item: any) => ({
    id: item.profiles?.id,
    full_name: item.profiles?.full_name,
    email: item.profiles?.email,
    avatar_url: item.profiles?.avatar_url,
    created_at: item.profiles?.created_at,
    current_routine: (routines || []).find((r: any) => r.athlete_id === item.profiles?.id)?.routines?.name || null,
    current_routine_id: (routines || []).find((r: any) => r.athlete_id === item.profiles?.id)?.routine_id || null,
    last_session: lastSessions.get(item.profiles?.id || '') || null,
    pending_reviews: pendingByAthlete.get(item.profiles?.id || '') ?? 0,
  }))

  return (
    <AthletesList
      initialAthletes={athletes}
      plan={(profile?.plan as PlanId) || 'basic'}
      studentLimit={profile?.student_limit ?? null}
    />
  )
}
