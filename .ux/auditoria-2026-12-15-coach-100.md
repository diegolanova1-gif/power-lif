# Auditoría UX — Power Routine con mentalidad "coach con 100 alumnos"
Fecha: 2026-12-15 · Modo: Inspector + Analista crítico + Consultor
Método: recorrido en vivo como coach (producción, solo lectura) y alumno (Prueba QA, localhost) + lectura de código.
Sin test con usuarios reales: todo lo que no se observó está marcado [Hipótesis].

## Lo que está bien
| Área | Qué hay | Evidencia |
|---|---|---|
| Planificado vs realizado | Ficha del alumno muestra "Indicado: 4 × 6-10" y "Hizo: 35 kg × 6" por serie | Ficha Candela, sem 7 martes |
| Rendimiento | 1RM estimado SBD, volumen 12 sem, adherencia (77 %), progresión por ejercicio con % | /coach/analytics |
| Editor de rutinas | 5 modelos de inicio, objetivo, días, semanas, reps por serie, kg o %RM, RPE, descanso, superseries (Combinar), duplicar/copiar semana, semanas de descarga, nota y video por ejercicio | Modelo Powerlifting 4 días |
| Detección automática | Racha perdida, adherencia cayendo, 1RM estancado, nueva marca, día/semana completos, notas | `lib/server/alerts.ts`, feed Noticias |
| Video y corrección técnica | Alumno sube video → coach lo ve en segundos → responde → alumno recibe notificación | Prueba en vivo 2026-12-15 |
| Perfil del alumno | Objetivo, experiencia, días, lesiones, condiciones médicas, peso, teléfono; se muestran en la ficha si están cargados | `profile-form.tsx`, ficha |
| Comparar ciclos | "Comparar últimas dos" rutinas | /coach/routines |
| Sustitución | El alumno puede reemplazar un ejercicio y el coach lo ve | `substituted_exercise_id` |

## Urgente
1. **[Sev 3] No hay "Atención prioritaria"** — 3 de 5 alumnos tienen rutina "en curso" y "Sin sesiones"; el dashboard no los marca. Noticias mezcla logros y problemas, sin acción por fila ni "visto", y las alertas calculadas dicen "hace minutos". [Evidencia]
2. **[Sev 3] Ficha contradice el historial** — Candela: "va por la semana 7, Martes" pero el historial muestra semana 10 completa el 11/12. [Evidencia]
3. **[Sev 3] La lista de alumnos no escala** — sin buscador, filtros (objetivo, nivel, estado), orden (última sesión, adherencia) ni semáforo; "11/12" es ambiguo (¿fecha o sesiones?). [Evidencia en lista; impacto a 100 alumnos = Hipótesis]
4. **[Sev 3] Progresión manual y top set/back-off imposible** — "Tipo de progresión" (Lineal/DUP/Bloques) es solo etiqueta, no cambia nada; para subir carga se edita semana por semana; el peso es uno por ejercicio (no por serie), sin series de aproximación ni RIR. [Evidencia código + editor]
5. **[Sev 2] Estancamiento solo en sentadilla/banca/peso muerto** — Dorsalera −14 % aparece en Rendimiento pero no genera alerta. [Evidencia]

## A futuro
- Check-in semanal corto (sueño, estrés, molestias 1–5) y peso corporal con historial (hoy es un solo valor).
- Evaluaciones periódicas: perímetros, fotos, re-test; comparación con el punto de partida.
- Página "Ejercicios" (biblioteca): etiquetas grupo/patrón/equipo, sustitutos sugeridos por el coach, limpiar duplicados ("Curl Femoral" / "Curl femoral sentado", "Extension de Triceps" sin tilde, minúsculas sueltas).
- Reporte de progreso de 30 días compartible con el alumno (cumplimiento, marcas, cargas, nota del coach).
- Notas privadas del coach por alumno y objetivo con fecha de evaluación.
- Asignar una plantilla a varios alumnos a la vez; "Guardar como plantilla" visible (hay 0 plantillas guardadas).
- Alumno — Progreso arranca sin ejercicio elegido y muestra "Todavía no hay registros…": elegir por defecto el más registrado.
- Alumno — con la tarjeta cerrada no se ve que mandó video (UX-018, parte 2).
- Campana del coach "9+" no coincide con Revisiones 12 (otra fuente).
- Pendientes de backlog: tuteo ("¿Cómo quieres empezar?", "Armas", "puedes"), "Eliminar alumno" rojo junto a acciones frecuentes.

## Celular (DevTools iPhone 12 Pro, 394×852, táctil)
Capturas por URL; clics bloqueados por DevTools → lo que requiere tocar se revisó en código.
- Bien [Evidencia]: Registrar con botones grandes a todo el ancho y tilde verde por ejercicio; respuesta del coach visible en la tarjeta; revisión del coach legible; barra de semanas + "Guardar" fija en el builder.
- UX-031 [Sev 2] Notificación sin link al ejercicio.
- UX-032 [Sev 2] Navegación solo por botón flotante sin texto; tapa el final del contenido.
- UX-033 [Sev 2] Builder: ~1,3 pantallas por ejercicio, ~10.700 px por rutina.
- UX-034 [Sev 1] Dashboard coach: carrusel antes que pendientes.
- UX-035 [Sev 1] Tacho sobre el video; nombres largos cortados.
- Sigue UX-004 en celular: "Hoy" dice "Viernes" un martes y la lista no marca qué ejercicio está hecho.

## Validación propuesta (con coaches reales, 5 personas)
- Tarea 1: "¿Qué 3 alumnos necesitan que les escribas hoy?" — éxito y tiempo (meta < 30 s).
- Tarea 2: "Subí 2,5 kg la sentadilla de Messi en las próximas 4 semanas" — toques y errores.
- Tarea 3: "Armá un top set + 2 back-off" — ¿lo logra sin ayuda?
- SEQ post-tarea y SUS al final.
