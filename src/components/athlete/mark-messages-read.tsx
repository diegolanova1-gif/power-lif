'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

export const MESSAGES_READ_EVENT = 'coach-messages-read'

// Al abrir Notificaciones marca todo como leído; la lista mantiene el "Nuevo" durante esta visita
export function MarkMessagesRead() {
  const [supabase] = useState(() => createClient())

  useEffect(() => {
    supabase.rpc('mark_coach_messages_read').then(({ error }) => {
      if (!error) window.dispatchEvent(new Event(MESSAGES_READ_EVENT))
    })
  }, [supabase])

  return null
}
