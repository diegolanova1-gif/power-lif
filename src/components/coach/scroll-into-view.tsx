'use client'

import { useEffect, useRef } from 'react'

export function ScrollIntoView() {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    ref.current?.parentElement?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [])
  return <span ref={ref} className="hidden" />
}
