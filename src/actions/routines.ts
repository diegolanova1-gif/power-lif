'use server'

import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import { routineStructureSchema, type RoutineStructure } from '@/lib/validations/routine'

type SupabaseServer = Awaited<ReturnType<typeof createClient>>

async function isCoachOf(supabase: SupabaseServer, coachId: string, athleteId: string) {
  const { data } = await supabase
    .from('coach_athletes')
    .select('athlete_id')
    .eq('coach_id', coachId)
    .eq('athlete_id', athleteId)
    .maybeSingle()
  return !!data
}

// Starts this routine on its first scheduled day, then pauses whatever else
// was active. Insert-first so a failure here never leaves the athlete with
// zero active programs; a failure in the best-effort pause step below at
// worst leaves an old program also marked 'active' (reads already pick the
// most recently assigned one).
async function activateRoutine(
  supabase: SupabaseServer,
  athleteId: string,
  routineId: string,
  structure: RoutineStructure
) {
  const result = await supabase
    .from('athlete_routines')
    .insert({
      athlete_id: athleteId,
      routine_id: routineId,
      structure,
      started_at: new Date().toISOString().split('T')[0],
      current_week: 1,
      current_day: Math.min(...structure.schedule.map(d => d.day)),
      status: 'active',
    })
    .select()
    .single()

  if (result.error || !result.data) return result

  await supabase
    .from('athlete_routines')
    .update({ status: 'paused' })
    .eq('athlete_id', athleteId)
    .eq('status', 'active')
    .neq('id', result.data.id)

  return result
}

export async function createRoutine(formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) return { error: 'No autenticado' }

  const name = formData.get('name') as string
  const description = formData.get('description') as string
  const structureJson = formData.get('structure') as string
  // Personalized routine: created for (and assigned to) one athlete, not a template
  const athleteId = (formData.get('athlete_id') as string) || null

  if (!name || !structureJson) {
    return { error: 'Nombre y estructura son requeridos' }
  }

  let structure: RoutineStructure
  try {
    structure = routineStructureSchema.parse(JSON.parse(structureJson))
  } catch {
    return { error: 'Estructura de rutina inválida' }
  }

  if (athleteId && !(await isCoachOf(supabase, user.id, athleteId))) {
    return { error: 'Alumno no encontrado o sin permisos' }
  }

  try {
    const { data, error } = await supabase
      .from('routines')
      .insert({
        coach_id: user.id,
        name,
        description,
        structure,
        is_template: !athleteId,
      })
      .select()
      .single()

    if (error) throw error

    if (athleteId) {
      const { error: assignError } = await activateRoutine(supabase, athleteId, data.id, structure)
      if (assignError) throw assignError
      revalidatePath('/coach/athletes')
    }

    revalidatePath('/coach/routines')
    return { success: true, routine: data }
  } catch (error: any) {
    return { error: error.message }
  }
}

export async function updateRoutine(routineId: string, formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) return { error: 'No autenticado' }

  const name = formData.get('name') as string
  const description = formData.get('description') as string
  const structureJson = formData.get('structure') as string

  const updates: any = {}
  if (name) updates.name = name
  if (description !== undefined) updates.description = description
  if (structureJson) {
    try {
      updates.structure = routineStructureSchema.parse(JSON.parse(structureJson))
    } catch {
      return { error: 'Estructura de rutina inválida' }
    }
  }

  updates.updated_at = new Date().toISOString()

  try {
    const { data: prev } = updates.structure
      ? await supabase.from('routines').select('name, structure').eq('id', routineId).eq('coach_id', user.id).maybeSingle()
      : { data: null }

    const { error } = await supabase
      .from('routines')
      .update(updates)
      .eq('id', routineId)
      .eq('coach_id', user.id)

    if (error) throw error

    if (updates.structure) {
      const structure = updates.structure as RoutineStructure
      const totalWeeks = structure.weeks || 1
      const trainingDays = [...structure.schedule].map(d => d.day).sort((a, b) => a - b)
      const firstDay = trainingDays[0]

      // Adding weeks to a routine an athlete already finished leaves them stuck
      // 'completed' forever (every athlete page only queries status='active').
      // Resume them at the first newly-added week.
      const { data: stuck } = await supabase
        .from('athlete_routines')
        .select('id, current_week')
        .eq('routine_id', routineId)
        .eq('status', 'completed')

      for (const row of stuck ?? []) {
        const nextWeek = row.current_week + 1
        if (nextWeek > totalWeeks) continue
        await supabase
          .from('athlete_routines')
          .update({ status: 'active', current_week: nextWeek, current_day: firstDay })
          .eq('id', row.id)
      }

      // Removing/moving a training day can leave an active athlete pointed at
      // a day that no longer exists in the schedule (they'd see "no hay
      // entrenamiento programado" forever). Bump them to the next valid day,
      // rolling into the next week or completing the program if needed.
      const { data: active } = await supabase
        .from('athlete_routines')
        .select('id, current_week, current_day')
        .eq('routine_id', routineId)
        .eq('status', 'active')

      for (const row of active ?? []) {
        if (trainingDays.includes(row.current_day)) continue
        const nextDay = trainingDays.find(d => d > row.current_day)
        if (nextDay !== undefined) {
          await supabase.from('athlete_routines').update({ current_day: nextDay }).eq('id', row.id)
        } else if (row.current_week < totalWeeks) {
          await supabase
            .from('athlete_routines')
            .update({ current_week: row.current_week + 1, current_day: firstDay })
            .eq('id', row.id)
        } else {
          await supabase.from('athlete_routines').update({ status: 'completed' }).eq('id', row.id)
        }
      }

      // Sync structure snapshot for active assignments (including just-resumed ones)
      await supabase
        .from('athlete_routines')
        .update({ structure })
        .eq('routine_id', routineId)
        .eq('status', 'active')

      // Semanas nuevas: avisar a los alumnos que tienen esta rutina activa
      const prevWeeks = (prev?.structure as RoutineStructure | undefined)?.weeks || 1
      if (prev && totalWeeks > prevWeeks) {
        const { data: assigned } = await supabase
          .from('athlete_routines')
          .select('id, athlete_id')
          .eq('routine_id', routineId)
          .eq('status', 'active')
        const routineName = (updates.name as string | undefined) || (prev.name as string)
        const added = totalWeeks - prevWeeks
        const body = added === 1
          ? `Tu coach agregó la semana ${totalWeeks} a tu rutina "${routineName}".`
          : `Tu coach agregó las semanas ${prevWeeks + 1} a ${totalWeeks} a tu rutina "${routineName}".`
        if (assigned?.length) {
          const { error: notifyError } = await supabase.from('coach_messages').insert(
            assigned.map(a => ({
              coach_id: user.id,
              athlete_id: a.athlete_id,
              athlete_routine_id: a.id,
              week: prevWeeks + 1,
              day: null,
              kind: 'new_week',
              body,
            }))
          )
          if (notifyError) console.error('Error notificando semana nueva:', notifyError.message)
        }
      }
    }

    revalidatePath('/coach/routines')
    revalidatePath(`/coach/routines/${routineId}/edit`)
    return { success: true }
  } catch (error: any) {
    return { error: error.message }
  }
}

export async function deleteRoutine(routineId: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) return { error: 'No autenticado' }

  // athlete_routines (and their sets_log) cascade on delete: never wipe athlete history
  const { count } = await supabase
    .from('athlete_routines')
    .select('id', { count: 'exact', head: true })
    .eq('routine_id', routineId)

  if (count) {
    return { error: `Rutina asignada a ${count} atleta(s). No se puede eliminar sin perder su historial.` }
  }

  try {
    const { error } = await supabase
      .from('routines')
      .delete()
      .eq('id', routineId)
      .eq('coach_id', user.id)

    if (error) throw error

    revalidatePath('/coach/routines')
    return { success: true }
  } catch (error: any) {
    return { error: error.message }
  }
}

// Reactivates a paused program where the athlete left it and pauses the current one.
export async function resumeAthleteRoutine(athleteRoutineId: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'No autenticado' }

  const { data: row } = await supabase
    .from('athlete_routines')
    .select('id, athlete_id, status, current_week, current_day, routine:routines(structure, coach_id)')
    .eq('id', athleteRoutineId)
    .maybeSingle()
  const routine = row?.routine as unknown as { structure: RoutineStructure; coach_id: string } | null
  if (!row || !routine || routine.coach_id !== user.id || !(await isCoachOf(supabase, user.id, row.athlete_id))) {
    return { error: 'Rutina no encontrada o sin permisos' }
  }
  if (row.status !== 'paused') return { error: 'La rutina no está pausada' }

  // The routine may have been edited while paused: use its latest structure and keep the position valid
  const structure = routine.structure
  const totalWeeks = structure.weeks || 1
  const trainingDays = structure.schedule.map(d => d.day).sort((a, b) => a - b)
  let week = Math.min(row.current_week, totalWeeks)
  let day = row.current_day
  if (!trainingDays.includes(day)) {
    const next = trainingDays.find(d => d > day)
    if (next !== undefined) day = next
    else if (week < totalWeeks) { week += 1; day = trainingDays[0] }
    else day = trainingDays[trainingDays.length - 1]
  }

  const { error } = await supabase
    .from('athlete_routines')
    .update({ status: 'active', structure, current_week: week, current_day: day })
    .eq('id', row.id)
  if (error) return { error: error.message }

  await supabase
    .from('athlete_routines')
    .update({ status: 'paused' })
    .eq('athlete_id', row.athlete_id)
    .eq('status', 'active')
    .neq('id', row.id)

  revalidatePath('/coach/athletes')
  revalidatePath(`/coach/athletes/${row.athlete_id}`)
  revalidatePath('/coach/routines')
  return { success: true }
}
