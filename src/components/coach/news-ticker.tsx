'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ChevronRight, AlertTriangle, Flame, TrendingDown, Trophy, CheckCircle2, Dumbbell, MessageSquareWarning } from 'lucide-react'
import { markNewsSeen } from '@/actions/news'
import { toneOf, type AlertType, type NewsItem } from '@/lib/calculations/alerts'

const NEWS_ICON: Record<AlertType, typeof Flame> = {
  streak_broken: Flame,
  adherence_dropping: TrendingDown,
  one_rm_stalled: AlertTriangle,
  new_pr: Trophy,
  streak_good: Flame,
  day_complete: Dumbbell,
  week_complete: CheckCircle2,
  feedback_flag: MessageSquareWarning,
}

const POSITIVE_TITLE: Partial<Record<AlertType, string>> = {
  new_pr: '¡Nueva marca personal!',
  streak_good: '¡Racha imparable!',
  day_complete: '¡Sesión completada!',
  week_complete: '¡Semana completada!',
}

function timeAgo(iso: string) {
  const h = Math.floor((Date.now() - new Date(iso).getTime()) / 3600000)
  if (h < 1) return 'hace minutos'
  if (h < 24) return `hace ${h} h`
  const d = Math.floor(h / 24)
  return d === 1 ? 'ayer' : `hace ${d} días`
}

export function NewsRow({ item }: { item: NewsItem }) {
  const Icon = NEWS_ICON[item.type]
  const positive = toneOf(item.type) === 'positive'
  return (
    <Link
      href={`/coach/athletes/${item.athleteId}`}
      onClick={() => {
        if (!item.seen) markNewsSeen(item.id)
      }}
      className={`flex items-center gap-3 border-l-4 px-4 py-3 transition-colors ${item.seen ? 'opacity-50 ' : ''}${
        positive
          ? 'border-success bg-success/10 hover:bg-success/15'
          : 'border-destructive bg-destructive/10 hover:bg-destructive/15'
      }`}
    >
      <span
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
          positive ? 'bg-success/20 text-success' : 'bg-destructive/20 text-destructive'
        }`}
      >
        <Icon className="h-4 w-4" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:gap-4">
        <span className="shrink-0 font-medium text-foreground">{item.athleteName}</span>
        <span className="flex min-w-0 flex-col">
          {positive && (
            <span className="text-sm font-semibold text-success">{POSITIVE_TITLE[item.type]}</span>
          )}
          <span className="text-sm text-foreground/80">{item.message}</span>
        </span>
        <span className="text-xs text-muted-foreground/70 sm:ml-auto">{timeAgo(item.date)}</span>
      </div>
      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" />
    </Link>
  )
}

export function NewsAutoRefresh({ everyMs = 5 * 60 * 1000 }: { everyMs?: number }) {
  const router = useRouter()
  useEffect(() => {
    const t = setInterval(() => router.refresh(), everyMs)
    const onVisible = () => document.visibilityState === 'visible' && router.refresh()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [router, everyMs])
  return null
}

export function NewsTicker({ items }: { items: NewsItem[] }) {
  const [page, setPage] = useState(0)
  const pages = Math.ceil(items.length / 2)

  useEffect(() => {
    if (pages <= 1) return
    const t = setInterval(() => setPage(p => (p + 1) % pages), 6000)
    return () => clearInterval(t)
  }, [pages])

  useEffect(() => {
    if (page >= pages) setPage(0)
  }, [page, pages])

  const visible = items.slice(page * 2, page * 2 + 2)

  return (
    <section className="flex flex-col gap-2">
      <NewsAutoRefresh />
      <div className="flex items-center justify-between px-1">
        <Link href="/coach/news" className="text-sm font-medium text-muted-foreground hover:text-foreground">
          Noticias
        </Link>
        <Link href="/coach/news" className="text-sm text-primary hover:underline">
          Ver todas ({items.length})
        </Link>
      </div>
      <div
        key={page}
        className="divide-y divide-border overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10 animate-in fade-in duration-300"
      >
        {visible.map(item => (
          <NewsRow key={item.id} item={item} />
        ))}
      </div>
      {pages > 1 && (
        <div className="flex justify-center gap-1.5">
          {Array.from({ length: pages }, (_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setPage(i)}
              aria-label={`Noticias ${i * 2 + 1}-${Math.min(i * 2 + 2, items.length)}`}
              className={`h-1.5 w-1.5 rounded-full ${i === page ? 'bg-primary' : 'bg-muted-foreground/30'}`}
            />
          ))}
        </div>
      )}
    </section>
  )
}
