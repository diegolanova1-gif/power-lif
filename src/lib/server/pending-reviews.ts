import type { SupabaseClient } from '@supabase/supabase-js'

// Única fuente del número de "por revisar" del coach: observaciones + días no entrenados sin revisar.
// RLS limita ambas tablas a los alumnos del coach.
export async function countPendingReviews(supabase: SupabaseClient) {
  const [{ count: feedback }, { count: skipped }] = await Promise.all([
    supabase.from('exercise_feedback').select('id', { count: 'exact', head: true }).is('reviewed_at', null),
    supabase.from('skipped_days').select('id', { count: 'exact', head: true }).is('reviewed_at', null),
  ])
  return (feedback ?? 0) + (skipped ?? 0)
}
