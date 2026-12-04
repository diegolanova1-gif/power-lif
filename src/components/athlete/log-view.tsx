'use client'

import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Flame, Loader2, PartyPopper, BedDouble } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { createClient } from '@/lib/supabase/client'
import { cn } from '@/lib/utils'
import { ExerciseFeedback } from '@/components/athlete/exercise-feedback'
import { ExerciseLogCard, type LoggedSet, type Prescription } from '@/components/athlete/exercise-log-card'
import { ExtraDayDialog } from '@/components/athlete/extra-day-dialog'
import { weekdayName, weekdayShort } from '@/lib/weekdays'
import { exerciseCompliance } from '@/lib/calculations/compliance'
import { makeDateResolver, isToday } from '@/lib/schedule-dates'
import { celebrateNewMilestones } from '@/lib/celebrate-milestones'
import { loadWorkout, setsKey, type DayData, type WorkoutData } from '@/lib/load-workout'
import { formatGroupRest, groupTitle } from '@/lib/validations/routine'
import { artDateKey, ART_TZ } from '@/lib/performed-at'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'

const WEEKDAY_INDEX: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 }

interface LogViewProps {
  initialData: WorkoutData | null
}

// Ejercicios consecutivos con la misma letra de grupo se dibujan dentro de un solo recuadro
function exerciseBlocks(exercises: Prescription[]) {
  const blocks: { group?: string; start: number; items: Prescription[] }[] = []
  exercises.forEach((ex, i) => {
    const last = blocks.at(-1)
    if (ex.group && last?.group === ex.group) last.items.push(ex)
    else blocks.push({ group: ex.group, start: i, items: [ex] })
  })
  return blocks
}

export function LogView({ initialData }: LogViewProps) {
  const [supabase] = useState(() => createClient())

  const [days, setDays] = useState<DayData[]>(initialData?.days ?? [])
  const [currentDayIndex, setCurrentDayIndex] = useState(initialData?.currentIndex ?? 0)
  const [pointerIndex, setPointerIndex] = useState(initialData?.currentIndex ?? 0)
  const [weekProgress, setWeekProgress] = useState<{ currentWeekDays: number; currentWeekRequired: number } | null>(null)
  const [extraDayOpen, setExtraDayOpen] = useState(false)
  const [setsByKey, setSetsByKey] = useState<Record<string, LoggedSet[]>>(initialData?.setsByKey ?? {})
  const [realDateByDay, setRealDateByDay] = useState<Record<string, string>>(initialData?.realDateByDay ?? {})
  const [e1rmByExercise, setE1rmByExercise] = useState<Record<string, number>>(initialData?.best ?? {})
  const [lastWeightByExercise, setLastWeightByExercise] = useState<Record<string, number>>(initialData?.lastWeight ?? {})
  const [lastRepsByExercise, setLastRepsByExercise] = useState<Record<string, number>>(initialData?.lastReps ?? {})
  const [skippedByKey, setSkippedByKey] = useState<Record<string, string | null>>(initialData?.skippedByKey ?? {})
  const [notDoneByKey, setNotDoneByKey] = useState<Record<string, true>>(initialData?.notDoneByKey ?? {})
  // Fecha real elegida por día ('' = confirmó que es de hoy), para sesiones cuyo día pautado no coincide con hoy
  const [dateAnswer, setDateAnswer] = useState<Record<string, string>>({})
  const [datePicking, setDatePicking] = useState(false)
  const [pickedDate, setPickedDate] = useState('')
  const [skipOpen, setSkipOpen] = useState(false)
  const [skipReason, setSkipReason] = useState('')
  const [skipSaving, setSkipSaving] = useState(false)
  const [session, setSession] = useState<{ userId: string; athleteRoutineId: string } | null>(initialData?.session ?? null)
  const [startedAt, setStartedAt] = useState<string | null>(initialData?.startedAt ?? null)
  const [loading, setLoading] = useState(!initialData)
  const [noRoutine, setNoRoutine] = useState(initialData === null && !loading)

  async function refresh(showSpinner: boolean, resetIndex: boolean = true) {
    if (showSpinner) setLoading(true)
    try {
      const [result, weekRes] = await Promise.all([
        loadWorkout(supabase),
        fetch('/api/stats/adherence?weeks=1').then(r => (r.ok ? r.json() : null)).catch(() => null),
      ])
      if (!result) {
        setNoRoutine(true)
        return
      }
      setSession(result.session)
      setStartedAt(result.startedAt)
      setDays(result.days)
      if (resetIndex) setCurrentDayIndex(result.currentIndex)
      setPointerIndex(result.currentIndex)
      setSetsByKey(result.setsByKey)
      setSkippedByKey(result.skippedByKey)
      setNotDoneByKey(result.notDoneByKey)
      setRealDateByDay(result.realDateByDay)
      setLastWeightByExercise(result.lastWeight)
      setLastRepsByExercise(result.lastReps)
      setE1rmByExercise(result.best)
      if (weekRes) {
        setWeekProgress({ currentWeekDays: weekRes.currentWeekDays, currentWeekRequired: weekRes.currentWeekRequired })
        celebrateNewMilestones(weekRes.unlockedCards ?? [], result.session.userId)
      }
    } catch (error) {
      console.error('Error loading workout:', error)
      toast.error('Error cargando el entrenamiento')
    } finally {
      if (showSpinner) setLoading(false)
    }
  }

  useEffect(() => {
    if (initialData) {
      fetch('/api/stats/adherence?weeks=1').then(r => (r.ok ? r.json() : null)).then(weekRes => {
        if (weekRes) {
          setWeekProgress({ currentWeekDays: weekRes.currentWeekDays, currentWeekRequired: weekRes.currentWeekRequired })
          if (initialData.session) celebrateNewMilestones(weekRes.unlockedCards ?? [], initialData.session.userId)
        }
      }).catch(() => {})
    } else {
      refresh(true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const currentDay = days[currentDayIndex]
  const isNotDone = (e: { exercise_id: string }) => !!currentDay && !!notDoneByKey[setsKey(currentDay.week, currentDay.day, e.exercise_id)]
  const doneCount = currentDay ? currentDay.exercises.filter(e => setsByKey[setsKey(currentDay.week, currentDay.day, e.exercise_id)]?.length || isNotDone(e)).length : 0
  const total = currentDay ? currentDay.exercises.length : 0
  const totalSets = currentDay ? currentDay.exercises.reduce((sum, e) => sum + e.sets, 0) : 0
  const loggedSets = currentDay ? currentDay.exercises.reduce((sum, e) => sum + (setsByKey[setsKey(currentDay.week, currentDay.day, e.exercise_id)]?.length ?? 0), 0) : 0
  const notDoneSets = currentDay ? currentDay.exercises.reduce((sum, e) => sum + (!setsByKey[setsKey(currentDay.week, currentDay.day, e.exercise_id)]?.length && isNotDone(e) ? e.sets : 0), 0) : 0
  const resolvedSets = loggedSets + notDoneSets
  const setsPercent = totalSets ? Math.round((loggedSets / totalSets) * 100) : 0
  const currentLoggedFlag = currentDay ? `${currentDay.week}-${currentDay.day}` in realDateByDay : false
  const showExtraDayPrompt =
    !!weekProgress &&
    currentDayIndex === pointerIndex &&
    !currentLoggedFlag &&
    weekProgress.currentWeekDays >= weekProgress.currentWeekRequired
  const allExercisesTouched = total > 0 && doneCount === total
  const allDone = allExercisesTouched && resolvedSets >= totalSets

  const refreshedForDay = useRef<string | null>(null)
  useEffect(() => {
    if (!currentDay) return
    const key = `${currentDay.week}-${currentDay.day}`
    if (allExercisesTouched && !currentLoggedFlag && refreshedForDay.current !== key) {
      refreshedForDay.current = key
      refresh(false, false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allExercisesTouched, currentLoggedFlag, currentDay?.week, currentDay?.day])

  const [openId, setOpenId] = useState<string | null>(null)
  useEffect(() => {
    if (!currentDay) return
    const firstPending = currentDay.exercises.find(e => !setsByKey[setsKey(currentDay.week, currentDay.day, e.exercise_id)]?.length)
    setOpenId(firstPending?.exercise_id ?? null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentDay?.week, currentDay?.day, loading])

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    )
  }

  if (noRoutine || !currentDay || !session) {
    return (
      <div className="rounded-xl bg-card px-6 py-12 text-center text-sm text-muted-foreground ring-1 ring-foreground/10">
        Todavía no tenés una rutina activa. Tu coach te la va a asignar.
      </div>
    )
  }

  function saveSets(exerciseId: string, sets: LoggedSet[]) {
    setSetsByKey(prev => ({ ...prev, [setsKey(currentDay.week, currentDay.day, exerciseId)]: sets }))
    if (sets.length) {
      const maxW = Math.max(...sets.map(s => s.weight_kg))
      setLastWeightByExercise(prev => ({ ...prev, [exerciseId]: Math.max(prev[exerciseId] ?? 0, maxW) }))
    }
    const next = currentDay.exercises.find(
      e => e.exercise_id !== exerciseId && !setsByKey[setsKey(currentDay.week, currentDay.day, e.exercise_id)]?.length
    )
    setOpenId(sets.length ? (next?.exercise_id ?? null) : exerciseId)
  }

  const goTo = (index: number) => {
    setCurrentDayIndex(index)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const resolveDate = startedAt
    ? makeDateResolver({
        startedAt,
        totalWeeks: Math.max(...days.map(x => x.week)),
        logged: Object.fromEntries(Object.entries(realDateByDay).map(([k, v]) => [k, new Date(v)])),
        currentWeek: days[pointerIndex]?.week ?? 1,
        currentWeekDays: days.filter(x => x.week === (days[pointerIndex]?.week ?? 1)).map(x => x.day),
      })
    : null
  const dateOf = (w: number, d: number) => (resolveDate ? resolveDate(w, d) : null)
  const isLogged = (w: number, d: number) => `${w}-${d}` in realDateByDay
  const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

  const currentDate = dateOf(currentDay.week, currentDay.day)
  const currentLogged = isLogged(currentDay.week, currentDay.day)
  const skipKey = `${currentDay.week}-${currentDay.day}`
  const isSkipped = skipKey in skippedByKey

  const todayKey = artDateKey()
  const todayWeekday = WEEKDAY_INDEX[new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: ART_TZ }).format(new Date())]
  const minDateKey = artDateKey(new Date(Date.now() - 14 * 24 * 60 * 60 * 1000))
  const needsDateQuestion = !currentLogged && !isSkipped && resolvedSets === 0 && currentDay.day !== todayWeekday && !(skipKey in dateAnswer)
  const performedOn = dateAnswer[skipKey] || undefined

  function confirmPickedDate() {
    if (!pickedDate || pickedDate > todayKey || pickedDate < minDateKey) {
      toast.error('Elegí una fecha de los últimos 14 días')
      return
    }
    setDateAnswer(prev => ({ ...prev, [skipKey]: pickedDate === todayKey ? '' : pickedDate }))
    setDatePicking(false)
    setPickedDate('')
  }

  async function markSkipped() {
    setSkipSaving(true)
    const reason = skipReason.trim() || null
    const { error } = await supabase.from('skipped_days').upsert(
      { athlete_id: session!.userId, athlete_routine_id: session!.athleteRoutineId, week: currentDay.week, day: currentDay.day, reason },
      { onConflict: 'athlete_routine_id,week,day' }
    )
    setSkipSaving(false)
    if (error) {
      toast.error('No se pudo guardar')
      return
    }
    setSkippedByKey(prev => ({ ...prev, [skipKey]: reason }))
    setSkipOpen(false)
    setSkipReason('')
    if (currentDayIndex < days.length - 1) goTo(currentDayIndex + 1)
  }

  async function undoSkipped() {
    setSkipSaving(true)
    const { error } = await supabase
      .from('skipped_days')
      .delete()
      .eq('athlete_routine_id', session!.athleteRoutineId)
      .eq('week', currentDay.week)
      .eq('day', currentDay.day)
    setSkipSaving(false)
    if (error) {
      toast.error('No se pudo deshacer')
      return
    }
    setSkippedByKey(prev => {
      const { [skipKey]: _removed, ...rest } = prev
      return rest
    })
  }

  return (
    <div className="space-y-6 pb-8">
      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" size="icon" onClick={() => goTo(currentDayIndex - 1)} disabled={currentDayIndex === 0} aria-label="Sesión anterior">
          <ChevronLeft className="h-5 w-5" />
        </Button>
        <div className="text-center">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Semana {currentDay.week}</p>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {currentDate && currentLogged ? capitalize(format(currentDate, 'EEEE', { locale: es })) : weekdayName(currentDay.day)}
          </h1>
          <p className="text-sm text-muted-foreground">
            {currentDate && format(currentDate, "d 'de' MMMM", { locale: es })}
            {currentDate && !currentLogged && ' · pautado'}
            {currentDay.name && currentDay.name !== weekdayName(currentDay.day) && `${currentDate ? ' · ' : ''}${currentDay.name}`}
          </p>
        </div>
        <Button variant="ghost" size="icon" onClick={() => goTo(currentDayIndex + 1)} disabled={currentDayIndex === days.length - 1} aria-label="Sesión siguiente">
          <ChevronRight className="h-5 w-5" />
        </Button>
      </div>

      <div className="flex justify-center gap-2">
        {days.map((d, i) => {
          if (d.week !== currentDay.week) return null
          const chipDate = dateOf(d.week, d.day)
          const todayChip = chipDate ? isToday(chipDate) : false
          return (
            <button
              key={`${d.week}-${d.day}`}
              onClick={() => goTo(i)}
              title={chipDate ? format(chipDate, "d 'de' MMMM", { locale: es }) : undefined}
              className={cn(
                'relative flex h-11 min-w-11 flex-col items-center justify-center gap-0 rounded-full px-2 text-sm font-medium leading-none transition-colors',
                i === currentDayIndex ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted',
                todayChip && i !== currentDayIndex && 'ring-2 ring-primary/40'
              )}
            >
              <span>{isLogged(d.week, d.day) && chipDate ? capitalize(format(chipDate, 'EEEEEE', { locale: es })) : weekdayShort(d.day)}</span>
              {chipDate && (
                <span className={cn('text-[10px] font-normal', i === currentDayIndex ? 'opacity-80' : 'opacity-60')}>
                  {format(chipDate, 'd')}
                </span>
              )}
            </button>
          )
        })}
      </div>

      <div className="space-y-2">
        <div className="flex items-baseline justify-between text-sm">
          <span className="font-medium text-foreground">{loggedSets} de {totalSets} series ({setsPercent}%)</span>
          {allDone && <span className="font-medium text-success">Completo</span>}
          {!allDone && resolvedSets > 0 && <span className="font-medium text-warning">Parcial</span>}
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-muted">
          <div className={`h-full rounded-full transition-all duration-500 ease-out ${allDone ? 'bg-success' : resolvedSets > 0 ? 'bg-warning' : 'bg-primary'}`} style={{ width: `${setsPercent}%` }} />
        </div>
      </div>

      {isSkipped && (
        <div className="flex flex-col items-center gap-3 rounded-xl bg-card px-5 py-5 text-center ring-1 ring-foreground/10 sm:flex-row sm:text-left">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-muted">
            <BedDouble className="h-5 w-5 text-foreground" />
          </div>
          <div className="flex-1">
            <p className="font-semibold text-foreground">No entrenaste este día</p>
            {skippedByKey[skipKey] && <p className="text-sm text-muted-foreground">{skippedByKey[skipKey]}</p>}
          </div>
          <Button variant="outline" onClick={undoSkipped} disabled={skipSaving}>Deshacer</Button>
        </div>
      )}

      {!isSkipped && resolvedSets === 0 && (
        skipOpen ? (
          <div className="space-y-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
            <p className="text-sm font-medium text-foreground">¿Por qué no entrenaste? (opcional)</p>
            <Textarea
              value={skipReason}
              onChange={e => setSkipReason(e.target.value)}
              maxLength={500}
              rows={3}
              placeholder="Ej: lesión, viaje, trabajo..."
            />
            <div className="flex gap-2">
              <Button onClick={markSkipped} disabled={skipSaving} className="flex-1">
                {skipSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Confirmar
              </Button>
              <Button variant="outline" onClick={() => { setSkipOpen(false); setSkipReason('') }} disabled={skipSaving}>Cancelar</Button>
            </div>
          </div>
        ) : (
          <Button variant="outline" className="w-full" onClick={() => setSkipOpen(true)}>
            <BedDouble className="mr-2 h-4 w-4" />
            No entrené
          </Button>
        )
      )}

      {allExercisesTouched && (
        <div className={cn(
          'animate-in fade-in slide-in-from-bottom-2 flex flex-col items-center gap-3 rounded-xl bg-card px-5 py-5 text-center duration-500 sm:flex-row sm:text-left ring-1',
          allDone ? 'ring-success/30' : 'ring-warning/30'
        )}>
          <div className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-full', allDone ? 'bg-success/15' : 'bg-warning/15')}>
            <PartyPopper className={cn('h-5 w-5', allDone ? 'text-success' : 'text-warning')} />
          </div>
          <div className="flex-1">
            <p className="font-semibold text-foreground">{allDone ? '¡Entrenamiento completo!' : `Sesión registrada (${setsPercent}%)`}</p>
            <p className="text-sm text-muted-foreground">{allDone ? (notDoneSets > 0 ? 'Tu coach recibió el motivo de lo que no hiciste.' : 'Tu coach ya puede ver lo que hiciste.') : 'Algunas series quedaron pendientes. Tu coach ya puede ver lo que hiciste.'}</p>
          </div>
          {currentDayIndex < days.length - 1 && (
            <Button variant="outline" onClick={() => goTo(currentDayIndex + 1)}>
              Ver el próximo
              <ChevronRight className="ml-1 h-4 w-4" />
            </Button>
          )}
        </div>
      )}

      {showExtraDayPrompt && (
        <div className="flex flex-col items-center gap-3 rounded-xl bg-card px-5 py-5 text-center ring-1 ring-primary/30 sm:flex-row sm:text-left">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-muted">
            <Flame className="h-5 w-5 text-foreground" />
          </div>
          <div className="flex-1">
            <p className="font-semibold text-foreground">¡Ya cumpliste tus días de esta semana!</p>
            <p className="text-sm text-muted-foreground">¿Querés entrenar de nuevo? Elegí cómo contarlo.</p>
          </div>
          <Button onClick={() => setExtraDayOpen(true)}>Elegir</Button>
        </div>
      )}

      {session && (
        <ExtraDayDialog
          open={extraDayOpen}
          onOpenChange={setExtraDayOpen}
          exercises={currentDay.exercises}
          athleteId={session.userId}
          athleteRoutineId={session.athleteRoutineId}
          week={currentDay.week}
          day={currentDay.day}
          setsByKey={setsByKey}
          e1rmByExercise={e1rmByExercise}
          lastWeightByExercise={lastWeightByExercise}
          onExerciseSaved={saveSets}
          onDone={() => refresh(false)}
        />
      )}

      {needsDateQuestion && (
        <div className="space-y-3 rounded-xl bg-card p-4 ring-1 ring-primary/30">
          <p className="font-semibold text-foreground">¿Este entrenamiento es de hoy?</p>
          <p className="text-sm text-muted-foreground">
            Hoy es {weekdayName(todayWeekday)} y esta sesión está pautada para {weekdayName(currentDay.day)}. Si lo hiciste otro día, cargalo ahora, pero la racha solo cuenta si lo anotás el mismo día.
          </p>
          {datePicking ? (
            <div className="space-y-3">
              <input
                type="date"
                value={pickedDate}
                min={minDateKey}
                max={todayKey}
                onChange={e => setPickedDate(e.target.value)}
                className="h-10 w-full rounded-lg border bg-background px-3 text-sm"
              />
              <div className="flex gap-2">
                <Button className="flex-1" onClick={confirmPickedDate} disabled={!pickedDate}>Confirmar fecha</Button>
                <Button variant="outline" onClick={() => { setDatePicking(false); setPickedDate('') }}>Volver</Button>
              </div>
            </div>
          ) : (
            <div className="flex gap-2">
              <Button className="flex-1" onClick={() => setDateAnswer(prev => ({ ...prev, [skipKey]: '' }))}>Sí, es de hoy</Button>
              <Button className="flex-1" variant="outline" onClick={() => setDatePicking(true)}>No, es de otra fecha</Button>
            </div>
          )}
        </div>
      )}

      {skipKey in dateAnswer && dateAnswer[skipKey] && !currentLogged && (
        <p className="text-sm text-muted-foreground">
          Se va a registrar como entrenado el {format(new Date(`${dateAnswer[skipKey]}T12:00:00-03:00`), "EEEE d 'de' MMMM", { locale: es })}.
        </p>
      )}

      {!needsDateQuestion && (
      <div className="space-y-3">
        {exerciseBlocks(currentDay.exercises).map(block => {
          const cards = block.items.map((exercise, i) => (
            <ExerciseLogCard
              key={`${currentDay.week}-${currentDay.day}-${block.start + i}-${exercise.exercise_id}`}
              prescription={exercise}
              logged={setsByKey[setsKey(currentDay.week, currentDay.day, exercise.exercise_id)] ?? []}
              e1rm={e1rmByExercise[exercise.exercise_id] ?? null}
              lastWeight={lastWeightByExercise[exercise.exercise_id] ?? null}
              lastReps={lastRepsByExercise[exercise.exercise_id] ?? null}
              session={{ athleteId: session.userId, athleteRoutineId: session.athleteRoutineId, week: currentDay.week, day: currentDay.day, performedOn }}
              onSaved={sets => saveSets(exercise.exercise_id, sets)}
              onNotDoneChange={flag => {
                const k = setsKey(currentDay.week, currentDay.day, exercise.exercise_id)
                setNotDoneByKey(prev => {
                  const next = { ...prev }
                  if (flag) next[k] = true
                  else delete next[k]
                  return next
                })
              }}
              expanded={openId === exercise.exercise_id}
              onToggle={() => setOpenId(id => (id === exercise.exercise_id ? null : exercise.exercise_id))}
            >
              <ExerciseFeedback
                athleteId={session.userId}
                athleteRoutineId={session.athleteRoutineId}
                exerciseId={exercise.exercise_id}
                week={currentDay.week}
                day={currentDay.day}
                partial={exerciseCompliance(exercise, setsByKey[setsKey(currentDay.week, currentDay.day, exercise.exercise_id)] ?? [], isNotDone(exercise)) === 'partial'}
              />
            </ExerciseLogCard>
          ))
          if (!block.group) return cards
          const settings = currentDay.groups?.find(g => g.group === block.group)
          return (
            <div key={`group-${block.group}-${block.start}`} className="space-y-2 rounded-2xl border-2 border-primary/40 bg-primary/5 p-2">
              <div className="space-y-0.5 px-2 pt-1">
                <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                  {groupTitle(block.items.length, settings?.rest_mode)} {block.group} · {settings?.rest_mode === 'between' ? 'se hacen alternados' : 'se hacen seguidos'}
                </p>
                {settings && formatGroupRest(settings) && <p className="text-xs font-medium">{formatGroupRest(settings)}</p>}
                {settings?.note && <p className="text-xs text-muted-foreground">{settings.note}</p>}
              </div>
              {cards}
            </div>
          )
        })}
      </div>
      )}
    </div>
  )
}
