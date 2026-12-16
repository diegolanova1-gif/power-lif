-- 2026-12-15: limpieza. El orden de sesiones se eliminó el 2026-11-08
-- (20261108_remove_session_order.sql: el alumno registra cualquier día en
-- cualquier orden). 20261215_session_resolved_shared.sql recreó por error la
-- función enforce_session_order() sin trigger: código muerto, se borra.
-- session_resolved() y advance_pointer_from() quedan (los usa el avance).
-- Idempotente.

DROP FUNCTION IF EXISTS public.enforce_session_order();
