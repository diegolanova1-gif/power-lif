'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { BellOff, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { markDayNotified } from '@/actions/feedback'

export function MarkNotifiedButton({ athleteRoutineId, week, day }: { athleteRoutineId: string; week: number; day: number }) {
  const [saving, setSaving] = useState(false)

  async function mark() {
    setSaving(true)
    const result = await markDayNotified({ athleteRoutineId, week, day })
    setSaving(false)
    if ('error' in result) {
      toast.error(result.error)
      return
    }
    toast.success('Notificado')
  }

  return (
    <Button size="sm" onClick={mark} disabled={saving}>
      {saving ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <BellOff className="mr-1.5 h-3.5 w-3.5" />}
      Notificado
    </Button>
  )
}
