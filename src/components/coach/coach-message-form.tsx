'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { CheckCheck, Loader2, Send, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { sendCoachMessage, deleteCoachMessage } from '@/actions/feedback'
import { weekdayName } from '@/lib/weekdays'
import { cn } from '@/lib/utils'

export interface SentMessage {
  id: string
  day: number | null
  body: string
  createdAt: string
  read: boolean
}

interface CoachMessageFormProps {
  athleteId: string
  athleteRoutineId: string
  week: number
  day: number
  messages: SentMessage[]
}

export function CoachMessageForm({ athleteId, athleteRoutineId, week, day, messages }: CoachMessageFormProps) {
  const router = useRouter()
  const [body, setBody] = useState('')
  const [scope, setScope] = useState<'day' | 'week'>('day')
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  async function send() {
    setSaving(true)
    const result = await sendCoachMessage({ athleteId, athleteRoutineId, week, day: scope === 'day' ? day : null, body })
    setSaving(false)
    if ('error' in result) {
      toast.error(result.error)
      return
    }
    setBody('')
    toast.success('Devolución enviada al alumno')
    router.refresh()
  }

  async function remove(id: string) {
    if (!confirm('¿Borrar este mensaje? El alumno deja de verlo.')) return
    setDeletingId(id)
    const result = await deleteCoachMessage(id)
    setDeletingId(null)
    if ('error' in result) {
      toast.error(result.error)
      return
    }
    router.refresh()
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-card p-4 ring-1 ring-foreground/10">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-foreground">Devolución para el alumno</p>
        <div className="inline-flex rounded-lg bg-muted p-1">
          {(['day', 'week'] as const).map(s => (
            <button
              key={s}
              type="button"
              onClick={() => setScope(s)}
              className={cn(
                'rounded-md px-3 py-1 text-xs font-medium transition-colors',
                scope === s ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {s === 'day' ? 'De este día' : `De la semana ${week}`}
            </button>
          ))}
        </div>
      </div>

      {messages.length > 0 && (
        <div className="flex flex-col gap-2">
          {messages.map(m => (
            <div key={m.id} className="rounded-xl bg-muted/40 px-3 py-2">
              <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>
                  {m.day === null ? `Semana ${week}` : weekdayName(m.day)} ·{' '}
                  <span suppressHydrationWarning>
                    {new Date(m.createdAt).toLocaleDateString('es-AR', { day: 'numeric', month: 'numeric' })}
                  </span>
                  {m.read && (
                    <span className="ml-2 inline-flex items-center gap-1 text-success">
                      <CheckCheck className="h-3.5 w-3.5" /> Leído
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => remove(m.id)}
                  disabled={deletingId === m.id}
                  className="text-muted-foreground hover:text-destructive"
                  aria-label="Borrar mensaje"
                >
                  {deletingId === m.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                </button>
              </div>
              <p className="mt-1 whitespace-pre-wrap text-sm text-foreground">{m.body}</p>
            </div>
          ))}
        </div>
      )}

      <Textarea
        value={body}
        onChange={e => setBody(e.target.value)}
        placeholder={scope === 'day' ? 'Cómo viste la sesión, ajustes para la próxima...' : 'Resumen de la semana, objetivos para la siguiente...'}
        rows={3}
        className="bg-background text-sm"
        maxLength={2000}
      />
      <Button size="sm" onClick={send} disabled={saving || !body.trim()} className="w-fit">
        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        Enviar
      </Button>
    </div>
  )
}
