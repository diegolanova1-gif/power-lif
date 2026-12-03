export type FeedbackReason = 'pain' | 'fatigue' | 'reps_incomplete' | 'other' | 'not_done'

export const FEEDBACK_REASONS: Record<FeedbackReason, string> = {
  pain: 'Dolor/molestia',
  fatigue: 'Cansancio',
  reps_incomplete: 'No llegó a las repes pedidas',
  other: 'Otro motivo',
  not_done: 'No lo hizo',
}

/** Motivos que el alumno elige a mano (excluye los que marca el sistema o el botón "No lo hice"). */
export const SELECTABLE_FEEDBACK_REASONS = (Object.keys(FEEDBACK_REASONS) as FeedbackReason[]).filter(
  r => r !== 'reps_incomplete' && r !== 'not_done'
)
