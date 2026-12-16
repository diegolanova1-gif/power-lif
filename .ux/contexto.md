# Contexto UX — Power Routine
Última actualización: 2026-12-14

## Perfiles
| Perfil | Objetivo principal | Tareas frecuentes | Nivel tech | Dispositivo/contexto | Fuente |
|---|---|---|---|---|---|
| Alumno | Hacer la rutina del día y que el coach lo vea | Ver qué toca hoy, cargar series, marcar "no lo hice", comentar con video | Variable, usuario de gimnasio | Celular, en el gimnasio, entre series, manos ocupadas | [Hipótesis] por nav FAB y diseño mobile-first |
| Coach | Saber quién entrenó, corregir y ajustar rutinas; a escala (100 alumnos) saber a quién intervenir hoy | Revisar pendientes, responder, armar/clonar rutinas, dar de alta alumnos, detectar inactivos y estancados, ajustar cargas | Medio | Celular y desktop | [Hipótesis] + documento "cómo piensa un coach exigente" aportado por Diego 2026-12-15 (NSCA, ACSM 2026, Gavanda 2025) |
| Admin (Diego) | Dar de alta coaches y planes | Crear coach, cambiar plan | Alto | Desktop | [Evidencia] CLAUDE.md |

## Flujos clave
1. Alumno — Registrar ejercicio: Hoy → tocar ejercicio → (pregunta de fecha si el día pautado ≠ hoy) → "Registrar series / cambié algo" → ajustar series → "Guardar lo que hice" (3–4 toques)
2. Alumno — Saltear ejercicio: abrir tarjeta → "No lo hice" → escribir motivo (obligatorio ≥2 caracteres) → "Enviar a mi coach"
3. Coach — Revisar: Revisiones → alumno → tarjeta → (responder) → "Marcar revisado" (borra fotos/videos)
4. Coach — Alta alumno: Dashboard "Nuevo alumno" → lista de alumnos → abrir diálogo → nombre/email/contraseña → copiar datos → armar rutina

## Glosario (un concepto = un nombre)
| Término oficial | Sinónimos encontrados (a eliminar) | Dónde aparece |
|---|---|---|
| Alumno | Atleta, atletas | Menú del alumno (`athlete/layout.tsx:143`), `new-exercise-dialog.tsx:82`, términos/privacidad |
| Esfuerzo (1–10) | RPE | "RPE 8" en Hoy (`athlete/page.tsx:171`) vs "Esfuerzo 8/10" en Registrar |
| Inicio / Hoy | Dashboard, Entrenamiento de hoy | Nav coach "Dashboard"; menú alumno "Entrenamiento de hoy" |
| Logros | Team (ruta `/athlete/team`) | Nav alumno |
| Teams | — (inglés) | Nav coach |
| Desvincular alumno | Eliminar alumno | `athlete-actions.tsx:26,88` |

## Restricciones y decisiones
- 2026-12-14: tono rioplatense (voseo) — hay textos con tuteo neutro a unificar.
- 2026-12-14: auditoría hecha por inspección de código; sin pruebas en vivo (requieren OK explícito de Diego).
- 2026-12-15: regla del dueño: un solo video por ejercicio. Videos se borran solos a los 7 días de subidos (revisar no borra).
- 2026-12-15: auditoría "coach con 100 alumnos" en `auditoria-2026-12-15-coach-100.md`. Cuenta coach de producción: solo lectura en auditorías (alumnos reales).
- Detección existente (`lib/server/alerts.ts`): racha perdida, adherencia cayendo, 1RM estancado (solo SBD), nueva marca, día/semana completos, notas. NO hay alerta de inactividad.
- "Tipo de progresión" del builder es solo una etiqueta (no automatiza cargas).
