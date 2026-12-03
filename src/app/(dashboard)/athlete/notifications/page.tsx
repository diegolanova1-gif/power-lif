import { Bell, MessageSquare } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { weekdayName } from '@/lib/weekdays'
import { MarkMessagesRead } from '@/components/athlete/mark-messages-read'
import { cn } from '@/lib/utils'

export default async function AthleteNotificationsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const { data: rows } = await supabase
    .from('coach_messages')
    .select('id, week, day, feedback_id, body, created_at, updated_at, read_at, exercise:exercises(name)')
    .eq('athlete_id', user?.id ?? '')
    .order('updated_at', { ascending: false })
    .limit(100)

  const messages = (rows ?? []).map(m => {
    const exercise = m.exercise as unknown as { name: string } | null
    const when = m.week
      ? m.day ? `Semana ${m.week} · ${weekdayName(m.day as number)}` : `Semana ${m.week} completa`
      : null
    return {
      id: m.id as string,
      title: m.feedback_id ? `Respuesta a tu nota${exercise ? ` en ${exercise.name}` : ''}` : m.day ? 'Devolución del día' : 'Devolución de la semana',
      when,
      body: m.body as string,
      at: m.updated_at as string,
      unread: m.read_at === null,
      isReply: !!m.feedback_id,
    }
  })
  const unread = messages.filter(m => m.unread).length

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-foreground">Notificaciones</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {unread > 0 ? `${unread} ${unread === 1 ? 'mensaje nuevo' : 'mensajes nuevos'} de tu coach` : 'Mensajes y devoluciones de tu coach'}
        </p>
      </div>

      {messages.length === 0 ? (
        <div className="rounded-2xl bg-card px-6 py-14 text-center ring-1 ring-foreground/10">
          <Bell className="mx-auto mb-3 h-10 w-10 text-muted-foreground/40" />
          <p className="font-medium text-foreground">Todavía no tenés mensajes</p>
          <p className="mt-1 text-sm text-muted-foreground">Acá te llegan las respuestas y devoluciones de tu coach</p>
        </div>
      ) : (
        <div className="divide-y divide-border overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
          {messages.map(m => (
            <div key={m.id} className={cn('flex gap-3 px-4 py-3.5', m.unread && 'bg-primary/5')}>
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <MessageSquare className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="font-medium text-foreground">
                    {m.title}
                    {m.unread && (
                      <span className="ml-2 rounded-full bg-primary px-1.5 py-0.5 align-middle text-[10px] font-semibold text-primary-foreground">
                        Nuevo
                      </span>
                    )}
                  </p>
                  <span className="shrink-0 text-xs text-muted-foreground" suppressHydrationWarning>
                    {new Date(m.at).toLocaleDateString('es-AR', { day: 'numeric', month: 'numeric', timeZone: 'America/Argentina/Buenos_Aires' })}
                  </span>
                </div>
                {m.when && <p className="text-xs text-muted-foreground">{m.when}</p>}
                <p className="mt-1.5 whitespace-pre-wrap text-sm text-foreground">{m.body}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {unread > 0 && <MarkMessagesRead />}
    </div>
  )
}
