import { createClient } from '@/lib/supabase/server'
import { loadWorkout } from '@/lib/load-workout'
import { LogView } from '@/components/athlete/log-view'

export default async function AthleteLogPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string; day?: string; exercise?: string }>
}) {
  const supabase = await createClient()
  const [data, sp] = await Promise.all([loadWorkout(supabase), searchParams])
  const week = Number(sp.week)
  const day = Number(sp.day)
  const focus = week && day ? { week, day, exerciseId: sp.exercise ?? null } : null
  return <LogView initialData={data} focus={focus} />
}
