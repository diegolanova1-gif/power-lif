import { describe, it, expect } from 'vitest'
import { routineExerciseSchema, routineGroupSchema, formatGroupRest, groupTitle } from './routine'

const base = { exercise_id: '11111111-1111-4111-8111-111111111111', sets: 3, reps: 10, order: 0 }

describe('routineExerciseSchema group', () => {
  it('acepta ejercicio sin grupo (rutinas viejas)', () => {
    expect(routineExerciseSchema.safeParse(base).success).toBe(true)
  })

  it('acepta una letra de grupo', () => {
    expect(routineExerciseSchema.safeParse({ ...base, group: 'A' }).success).toBe(true)
  })

  it('rechaza grupos inválidos', () => {
    expect(routineExerciseSchema.safeParse({ ...base, group: 'a' }).success).toBe(false)
    expect(routineExerciseSchema.safeParse({ ...base, group: 'AB' }).success).toBe(false)
  })
})

describe('routineGroupSchema', () => {
  it('acepta config completa de bloque', () => {
    expect(routineGroupSchema.safeParse({ group: 'A', rest_mode: 'round', rest_seconds: 90, note: 'sin pausa' }).success).toBe(true)
  })
  it('rechaza modo o descanso inválido', () => {
    expect(routineGroupSchema.safeParse({ group: 'A', rest_mode: 'x' }).success).toBe(false)
    expect(routineGroupSchema.safeParse({ group: 'A', rest_seconds: 900 }).success).toBe(false)
  })
})

describe('formatGroupRest', () => {
  it('describe el descanso del bloque', () => {
    expect(formatGroupRest({ rest_mode: 'between', rest_seconds: 60 })).toBe('Descanso 1:00 entre ejercicios')
    expect(formatGroupRest({ rest_mode: 'round', rest_seconds: 45 })).toBe('Descanso 45s al terminar cada vuelta')
    expect(formatGroupRest({ rest_mode: 'round' })).toBe('')
  })
})

describe('groupTitle', () => {
  it('seguidos: superserie / triserie / circuito', () => {
    expect(groupTitle(2)).toBe('Superserie')
    expect(groupTitle(3, 'round')).toBe('Triserie')
    expect(groupTitle(4, 'round')).toBe('Circuito')
  })
  it('descanso entre ejercicios: bloque de series alternadas', () => {
    expect(groupTitle(2, 'between')).toBe('Bloque de series alternadas')
    expect(groupTitle(3, 'between')).toBe('Bloque de series alternadas')
  })
})
