import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { MEDIA_BUCKET, MEDIA_RETENTION_DAYS } from '@/lib/media'

// Vercel Cron (daily): purges storage files older than MEDIA_RETENTION_DAYS.
// Reviewing no longer deletes them, so the coach can re-watch after replying.
// The DB row stays (deleted_at set) so history and the coach's comment thread survive.
export async function GET(request: NextRequest) {
  const auth = request.headers.get('authorization')
  if (!process.env.CRON_SECRET || auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  }

  const admin = createAdminClient()
  const cutoff = new Date(Date.now() - MEDIA_RETENTION_DAYS * 24 * 60 * 60 * 1000).toISOString()

  const { data: toPurge, error } = await admin
    .from('exercise_media')
    .select('id, storage_path')
    .is('deleted_at', null)
    .lt('created_at', cutoff)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!toPurge?.length) return NextResponse.json({ purged: 0 })

  const { error: removeError } = await admin.storage.from(MEDIA_BUCKET).remove(toPurge.map(m => m.storage_path))
  if (removeError) return NextResponse.json({ error: removeError.message }, { status: 500 })

  const { error: updateError } = await admin
    .from('exercise_media')
    .update({ deleted_at: new Date().toISOString() })
    .in('id', toPurge.map(m => m.id))
  if (updateError) return NextResponse.json({ error: updateError.message }, { status: 500 })

  return NextResponse.json({ purged: toPurge.length })
}
