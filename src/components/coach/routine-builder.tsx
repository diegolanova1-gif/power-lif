'use client'

import { Fragment, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { toast } from 'sonner'
import { Plus, Trash2, Loader2, ArrowLeft, Copy, Video, ExternalLink, Save, MoreHorizontal, ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { RestInput } from '@/components/coach/rest-input'
import { NoteInput } from '@/components/coach/note-input'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { createRoutine, updateRoutine } from '@/actions/routines'
import { createExercise, updateExerciseVideo, type CreateExerciseInput } from '@/actions/exercises'
import { ExerciseCombobox } from '@/components/coach/exercise-combobox'
import { WEEKDAYS, weekdayName } from '@/lib/weekdays'
import { cn } from '@/lib/utils'
import { blockNonNumericKey } from '@/lib/weight-input'
import { routineStructureSchema, scheduleForWeek, ROUTINE_GOALS, groupTitle, type RoutineStructure, type RoutineGroup } from '@/lib/validations/routine'
import { NewExerciseDialog } from '@/components/coach/new-exercise-dialog'
import { RoutineStartPicker, type RoutineTemplate, type StartChoice } from '@/components/coach/routine-start-picker'

const DAY_BG: Record<number, string> = {
  1: 'bg-sky-50 dark:bg-sky-950/30',
  2: 'bg-emerald-50 dark:bg-emerald-950/30',
  3: 'bg-amber-50 dark:bg-amber-950/30',
  4: 'bg-rose-50 dark:bg-rose-950/30',
  5: 'bg-teal-50 dark:bg-teal-950/30',
  6: 'bg-orange-50 dark:bg-orange-950/30',
  7: 'bg-lime-50 dark:bg-lime-950/30',
}

export interface ExerciseOption {
  id: string
  name: string
  category: string | null
  is_competition_lift: boolean | null
  video_url?: string | null
}

interface BuilderExercise {
  exercise_id: string
  sets: number
  /** Reps de cada serie (una entrada por serie) — ignorado si isTimed */
  repsPerSet: string[]
  /** Tope de rango de rutinas viejas ("8-12"); se descarta al editar las reps */
  repsMax?: number
  /** Planks, carries, cardio, etc.: measured in seconds instead of reps */
  isTimed?: boolean
  duration_seconds?: number
  load_type: LoadType
  load_value?: number
  rpe_target?: number
  rest_seconds?: number
  note?: string
  /** Misma letra = ejercicios combinados (superserie, triserie, circuito) */
  group?: string
}

const GROUP_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'

type LoadType = 'kg' | 'percent'

type GroupSettings = Omit<RoutineGroup, 'group'>

interface BuilderDay {
  day: number
  name: string
  exercises: BuilderExercise[]
  groups?: Record<string, GroupSettings>
}

const cloneGroups = (groups?: Record<string, GroupSettings>) =>
  groups && Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, { ...v }]))

interface RoutineBuilderProps {
  exercises: ExerciseOption[]
  routine?: {
    id: string
    name: string
    description: string | null
    structure: RoutineStructure
  }
  /** Personalized routine: saved for this athlete and assigned right away */
  athlete?: { id: string; full_name: string | null }
  templates?: RoutineTemplate[]
}

type Goal = NonNullable<RoutineStructure['goal']>

const PROGRESSIONS: Record<RoutineStructure['progression'], string> = {
  linear: 'Lineal',
  undulating: 'Ondulante (DUP)',
  block: 'Por bloques',
  conjugate: 'Conjugado',
  custom: 'Personalizada',
}

const DAY_NUMBERS = WEEKDAYS.map(w => w.day)

const sortDays = (days: BuilderDay[]) => [...days].sort((a, b) => a.day - b.day)

// Category for exercises created by typing a new name
function guessCategory(exerciseName: string): CreateExerciseInput['category'] {
  const n = exerciseName.toLowerCase()
  if (n.includes('sentadilla') || n.includes('squat')) return 'squat'
  if (n.includes('peso muerto') || n.includes('deadlift')) return 'deadlift'
  if (n.includes('banca') || n.includes('bench')) return 'bench'
  return 'accessory'
}

const emptyExercise = (loadType: LoadType = 'kg'): BuilderExercise => ({ exercise_id: '', sets: 3, repsPerSet: ['10', '10', '10'], isTimed: false, load_type: loadType })

// Ajusta la lista de reps por serie a `n` series (las nuevas copian la última)
const resizeRepsPerSet = (list: string[], n: number) => Array.from({ length: n }, (_, i) => list[i] ?? list.at(-1) ?? '')

const isValidSetReps = (v: string) => /^\d+$/.test(v.trim()) && Number(v) >= 1 && Number(v) <= 50

// Resumen de una línea para la vista compacta en celular: "3×10 · 60 kg · RPE 8 · 1:30"
function exerciseSummary(ex: BuilderExercise): string {
  const reps = ex.isTimed
    ? `${ex.duration_seconds ?? '?'} s`
    : ex.repsPerSet.every(r => r === ex.repsPerSet[0])
      ? `${ex.repsPerSet[0] || '?'}${ex.repsMax ? `-${ex.repsMax}` : ''}`
      : ex.repsPerSet.map(r => r || '?').join('/')
  const rest = ex.rest_seconds ? `${Math.floor(ex.rest_seconds / 60)}:${String(ex.rest_seconds % 60).padStart(2, '0')}` : null
  return [
    `${ex.sets || '?'}×${reps}`,
    ex.load_value != null ? `${ex.load_value}${ex.load_type === 'kg' ? ' kg' : '%'}` : null,
    ex.rpe_target ? `RPE ${ex.rpe_target}` : null,
    rest,
  ].filter(Boolean).join(' · ')
}

function toBuilderDays(schedule: RoutineStructure['schedule']): BuilderDay[] {
  return schedule.map(d => ({
    day: d.day,
    name: d.name,
    exercises: [...d.exercises]
      .sort((a, b) => a.order - b.order)
      .map(e => ({
        exercise_id: e.exercise_id,
        sets: e.sets,
        repsPerSet: e.reps_per_set?.length
          ? resizeRepsPerSet(e.reps_per_set.map(String), e.sets)
          : Array.from({ length: e.sets }, () => String(e.reps ?? 10)),
        repsMax: e.reps_max && e.reps !== undefined && e.reps_max > e.reps ? e.reps_max : undefined,
        isTimed: e.duration_seconds !== undefined,
        duration_seconds: e.duration_seconds,
        ...parseLoad(e),
        rpe_target: e.rpe_target,
        rest_seconds: e.rest_seconds,
        note: e.note,
        group: e.group,
      })),
    groups: d.groups && Object.fromEntries(d.groups.map(({ group, ...rest }) => [group, rest])),
  }))
}

const cloneDays = (days: BuilderDay[]) => days.map(d => ({ ...d, exercises: d.exercises.map(e => ({ ...e })), groups: cloneGroups(d.groups) }))

// Every week explicit in the builder (weeks without a plan repeat week 1)
function toBuilderWeeks(structure: RoutineStructure): BuilderDay[][] {
  return Array.from({ length: structure.weeks || 1 }, (_, i) => toBuilderDays(scheduleForWeek(structure, i + 1)))
}

// Reps por serie: si todas son iguales se guarda como reps simples (con el rango viejo si no se tocó)
function repsFields(ex: BuilderExercise): { reps: number; reps_max?: number; reps_per_set?: number[] } {
  const list = ex.repsPerSet.map(Number)
  if (!list.every(r => r === list[0])) return { reps: list[0], reps_per_set: list }
  return ex.repsMax && ex.repsMax > list[0] ? { reps: list[0], reps_max: ex.repsMax } : { reps: list[0] }
}

function toStructureSchedule(days: BuilderDay[]): RoutineStructure['schedule'] {
  return sortDays(days).map(d => ({
    day: d.day,
    name: d.name.trim() || weekdayName(d.day),
    exercises: d.exercises.map((ex, order) => ({
      exercise_id: ex.exercise_id,
      sets: ex.sets,
      ...(ex.isTimed ? { duration_seconds: ex.duration_seconds! } : repsFields(ex)),
      // intensity = readable text the athlete pages display
      ...(ex.load_value !== undefined && {
        load_type: ex.load_type,
        load_value: ex.load_value,
        intensity: formatLoad(ex.load_type, ex.load_value),
      }),
      ...(ex.rpe_target !== undefined && { rpe_target: ex.rpe_target }),
      ...(ex.rest_seconds !== undefined && { rest_seconds: ex.rest_seconds }),
      ...(ex.note?.trim() && { note: ex.note.trim() }),
      ...(ex.group && { group: ex.group }),
      order,
    })),
    ...(() => {
      const used = new Set(d.exercises.map(e => e.group).filter(Boolean))
      const groups = Object.entries(d.groups ?? {})
        .filter(([g, s]) => used.has(g) && (s.rest_seconds !== undefined || s.note?.trim()))
        .map(([group, s]) => ({
          group,
          rest_mode: s.rest_mode ?? 'round',
          ...(s.rest_seconds !== undefined && { rest_seconds: s.rest_seconds }),
          ...(s.note?.trim() && { note: s.note.trim() }),
        }))
      return groups.length ? { groups } : {}
    })(),
  }))
}

const formatLoad = (type: LoadType, value: number) => (type === 'kg' ? `${value} kg` : `${value}% RM`)

// Older routines only stored free text ("75% 1RM", "100 kg")
function parseLoad(e: RoutineStructure['schedule'][number]['exercises'][number]): Pick<BuilderExercise, 'load_type' | 'load_value'> {
  if (e.load_type) return { load_type: e.load_type, load_value: e.load_value }
  const match = e.intensity?.match(/(\d+(?:[.,]\d+)?)\s*(%|kg)/i)
  if (!match) return { load_type: 'kg' }
  return {
    load_type: match[2] === '%' ? 'percent' : 'kg',
    load_value: Number(match[1].replace(',', '.')),
  }
}

const parseOptionalNumber = (value: string) => (value === '' ? undefined : Number(value))

export function RoutineBuilder({ exercises: initialExercises, routine, athlete, templates = [] }: RoutineBuilderProps) {
  const router = useRouter()
  const initial = routine?.structure
  const athleteName = athlete?.full_name || undefined

  // New routines first pick a starting point (blank, preset or own template)
  const [started, setStarted] = useState(!!routine)
  const [name, setName] = useState(routine?.name ?? '')
  const [description, setDescription] = useState(routine?.description ?? '')
  const [goal, setGoal] = useState<Goal | undefined>(initial?.goal)
  const [progression, setProgression] = useState<RoutineStructure['progression']>(initial?.progression ?? 'linear')
  const [deloadWeeks, setDeloadWeeks] = useState(initial?.deload_weeks?.join(', ') ?? '')
  // One schedule per week; training days are the same in every week
  const [weeksData, setWeeksData] = useState<BuilderDay[][]>(initial ? toBuilderWeeks(initial) : [[]])
  const [currentWeek, setCurrentWeek] = useState(() => (initial ? Math.max(toBuilderWeeks(initial).length - 1, 0) : 0))
  const [saving, setSaving] = useState(false)
  const [exercises, setExercises] = useState(initialExercises)
  // En celular cada ejercicio se muestra como resumen y se abre de a uno ("día-ejercicio")
  const [openExercise, setOpenExercise] = useState<string | null>(null)

  const weeks = weeksData.length
  const schedule = weeksData[currentWeek] ?? []

  const weeksScrollRef = useRef<HTMLDivElement>(null)
  const [weeksFade, setWeeksFade] = useState({ left: false, right: false })
  const hasSchedule = schedule.length > 0

  useEffect(() => {
    const el = weeksScrollRef.current
    if (!el) return
    const update = () => {
      const left = el.scrollLeft > 4
      const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4
      setWeeksFade(prev => (prev.left === left && prev.right === right ? prev : { left, right }))
    }
    el.children[currentWeek]?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' })
    update()
    el.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      el.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [currentWeek, weeks, hasSchedule])

  const weeksMask = weeksFade.left || weeksFade.right
    ? `linear-gradient(to right, ${weeksFade.left ? 'transparent, black 28px' : 'black, black'}, ${weeksFade.right ? 'black calc(100% - 28px), transparent' : 'black, black'})`
    : undefined

  // Edits apply to the week being viewed
  function setSchedule(updater: (prev: BuilderDay[]) => BuilderDay[]) {
    setWeeksData(prev => prev.map((w, i) => (i === currentWeek ? updater(w) : w)))
  }

  // Structural changes (which weekdays) apply to every week
  function setAllWeeks(updater: (prev: BuilderDay[], weekIndex: number) => BuilderDay[]) {
    setWeeksData(prev => prev.map((w, i) => sortDays(updater(w, i))))
  }

  function start(choice: StartChoice) {
    setName(choice.name)
    setDescription(choice.description)
    if (choice.structure) {
      setGoal(choice.structure.goal)
      setProgression(choice.structure.progression)
      setDeloadWeeks(choice.structure.deload_weeks?.join(', ') ?? '')
      setWeeksData(toBuilderWeeks(choice.structure))
    } else {
      setWeeksData([[]])
    }
    setCurrentWeek(0)
    setStarted(true)
    window.scrollTo({ top: 0 })
  }

  // --- Weeks ---

  function duplicateWeekToNext() {
    const copy = cloneDays(schedule)
    const nextIndex = currentWeek + 1
    if (nextIndex < weeks) {
      if (!confirm(`¿Reemplazar la semana ${nextIndex + 1} con una copia de la semana ${currentWeek + 1}?`)) return
      setWeeksData(prev => prev.map((w, i) => (i === nextIndex ? copy : w)))
    } else {
      if (weeks >= 52) {
        toast.error('Máximo 52 semanas')
        return
      }
      setWeeksData(prev => [...prev, copy])
    }
    setCurrentWeek(nextIndex)
    toast.success(`Semana ${currentWeek + 1} copiada a la semana ${nextIndex + 1}. Ahora ajusta lo que cambie.`)
  }

  function copyWeekToRemaining() {
    const remaining = weeks - currentWeek - 1
    if (remaining <= 0) return
    if (!confirm(`¿Copiar la semana ${currentWeek + 1} a las ${remaining} semanas siguientes? Se reemplaza su contenido.`)) return
    setWeeksData(prev => prev.map((w, i) => (i > currentWeek ? cloneDays(schedule) : w)))
    toast.success(`Copiada a las semanas ${currentWeek + 2} a ${weeks}`)
  }

  function removeWeek() {
    if (weeks === 1) return
    if (!confirm(`¿Eliminar la semana ${currentWeek + 1}?`)) return
    setWeeksData(prev => prev.filter((_, i) => i !== currentWeek))
    setCurrentWeek(i => Math.max(0, i - 1))
  }

  // --- Days ---

  function updateDay(index: number, patch: Partial<BuilderDay>) {
    const fromDay = schedule[index].day
    if (patch.day !== undefined && patch.day !== fromDay) {
      // Moving a weekday moves it in every week
      const toDay = patch.day
      setAllWeeks(w => w.map(d => (d.day === fromDay ? { ...d, day: toDay } : d)))
      return
    }
    setSchedule(prev => prev.map((d, i) => (i === index ? { ...d, ...patch } : d)))
  }

  // Weekday chips: tapping a day adds or removes its session (in every week)
  function toggleWeekday(day: number) {
    const existing = schedule.find(d => d.day === day)
    if (!existing) {
      setAllWeeks(w => [...w, { day, name: '', exercises: [emptyExercise()] }])
      return
    }
    const hasContent = weeksData.some(w => w.find(d => d.day === day)?.exercises.some(e => e.exercise_id))
    if (hasContent && !confirm(`¿Quitar el ${weekdayName(day)} y sus ejercicios de todas las semanas?`)) return
    setAllWeeks(w => w.filter(d => d.day !== day))
  }

  function removeDay(index: number) {
    toggleWeekday(schedule[index].day)
  }

  // Intercambia qué ejercicios caen en qué día, en todas las semanas (ej:
  // lo de lunes pasa a ser de viernes y viceversa)
  function swapDays(dayA: number, dayB: number) {
    setAllWeeks(w => w.map(d => (d.day === dayA ? { ...d, day: dayB } : d.day === dayB ? { ...d, day: dayA } : d)))
  }

  function duplicateDay(index: number) {
    const sourceDay = schedule[index].day
    const used = new Set(schedule.map(d => d.day))
    const next = [...DAY_NUMBERS.filter(n => n > sourceDay), ...DAY_NUMBERS].find(n => !used.has(n))
    if (!next) {
      toast.error('Ya entrena los 7 días')
      return
    }
    // Each week gets a copy of its own version of the source day
    setAllWeeks(w => {
      const source = w.find(d => d.day === sourceDay)
      return source ? [...w, { day: next, name: source.name, exercises: source.exercises.map(e => ({ ...e })), groups: cloneGroups(source.groups) }] : w
    })
    toast.success(`Copiado al ${weekdayName(next)}`)
  }

  async function createExerciseInline(exerciseName: string): Promise<ExerciseOption | null> {
    const result = await createExercise({ name: exerciseName, category: guessCategory(exerciseName) })
    if (result.error || !result.exercise) {
      toast.error(result.error ?? 'No se pudo crear el ejercicio')
      return null
    }
    setExercises(prev => [...prev, result.exercise].sort((a, b) => a.name.localeCompare(b.name)))
    toast.success(`"${result.exercise.name}" agregado a tus ejercicios`)
    return result.exercise
  }

  // El link de video vive en el ejercicio del catálogo, no en esta
  // prescripción puntual — se guarda solo y se repite donde sea que se use.
  async function saveExerciseVideo(exerciseId: string, url: string) {
    const result = await updateExerciseVideo(exerciseId, url)
    if (result.error) {
      toast.error(result.error)
      return
    }
    setExercises(prev => prev.map(e => (e.id === exerciseId ? { ...e, video_url: result.video_url } : e)))
    toast.success(result.video_url ? 'Video guardado' : 'Video quitado')
  }

  function updateGroup(dayIndex: number, group: string, patch: Partial<GroupSettings>) {
    setSchedule(prev =>
      prev.map((d, i) => (i === dayIndex ? { ...d, groups: { ...d.groups, [group]: { ...d.groups?.[group], ...patch } } } : d))
    )
  }

  function updateExercise(dayIndex: number, exIndex: number, patch: Partial<BuilderExercise>) {
    setSchedule(prev =>
      prev.map((d, i) =>
        i === dayIndex
          ? {
              ...d,
              exercises: d.exercises.map((e, j) => {
                if (j !== exIndex) return e
                const next = { ...e, ...patch }
                // Cambió la cantidad de series: acompaña la lista de reps por serie
                if (patch.sets !== undefined && patch.sets >= 1 && patch.sets <= 20) {
                  next.repsPerSet = resizeRepsPerSet(next.repsPerSet, patch.sets)
                }
                return next
              }),
            }
          : d
      )
    )
  }

  function addExercise(dayIndex: number) {
    setSchedule(prev =>
      prev.map((d, i) =>
        i === dayIndex ? { ...d, exercises: [...d.exercises, emptyExercise(d.exercises.at(-1)?.load_type)] } : d
      )
    )
  }

  function removeExercise(dayIndex: number, exIndex: number) {
    setSchedule(prev =>
      prev.map((d, i) => {
        if (i !== dayIndex) return d
        const rest = d.exercises.filter((_, j) => j !== exIndex)
        const group = d.exercises[exIndex].group
        // Un grupo de uno solo deja de ser grupo
        const alone = group && rest.filter(e => e.group === group).length === 1
        return { ...d, exercises: alone ? rest.map(e => (e.group === group ? { ...e, group: undefined } : e)) : rest }
      })
    )
  }

  function addCombinedExercise(dayIndex: number, exIndex: number) {
    setSchedule(prev =>
      prev.map((d, i) => {
        if (i !== dayIndex) return d
        const source = d.exercises[exIndex]
        const used = new Set(d.exercises.map(e => e.group).filter(Boolean))
        const group = source.group ?? [...GROUP_LETTERS].find(l => !used.has(l))
        const exercises = d.exercises.map((e, j) => (j === exIndex ? { ...e, group } : e))
        const lastMember = exercises.reduce((last, e, j) => (e.group === group ? j : last), exIndex)
        exercises.splice(lastMember + 1, 0, { ...emptyExercise(source.load_type), group })
        return { ...d, exercises }
      })
    )
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()

    if (weeksData[0].length === 0) {
      toast.error('Elige al menos un día de entrenamiento')
      return
    }
    // Validate every week, pointing at the first problem
    for (const [w, days] of weeksData.entries()) {
      const where = weeks > 1 ? ` (semana ${w + 1})` : ''
      const all = days.flatMap(d => d.exercises)
      if (all.some(ex => !ex.exercise_id)) {
        setCurrentWeek(w)
        toast.error(`Elige un ejercicio en cada recuadro${where}`)
        return
      }
      if (all.some(ex => ex.load_type === 'percent' && (ex.load_value ?? 0) > 110)) {
        setCurrentWeek(w)
        toast.error(`El % de RM no puede superar 110%${where}`)
        return
      }
      const badPerSet = all.find(
        ex => !ex.isTimed && (ex.repsPerSet.length !== ex.sets || !ex.repsPerSet.every(isValidSetReps))
      )
      if (badPerSet) {
        setCurrentWeek(w)
        toast.error(`Completá las reps de cada serie con un número de 1 a 50${where}`)
        return
      }
      const badDuration = all.find(ex => ex.isTimed && !(ex.duration_seconds! > 0))
      if (badDuration) {
        setCurrentWeek(w)
        toast.error(`Poné una duración válida${where}`)
        return
      }
    }

    const deload = deloadWeeks
      .split(',')
      .map(s => s.trim())
      .filter(Boolean)
      .map(Number)

    const weekSchedules = weeksData.map(toStructureSchedule)
    const base = JSON.stringify(weekSchedules[0])
    const weekPlans = weekSchedules
      .map((schedule, i) => ({ week: i + 1, schedule }))
      .filter(p => p.week > 1 && JSON.stringify(p.schedule) !== base)

    const structure = {
      name: name.trim(),
      weeks,
      progression,
      ...(goal && { goal }),
      schedule: weekSchedules[0],
      ...(weekPlans.length > 0 && { week_plans: weekPlans }),
      ...(deload.length > 0 && { deload_weeks: deload }),
    }

    const validation = routineStructureSchema.safeParse(structure)
    if (!validation.success) {
      const issue = validation.error.issues[0]
      toast.error(`${issue.path.join(' › ')}: ${issue.message}`)
      return
    }
    if (deload.some(w => w > weeks)) {
      toast.error('Las semanas de descarga no pueden superar la duración del programa')
      return
    }

    const formData = new FormData()
    formData.set('name', structure.name)
    formData.set('description', description.trim())
    formData.set('structure', JSON.stringify(validation.data))
    if (athlete && !routine) formData.set('athlete_id', athlete.id)

    setSaving(true)
    const result = routine ? await updateRoutine(routine.id, formData) : await createRoutine(formData)
    setSaving(false)

    if (result.error) {
      toast.error(result.error)
      return
    }

    if (athlete && !routine) {
      toast.success(`Rutina asignada a ${athleteName ?? 'tu alumno'}. Ya la ve en su app.`)
      router.push('/coach/athletes')
    } else if (routine) {
      // Editar se queda acá — el coach suele seguir ajustando después de guardar
      toast.success('Rutina actualizada')
      router.refresh()
    } else {
      toast.success('Plantilla creada')
      router.push('/coach/routines')
    }
  }

  if (!started) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <Link href={athlete ? '/coach/athletes' : '/coach/routines'} className="text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight text-foreground">{athlete ? `Rutina para ${athleteName ?? 'tu alumno'}` : 'Nueva Plantilla'}</h1>
            <p className="text-muted-foreground mt-1">
              {athlete ? 'Personalizada solo para este alumno.' : 'Una plantilla la puedes reutilizar con varios alumnos.'}
            </p>
          </div>
        </div>
        <RoutineStartPicker exercises={exercises} templates={templates} athleteName={athleteName} onPick={start} />
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link href={athlete && !routine ? '/coach/athletes' : '/coach/routines'} className="text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight text-foreground">
              {routine ? 'Editar Rutina' : athlete ? `Rutina para ${athleteName ?? 'tu alumno'}` : 'Nueva Plantilla'}
            </h1>
            <p className="text-muted-foreground mt-1">
              {athlete && !routine ? 'Al guardar, se le asigna y la ve en su app.' : 'Días, ejercicios, series, reps y cargas.'}
            </p>
          </div>
        </div>
        {schedule.length === 0 && (
          <Button type="submit" disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {saving ? 'Guardando...' : athlete && !routine ? 'Guardar y asignar' : 'Guardar rutina'}
          </Button>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>General</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Objetivo</Label>
            <div className="flex flex-wrap gap-2">
              {(Object.entries(ROUTINE_GOALS) as [Goal, string][]).map(([value, label]) => (
                <Button
                  key={value}
                  type="button"
                  size="sm"
                  variant={goal === value ? 'default' : 'outline'}
                  onClick={() => setGoal(goal === value ? undefined : value)}
                >
                  {label}
                </Button>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="name">Nombre</Label>
            <Input id="name" value={name} onChange={e => setName(e.target.value)} placeholder="Ej: Hipertrofia 3 días" required maxLength={100} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="description">Notas para el alumno</Label>
            <Textarea id="description" value={description} onChange={e => setDescription(e.target.value)} placeholder="Objetivo, cómo progresar las cargas, calentamiento..." maxLength={1000} />
          </div>
          <details className="rounded-lg border p-3 text-sm">
            <summary className="cursor-pointer font-medium text-muted-foreground">Opciones avanzadas</summary>
            <div className="mt-3 grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label>Tipo de progresión</Label>
                <Select
                  value={progression}
                  onValueChange={v => v && setProgression(v as RoutineStructure['progression'])}
                  items={PROGRESSIONS}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(PROGRESSIONS).map(([value, label]) => (
                      <SelectItem key={value} value={value}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="deload">Semanas de descarga</Label>
                <Input id="deload" value={deloadWeeks} onChange={e => setDeloadWeeks(e.target.value)} placeholder="Ej: 4, 8" />
              </div>
            </div>
          </details>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>¿Qué días entrena?</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="flex flex-wrap gap-2">
            {WEEKDAYS.map(w => {
              const on = schedule.some(d => d.day === w.day)
              return (
                <button
                  key={w.day}
                  type="button"
                  onClick={() => toggleWeekday(w.day)}
                  aria-pressed={on}
                  className={cn(
                    'h-11 min-w-11 rounded-full border px-3 text-sm font-medium transition-colors',
                    on ? 'border-primary bg-primary text-primary-foreground' : 'bg-card text-muted-foreground hover:bg-muted'
                  )}
                >
                  <span className="sm:hidden">{w.short}</span>
                  <span className="hidden sm:inline">{w.name}</span>
                </button>
              )
            })}
          </div>
          <p className="text-sm text-muted-foreground">
            {schedule.length === 0
              ? 'Toca los días en que entrena el alumno.'
              : `${schedule.length} ${schedule.length === 1 ? 'día' : 'días'} por semana. Toca un día para agregarlo o quitarlo.`}
          </p>
        </CardContent>
      </Card>

      {schedule.length > 0 && (
        <Card className="sticky top-16 z-30 gap-0 border-primary/30 py-2 shadow-sm">
          <CardContent className="flex items-center gap-2 px-3">
            <div
              ref={weeksScrollRef}
              className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              style={{ maskImage: weeksMask, WebkitMaskImage: weeksMask }}
            >
              {weeksData.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setCurrentWeek(i)}
                  className={cn(
                    'shrink-0 rounded-full border px-2.5 py-1 text-sm font-medium transition-colors',
                    i === currentWeek ? 'border-primary bg-primary text-primary-foreground' : 'bg-card text-muted-foreground hover:bg-muted'
                  )}
                >
                  <span className="sm:hidden">Sem {i + 1}</span>
                  <span className="hidden sm:inline">Semana {i + 1}</span>
                </button>
              ))}
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button type="button" variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label="Acciones de la semana" />}>
                <MoreHorizontal className="h-4 w-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuItem onClick={duplicateWeekToNext}>
                  <Copy className="mr-2 h-4 w-4" />
                  Duplicar semana {currentWeek + 1} → {currentWeek + 2}
                </DropdownMenuItem>
                {currentWeek < weeks - 1 && (
                  <DropdownMenuItem onClick={copyWeekToRemaining}>
                    <Copy className="mr-2 h-4 w-4" />
                    Copiar a todas las siguientes
                  </DropdownMenuItem>
                )}
                {weeks > 1 && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem className="text-destructive" onClick={removeWeek}>
                      <Trash2 className="mr-2 h-4 w-4" />
                      Eliminar semana {currentWeek + 1}
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
            <Button type="submit" size="sm" className="shrink-0" disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              <span className="sm:hidden">{saving ? 'Guardando…' : 'Guardar'}</span>
              <span className="hidden sm:inline">{saving ? 'Guardando...' : athlete && !routine ? 'Guardar y asignar' : 'Guardar rutina'}</span>
            </Button>
          </CardContent>
        </Card>
      )}

      {schedule.map((day, dayIndex) => (
        <Card key={day.day} className={DAY_BG[day.day] ?? 'bg-muted/40'}>
          <CardHeader>
            <div className="flex flex-wrap items-center gap-3">
              <CardTitle className="text-xl">{weekdayName(day.day)}</CardTitle>
              <Input
                value={day.name}
                onChange={e => updateDay(dayIndex, { name: e.target.value })}
                placeholder="Enfoque del día (ej: Pecho y tríceps)"
                aria-label={`Enfoque del ${weekdayName(day.day)}`}
                className="max-w-xs"
                maxLength={50}
              />
              <div className="ml-auto flex items-center gap-1">
                <Select
                  value={String(day.day)}
                  onValueChange={v => {
                    if (!v || Number(v) === day.day) return
                    const targetDay = Number(v)
                    const occupied = schedule.find(d => d.day === targetDay)
                    if (occupied) {
                      if (!confirm(`¿Intercambiar ${weekdayName(day.day)} con ${weekdayName(targetDay)}? Se cambia en todas las semanas.`)) return
                      swapDays(day.day, targetDay)
                      toast.success(`${weekdayName(day.day)} y ${weekdayName(targetDay)} intercambiados`)
                      return
                    }
                    updateDay(dayIndex, { day: targetDay })
                  }}
                  items={Object.fromEntries(WEEKDAYS.map(w => [String(w.day), 'Mover o intercambiar']))}
                >
                  <SelectTrigger className="w-auto text-muted-foreground" aria-label="Mover o intercambiar día">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {WEEKDAYS.map(w => {
                      const occupiedByOther = w.day !== day.day && schedule.some(d => d.day === w.day)
                      return (
                        <SelectItem key={w.day} value={String(w.day)}>
                          {w.name}
                          {occupiedByOther ? ' (intercambiar)' : ''}
                        </SelectItem>
                      )
                    })}
                  </SelectContent>
                </Select>
                <Button type="button" variant="ghost" size="sm" className="text-muted-foreground" onClick={() => duplicateDay(dayIndex)} disabled={schedule.length >= 7}>
                  <Copy className="h-4 w-4" />
                  Duplicar
                </Button>
                <Button type="button" variant="ghost" size="icon" className="text-destructive" onClick={() => removeDay(dayIndex)} aria-label={`Quitar ${weekdayName(day.day)}`}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {day.exercises.map((ex, exIndex) => (
              <Fragment key={exIndex}>
              {ex.group && day.exercises[exIndex - 1]?.group !== ex.group && (() => {
                const settings = day.groups?.[ex.group] ?? {}
                const mode = settings.rest_mode ?? 'round'
                return (
                  <div className="space-y-2 rounded-xl border-2 border-dashed border-primary/40 p-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                      {groupTitle(day.exercises.filter(e => e.group === ex.group).length, mode)} {ex.group} · configuración del bloque
                    </p>
                    <div className="flex flex-wrap items-end gap-3">
                      <div className="space-y-1">
                        <Label className="text-xs text-muted-foreground">Descanso del bloque</Label>
                        <div className="flex">
                          <Button type="button" size="sm" variant={mode === 'between' ? 'default' : 'outline'} className="rounded-r-none" onClick={() => updateGroup(dayIndex, ex.group!, { rest_mode: 'between' })}>
                            Entre ejercicios
                          </Button>
                          <Button type="button" size="sm" variant={mode === 'round' ? 'default' : 'outline'} className="rounded-l-none border-l-0" onClick={() => updateGroup(dayIndex, ex.group!, { rest_mode: 'round' })}>
                            Al terminar cada vuelta
                          </Button>
                        </div>
                      </div>
                      <div className="w-36 space-y-1">
                        <Label className="text-xs text-muted-foreground">Tiempo</Label>
                        <RestInput value={settings.rest_seconds} onChange={rest_seconds => updateGroup(dayIndex, ex.group!, { rest_seconds })} />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs text-muted-foreground">Comentario del bloque <span className="text-muted-foreground">(opcional)</span></Label>
                      <NoteInput
                        value={settings.note ?? ''}
                        onChange={note => updateGroup(dayIndex, ex.group!, { note })}
                        placeholder="ej: hacer los ejercicios seguidos, sin pausa"
                        maxLength={300}
                      />
                    </div>
                  </div>
                )
              })()}
              <div className="rounded-xl border border-l-4 border-l-primary bg-primary/10 p-3">
                <div className="flex items-end gap-2">
                  <div className="flex-1 space-y-1">
                    <Label className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary font-mono text-[11px] font-semibold text-primary-foreground">
                        {exIndex + 1}
                      </span>
                      Ejercicio
                      {ex.group && (
                        <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-semibold text-primary">
                          {groupTitle(day.exercises.filter(e => e.group === ex.group).length, day.groups?.[ex.group]?.rest_mode)} {ex.group}
                        </span>
                      )}
                    </Label>
                    <ExerciseCombobox
                      exercises={exercises}
                      value={ex.exercise_id}
                      onChange={id => updateExercise(dayIndex, exIndex, { exercise_id: id })}
                      onCreate={createExerciseInline}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-muted-foreground"
                    onClick={() => addCombinedExercise(dayIndex, exIndex)}
                    title="Agregar otro ejercicio combinado (superserie, triserie, circuito)"
                  >
                    <Plus className="h-4 w-4" />
                    Combinar
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="text-muted-foreground hover:text-destructive"
                    onClick={() => removeExercise(dayIndex, exIndex)}
                    disabled={day.exercises.length === 1}
                    aria-label="Quitar ejercicio"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
                <button
                  type="button"
                  aria-expanded={openExercise === `${dayIndex}-${exIndex}`}
                  onClick={() => setOpenExercise(k => (k === `${dayIndex}-${exIndex}` ? null : `${dayIndex}-${exIndex}`))}
                  className="mt-2 flex min-h-10 w-full items-center justify-between gap-2 rounded-md bg-background/60 px-3 py-2 text-left text-sm sm:hidden"
                >
                  <span className="font-mono tabular-nums text-foreground">{exerciseSummary(ex)}</span>
                  <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-primary">
                    {openExercise === `${dayIndex}-${exIndex}` ? 'Cerrar' : 'Editar'}
                    <ChevronDown className={cn('h-4 w-4 transition-transform', openExercise === `${dayIndex}-${exIndex}` && 'rotate-180')} />
                  </span>
                </button>
                <div className={cn(openExercise === `${dayIndex}-${exIndex}` ? 'block' : 'hidden', 'sm:block')}>
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Series</Label>
                    <Input
                      type="number" min={1} max={20} placeholder="ej: 4"
                      value={ex.sets}
                      onChange={e => updateExercise(dayIndex, exIndex, { sets: Number(e.target.value) })}
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <Label className="text-xs text-muted-foreground">{ex.isTimed ? 'Duración (seg)' : 'Repeticiones'}</Label>
                      <button
                        type="button"
                        className="text-[11px] text-muted-foreground underline underline-offset-2 hover:text-foreground"
                        onClick={() => updateExercise(dayIndex, exIndex, { isTimed: !ex.isTimed })}
                      >
                        {ex.isTimed ? 'usar reps' : 'usar tiempo'}
                      </button>
                    </div>
                    {ex.isTimed ? (
                      <Input
                        type="number" min={1} max={3600} placeholder="ej: 30"
                        value={ex.duration_seconds ?? ''}
                        onChange={e => updateExercise(dayIndex, exIndex, { duration_seconds: parseOptionalNumber(e.target.value) })}
                      />
                    ) : (
                      // Atajo: escribir acá completa todas las series con el mismo número
                      <Input
                        type="number" inputMode="numeric" min={1} max={50}
                        aria-label="Reps para todas las series"
                        placeholder={ex.repsPerSet.every(r => r === ex.repsPerSet[0]) ? 'todas' : 'varía'}
                        className="text-center"
                        value={ex.repsPerSet.every(r => r === ex.repsPerSet[0]) ? ex.repsPerSet[0] : ''}
                        onChange={e => {
                          const reps = e.target.value.replace(/\D/g, '').slice(0, 2)
                          const n = ex.sets >= 1 && ex.sets <= 20 ? ex.sets : ex.repsPerSet.length
                          updateExercise(dayIndex, exIndex, { repsPerSet: Array.from({ length: n }, () => reps), repsMax: undefined })
                        }}
                      />
                    )}
                  </div>
                  <div className="col-span-2 space-y-1 sm:col-span-1">
                    <Label className="text-xs text-muted-foreground">Peso <span className="text-muted-foreground">(opcional)</span></Label>
                    <div className="flex">
                      <Input
                        className="rounded-r-none"
                        type="number" min={0} step={ex.load_type === 'kg' ? 0.1 : 1}
                        onKeyDown={blockNonNumericKey}
                        placeholder={ex.load_type === 'kg' ? 'ej: 60' : 'ej: 75'}
                        value={ex.load_value ?? ''}
                        onChange={e => updateExercise(dayIndex, exIndex, { load_value: parseOptionalNumber(e.target.value) })}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        className="w-16 shrink-0 rounded-l-none border-l-0"
                        onClick={() => updateExercise(dayIndex, exIndex, { load_type: ex.load_type === 'kg' ? 'percent' : 'kg' })}
                        title="Cambiar entre kilos y % del máximo (RM)"
                      >
                        {ex.load_type === 'kg' ? 'kg' : '% RM'}
                      </Button>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground" title="Esfuerzo percibido: 10 = al fallo, 8 = le quedan 2 reps">
                      RPE / esfuerzo <span className="text-muted-foreground">(1-10)</span>
                    </Label>
                    <Input
                      type="number" min={1} max={10} step={0.5} placeholder="ej: 8"
                      value={ex.rpe_target ?? ''}
                      onChange={e => updateExercise(dayIndex, exIndex, { rpe_target: parseOptionalNumber(e.target.value) })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Descanso</Label>
                    <RestInput value={ex.rest_seconds} onChange={rest_seconds => updateExercise(dayIndex, exIndex, { rest_seconds })} />
                  </div>
                </div>
                {!ex.isTimed && (
                  <div className="mt-3 rounded-md border bg-muted/30 p-2 animate-in fade-in slide-in-from-top-1 duration-200">
                    <Label className="text-xs text-muted-foreground">
                      Reps de cada serie
                      {ex.repsMax && <span className="font-normal text-muted-foreground/80"> · rango anterior {ex.repsPerSet[0]}-{ex.repsMax} (se mantiene si no lo cambiás)</span>}
                    </Label>
                    <div className="mt-1.5 flex flex-wrap gap-2">
                      {ex.repsPerSet.map((value, setIndex) => (
                        <div key={setIndex} className="flex flex-col items-center gap-0.5">
                          <span className="text-[11px] text-muted-foreground">S{setIndex + 1}</span>
                          <Input
                            type="number" inputMode="numeric" min={1} max={50}
                            aria-label={`Reps de la serie ${setIndex + 1}`}
                            className={cn('h-9 w-14 px-1 text-center', value && !isValidSetReps(value) && 'border-destructive')}
                            value={value}
                            onChange={e => {
                              const reps = e.target.value.replace(/\D/g, '').slice(0, 2)
                              updateExercise(dayIndex, exIndex, {
                                repsPerSet: ex.repsPerSet.map((r, k) => (k === setIndex ? reps : r)),
                                repsMax: undefined,
                              })
                            }}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                <div className="mt-2 space-y-1">
                  <Label className="text-xs text-muted-foreground">Nota para el alumno <span className="text-muted-foreground">(opcional, ej: "codos pegados al cuerpo")</span></Label>
                  <NoteInput
                    value={ex.note ?? ''}
                    onChange={note => updateExercise(dayIndex, exIndex, { note })}
                    placeholder="Indicación técnica de este ejercicio"
                    maxLength={300}
                  />
                </div>
                {ex.exercise_id && (() => {
                  const catalogExercise = exercises.find(opt => opt.id === ex.exercise_id)
                  return (
                    <div className="mt-2 space-y-1">
                      <Label className="text-xs text-muted-foreground flex items-center gap-1">
                        <Video className="h-3 w-3" />
                        Link de video <span className="text-muted-foreground">(opcional, se guarda en el ejercicio — vale para todas las rutinas)</span>
                      </Label>
                      <div className="flex gap-2">
                        <Input
                          key={ex.exercise_id}
                          type="url"
                          defaultValue={catalogExercise?.video_url ?? ''}
                          placeholder="https://..."
                          onBlur={e => {
                            const url = e.target.value.trim()
                            if (url !== (catalogExercise?.video_url ?? '')) saveExerciseVideo(ex.exercise_id, url)
                          }}
                        />
                        {catalogExercise?.video_url && (
                          <Button type="button" variant="outline" size="icon" title="Ver video" nativeButton={false} render={<a href={catalogExercise.video_url} target="_blank" rel="noopener noreferrer" />}>
                            <ExternalLink className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </div>
                  )
                })()}
                </div>
              </div>
              </Fragment>
            ))}
            <Button type="button" variant="outline" size="sm" onClick={() => { addExercise(dayIndex); setOpenExercise(`${dayIndex}-${day.exercises.length}`) }}>
              <Plus className="h-4 w-4" />
              Agregar ejercicio al {weekdayName(day.day).toLowerCase()}
            </Button>
          </CardContent>
        </Card>
      ))}

      <div className="flex flex-wrap gap-3">
        <NewExerciseDialog
          onCreated={exercise =>
            setExercises(prev => [...prev, exercise].sort((a, b) => a.name.localeCompare(b.name)))
          }
        />
      </div>
    </form>
  )
}
