# Registro de hallazgos — Power Routine

## 2026-12-15 — Inspector — flujo video: alumno envía → coach recibe, responde y marca revisado
Método: recorrido en vivo (alumno prueba-qa en localhost, coach en producción) + lectura de código. Sin test con usuarios: impacto en usuarios = [Hipótesis].
Funciona: llega al coach en segundos ("hace 38 segundos"), video reproducible, respuesta le llega al alumno (campana + Notificaciones con "Nuevo").
- [Sev 3][H5/H3][Evidencia vivo] Coach: "Marcar revisado" envía la respuesta Y borra el video en un toque; aviso gris chico; toast "Marcado como revisado" no dice ni lo uno ni lo otro; sin deshacer → refuerza UX-003
- [Sev 3][H5][Evidencia código] Alumno: adjuntar un video nuevo a una observación ya enviada borra los anteriores sin avisar (`exercise-feedback.tsx:163,186`), aunque el coach no los haya visto → UX-017
- [Sev 2][H1][Evidencia vivo] Alumno: tras enviar, el formulario queda igual (texto editable, "Enviar a mi coach" activo); el único estado es un toast de segundos. No hay "Enviado · esperando a tu coach" → UX-018
- [Sev 2][H1/H3][Evidencia código+medición] Alumno: comprimir 2 min tarda ~50 s (PC) sin aviso de "no salgas de la pantalla" ni estimado; salir pierde todo (sin beforeunload) → UX-019
- [Sev 2][H4/H1][Evidencia vivo] Coach: contadores de pendientes distintos (menú 13, tarjeta Dashboard 11, campana 9+); bandeja por alumno sin tipo (video / no lo hizo / nota) ni antigüedad → UX-020
- [Sev 1][H6][Hipótesis] Alumno: la entrada es un link gris "Agregar observación o video" con ícono de chat, visible solo con la tarjeta abierta; nada sugiere "grabá tu técnica" → UX-021

## 2026-12-14 — Inspector — alumno (Hoy, Registrar) y coach (Dashboard, ficha, Revisiones, builder)
Método: inspección de código + heurísticas Nielsen/WCAG. Sin test con usuarios. Comportamiento = [Evidencia: código]; impacto en usuarios = [Hipótesis].
- [Sev 3][H3/H7][Hipótesis] Alumno: la pregunta de fecha bloquea ver los ejercicios de otros días → UX-001
- [Sev 3][H3/H5][Evidencia código] Alumno: "Deshacer" borra series sin confirmar ni restaurar → UX-002
- [Sev 3][H5][Evidencia código] Coach: "Marcar revisado" borra media irreversible → UX-003
- [Sev 3][H1/H2][Evidencia código] Alumno: "Hoy" no es hoy, sin estado por ejercicio, Continuar al 1º → UX-004
- [Sev 2][WCAG 2.2.2][Evidencia código] Coach: ticker rota cada 6 s sin pausa → UX-005
- [Sev 2][H1][Evidencia código] Coach: métrica "Rutinas activas" incorrecta, "Nuevo alumno" indirecto → UX-006
- [Sev 2][H4][Evidencia código] Ambos: vocabulario y voseo/tuteo inconsistentes → UX-007, UX-008
- [Sev 2][H2/H5][Evidencia código] Coach: "Eliminar alumno" = desvincular → UX-009
- [Sev 2][H9][Evidencia código] Ambos: errores solo por toast → UX-010
- [Sev 1–2] Resto → UX-011..016

Funciona bien (mantener): guardado optimista con revertir y "Reintentar"; motivo obligatorio en "No lo hice"; "Ver el próximo" al completar; agrupado visual de superseries; "Ver alumno" desde la revisión lleva a la semana/día exacto.

## 2026-12-15 — Inspector + Analista — "coach con 100 alumnos" (vivo: coach prod solo lectura, alumno localhost)
Detalle completo en `auditoria-2026-12-15-coach-100.md`. Nuevos: UX-022 a UX-030.
- [Evidencia] 3/5 alumnos con rutina en curso y "Sin sesiones"; ninguna alerta los marca (UX-022, Sev 3).
- [Evidencia] Ficha Candela "va por la semana 7, Martes" vs historial sem 10 al 11/12 (UX-023, Sev 3).
- [Evidencia] Lista de alumnos sin buscar/filtrar/ordenar; "11/12" ambiguo (UX-024, Sev 3).
- [Evidencia código] "Tipo de progresión" no tiene efecto; sin peso por serie ni RIR (UX-025, Sev 3).
- [Evidencia] Dorsalera −14 % sin alerta: estancamiento solo SBD (UX-026, Sev 2).
- Verificados: UX-003 y UX-020 en vivo; OPS-001 resuelto.
- Celular (DevTools iPhone 12 Pro): nuevos UX-031 a UX-035. [Evidencia] capturas; navegación del FAB revisada en código (clics bloqueados con DevTools abierto).

## 2026-12-14 — Incidente — "no tengo alumnos" (cuenta coach principal)
- [Sev 4][H1 Visibilidad del estado][Evidencia] Coach con 5 alumnos veía lista vacía. Causa: páginas leían sesión con getUser() y layout con getClaims(); sin sesión reconocida la página mostraba vacío en vez de pedir login. Datos intactos (5 vínculos en coach_athletes).
- Fix publicado: commit f2f672d en main (requireUser + error.tsx + error visible si falla la consulta de alumnos). Pendiente verificar en producción.
- Dato de membresía: current_period_end vencido (27/10); solo muestra aviso, no oculta alumnos.
