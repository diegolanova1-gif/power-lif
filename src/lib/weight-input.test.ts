import { describe, it, expect } from 'vitest'
import { sanitizeWeight } from './weight-input'

describe('sanitizeWeight', () => {
  it.each([
    ['32.4', '32.4'],
    ['32,4', '32.4'],
    ['1,2,3', '1.23'],
    ['abc12{3}', '123'],
    ['1.2.3', '1.23'],
    ['-5e2', '52'],
    ['¿7?', '7'],
    ['', ''],
  ])('%s -> %s', (input, expected) => {
    expect(sanitizeWeight(input)).toBe(expected)
  })
})
