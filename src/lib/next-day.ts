import { scheduleForWeek, type RoutineStructure } from '@/lib/validations/routine'

export interface PlannedDay {
  week: number
  day: number
  exerciseIds: string[]
}

export function plannedDays(structure: RoutineStructure): PlannedDay[] {
  return Array.from({ length: structure.weeks || 1 }, (_, i) => i + 1).flatMap(week =>
    [...scheduleForWeek(structure, week)]
      .sort((a, b) => a.day - b.day)
      .map(d => ({ week, day: d.day, exerciseIds: d.exercises.map(e => e.exercise_id) }))
  )
}

type ExerciseKey = { week: number; day: number; exercise_id: string }

// Misma regla que advance_athlete_routine(): cada ejercicio con >=1 serie o marcado "no lo hice".
export function isDayDone(d: PlannedDay, sets: ExerciseKey[], notDone: ExerciseKey[] = []): boolean {
  const handled = new Set([...sets, ...notDone].map(s => `${s.week}-${s.day}-${s.exercise_id}`))
  return d.exerciseIds.length > 0 && d.exerciseIds.every(id => handled.has(`${d.week}-${d.day}-${id}`))
}

// Index of the day after the last handled day: done (isDayDone) or marked "no entrené".
export function nextDayIndex(
  days: PlannedDay[],
  sets: ExerciseKey[],
  skipped: { week: number; day: number }[] = [],
  notDone: ExerciseKey[] = []
): number {
  const skippedKeys = new Set(skipped.map(s => `${s.week}-${s.day}`))
  let lastDone = -1
  days.forEach((d, i) => {
    if (isDayDone(d, sets, notDone) || skippedKeys.has(`${d.week}-${d.day}`)) lastDone = i
  })
  return Math.max(0, Math.min(lastDone + 1, days.length - 1))
}
