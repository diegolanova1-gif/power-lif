# Criterios de evaluación

## Las 10 heurísticas de Nielsen (revisión NN/G 2024)

| # | Heurística | Qué revisar | Señales de falla en código/UI |
|---|---|---|---|
| 1 | Visibilidad del estado del sistema | El usuario siempre sabe qué pasa | Botón sin estado loading; guardado sin confirmación; pedidos sin estado (recibido/en preparación/listo); sin indicador de paso en wizards |
| 2 | Relación con el mundo real | Palabras y conceptos del usuario | Jerga técnica ("entity", "sync", "null", códigos de error crudos); orden ilógico para el dominio |
| 3 | Control y libertad | Cancelar, volver, deshacer | Modales sin cerrar; sin "deshacer" tras borrar; wizard que pierde datos al volver; sin editar antes de confirmar |
| 4 | Consistencia y estándares | Mismo elemento, mismo comportamiento | Dos nombres para lo mismo; botón primario cambia de lugar/color; convenciones de plataforma ignoradas |
| 5 | Prevención de errores | Evitar el error antes de que pase | Sin validación inline; acciones destructivas sin confirmación; inputs libres donde cabe un selector; se puede confirmar sin datos obligatorios |
| 6 | Reconocimiento antes que memoria | Mostrar en vez de hacer recordar | Pedir IDs/códigos de memoria; formularios de edición vacíos; sin autocompletar ni recientes |
| 7 | Flexibilidad y eficiencia | Atajos para tareas frecuentes | Sin duplicar/plantillas; sin acciones masivas; sin atajos de teclado en uso intensivo; sin defaults inteligentes |
| 8 | Estética y diseño minimalista | Solo lo que aporta a la tarea | 10 opciones visibles cuando se usan 2; texto decorativo que compite con la acción principal; jerarquía plana |
| 9 | Reconocer, diagnosticar y recuperarse de errores | Qué salió mal + cómo arreglarlo | "Error 500"; "Algo salió mal" sin acción; se borra el formulario al fallar. Bien: "No se pudo guardar. Verificá tu conexión e intentá de nuevo" |
| 10 | Ayuda y documentación | Ayuda contextual cuando hace falta | Opciones ambiguas sin tooltip/ayuda; onboarding inexistente en flujos complejos; ayuda lejos del lugar de uso |

## Escala de severidad (Nielsen)

| Sev | Nombre | Criterio |
|---|---|---|
| 0 | No es problema | — |
| 1 | Cosmético | Arreglar si sobra tiempo |
| 2 | Menor | Baja prioridad |
| 3 | Mayor | Alta prioridad, afecta tareas importantes o frecuentes |
| 4 | Catástrofe | Impide completar la tarea / pérdida de datos / dinero. Arreglar antes de lanzar |

Para asignar: combiná **gravedad** (cuánto perjudica), **frecuencia** (cuántas veces pasa) e **impacto/persistencia** (a cuántos afecta, si se aprende a esquivar o molesta siempre).

## WCAG 2.2 — checklist rápido (nivel AA)

**Perceptible**
- Texto alternativo en imágenes informativas; `alt=""` en decorativas.
- Contraste texto ≥ 4.5:1 (≥ 3:1 en texto grande y componentes/íconos).
- No transmitir información solo por color (estado del pedido = color + texto/ícono).
- Contenido usable a 200% de zoom y en 320px de ancho sin scroll horizontal.

**Operable**
- Todo usable con teclado; foco visible y no oculto por headers fijos (2.4.11).
- Área táctil mínima 24×24 px (2.5.8); recomendado 44×44 en móvil.
- Alternativa a gestos de arrastre (2.5.7).
- Sin límites de tiempo sin aviso/extensión.

**Comprensible**
- Labels visibles en inputs (no solo placeholder).
- Errores identificados en texto, con sugerencia de corrección.
- No pedir de nuevo datos ya ingresados en el mismo proceso (3.3.7 Redundant Entry).
- Autenticación sin pruebas cognitivas (3.3.8) — permitir pegar contraseñas/gestores.
- Ayuda en lugar consistente (3.2.6).

**Robusto**
- HTML semántico; roles/names/states correctos (botón es `<button>`, no `<div>`).
- Mensajes de estado anunciados a lectores de pantalla (`aria-live`).

## Leyes y patrones útiles (complementarios)
- **Hick**: más opciones → más tiempo para decidir. Agrupar, revelar progresivamente.
- **Fitts**: objetivos grandes y cercanos son más rápidos. CTA principal grande y al alcance del pulgar.
- **Jakob**: los usuarios esperan que tu sistema funcione como los que ya conocen.
- **Carga cognitiva / Miller**: chunking; no exigir retener más de unos pocos ítems.
- **Tesler**: la complejidad no desaparece; que la absorba el sistema, no el usuario.
- **Doherty**: respuesta < 400 ms mantiene el flujo; si no, feedback inmediato.
- **Peak-end**: cuidar el momento final (confirmación, éxito) — define el recuerdo.
- **Divulgación progresiva**: mostrar lo avanzado solo cuando se necesita.
- **Estados de cada pantalla**: ideal, vacío, cargando, parcial, error. Revisar los cinco.
