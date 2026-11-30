import { describe, it, expect } from 'vitest'
import { logSetSchema } from './set'

const base = {
  athlete_routine_id: '11111111-1111-4111-8111-111111111111',
  exercise_id: '22222222-2222-4222-8222-222222222222',
  week: 1,
  day: 1,
  set_number: 1,
  reps: 5,
}

describe('logSetSchema weight_kg', () => {
  it.each([20.1, 20.3, 30.7, 32.4, 47.9, 60, 62.5, 0])('acepta %s kg', kg => {
    expect(logSetSchema.safeParse({ ...base, weight_kg: kg }).success).toBe(true)
  })

  it('rechaza más de 2 decimales y fuera de rango', () => {
    expect(logSetSchema.safeParse({ ...base, weight_kg: 20.123 }).success).toBe(false)
    expect(logSetSchema.safeParse({ ...base, weight_kg: 501 }).success).toBe(false)
  })
})
