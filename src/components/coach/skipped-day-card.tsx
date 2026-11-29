'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { BedDouble, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { setSkippedDayReviewed } from '@/actions/feedback'
import { weekdayName } from '@/lib/weekdays'

export interface SkippedDayItem {
  id: string
  athleteName: string
  week: number
  day: number
  reason: string | null
  createdAt: string
  reviewed: boolean
}

export function SkippedDayCard({ item }: { item: SkippedDayItem }) {
  const [saving, setSaving] = useState(false)
  const [reviewed, setReviewed] = useState(item.reviewed)

  async function toggle() {
    setSaving(true)
    const result = await setSkippedDayReviewed(item.id, !reviewed)
    setSaving(false)
    if ('error' in result) {
      toast.error(result.error)
      return
    }
    setReviewed(!reviewed)
    toast.success(reviewed ? 'Vuelve a pendientes' : 'Marcado como revisado')
  }

  return (
    <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted">
        <BedDouble className="h-4 w-4 text-foreground" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-medium text-foreground">
          {item.athleteName} no entrenó · Semana {item.week} · {weekdayName(item.day)}
        </p>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {item.reason ? `Motivo: ${item.reason}` : 'Sin motivo indicado'}
        </p>
      </div>
      <Button variant="outline" size="sm" onClick={toggle} disabled={saving}>
        {saving && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
        {reviewed ? 'Volver a pendientes' : 'Marcar revisado'}
      </Button>
    </div>
  )
}
