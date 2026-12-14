import { redirect } from 'next/navigation'
import type { SupabaseClient } from '@supabase/supabase-js'

// Misma fuente que proxy.ts y los layouts (getClaims). Antes las páginas usaban
// getUser(): si el servidor de auth no reconocía la sesión en ese instante, el
// layout seguía mostrando el panel y la página quedaba vacía ("no tenés alumnos")
// en vez de pedir login. Sin sesión válida, siempre se redirige.
export async function requireUser(supabase: Pick<SupabaseClient, 'auth'>) {
  const { data } = await supabase.auth.getClaims()
  const claims = data?.claims
  if (!claims?.sub) redirect('/login')
  return { id: claims.sub, email: claims.email as string | undefined }
}
