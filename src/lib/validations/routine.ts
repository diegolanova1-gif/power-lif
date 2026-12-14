import { z } from 'zod'

// Exercise within a day — either rep-based (reps required) or timed (duration_seconds required)
export const routineExerciseSchema = z.object({
  exercise_id: z.string().uuid('ID de ejercicio inválido'),
  sets: z.number().int().min(1).max(20),
  reps: z.number().int().min(1).max(50).optional(),
  reps_max: z.number().int().min(1).max(100).optional(), // rep range, e.g. 8-12
  // Reps distintas por serie, e.g. [12, 10, 8]; `reps` queda = primera serie (compatibilidad)
  reps_per_set: z.array(z.number().int().min(1).max(50)).min(1).max(20).optional(),
  duration_seconds: z.number().int().min(1).max(3600).optional(), // for planks, carries, cardio, etc.
  intensity: z.string().optional(), // display text, e.g. "100 kg" or "75% RM"
  load_type: z.enum(['kg', 'percent']).optional(),
  load_value: z.number().min(0).max(500).optional(),
  rpe_target: z.number().min(1).max(10).optional(),
  rest_seconds: z.number().int().min(0).max(600).optional(),
  note: z.string().max(300).optional(), // coach's tip/cue for this exercise
  group: z.string().regex(/^[A-Z]$/).optional(), // same letter = superserie / triserie / circuito
  order: z.number().int().min(0),
}).refine(e => e.reps !== undefined || e.duration_seconds !== undefined, {
  message: 'Definí repeticiones o duración',
  path: ['reps'],
}).refine(e => e.reps_per_set === undefined || e.reps_per_set.length === e.sets, {
  message: 'Las reps por serie tienen que coincidir con la cantidad de series',
  path: ['reps_per_set'],
})

export const routineGroupSchema = z.object({
  group: z.string().regex(/^[A-Z]$/),
  rest_mode: z.enum(['between', 'round']).optional(),
  rest_seconds: z.number().int().min(0).max(600).optional(),
  note: z.string().max(300).optional(),
})

export type RoutineGroup = z.infer<typeof routineGroupSchema>

/** Seguidos (descanso al final de la vuelta) = superserie/triserie/circuito; con descanso entre ejercicios = bloque alternado */
export function groupTitle(size: number, restMode?: RoutineGroup['rest_mode']) {
  if (restMode === 'between') return 'Bloque de series alternadas'
  return size === 2 ? 'Superserie' : size === 3 ? 'Triserie' : 'Circuito'
}

/** "Descanso 60s entre ejercicios" / "Descanso 90s al terminar cada vuelta" */
export function formatGroupRest(g: Pick<RoutineGroup, 'rest_mode' | 'rest_seconds'>) {
  if (g.rest_seconds === undefined) return ''
  return `Descanso ${formatDuration(g.rest_seconds)} ${g.rest_mode === 'between' ? 'entre ejercicios' : 'al terminar cada vuelta'}`
}

// Day within a week
export const routineDaySchema = z.object({
  day: z.number().int().min(1).max(7),
  name: z.string().min(1).max(50),
  exercises: z.array(routineExerciseSchema).min(1),
  // Config de cada bloque combinado: descanso entre ejercicios o al terminar cada vuelta + comentario
  groups: z.array(routineGroupSchema).optional(),
})

// Full routine structure
export const routineStructureSchema = z.object({
  name: z.string().min(1).max(100),
  weeks: z.number().int().min(1).max(52),
  progression: z.enum(['linear', 'undulating', 'block', 'conjugate', 'custom']),
  goal: z.enum(['hypertrophy', 'strength', 'powerlifting', 'bulk', 'cut', 'general']).optional(),
  // Week 1 (and every week without its own plan)
  schedule: z.array(routineDaySchema).min(1).max(7),
  // Weeks whose content differs from week 1 (same training days, different exercises/loads)
  week_plans: z.array(z.object({
    week: z.number().int().min(2).max(52),
    schedule: z.array(routineDaySchema).min(1).max(7),
  })).optional(),
  deload_weeks: z.array(z.number().int().min(1).max(52)).optional(),
}).superRefine((data, ctx) => {
  data.week_plans?.forEach((plan, i) => {
    if (plan.week > data.weeks) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['week_plans', i, 'week'], message: `La semana ${plan.week} supera la duración del programa (${data.weeks})` })
    }
  })
  data.deload_weeks?.forEach((week, i) => {
    if (week > data.weeks) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['deload_weeks', i], message: `La semana de descarga ${week} supera la duración del programa (${data.weeks})` })
    }
  })
})

export const createRoutineSchema = z.object({
  name: z.string().min(1, 'Nombre requerido').max(100),
  description: z.string().max(1000).optional(),
  structure: routineStructureSchema,
})

export const updateRoutineSchema = createRoutineSchema.partial()

export type CreateRoutineInput = z.infer<typeof createRoutineSchema>
export type UpdateRoutineInput = z.infer<typeof updateRoutineSchema>
export type RoutineStructure = z.infer<typeof routineStructureSchema>

export const ROUTINE_GOALS: Record<NonNullable<RoutineStructure['goal']>, string> = {
  hypertrophy: 'Hipertrofia',
  strength: 'Fuerza',
  powerlifting: 'Powerlifting',
  bulk: 'Volumen',
  cut: 'Definición',
  general: 'General / Salud',
}

/** "10", rango "8-12" o por serie "12/10/8" */
export function formatReps(e: { reps?: number; reps_max?: number; reps_per_set?: number[] }) {
  if (e.reps_per_set?.length) return e.reps_per_set.join('/')
  if (e.reps === undefined) return ''
  return e.reps_max && e.reps_max > e.reps ? `${e.reps}-${e.reps_max}` : String(e.reps)
}

/** Reps pedidas en la serie `index` (0 = primera); usa reps_per_set si existe */
export function targetRepsForSet(e: { reps?: number; reps_per_set?: number[] }, index: number) {
  return e.reps_per_set?.[index] ?? e.reps_per_set?.at(-1) ?? e.reps ?? 0
}

/** Total de reps pedidas en todas las series */
export function totalPrescribedReps(e: { sets: number; reps?: number; reps_per_set?: number[] }) {
  return e.reps_per_set?.length ? e.reps_per_set.reduce((a, b) => a + b, 0) : e.sets * (e.reps ?? 0)
}

/** 90 -> "1:30", 45 -> "45s" */
export function formatDuration(seconds: number) {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return m > 0 ? `${m}:${String(s).padStart(2, '0')}` : `${s}s`
}

/** Schedule the athlete follows in a given week (week plan if any, else week 1) */
export function scheduleForWeek(structure: RoutineStructure, week: number) {
  return structure.week_plans?.find(p => p.week === week)?.schedule ?? structure.schedule
}
