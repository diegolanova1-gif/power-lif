import { createBrowserClient } from '@supabase/ssr'

export const DATA_CHANGED_EVENT = 'pr:data-changed'

// POST-based RPCs that write; the rest (team_exercise_bests, ...) are reads
const WRITE_RPCS = ['save_exercise_sets', 'mark_coach_message_read']

function isWrite(url: string, method: string) {
  if (method === 'GET' || method === 'HEAD' || !url.includes('/rest/v1/')) return false
  if (!url.includes('/rest/v1/rpc/')) return true
  return WRITE_RPCS.some(name => url.includes(`/rpc/${name}`))
}

// Writes invalidate the client router cache (staleTimes) so cached pages never show old data
const notifyingFetch: typeof fetch = async (input, init) => {
  const res = await fetch(input, init)
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
  if (res.ok && isWrite(url, method)) window.dispatchEvent(new Event(DATA_CHANGED_EVENT))
  return res
}

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { global: { fetch: notifyingFetch } }
  )
}
