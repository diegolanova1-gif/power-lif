# Contexto UX — Power Routine
Última actualización: 2026-12-14

## Perfiles
| Perfil | Objetivo principal | Tareas frecuentes | Nivel tech | Dispositivo/contexto | Fuente |
|---|---|---|---|---|---|
| Alumno | Hacer la rutina del día y que el coach lo vea | Ver qué toca hoy, cargar series, marcar "no lo hice", comentar con video | Variable, usuario de gimnasio | Celular, en el gimnasio, entre series, manos ocupadas | [Hipótesis] por nav FAB y diseño mobile-first |
| Coach | Saber quién entrenó, corregir y ajustar rutinas | Revisar pendientes, responder, armar/clonar rutinas, dar de alta alumnos | Medio | Celular y desktop | [Hipótesis] |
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
