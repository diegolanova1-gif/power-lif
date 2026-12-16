# Punto de retoma — 2026-12-15

## Estado
Cambios en disco, SIN commit ni push (regla: no commit/push sin OK explícito).
tsc: pasa. eslint: solo errores que ya existían (ninguno nuevo de estos cambios).
Sin verificar en vivo.

## Archivos modificados (git status)
- src/app/(dashboard)/athlete/log/page.tsx — lee searchParams week/day/exercise, pasa `focus` a LogView
- src/components/athlete/log-view.tsx — prop `focus`; abre día y ejercicio; id `ex-<id>` por tarjeta; scroll
- src/app/(dashboard)/athlete/notifications/page.tsx — select exercise_id; href por mensaje
- src/components/athlete/notification-item.tsx — link "Ver en el entrenamiento" (UX-031)
- src/app/(dashboard)/athlete/page.tsx — "Te toca: Semana X, día"; check por ejercicio hecho/no hecho; Continuar → 1º pendiente (UX-004 parcial)
- src/components/coach/routine-builder.tsx — vista compacta solo celular (`exerciseSummary`, `openExercise`) (UX-033)
- src/app/(dashboard)/coach/page.tsx — métricas antes que noticias (UX-034)
- src/components/media-grid.tsx — botón "Quitar" con doble toque, sin tacho encima del video (UX-035)
- src/components/athlete/exercise-log-card.tsx — nombre line-clamp-2 (UX-035)
- src/components/coach/review-card.tsx — título = ejercicio, no nombre alumno (UX-035)
- .ux/backlog.md, .ux/contexto.md, .ux/hallazgos.md — actualizados
- .ux/auditoria-2026-12-15-coach-100.md — nuevo (sin trackear)

## Pendiente de verificar (localhost 127.0.0.1 para coach, localhost para alumno; vista celular)
1. Alumno Hoy: "Te toca", tildes por ejercicio, Continuar.
2. Notificación → "Ver en el entrenamiento" abre día + tarjeta + scroll.
3. Coach dashboard: métricas arriba.
4. Coach editor en celular: fila "Editar" abre/cierra; PC sin cambios.
5. Borrar archivo: doble toque "Quitar".
6. Nombres largos en 2 líneas.

## Decisiones tomadas
- Navegación móvil: NO cambiar (pesa flotante queda). UX-032 descartado.
- Editor: compacto solo en celular.

## Pendiente de backlog
- UX-004: falta contador "6/12 · Completo" (contradicción con no-hechos).
- UX-022..030 abiertos (ver auditoria-2026-12-15-coach-100.md).
- Tests de `beforeunload`, mobile real del alumno, video desde teléfono real.

## Limpieza
- Stash `WIP reps por serie` sigue en git stash@{0} (no borrar sin OK).
- Dev server task `blyqufplu` (lo inicié yo) sigue corriendo en :3000.
- Pestaña coach 234465504 en /coach/routines/new sin guardar (no guardar).

## Para retomar
Decir: "seguimos con .ux/pendiente-2026-12-15.md". Primero verificar en vivo los 6 puntos; después pedir OK para commit y push (push = producción).
