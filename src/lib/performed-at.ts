export const ART_TZ = 'America/Argentina/Buenos_Aires'

// Día calendario (YYYY-MM-DD) en Argentina para un instante
export const artDateKey = (date: Date = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: ART_TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)

// Instante del día real de entrenamiento: performed_on (fecha elegida por el alumno) o, si no hay, completed_at
export const performedAt = (s: { performed_on?: string | null; completed_at: string }) =>
  s.performed_on ? `${s.performed_on}T12:00:00-03:00` : s.completed_at
