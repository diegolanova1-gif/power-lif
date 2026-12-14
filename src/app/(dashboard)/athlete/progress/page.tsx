import { createClient } from '@/lib/supabase/server'
import { loadProgress } from '@/lib/load-progress'
import { ProgressView } from '@/components/athlete/progress-view'
import { AthleteAnalytics } from '@/components/coach/athlete-analytics'
import { requireUser } from '@/lib/supabase/require-user'

export default async function AthleteProgressPage() {
  const supabase = await createClient()
  const data = await loadProgress(supabase)

  if (!data) {
    return (
      <div className="rounded-xl bg-card px-6 py-12 text-center text-sm text-muted-foreground ring-1 ring-foreground/10">
        Todavía no tenés datos de progreso.
      </div>
    )
  }

  const user = await requireUser(supabase)

  return (
    <div className="flex flex-col gap-10">
      <ProgressView data={data} />
      {user && (
        <section className="flex flex-col gap-4">
          <h2 className="text-2xl font-semibold tracking-tight text-foreground">Rendimiento</h2>
          <AthleteAnalytics initialAthleteId={user.id} />
        </section>
      )}
    </div>
  )
}
