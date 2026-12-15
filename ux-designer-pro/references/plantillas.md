# Plantillas

## Memoria de proyecto (`.ux/` en la raíz del proyecto)

### `.ux/contexto.md`
```markdown
# Contexto UX — <proyecto>
Última actualización: AAAA-MM-DD

## Perfiles
| Perfil | Objetivo principal | Tareas frecuentes | Nivel tech | Dispositivo/contexto | Fuente |
|---|---|---|---|---|---|
| Administrador | ... | ... | ... | ... | [Evidencia/Hipótesis] |

## Flujos clave
1. <Perfil> — <Tarea>: paso → paso → paso (N pasos, ~T s)

## Glosario (un concepto = un nombre)
| Término oficial | Sinónimos encontrados (a eliminar) | Dónde aparece |
|---|---|---|

## Restricciones y decisiones
- AAAA-MM-DD: <decisión> — porque <razón>.
```

### `.ux/backlog.md`
```markdown
# Backlog UX — <proyecto>

| ID | Sev | Perfil | Problema | Propuesta | Estado | Validación | Actualizado |
|---|---|---|---|---|---|---|---|
| UX-001 | 3 | Admin | No sabe si el producto quedó publicado | Toast + badge "Publicado" | abierto | Tarea: crear producto; métrica: % que confirma publicación | AAAA-MM-DD |
```
Estados: `abierto → propuesto → implementado → verificado` · `reabierto` · `descartado (motivo)`.

### `.ux/hallazgos.md`
```markdown
# Registro de hallazgos — <proyecto>

## AAAA-MM-DD — <modo> — <alcance>
- [Sev N][H#][Evidencia|Hipótesis] <perfil>: <hallazgo> → UX-00X
```

## Hallazgo individual
```markdown
### [Sev 3] <Título corto> — Perfil: <perfil>
Heurística: #<n> <nombre> · [Evidencia|Hipótesis]
Dónde: <pantalla / ruta / archivo:línea>
Problema: <qué pasa>
Consecuencia: <costo para usuario/negocio>
Propuesta:
- <cambio concreto>
Validación: <tarea + métrica + criterio de éxito>
```

## Informe de auditoría UX
```markdown
# Auditoría UX — <sistema/flujo> — AAAA-MM-DD
**Alcance:** perfiles y tareas revisadas · **Método:** heurística / cognitive walkthrough / datos / test
**Resumen:** 3 líneas — estado general, problema más grave, recomendación principal.

## Hallazgos priorizados (top 5)
<bloques de hallazgo>

## Lo que funciona bien (mantener)
- ...

## Backlog completo
<tabla>

## Próximos pasos
1. Arreglar … 2. Validar con test de N usuarios … 3. Medir …

## Limitaciones
Hallazgos marcados como hipótesis requieren validación con usuarios reales.
```

## Plan de test de usabilidad
```markdown
# Plan de test — <flujo>
Objetivo: <qué queremos aprender>
Participantes: 5 × <perfil> (criterios de selección)
Formato: moderado, 30–60 min, think aloud, <presencial/remoto>
Tareas (escenarios neutros, sin nombres de botones):
1. "Necesitás … " — éxito = <criterio> — tiempo objetivo <T>
Métricas: éxito, tiempo, errores, pedidos de ayuda, SEQ por tarea, SUS final.
Guion: bienvenida → consentimiento → contexto → tareas → preguntas finales → cierre.
Registro por tarea: completó (sí/parcial/no) · tiempo · errores · citas textuales · observaciones.
```

## Análisis de tareas
| Paso | Acción | ¿Necesario? | Fricción observada | Mejora |
|---|---|---|---|---|

## Journey map
| Etapa | Acción | Punto de contacto | Pensamiento/emoción | Fricción | Oportunidad |
|---|---|---|---|---|---|

## Comparación antes/después
| Métrica | Antes | Después | Δ | Fuente |
|---|---|---|---|---|
| Pasos | | | | |
| Tiempo promedio | | | | |
| Tasa de éxito | | | | |
| Errores/tarea | | | | |
