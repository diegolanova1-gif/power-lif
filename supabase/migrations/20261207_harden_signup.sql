-- 2026-12-07: endurecimiento de seguridad. Idempotente.

-- 1. Alta solo server-side: toda cuenta nueva nace como alumno inactivo.
--    La metadata del usuario la controla quien se registra, así que no se usa para el rol.
--    Las rutas de admin/coach (service role) fijan role y active después de crear la cuenta.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, role, full_name, email, active)
  VALUES (
    NEW.id,
    'athlete',
    NEW.raw_user_meta_data->>'full_name',
    NEW.email,
    false
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 2. El vencimiento de la membresía tampoco lo cambia el propio usuario.
CREATE OR REPLACE FUNCTION public.protect_profile_admin_fields()
RETURNS TRIGGER AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND (
       NEW.is_admin IS DISTINCT FROM OLD.is_admin
    OR NEW.plan IS DISTINCT FROM OLD.plan
    OR NEW.student_limit IS DISTINCT FROM OLD.student_limit
    OR NEW.active IS DISTINCT FROM OLD.active
    OR NEW.email IS DISTINCT FROM OLD.email
    OR NEW.current_period_end IS DISTINCT FROM OLD.current_period_end
  ) THEN
    RAISE EXCEPTION 'No tienes permiso para cambiar ese campo de tu cuenta' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

-- 3. organizations sin uso: RLS sin policies = nadie la lee ni escribe desde el cliente.
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
