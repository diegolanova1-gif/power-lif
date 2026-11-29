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

// Index of the day after the last handled day: fully touched (every exercise has >=1 set) or marked "no entrené".
export function nextDayIndex(
  days: PlannedDay[],
  sets: { week: number; day: number; exercise_id: string }[],
  skipped: { week: number; day: number }[] = []
): number {
  const logged = new Set(sets.map(s => `${s.week}-${s.day}-${s.exercise_id}`))
  const skippedKeys = new Set(skipped.map(s => `${s.week}-${s.day}`))
  let lastDone = -1
  days.forEach((d, i) => {
    const touched = d.exerciseIds.length > 0 && d.exerciseIds.every(id => logged.has(`${d.week}-${d.day}-${id}`))
    if (touched || skippedKeys.has(`${d.week}-${d.day}`)) lastDone = i
  })
  return Math.max(0, Math.min(lastDone + 1, days.length - 1))
}
