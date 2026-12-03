import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getAdminUserId } from '@/lib/auth/admin'
import { createCoachSchema } from '@/lib/validations/admin'

// Admin creates a coach account (no public sign-up)
export async function POST(request: NextRequest) {
  try {
    if (!(await getAdminUserId())) {
      return NextResponse.json({ error: 'Solo el administrador puede crear coaches' }, { status: 403 })
    }

    const validation = createCoachSchema.safeParse(await request.json())
    if (!validation.success) {
      return NextResponse.json({ error: validation.error.issues[0].message }, { status: 400 })
    }
    const { full_name, password, plan, student_limit } = validation.data
    const email = validation.data.email.toLowerCase()

    const admin = createAdminClient()
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name, role: 'coach' },
    })
    if (error) {
      const message = /already|registered|exists/i.test(error.message) ? 'Ya existe una cuenta con ese email' : error.message
      return NextResponse.json({ error: message }, { status: 400 })
    }

    // Signup trigger creates every profile as an inactive athlete; promote it here
    const { error: planError } = await admin
      .from('profiles')
      .update({ role: 'coach', active: true, plan, student_limit })
      .eq('id', data.user.id)
    if (planError) {
      console.error('Error activating coach profile:', planError)
      return NextResponse.json({ error: 'Cuenta creada, pero no se pudo activar. Reintentá desde el panel.' }, { status: 500 })
    }

    return NextResponse.json({ success: true, coachId: data.user.id })
  } catch (error) {
    console.error('Error in POST /api/admin/coaches:', error)
    return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 })
  }
}
