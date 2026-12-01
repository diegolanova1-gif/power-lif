'use client'

import { useRef, useState } from 'react'
import { Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

interface NoteInputProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  maxLength?: number
}

export function NoteInput({ value, onChange, placeholder, maxLength }: NoteInputProps) {
  const ref = useRef<HTMLInputElement>(null)
  const [focused, setFocused] = useState(false)

  return (
    <div className="flex gap-2">
      <Input
        ref={ref}
        value={value}
        onChange={e => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onKeyDown={e => {
          if (e.key === 'Enter') {
            e.preventDefault()
            ref.current?.blur()
          }
        }}
        enterKeyHint="done"
        placeholder={placeholder}
        maxLength={maxLength}
      />
      {focused && (
        <Button
          type="button"
          size="sm"
          className="shrink-0"
          onMouseDown={e => e.preventDefault()}
          onClick={() => ref.current?.blur()}
        >
          <Check className="h-4 w-4" />
          Dejar comentario
        </Button>
      )}
    </div>
  )
}
