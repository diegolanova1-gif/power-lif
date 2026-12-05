import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Bell, LayoutDashboard, Users, FileText, BarChart, UserRound, Settings, MessageSquare, Trophy, Shield } from 'lucide-react'
import { cn } from '@/lib/utils'
import { SignOutItem } from '@/components/layout/sign-out-item'
import { FabMenu } from '@/components/layout/fab-menu'
import { FeedbackDialog } from '@/components/layout/feedback-dialog'
import { FeedbackMenuItem } from '@/components/layout/feedback-menu-item'
import { LegalFooter } from '@/components/layout/legal-footer'
import { DeletionNotices } from '@/components/layout/deletion-notices'
import { MembershipBanner } from '@/components/coach/membership-banner'

export default async function DashboardLayout({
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
  const claims = claimsData?.claims

  if (!claims?.sub) {
    redirect('/login')
  }
  const user = { id: claims.sub, email: claims.email as string | undefined }

  // RLS scopes the counts and notices to the coach's athletes
  const [{ data: profile }, { count: pendingFeedback }, { count: pendingSkipped }, { data: deletionNotices }] = await Promise.all([
    supabase
      .from('profiles')
      .select('role, full_name, avatar_url, is_admin, current_period_end')
      .eq('id', user.id)
      .single(),
    supabase.from('exercise_feedback').select('id', { count: 'exact', head: true }).is('reviewed_at', null),
    supabase.from('skipped_days').select('id', { count: 'exact', head: true }).is('reviewed_at', null),
    supabase
      .from('account_deletions')
      .select('id, deleted_user_name, deleted_user_role, deleted_at')
      .is('seen_at', null)
      .order('deleted_at', { ascending: false }),
  ])

  if (!profile || profile.role !== 'coach') {
    redirect('/athlete')
  }
  const pendingReviews = (pendingFeedback ?? 0) + (pendingSkipped ?? 0)

  const navigation = [
    { name: 'Dashboard', href: '/coach', icon: LayoutDashboard },
    { name: 'Alumnos', href: '/coach/athletes', icon: Users },
    { name: 'Rutinas', href: '/coach/routines', icon: FileText },
    { name: 'Rendimiento', href: '/coach/analytics', icon: BarChart },
    { name: 'Revisiones', href: '/coach/reviews', icon: MessageSquare, badge: pendingReviews },
    { name: 'Teams', href: '/coach/teams', icon: Trophy },
    { name: 'Perfil', href: '/coach/profile', icon: UserRound },
    ...(profile.is_admin ? [{ name: 'Admin', href: '/admin', icon: Shield }] : []),
  ]

  return (
    <div className="min-h-screen bg-background">
      <header className="bg-card border-b border-border sticky top-0 z-40">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="relative flex h-16 items-center justify-between">
            <div className="flex items-center gap-8">
              <Link
                href="/coach"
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
                    {'badge' in item && item.badge > 0 && (
                      <span className="rounded-full bg-primary px-1.5 font-mono text-xs font-semibold tabular-nums text-primary-foreground">{item.badge}</span>
                    )}
                  </Link>
                ))}
              </nav>
            </div>
            <div className="order-2 md:ml-auto">
              <Link
                href="/coach/reviews"
                className="relative flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                aria-label={pendingReviews > 0 ? `Revisiones: ${pendingReviews} pendientes` : 'Revisiones'}
              >
                <Bell className="h-5 w-5" />
                {pendingReviews > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
                    {pendingReviews > 9 ? '9+' : pendingReviews}
                  </span>
                )}
              </Link>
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
                    <p className="text-xs text-muted-foreground truncate">{user.email}</p>
                  </div>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem>
                    <Link href="/coach" className="flex items-center gap-2">
                      <LayoutDashboard className="h-4 w-4" />
                      Dashboard
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem>
                    <Link href="/coach/athletes" className="flex items-center gap-2">
                      <Users className="h-4 w-4" />
                      Mis Alumnos
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem>
                    <Link href="/coach/routines" className="flex items-center gap-2">
                      <FileText className="h-4 w-4" />
                      Mis Rutinas
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem>
                    <Link href="/coach/analytics" className="flex items-center gap-2">
                      <BarChart className="h-4 w-4" />
                      Rendimiento
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem>
                    <Link href="/coach/reviews" className="flex items-center gap-2">
                      <MessageSquare className="h-4 w-4" />
                      Revisiones{pendingReviews ? ` (${pendingReviews})` : ''}
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem>
                    <Link href="/coach/teams" className="flex items-center gap-2">
                      <Trophy className="h-4 w-4" />
                      Teams
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem>
                    <Link href="/coach/profile" className="flex items-center gap-2">
                      <UserRound className="h-4 w-4" />
                      Mi perfil
                    </Link>
                  </DropdownMenuItem>
                  {profile.is_admin && (
                    <DropdownMenuItem>
                      <Link href="/admin" className="flex items-center gap-2">
                        <Shield className="h-4 w-4" />
                        Admin
                      </Link>
                    </DropdownMenuItem>
                  )}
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
        {profile.current_period_end && !profile.is_admin && <MembershipBanner periodEnd={profile.current_period_end} />}
        {deletionNotices && deletionNotices.length > 0 && <DeletionNotices notices={deletionNotices} />}
        {children}
      </main>
      <LegalFooter />
      <FeedbackDialog />
      <FabMenu
        items={navigation.map(item => ({
          name: item.name,
          href: item.href,
          badge: 'badge' in item ? item.badge : undefined,
          icon: <item.icon className="h-5 w-5" />,
        }))}
      />
    </div>
  )
}