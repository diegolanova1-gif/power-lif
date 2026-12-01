'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { sanitizeWeight } from '@/lib/weight-input'

type Unit = 'seg' | 'min'

const MAX_SECONDS = 600

const toText = (seconds: number | undefined, unit: Unit) =>
  seconds === undefined ? '' : String(unit === 'min' ? Math.round((seconds / 60) * 100) / 100 : seconds)

const toSeconds = (text: string, unit: Unit) => {
  const n = parseFloat(text)
  if (Number.isNaN(n)) return undefined
  return Math.min(MAX_SECONDS, Math.round(unit === 'min' ? n * 60 : n))
}

interface RestInputProps {
  /** Siempre en segundos */
  value: number | undefined
  onChange: (seconds: number | undefined) => void
}

export function RestInput({ value, onChange }: RestInputProps) {
  const [unit, setUnit] = useState<Unit>(value !== undefined && value >= 60 && value % 60 === 0 ? 'min' : 'seg')
  const [text, setText] = useState(toText(value, unit))

  const [lastValue, setLastValue] = useState(value)
  if (value !== lastValue) {
    setLastValue(value)
    if (toSeconds(text, unit) !== value) setText(toText(value, unit))
  }

  function changeText(raw: string) {
    const next = sanitizeWeight(raw)
    setText(next)
    onChange(toSeconds(next, unit))
  }

  function toggleUnit() {
    const next: Unit = unit === 'seg' ? 'min' : 'seg'
    setUnit(next)
    setText(toText(value, next))
  }

  return (
    <div className="flex">
      <Input
        className="rounded-r-none"
        inputMode="decimal"
        placeholder={unit === 'seg' ? 'ej: 90' : 'ej: 1.5'}
        value={text}
        onChange={e => changeText(e.target.value)}
      />
      <Button
        type="button"
        variant="outline"
        className="w-14 shrink-0 rounded-l-none border-l-0"
        onClick={toggleUnit}
        title="Cambiar entre segundos y minutos (máx. 10 min)"
      >
        {unit}
      </Button>
    </div>
  )
}
