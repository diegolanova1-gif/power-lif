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

// Index of the day after the last fully touched day (every exercise has >=1 set).
export function nextDayIndex(days: PlannedDay[], sets: { week: number; day: number; exercise_id: string }[]): number {
  const logged = new Set(sets.map(s => `${s.week}-${s.day}-${s.exercise_id}`))
  let lastDone = -1
  days.forEach((d, i) => {
    if (d.exerciseIds.length > 0 && d.exerciseIds.every(id => logged.has(`${d.week}-${d.day}-${id}`))) lastDone = i
  })
  return Math.max(0, Math.min(lastDone + 1, days.length - 1))
}
