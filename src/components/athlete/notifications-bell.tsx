'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Bell } from 'lucide-react'

export const MESSAGE_READ_EVENT = 'coach-message-read'

export function NotificationsBell({ unread }: { unread: number }) {
  const [count, setCount] = useState(unread)

  useEffect(() => {
    const onRead = () => setCount(c => Math.max(0, c - 1))
    window.addEventListener(MESSAGE_READ_EVENT, onRead)
    return () => window.removeEventListener(MESSAGE_READ_EVENT, onRead)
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
