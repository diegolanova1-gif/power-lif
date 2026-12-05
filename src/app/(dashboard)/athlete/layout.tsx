import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Dumbbell, BarChart, Bell, History, LayoutDashboard, User, UserRound, Trophy } from 'lucide-react'
import { NotificationsBell } from '@/components/athlete/notifications-bell'
import { cn } from '@/lib/utils'
import { SignOutItem } from '@/components/layout/sign-out-item'
import { FabMenu } from '@/components/layout/fab-menu'
import { FeedbackDialog } from '@/components/layout/feedback-dialog'
import { FeedbackMenuItem } from '@/components/layout/feedback-menu-item'
import { OneTimeNotice } from '@/components/athlete/one-time-notice'
import { ProfilePrompt } from '@/components/athlete/profile-prompt'
import { LegalFooter } from '@/components/layout/legal-footer'

// Nota puntual para una sola alumna — no es un sistema de anuncios general.
// Se guarda en athlete_notices así no vuelve a aparecer, ni a ella ni (por
// el chequeo de athleteId) a nadie más.
const PERSONAL_NOTICE = {
  athleteId: '609facc9-14a2-4277-8dc1-64a838d589ae',
  key: 'diego-2026-10',
  title: 'Un mensaje para vos',
  message: 'Te amo un montón, gracias por ser tan hermosa persona conmigo.\n\nTe amo,\nDiego',
}

// Alumnos creados antes de esta fecha reciben el aviso "renovamos la app";
// los nuevos completan su perfil como parte de su bienvenida.
const PROFILE_RENEWAL_CUTOFF = new Date('2026-10-11T22:34:00Z')

export default async function AthleteLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const cookieStore = await cookies()
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
      },
    }
  )

  const { data: claimsData } = await supabase.auth.getClaims()
  const userId = claimsData?.claims?.sub

  if (!userId) {
    redirect('/login')
  }

  // Bail out immediately for everyone except the one athlete it's for —
  // the query (and the message text) never run/reach anyone else.
  const isPersonalNoticeAthlete = userId === PERSONAL_NOTICE.athleteId
  const [{ data: profile }, { data: dismissed }, { data: profileDetails }, { count: unreadMessages }] = await Promise.all([
    supabase
      .from('profiles')
      .select('role, full_name, avatar_url, created_at')
      .eq('id', userId)
      .single(),
    isPersonalNoticeAthlete
      ? supabase
          .from('athlete_notices')
          .select('athlete_id')
          .eq('athlete_id', userId)
          .eq('notice_key', PERSONAL_NOTICE.key)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    // Sin perfil cargado todavía: se le pide completarlo al ingresar
    supabase
      .from('athlete_profile')
      .select('athlete_id')
      .eq('athlete_id', userId)
      .maybeSingle(),
    supabase
      .from('coach_messages')
      .select('id', { count: 'exact', head: true })
      .eq('athlete_id', userId)
      .is('read_at', null),
  ])

  if (!profile || profile.role !== 'athlete') {
    redirect('/coach')
  }
  const showPersonalNotice = isPersonalNoticeAthlete && !dismissed
  const needsProfile = !profileDetails
  const isExistingAthlete = !!profile.created_at && new Date(profile.created_at) < PROFILE_RENEWAL_CUTOFF

  const navigation = [
    { name: 'Hoy', href: '/athlete', icon: LayoutDashboard },
    { name: 'Registrar', href: '/athlete/log', icon: Dumbbell },
    { name: 'Progreso', href: '/athlete/progress', icon: BarChart },
    { name: 'Historial', href: '/athlete/history', icon: History },
    { name: 'Logros', href: '/athlete/team', icon: Trophy },
    { name: 'Perfil', href: '/athlete/profile', icon: UserRound },
  ]

  return (
    <div className="min-h-screen bg-background">
      <header className="bg-background border-b sticky top-0 z-40">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="relative flex h-16 items-center justify-between">
            <div className="flex items-center gap-8">
              <Link
                href="/athlete"
                className="absolute left-1/2 -translate-x-1/2 text-xl font-extrabold tracking-tight text-foreground md:static md:left-auto md:translate-x-0"
              >
                Power Routine
              </Link>
              <nav className="hidden md:flex items-center gap-1">
                {navigation.map((item) => (
                  <Link
                    key={item.name}
                    href={item.href}
                    className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg transition-colors"
                  >
                    <item.icon className="h-4 w-4" />
                    {item.name}
                  </Link>
                ))}
              </nav>
            </div>
            <div className="order-2 md:ml-auto">
              <NotificationsBell key={unreadMessages ?? 0} unread={unreadMessages ?? 0} />
            </div>
            <div className="order-first md:mr-4">
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button variant="ghost" className="relative h-8 w-8 rounded-full" />}>
                  <Avatar className="h-8 w-8">
                    <AvatarImage src={profile.avatar_url || undefined} alt={profile.full_name || 'User'} />
                    <AvatarFallback>{profile.full_name?.charAt(0).toUpperCase() || 'U'}</AvatarFallback>
                  </Avatar>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-56" align="start">
                  <div className="px-2 py-1.5">
                    <p className="text-sm font-medium">{profile.full_name}</p>
                    <p className="text-xs text-muted-foreground truncate">Atleta</p>
                  </div>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem>
                    <Link href="/athlete" className="flex items-center gap-2">
                      <LayoutDashboard className="h-4 w-4" />
                      Entrenamiento de hoy
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem>
                    <Link href="/athlete/log" className="flex items-center gap-2">
                      <Dumbbell className="h-4 w-4" />
                      Registrar series
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem>
                    <Link href="/athlete/progress" className="flex items-center gap-2">
                      <BarChart className="h-4 w-4" />
                      Mi progreso
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem>
                    <Link href="/athlete/history" className="flex items-center gap-2">
                      <History className="h-4 w-4" />
                      Historial
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem>
                    <Link href="/athlete/notifications" className="flex items-center gap-2">
                      <Bell className="h-4 w-4" />
                      Notificaciones
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem>
                    <Link href="/athlete/profile" className="flex items-center gap-2">
                      <UserRound className="h-4 w-4" />
                      Mi perfil
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem>
                    <Link href="/athlete/team" className="flex items-center gap-2">
                      <Trophy className="h-4 w-4" />
                      Mis logros
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <FeedbackMenuItem />
                  <DropdownMenuSeparator />
                  <SignOutItem />
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </div>
      </header>
      {/* pb-24 keeps content clear of the fixed dumbbell FAB (h-14 at bottom-6, ~80px footprint) */}
      <main className="mx-auto max-w-7xl px-4 pt-8 pb-24 sm:px-6 lg:px-8">
        {children}
      </main>
      <LegalFooter />
      <FeedbackDialog />
      <FabMenu
        items={navigation.map(item => ({
          name: item.name,
          href: item.href,
          icon: <item.icon className="h-5 w-5" />,
        }))}
      />
      {needsProfile && !showPersonalNotice && <ProfilePrompt variant={isExistingAthlete ? 'renewed' : 'welcome'} />}
      {showPersonalNotice && (
        <OneTimeNotice
          athleteId={PERSONAL_NOTICE.athleteId}
          noticeKey={PERSONAL_NOTICE.key}
          title={PERSONAL_NOTICE.title}
          message={PERSONAL_NOTICE.message}
        />
      )}
    </div>
  )
}