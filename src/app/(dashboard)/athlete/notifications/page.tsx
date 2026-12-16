import { Bell } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { weekdayName } from '@/lib/weekdays'
import { NotificationItem } from '@/components/athlete/notification-item'
import { requireUser } from '@/lib/supabase/require-user'

export default async function AthleteNotificationsPage() {
  const supabase = await createClient()
  const user = await requireUser(supabase)

  const { data: rows } = await supabase
    .from('coach_messages')
    .select('id, week, day, kind, feedback_id, exercise_id, body, updated_at, read_at, exercise:exercises(name)')
    .eq('athlete_id', user.id)
    .order('updated_at', { ascending: false })
    .limit(100)

  const messages = (rows ?? []).map(m => {
    const exercise = m.exercise as unknown as { name: string } | null
    const isNewWeek = m.kind === 'new_week'
    const when = isNewWeek
      ? null
      : m.week
      ? m.day ? `Semana ${m.week} · ${weekdayName(m.day as number)}` : `Semana ${m.week} completa`
      : null
    return {
      id: m.id as string,
      title: isNewWeek ? 'Nueva semana de rutina' : m.feedback_id ? `Respuesta a tu nota${exercise ? ` en ${exercise.name}` : ''}` : m.day ? 'Devolución del día' : 'Devolución de la semana',
      when,
      body: m.body as string,
      date: new Date(m.updated_at as string).toLocaleDateString('es-AR', { day: 'numeric', month: 'numeric', timeZone: 'America/Argentina/Buenos_Aires' }),
      unread: m.read_at === null,
      href: isNewWeek
        ? '/athlete/log'
        : m.week && m.day
        ? `/athlete/log?week=${m.week}&day=${m.day}${m.exercise_id ? `&exercise=${m.exercise_id}` : ''}`
        : null,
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
            <NotificationItem key={m.id} {...m} />
          ))}
        </div>
      )}
    </div>
  )
}
