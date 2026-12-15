# Metodología UX — detalle de técnicas

Basado en NN/G (UX Research Cheat Sheet, Usability 101), GOV.UK Service Manual (moderated usability testing) y práctica profesional.

## 1. DISCOVER — Investigar

### Qué investigar
- Quiénes usan el sistema (perfiles/roles) y su nivel tecnológico.
- Tareas habituales y su **frecuencia** (lo frecuente se optimiza primero).
- Objetivos reales (no features pedidas).
- Cómo lo resuelven hoy, con qué herramientas, qué workarounds usan.
- Frustraciones, errores recurrentes.
- Dispositivo y contexto (de pie, con guantes, con apuro, ruido, luz, conexión mala).

### Técnicas
| Técnica | Cómo | Para qué | Puede hacerlo el agente |
|---|---|---|---|
| Entrevistas | Conversar con usuarios reales, preguntas abiertas sobre el pasado ("contame la última vez que…") | Necesidades, motivaciones | No — preparar guion sí |
| Observación / contextual inquiry | Ver cómo trabajan en su entorno | Dificultades que no mencionan | No — preparar protocolo sí |
| Análisis de datos | Analytics, logs, embudos, eventos | Abandonos, comportamiento real | Sí, si hay datos |
| Encuestas | Preguntas estructuradas (SUS, NPS, SEQ) | Tendencias, percepción | Diseñarlas sí |
| Análisis de soporte | Tickets, quejas, preguntas frecuentes | Problemas recurrentes | Sí, si hay acceso |
| Revisión de código/UI | Leer componentes, rutas, validaciones, textos | Estados faltantes, inconsistencias, accesibilidad | Sí |

Regla: **observar comportamiento > opinión declarada.** Si alguien dice "es complicado", pedí que lo use y mirá dónde se traba.

### Guion corto de entrevista
1. Contame tu rol y un día típico.
2. ¿Cuál fue la última vez que tuviste que [tarea]? Contame paso a paso.
3. ¿Qué fue lo más molesto?
4. ¿Qué hacés cuando algo sale mal?
5. Si pudieras cambiar una sola cosa, ¿cuál?
(Evitar: "¿te gustaría que…?", preguntas sobre el futuro, sugerir respuestas.)

## 2. EXPLORE — Analizar y diseñar

### Preguntas del analista crítico
- ¿Por qué tantos pasos?
- ¿Se pide información dos veces?
- ¿Se obliga a recordar datos que el sistema podría mostrar?
- ¿Hay funciones mal ubicadas u opciones que nadie usa?
- ¿Se puede automatizar o precargar algo (defaults inteligentes, último valor usado)?
- ¿El usuario sabe dónde está y qué sigue?
- ¿Se logra lo mismo de forma más simple?

### User Journey Map
Por objetivo de un perfil. Columnas: Etapa · Acción · Punto de contacto · Pensamiento/emoción · Fricción · Oportunidad.
Ejemplo (menú QR): Ingresar (escanea QR) → Elegir modalidad → Seleccionar productos → Confirmar → Pagar → Seguir pedido. Marcar dónde hay retrocesos (ej.: volver 3 pantallas para modificar un producto).

### User Flow
Diagrama de decisiones. Siempre incluir caminos no felices: error, cancelar, volver atrás, sesión expirada, sin conexión, falta de datos, estado vacío, permisos insuficientes. Formato mermaid recomendado:

```mermaid
flowchart TD
  A[Inicio] --> B{Selecciona acción}
  B -->|Opción A| C[Completa tarea] --> D[Éxito + confirmación visible]
  B -->|Opción B| E[Falta información] --> F[Mensaje claro + recuperación] --> B
```

### Análisis de tareas
Descomponer la tarea en pasos, y por cada uno: ¿es necesario? ¿es fácil de encontrar? ¿la acción es clara? ¿pide solo lo necesario? ¿se entiende qué va a pasar al confirmar? Contar clics, campos, decisiones y cambios de pantalla.

### Arquitectura de información
Agrupar por modelo mental del usuario, no por estructura de la base de datos. Herramientas: card sorting (abierto/cerrado), tree testing. Nombres de menú en lenguaje del usuario.

### Wireframes y prototipos
Wireframe textual/ASCII o HTML de baja fidelidad para estructura antes del estilo. Prototipo interactivo para testear antes de desarrollar. La UI (tipografía, color, jerarquía, iconos) se decide después y en base a lo investigado.

## 3. TEST — Evaluar

### Evaluación heurística (antes de usuarios)
Recorrer cada tarea clave contra las 10 heurísticas (ver `heuristicas.md`). Idealmente 3–5 evaluadores independientes; el agente es uno solo → marcar como hipótesis.

### Test de usabilidad moderado (GOV.UK / NN/G)
- 30–60 min por sesión, tareas realistas, instrucciones neutras ("Necesitás crear un producto nuevo, ponerle precio y dejarlo disponible").
- No explicar dónde hacer clic. No ayudar salvo bloqueo total (y registrarlo).
- **Think aloud**: pedir que verbalice lo que piensa. Frases-señal: "no sé dónde entrar", "no entiendo la diferencia", "pensé que esto guardaba", "¿por qué me lo pide otra vez?".
- Observar: encuentra la función, comprende opciones, pide ayuda, se equivoca, vuelve atrás, tarda, completa o no.
- **5 usuarios por ronda** alcanzan para descubrir muchos problemas importantes (cualitativo, no estadístico). Iterar: testear → corregir → retestear.
- Para medición cuantitativa (benchmarks) se necesitan muestras mayores (~20+).

### Otras técnicas
Test no moderado remoto, first-click test, 5-second test, A/B test (con tráfico suficiente), tree testing, cognitive walkthrough (el agente puede hacerlo: por cada paso, ¿el usuario sabrá qué hacer?, ¿verá la acción?, ¿la asociará con su objetivo?, ¿entenderá el feedback?).

## 4. LISTEN — Medir

| Indicador | Qué mide | Cómo |
|---|---|---|
| Tasa de éxito | % que completa la tarea | Test / eventos de embudo |
| Tiempo por tarea | Esfuerzo | Test / timestamps |
| Tasa de errores | Errores por tarea | Test / logs de validación |
| Abandono | % que deja el proceso | Analytics de embudo |
| Satisfacción | Facilidad percibida | SEQ (1 pregunta post-tarea, 1–7), SUS (10 preguntas, 0–100; ~68 = promedio) |
| Consultas de soporte | Necesidad de ayuda | Tickets por tema |

Siempre medir **antes y después** del cambio con la misma tarea. Ejemplo hipotético: 8 pasos / 90 s → 4 pasos / 35 s. Los números reales salen de usuarios reales.

## 5. Dimensiones adicionales a revisar
Usabilidad · Arquitectura · Navegación · Lenguaje/microcopy · Accesibilidad (WCAG 2.2) · Responsive (desktop/tablet/móvil, táctil) · Seguridad y confianza (qué datos se modifican, confirmaciones) · Rendimiento percibido (skeletons, spinners, optimistic UI, feedback < 100 ms) · Escalabilidad (¿sigue siendo comprensible con 10× datos? paginación, búsqueda, filtros, estados vacíos).

## 6. Fuentes
- NN/G — UX Research Cheat Sheet: https://www.nngroup.com/articles/ux-research-cheat-sheet/
- NN/G — 10 Usability Heuristics: https://www.nngroup.com/articles/ten-usability-heuristics/
- NN/G — Usability 101: https://www.nngroup.com/articles/usability-101-introduction-to-usability/
- GOV.UK — Moderated usability testing: https://www.gov.uk/service-manual/user-research/using-moderated-usability-testing
- W3C — WCAG 2.2: https://www.w3.org/TR/WCAG22/
