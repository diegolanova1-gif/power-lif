'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Bell } from 'lucide-react'
import { MESSAGES_READ_EVENT } from '@/components/athlete/mark-messages-read'

export function NotificationsBell({ unread }: { unread: number }) {
  const [count, setCount] = useState(unread)

  useEffect(() => {
    const clear = () => setCount(0)
    window.addEventListener(MESSAGES_READ_EVENT, clear)
    return () => window.removeEventListener(MESSAGES_READ_EVENT, clear)
  }, [])

  return (
    <Link
      href="/athlete/notifications"
      className="relative flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      aria-label={count > 0 ? `Notificaciones: ${count} sin leer` : 'Notificaciones'}
    >
      <Bell className="h-5 w-5" />
      {count > 0 && (
        <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
          {count > 9 ? '9+' : count}
        </span>
      )}
    </Link>
  )
}
