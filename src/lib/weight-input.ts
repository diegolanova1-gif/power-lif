import type { KeyboardEvent } from 'react'

// Solo dígitos y un único punto decimal; la coma se convierte en punto
export function sanitizeWeight(text: string): string {
  const cleaned = text.replace(/,/g, '.').replace(/[^\d.]/g, '')
  const dot = cleaned.indexOf('.')
  return dot === -1 ? cleaned : cleaned.slice(0, dot + 1) + cleaned.slice(dot + 1).replace(/\./g, '')
}

// Para <input type="number">: bloquea e, +, - y cualquier otro carácter; la coma pasa y sanitizeWeight la convierte
export function blockNonNumericKey(e: KeyboardEvent<HTMLInputElement>) {
  if (e.ctrlKey || e.metaKey || e.altKey || e.key.length > 1) return
  if (!/^[\d.,]$/.test(e.key)) e.preventDefault()
}
