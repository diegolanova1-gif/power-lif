'use server'

import { createClient } from '@/lib/supabase/server'

export async function markNewsSeen(newsId: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'No autenticado' }

  const { error } = await (supabase as any)
    .from('coach_news_seen')
    .upsert({ coach_id: user.id, news_id: newsId }, { onConflict: 'coach_id,news_id', ignoreDuplicates: true })
  if (error) return { error: error.message }
  return { success: true }
}
