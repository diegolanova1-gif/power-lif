import { createClient } from '@/lib/supabase/server'
import { getCoachNews } from '@/lib/server/alerts'
import { NewsAutoRefresh, NewsRow } from '@/components/coach/news-ticker'
import { Newspaper } from 'lucide-react'
import { requireUser } from '@/lib/supabase/require-user'

export default async function CoachNewsPage() {
  const supabase = await createClient()
  const user = await requireUser(supabase)
  const news = user ? await getCoachNews(supabase as any, user.id) : []

  return (
    <div className="flex flex-col gap-6">
      <NewsAutoRefresh />
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-foreground">Noticias</h1>
        <p className="mt-1 text-sm text-muted-foreground">Novedades positivas y negativas de tus alumnos</p>
      </div>

      {news.length === 0 ? (
        <div className="rounded-2xl bg-card px-6 py-14 text-center ring-1 ring-foreground/10">
          <Newspaper className="mx-auto mb-3 h-10 w-10 text-muted-foreground/40" />
          <p className="font-medium text-foreground">Sin noticias por ahora</p>
        </div>
      ) : (
        <div className="divide-y divide-border overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
          {news.map(item => (
            <NewsRow key={item.id} item={item} />
          ))}
        </div>
      )}
    </div>
  )
}
