'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { MEDIA_BUCKET } from '@/lib/media'

const replySchema = z.object({
  feedbackId: z.string().uuid(),
  reply: z.string().trim().max(2000),
  markReviewed: z.boolean(),
})

// RLS (exercise_feedback_coach_update) limits this to the coach's own athletes
export async function replyToFeedback(input: z.infer<typeof replySchema>) {
  const validation = replySchema.safeParse(input)
  if (!validation.success) return { error: validation.error.issues[0].message }
  const { feedbackId, reply, markReviewed } = validation.data

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'No autenticado' }

  const { data: previous } = await supabase
    .from('exercise_feedback')
    .select('coach_reply')
    .eq('id', feedbackId)
    .maybeSingle()

  const { data, error } = await supabase
    .from('exercise_feedback')
    .update({
      coach_reply: reply || null,
      reviewed_at: markReviewed ? new Date().toISOString() : null,
    })
    .eq('id', feedbackId)
    .select('id, athlete_id, athlete_routine_id, week, day, exercise_id')

  if (error) return { error: error.message }
  if (!data?.length) return { error: 'Observación no encontrada o sin permisos' }

  // La respuesta le llega al alumno como mensaje; si no cambió el texto no vuelve a marcarse como nueva
  const fb = data[0]
  if (!reply) {
    await supabase.from('coach_messages').delete().eq('feedback_id', feedbackId)
  } else if (reply !== previous?.coach_reply) {
    const now = new Date().toISOString()
    const { error: msgError } = await supabase.from('coach_messages').upsert(
      {
        coach_id: user.id,
        athlete_id: fb.athlete_id,
        athlete_routine_id: fb.athlete_routine_id,
        week: fb.week,
        day: fb.day,
        exercise_id: fb.exercise_id,
        feedback_id: feedbackId,
        body: reply,
        updated_at: now,
        read_at: null,
      },
      { onConflict: 'feedback_id' }
    )
    if (msgError) return { error: `Respuesta guardada, pero no se pudo avisar al alumno: ${msgError.message}` }
  }

  if (markReviewed) {
    const admin = createAdminClient()
    const { data: mediaRows } = await admin
      .from('exercise_media')
      .select('id, storage_path')
      .eq('feedback_id', feedbackId)
      .is('deleted_at', null)

    if (mediaRows?.length) {
      await admin.storage.from(MEDIA_BUCKET).remove(mediaRows.map(m => m.storage_path))
      await admin
        .from('exercise_media')
        .delete()
        .in('id', mediaRows.map(m => m.id))
    }
  }

  revalidatePath('/coach/reviews', 'layout')
  revalidatePath('/coach', 'layout')
  return { success: true }
}

// RLS (skipped_days_coach_update) limits this to the coach's own athletes
export async function setSkippedDayReviewed(skippedDayId: string, reviewed: boolean) {
  if (!z.string().uuid().safeParse(skippedDayId).success) return { error: 'ID inválido' }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'No autenticado' }

  const { data, error } = await supabase
    .from('skipped_days')
    .update({ reviewed_at: reviewed ? new Date().toISOString() : null })
    .eq('id', skippedDayId)
    .select('id')

  if (error) return { error: error.message }
  if (!data?.length) return { error: 'Registro no encontrado o sin permisos' }

  revalidatePath('/coach/reviews', 'layout')
  revalidatePath('/coach', 'layout')
  return { success: true }
}

// Marca como revisado todo lo pendiente de una sesión (observaciones + día no entrenado)
const dayNotifiedSchema = z.object({
  athleteRoutineId: z.string().uuid(),
  week: z.number().int().positive(),
  day: z.number().int().positive(),
})

export async function markDayNotified(input: z.infer<typeof dayNotifiedSchema>) {
  const validation = dayNotifiedSchema.safeParse(input)
  if (!validation.success) return { error: validation.error.issues[0].message }
  const { athleteRoutineId, week, day } = validation.data

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'No autenticado' }

  const reviewedAt = new Date().toISOString()
  const [feedback, skipped] = await Promise.all([
    supabase.from('exercise_feedback').update({ reviewed_at: reviewedAt }).eq('athlete_routine_id', athleteRoutineId).eq('week', week).eq('day', day).is('reviewed_at', null),
    supabase.from('skipped_days').update({ reviewed_at: reviewedAt }).eq('athlete_routine_id', athleteRoutineId).eq('week', week).eq('day', day).is('reviewed_at', null),
  ])
  if (feedback.error) return { error: feedback.error.message }
  if (skipped.error) return { error: skipped.error.message }

  revalidatePath('/coach/reviews', 'layout')
  revalidatePath('/coach', 'layout')
  return { success: true }
}

// Devolución del coach para un día (day) o para toda la semana (day = null)
const coachMessageSchema = z.object({
  athleteId: z.string().uuid(),
  athleteRoutineId: z.string().uuid(),
  week: z.number().int().positive(),
  day: z.number().int().min(1).max(7).nullable(),
  body: z.string().trim().min(1, 'Escribí un mensaje').max(2000),
})

export async function sendCoachMessage(input: z.infer<typeof coachMessageSchema>) {
  const validation = coachMessageSchema.safeParse(input)
  if (!validation.success) return { error: validation.error.issues[0].message }
  const { athleteId, athleteRoutineId, week, day, body } = validation.data

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'No autenticado' }

  const { error } = await supabase.from('coach_messages').insert({
    coach_id: user.id,
    athlete_id: athleteId,
    athlete_routine_id: athleteRoutineId,
    week,
    day,
    body,
  })
  if (error) return { error: error.message }

  revalidatePath('/coach/reviews', 'layout')
  return { success: true }
}

// RLS (coach_messages_coach_delete) limits this to the coach's own messages
export async function deleteCoachMessage(messageId: string) {
  if (!z.string().uuid().safeParse(messageId).success) return { error: 'ID inválido' }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'No autenticado' }

  const { data, error } = await supabase.from('coach_messages').delete().eq('id', messageId).select('id')
  if (error) return { error: error.message }
  if (!data?.length) return { error: 'Mensaje no encontrado o sin permisos' }

  revalidatePath('/coach/reviews', 'layout')
  return { success: true }
}

// Coach frees storage by deleting media already reviewed
export async function deleteFeedbackMedia(mediaId: string) {
  if (!z.string().uuid().safeParse(mediaId).success) return { error: 'ID inválido' }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'No autenticado' }

  const { data: media } = await supabase
    .from('exercise_media')
    .select('id, storage_path')
    .eq('id', mediaId)
    .maybeSingle()
  if (!media) return { error: 'Archivo no encontrado o sin permisos' }

  const { error: storageError } = await supabase.storage.from(MEDIA_BUCKET).remove([media.storage_path])
  if (storageError) return { error: `No se pudo borrar el archivo: ${storageError.message}` }

  const { error } = await supabase.from('exercise_media').delete().eq('id', mediaId)
  if (error) return { error: error.message }

  revalidatePath('/coach/reviews', 'layout')
  return { success: true }
}

import { getAdminUserId } from '@/lib/auth/admin'

const FEEDBACK_TYPES = ['suggestion', 'bug', 'feature', 'error', 'other'] as const

export async function updateFeedbackStatus(id: string, status: string) {
  const adminId = await getAdminUserId()
  if (!adminId) return { error: 'No autorizado' }
  if (!['reviewed', 'resolved'].includes(status)) return { error: 'Estado inválido' }

  const admin = createAdminClient()
  const { error } = await admin
    .from('user_feedback')
    .update({ status })
    .eq('id', id)

  if (error) return { error: error.message }
  revalidatePath('/admin/feedback')
  return { success: true }
}

export async function submitUserFeedback(type: string, message: string) {
  if (!FEEDBACK_TYPES.includes(type as any) || !message.trim() || message.length > 2000) {
    return { error: 'Datos inválidos' }
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'No autenticado' }

  const admin = createAdminClient()
  const { error } = await admin
    .from('user_feedback')
    .insert({ user_id: user.id, type, message: message.trim() })

  if (error) return { error: error.message }
  return { success: true }
}
