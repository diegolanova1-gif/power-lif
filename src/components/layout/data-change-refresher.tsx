'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { DATA_CHANGED_EVENT } from '@/lib/supabase/client'

export function DataChangeRefresher() {
  const router = useRouter()

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const onChange = () => {
      clearTimeout(timer)
      timer = setTimeout(() => router.refresh(), 400)
    }
    window.addEventListener(DATA_CHANGED_EVENT, onChange)
    return () => {
      clearTimeout(timer)
      window.removeEventListener(DATA_CHANGED_EVENT, onChange)
    }
  }, [router])

  return null
}
