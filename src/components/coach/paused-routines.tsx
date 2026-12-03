'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { resumeAthleteRoutine } from '@/actions/routines'
import { weekdayName } from '@/lib/weekdays'

export interface PausedRoutine {
  id: string
  name: string
  week: number
  day: number
}

export function ResumeRoutineButton({ id, name }: { id: string; name: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  async function resume() {
    if (!confirm(`¿Reactivar "${name}"? La rutina actual queda pausada y podés volver a ella cuando quieras.`)) return
    setBusy(true)
    const result = await resumeAthleteRoutine(id)
    setBusy(false)
    if (result.error) return toast.error(result.error)
    toast.success('Rutina reactivada')
    router.refresh()
  }

  return (
    <Button size="sm" variant="outline" onClick={resume} disabled={busy}>
      <RotateCcw className="h-4 w-4" />
      {busy ? 'Reactivando...' : 'Reactivar'}
    </Button>
  )
}

export function PausedRoutines({ routines }: { routines: PausedRoutine[] }) {
  if (routines.length === 0) return null

  return (
    <div>
      <p className="mb-1.5 px-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Rutinas pausadas</p>
      <div className="divide-y divide-border overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
        {routines.map(r => (
          <div key={r.id} className="flex items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium text-foreground">{r.name}</p>
              <p className="truncate text-sm text-muted-foreground">Quedó en semana {r.week}, {weekdayName(r.day)}</p>
            </div>
            <ResumeRoutineButton id={r.id} name={r.name} />
          </div>
        ))}
      </div>
    </div>
  )
}
