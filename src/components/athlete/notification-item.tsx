'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowRight, ChevronDown, MessageSquare } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { MESSAGE_READ_EVENT } from '@/components/athlete/notifications-bell'
import { cn } from '@/lib/utils'

interface NotificationItemProps {
  id: string
  title: string
  when: string | null
  body: string
  date: string
  unread: boolean
  href: string | null
}

export function NotificationItem({ id, title, when, body, date, unread, href }: NotificationItemProps) {
  const [supabase] = useState(() => createClient())
  const [open, setOpen] = useState(false)
  const [isUnread, setIsUnread] = useState(unread)

  async function markRead() {
    if (!isUnread) return
    const { error } = await supabase.rpc('mark_coach_message_read', { p_id: id })
    if (error) return
    setIsUnread(false)
    window.dispatchEvent(new Event(MESSAGE_READ_EVENT))
  }

  function toggle() {
    setOpen(o => !o)
    markRead()
  }

  return (
    <div className={cn('transition-colors', isUnread && 'bg-primary/5')}>
      <button
        type="button"
        aria-expanded={open}
        onClick={toggle}
        className="flex w-full gap-3 px-4 py-3.5 text-left transition-colors hover:bg-muted/50"
      >
        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <MessageSquare className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-3">
            <p className="font-medium text-foreground">
              {title}
              {isUnread && (
                <span className="ml-2 rounded-full bg-primary px-1.5 py-0.5 align-middle text-[10px] font-semibold text-primary-foreground">
                  Nuevo
                </span>
              )}
            </p>
            <span className="shrink-0 text-xs text-muted-foreground">{date}</span>
          </div>
          {when && <p className="text-xs text-muted-foreground">{when}</p>}
          <p className={cn('mt-1.5 whitespace-pre-wrap text-sm text-foreground', !open && 'line-clamp-1')}>{body}</p>
        </div>
        <ChevronDown className={cn('mt-1 h-4 w-4 shrink-0 text-muted-foreground/60 transition-transform', open && 'rotate-180')} />
      </button>
      {href && (
        <Link
          href={href}
          onClick={markRead}
          className="-mt-1.5 ml-16 mb-3 inline-flex min-h-9 items-center gap-1 text-sm font-medium text-primary hover:underline"
        >
          Ver en el entrenamiento
          <ArrowRight className="h-4 w-4" />
        </Link>
      )}
    </div>
  )
}
