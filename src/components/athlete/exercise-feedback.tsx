'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { MessageSquare, Paperclip, Send, Loader2, CheckCircle2, Clock, Video, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { MediaGrid, type MediaItem } from '@/components/media-grid'
import { createClient } from '@/lib/supabase/client'
import { cn } from '@/lib/utils'
import { FEEDBACK_REASONS, SELECTABLE_FEEDBACK_REASONS, type FeedbackReason } from '@/lib/feedback-reason'
import {
  MEDIA_BUCKET,

  SIGNED_URL_TTL_SECONDS,
  buildMediaPath,
  formatBytes,
  getMediaType,
  signedUrlMap,
  type MediaType,
} from '@/lib/media'
import { compressMedia } from '@/lib/compress-media'

interface ExerciseFeedbackProps {
  athleteId: string
  athleteRoutineId: string
  exerciseId: string
  week: number
  day: number
  /** Hizo menos de lo indicado: muestra el selector rápido de motivo */
  partial?: boolean
}

interface Feedback {
  id: string
  note: string | null
  coach_reply: string | null
  reviewed_at: string | null
  reason: FeedbackReason | null
}

export function ExerciseFeedback({ athleteId, athleteRoutineId, exerciseId, week, day, partial }: ExerciseFeedbackProps) {
  const [supabase] = useState(() => createClient())
  const fileInput = useRef<HTMLInputElement>(null)

  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [media, setMedia] = useState<MediaItem[]>([])
  const [note, setNote] = useState('')
  const [reason, setReason] = useState<FeedbackReason | null>(null)
  const [files, setFiles] = useState<File[]>([])
  const [open, setOpen] = useState(false)
  const [progress, setProgress] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const fetchFeedback = useCallback(async () => {
    const { data: fb } = await supabase
      .from('exercise_feedback')
      .select('id, note, coach_reply, reviewed_at, reason')
      .eq('athlete_routine_id', athleteRoutineId)
      .eq('exercise_id', exerciseId)
      .eq('week', week)
      .eq('day', day)
      .maybeSingle()
    if (!fb) return { feedback: null, media: [] }

    const { data: allRows } = await supabase
      .from('exercise_media')
      .select('id, storage_path, media_type, deleted_at')
      .eq('feedback_id', fb.id)
      .order('created_at')
    const rows = allRows?.filter(r => !r.deleted_at)

    const paths = rows?.map(r => r.storage_path) ?? []
    const { data: signed } = paths.length
      ? await supabase.storage.from(MEDIA_BUCKET).createSignedUrls(paths, SIGNED_URL_TTL_SECONDS)
      : { data: [] }
    const urlByPath = signedUrlMap(signed)

    const media: MediaItem[] = (rows ?? []).map(r => ({
      id: r.id,
      storage_path: r.storage_path,
      media_type: r.media_type as MediaType,
      url: urlByPath.get(r.storage_path) ?? null,
    }))
    return { feedback: fb as Feedback, media }
  }, [supabase, athleteRoutineId, exerciseId, week, day])

  function applyFeedback({ feedback: fb, media: items }: Awaited<ReturnType<typeof fetchFeedback>>) {
    setFeedback(fb)
    setNote(fb?.note ?? '')
    setReason(fb?.reason ?? null)
    setMedia(items)
    if (fb) setOpen(true)
  }

  useEffect(() => {
    let cancelled = false
    fetchFeedback().then(result => {
      if (!cancelled) applyFeedback(result)
    })
    return () => {
      cancelled = true
    }
  }, [fetchFeedback])

  // Un solo video por ejercicio: elegir otro reemplaza al pendiente (y, al enviar, al ya enviado)
  function pickFiles(list: FileList | null) {
    const picked = Array.from(list ?? [])
    const valid = picked.filter(file => {
      if (!getMediaType(file)) {
        toast.error(`${file.name}: solo fotos o videos`)
        return false
      }
      return true
    })
    const videos = valid.filter(file => getMediaType(file) === 'video')
    if (videos.length > 1) toast.error('Un solo video por ejercicio: se usa el primero que elegiste')
    const video = videos[0]
    const photos = valid.filter(file => getMediaType(file) === 'image')
    setFiles(prev => [...prev.filter(file => !video || getMediaType(file) !== 'video'), ...photos, ...(video ? [video] : [])])
    if (fileInput.current) fileInput.current.value = ''
  }

  const sentVideo = media.some(m => m.media_type === 'video')
  const newVideo = files.some(file => getMediaType(file) === 'video')
  const dirty =
    !feedback || files.length > 0 || note.trim() !== (feedback.note ?? '') || reason !== feedback.reason

  // Comprimir y subir puede tardar: si sale de la pantalla se pierde el envío
  useEffect(() => {
    if (!progress) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [progress])

  async function submit() {
    if (!note.trim() && files.length === 0 && !reason) {
      toast.error('Escribe una observación, elegí un motivo o adjuntá una foto/video')
      return
    }

    setProgress('Guardando...')
    try {
      // Compress media before uploading
      const compressed: File[] = []
      for (const [i, file] of files.entries()) {
        const type = getMediaType(file)
        if (!type) { compressed.push(file); continue }
        try {
          const out = await compressMedia(file, type, (label, ratio) => {
            setProgress(`${label} (${i + 1}/${files.length}) ${Math.round(ratio * 100)}%`)
          })
          compressed.push(out)
        } catch {
          compressed.push(file)
        }
      }

      // New content goes back to "pending" so the coach sees it again
      setProgress('Guardando...')
      const { data: fb, error } = await supabase
        .from('exercise_feedback')
        .upsert(
          {
            athlete_id: athleteId,
            athlete_routine_id: athleteRoutineId,
            exercise_id: exerciseId,
            week,
            day,
            note: note.trim() || null,
            reason,
            reviewed_at: null,
          },
          { onConflict: 'athlete_routine_id,exercise_id,week,day' }
        )
        .select('id')
        .single()
      if (error) throw error

      // Solo se reemplaza el video ya enviado cuando viene uno nuevo; las fotos se suman
      const oldMedia = compressed.some(file => getMediaType(file) === 'video') ? media.filter(m => m.media_type === 'video') : []

      for (const [i, file] of compressed.entries()) {
        setProgress(`Subiendo ${i + 1} de ${compressed.length}...`)
        const path = buildMediaPath(athleteId, fb.id, file)
        const { error: uploadError } = await supabase.storage
          .from(MEDIA_BUCKET)
          .upload(path, file, { contentType: file.type })
        if (uploadError) throw new Error(`${file.name}: ${uploadError.message}`)

        const { error: rowError } = await supabase.from('exercise_media').insert({
          feedback_id: fb.id,
          athlete_id: athleteId,
          storage_path: path,
          media_type: getMediaType(file),
          size_bytes: file.size,
        })
        if (rowError) {
          await supabase.storage.from(MEDIA_BUCKET).remove([path])
          throw rowError
        }
      }

      if (oldMedia.length > 0) {
        await supabase.storage.from(MEDIA_BUCKET).remove(oldMedia.map(m => m.storage_path))
        await supabase.from('exercise_media').delete().in('id', oldMedia.map(m => m.id))
      }

      toast.success('Enviado a tu coach')
      setFiles([])
      applyFeedback(await fetchFeedback())
    } catch (error) {
      // Los errores de Supabase son objetos: sin serializar, la consola solo muestra "Object"
      console.error('Error in ExerciseFeedback submit:', error instanceof Error ? error : JSON.stringify(error))
      toast.error(`No se pudo enviar: ${(error as Error).message}`)
    } finally {
      setProgress(null)
    }
  }

  async function deleteMedia(item: MediaItem) {
    setDeletingId(item.id)
    const { error } = await supabase.storage.from(MEDIA_BUCKET).remove([item.storage_path])
    const { error: rowError } = error ? { error } : await supabase.from('exercise_media').delete().eq('id', item.id)
    setDeletingId(null)

    if (error || rowError) {
      toast.error('No se pudo eliminar el archivo')
      return
    }
    setMedia(prev => prev.filter(m => m.id !== item.id))
  }

  if (!open) {
    return (
      <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => setOpen(true)}>
        <Video className="mr-1 h-4 w-4" />
        Video o comentario para tu coach
      </Button>
    )
  }

  return (
    <div className="mt-4 space-y-3 rounded-lg border bg-muted/50 p-3">
      <div className="flex items-center justify-between">
        <p className="flex items-center gap-1 text-sm font-medium text-muted-foreground">
          <MessageSquare className="h-4 w-4" />
          Observaciones para tu coach
        </p>
        {feedback?.reviewed_at ? (
          <span className="flex items-center gap-1 text-xs text-success">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Revisado
          </span>
        ) : feedback && (
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <Clock className="h-3.5 w-3.5" />
            Enviado · tu coach todavía no lo vio
          </span>
        )}
      </div>

      {feedback?.coach_reply && (
        <div className="rounded-md border-l-4 border-primary bg-background p-2 text-sm">
          <p className="text-xs font-medium text-muted-foreground">Tu coach:</p>
          <p className="whitespace-pre-wrap text-foreground">{feedback.coach_reply}</p>
        </div>
      )}

      <MediaGrid items={media} onDelete={deleteMedia} deletingId={deletingId} />

      {partial && (
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">¿Por qué no lo completaste tal cual? (opcional)</p>
          <div className="flex flex-wrap gap-2">
            {SELECTABLE_FEEDBACK_REASONS.map(value => (
              <button
                key={value}
                type="button"
                onClick={() => setReason(prev => (prev === value ? null : value))}
                className={cn(
                  'rounded-full border px-3 py-1 text-sm font-medium transition-colors',
                  reason === value ? 'border-primary bg-primary text-primary-foreground' : 'bg-background text-muted-foreground hover:bg-muted'
                )}
              >
                {FEEDBACK_REASONS[value]}
              </button>
            ))}
          </div>
        </div>
      )}

      <Textarea
        value={note}
        onChange={e => setNote(e.target.value)}
        placeholder="¿Cómo se sintió? Dolor, técnica, dudas..."
        rows={2}
        className="bg-background text-sm"
        maxLength={2000}
      />

      {files.length > 0 && (
        <ul className="space-y-1 text-sm">
          {files.map((file, i) => (
            <li key={`${file.name}-${i}`} className="flex items-center justify-between rounded bg-background px-2 py-1">
              <span className="truncate">
                {file.name} <span className="text-muted-foreground">({formatBytes(file.size)})</span>
                {sentVideo && getMediaType(file) === 'video' && (
                  <span className="block text-xs text-warning-foreground">Reemplaza al video que ya enviaste (uno por ejercicio)</span>
                )}
              </span>
              <button
                type="button"
                onClick={() => setFiles(prev => prev.filter((_, j) => j !== i))}
                className="text-muted-foreground hover:text-destructive"
                aria-label={`Quitar ${file.name}`}
              >
                <X className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={fileInput}
          type="file"
          accept="image/*,video/*"
          multiple
          className="hidden"
          onChange={e => pickFiles(e.target.files)}
        />
        <Button type="button" variant="outline" size="sm" onClick={() => fileInput.current?.click()} disabled={!!progress}>
          <Paperclip className="mr-1 h-4 w-4" />
          {sentVideo || newVideo ? 'Cambiar video / foto' : 'Foto / video'}
        </Button>
        <Button type="button" size="sm" onClick={submit} disabled={!!progress || !dirty}>
          {progress ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Send className="mr-1 h-4 w-4" />}
          {progress ?? (feedback ? 'Guardar cambios' : 'Enviar a mi coach')}
        </Button>
        {progress ? (
          <span className="text-xs font-medium text-warning-foreground">No cierres esta pantalla: un video largo puede tardar 1 minuto</span>
        ) : (
          <span className="text-xs text-muted-foreground">Un video por ejercicio</span>
        )}
      </div>
    </div>
  )
}
