-- Power Routine - Database Schema
-- Run this in Supabase SQL Editor

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Organizations (for future gym/team support)
CREATE TABLE IF NOT EXISTS organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 2. Profiles (extends auth.users)
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  role TEXT NOT NULL CHECK (role IN ('coach', 'athlete')),
  full_name TEXT,
  email TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 3. Coach-Athlete Relationship (multi-tenant isolation)
CREATE TABLE IF NOT EXISTS coach_athletes (
  coach_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  athlete_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  assigned_at TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY (coach_id, athlete_id)
);

-- 4. Routines (coach-defined templates)
CREATE TABLE IF NOT EXISTS routines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  coach_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  is_template BOOLEAN DEFAULT true,
  structure JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- 5. Athlete Routines (assigned instances)
CREATE TABLE IF NOT EXISTS athlete_routines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  athlete_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  routine_id UUID REFERENCES routines(id) ON DELETE CASCADE,
  started_at DATE DEFAULT CURRENT_DATE,
  current_week INT DEFAULT 1,
  current_day INT DEFAULT 1,
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'paused', 'completed')),
  assigned_at TIMESTAMPTZ DEFAULT now()
);

-- 6. Exercises Catalog (shared library)
CREATE TABLE IF NOT EXISTS exercises (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  category TEXT CHECK (category IN ('squat', 'bench', 'deadlift', 'accessory', 'olympic', 'other')),
  muscle_groups TEXT[],
  is_competition_lift BOOLEAN DEFAULT false,
  created_by UUID REFERENCES profiles(id) ON DELETE CASCADE -- NULL = catálogo global
);

-- 7. Sets Log (core tracking)
CREATE TABLE IF NOT EXISTS sets_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  athlete_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  athlete_routine_id UUID REFERENCES athlete_routines(id) ON DELETE CASCADE,
  exercise_id UUID REFERENCES exercises(id) ON DELETE CASCADE,
  week INT NOT NULL,
  day INT NOT NULL,
  set_number INT NOT NULL,
  weight_kg DECIMAL(6,2) NOT NULL,
  reps INT NOT NULL,
  rpe DECIMAL(2,1),
  rir DECIMAL(2,1),
  completed_at TIMESTAMPTZ DEFAULT now(),
  notes TEXT
);

-- 8. Estimated 1RM (materialized for fast queries)
CREATE TABLE IF NOT EXISTS estimated_1rm (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  athlete_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  exercise_id UUID REFERENCES exercises(id) ON DELETE CASCADE,
  estimated_1rm DECIMAL(6,2) NOT NULL,
  calculated_at TIMESTAMPTZ DEFAULT now(),
  source_set_id UUID REFERENCES sets_log(id) ON DELETE CASCADE
);

-- 9. Bodyweight Log (for IPF/DOTS/Wilks)
CREATE TABLE IF NOT EXISTS bodyweight_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  athlete_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  weight_kg DECIMAL(5,2) NOT NULL,
  logged_at DATE DEFAULT CURRENT_DATE
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_profiles_role ON profiles(role);
CREATE INDEX IF NOT EXISTS idx_coach_athletes_coach ON coach_athletes(coach_id);
CREATE INDEX IF NOT EXISTS idx_coach_athletes_athlete ON coach_athletes(athlete_id);
CREATE INDEX IF NOT EXISTS idx_routines_coach ON routines(coach_id);
CREATE INDEX IF NOT EXISTS idx_athlete_routines_athlete ON athlete_routines(athlete_id);
CREATE INDEX IF NOT EXISTS idx_athlete_routines_status ON athlete_routines(status);
CREATE INDEX IF NOT EXISTS idx_sets_log_athlete ON sets_log(athlete_id);
CREATE INDEX IF NOT EXISTS idx_sets_log_routine ON sets_log(athlete_routine_id);
CREATE INDEX IF NOT EXISTS idx_sets_log_exercise ON sets_log(exercise_id);
CREATE INDEX IF NOT EXISTS idx_sets_log_completed ON sets_log(completed_at DESC);
CREATE INDEX IF NOT EXISTS idx_estimated_1rm_athlete ON estimated_1rm(athlete_id);
CREATE INDEX IF NOT EXISTS idx_estimated_1rm_exercise ON estimated_1rm(exercise_id);
CREATE INDEX IF NOT EXISTS idx_bodyweight_athlete ON bodyweight_log(athlete_id);

-- GIN index for JSONB routine structure queries
CREATE INDEX IF NOT EXISTS idx_routines_structure_gin ON routines USING GIN (structure);

-- Row Level Security
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE coach_athletes ENABLE ROW LEVEL SECURITY;
ALTER TABLE routines ENABLE ROW LEVEL SECURITY;
ALTER TABLE athlete_routines ENABLE ROW LEVEL SECURITY;
ALTER TABLE sets_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE estimated_1rm ENABLE ROW LEVEL SECURITY;
ALTER TABLE bodyweight_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE exercises ENABLE ROW LEVEL SECURITY;

-- RLS helpers (SECURITY DEFINER: evaluated without re-entering RLS)
CREATE OR REPLACE FUNCTION public.is_routine_coach(p_routine_id UUID)
RETURNS BOOLEAN AS $
  SELECT EXISTS (SELECT 1 FROM routines WHERE id = p_routine_id AND coach_id = auth.uid());
$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.athlete_has_routine(p_routine_id UUID)
RETURNS BOOLEAN AS $
  SELECT EXISTS (SELECT 1 FROM athlete_routines WHERE routine_id = p_routine_id AND athlete_id = auth.uid());
$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

-- RLS Policies

-- Profiles: Users see own profile + coach sees their athletes
CREATE POLICY "profiles_select_own" ON profiles
  FOR SELECT USING (
    id = auth.uid() 
    OR id IN (SELECT athlete_id FROM coach_athletes WHERE coach_id = auth.uid())
  );

CREATE POLICY "profiles_insert_own" ON profiles
  FOR INSERT WITH CHECK (id = auth.uid());

-- Users can't change their own role
CREATE POLICY "profiles_update_own" ON profiles
  FOR UPDATE USING (id = auth.uid())
  WITH CHECK (
    id = auth.uid()
    AND role = (SELECT p.role FROM profiles p WHERE p.id = auth.uid())
  );

-- Coach-Athletes: links are created server-side only (service role, /api/coach/athletes)
CREATE POLICY "coach_athletes_coach_select" ON coach_athletes
  FOR SELECT USING (coach_id = auth.uid());

CREATE POLICY "coach_athletes_coach_delete" ON coach_athletes
  FOR DELETE USING (coach_id = auth.uid());

-- Athletes can see their own coach relationship
CREATE POLICY "coach_athletes_athlete_select" ON coach_athletes
  FOR SELECT USING (athlete_id = auth.uid());

-- Routines: Coach manages own routines
CREATE POLICY "routines_coach_all" ON routines
  FOR ALL USING (coach_id = auth.uid());

-- Athletes can see assigned routines
-- (cross-table checks use SECURITY DEFINER helpers to avoid RLS recursion,
--  see migrations/20260927_fix_policy_recursion.sql)
CREATE POLICY "routines_athlete_select" ON routines
  FOR SELECT USING (public.athlete_has_routine(id));

-- Athlete Routines: Athlete sees own, coach sees their athletes'
CREATE POLICY "athlete_routines_athlete_select" ON athlete_routines
  FOR SELECT USING (athlete_id = auth.uid());

CREATE POLICY "athlete_routines_coach_select" ON athlete_routines
  FOR SELECT USING (
    athlete_id IN (SELECT athlete_id FROM coach_athletes WHERE coach_id = auth.uid())
  );

CREATE POLICY "athlete_routines_coach_insert" ON athlete_routines
  FOR INSERT WITH CHECK (
    athlete_id IN (SELECT athlete_id FROM coach_athletes WHERE coach_id = auth.uid())
    AND public.is_routine_coach(routine_id)
  );

CREATE POLICY "athlete_routines_coach_update" ON athlete_routines
  FOR UPDATE USING (
    athlete_id IN (SELECT athlete_id FROM coach_athletes WHERE coach_id = auth.uid())
  );

-- Sets Log: Athlete logs own, coach manages their athletes'
CREATE POLICY "sets_log_athlete_all" ON sets_log
  FOR ALL USING (athlete_id = auth.uid())
  WITH CHECK (
    athlete_id = auth.uid()
    AND (
      athlete_routine_id IS NULL
      OR athlete_routine_id IN (SELECT id FROM athlete_routines WHERE athlete_id = auth.uid())
    )
  );

CREATE POLICY "sets_log_coach_all" ON sets_log
  FOR ALL USING (
    athlete_id IN (SELECT athlete_id FROM coach_athletes WHERE coach_id = auth.uid())
  );

-- Estimated 1RM: Athlete sees own, coach sees their athletes'
CREATE POLICY "estimated_1rm_athlete_select" ON estimated_1rm
  FOR SELECT USING (athlete_id = auth.uid());

CREATE POLICY "estimated_1rm_coach_select" ON estimated_1rm
  FOR SELECT USING (
    athlete_id IN (SELECT athlete_id FROM coach_athletes WHERE coach_id = auth.uid())
  );

CREATE POLICY "estimated_1rm_athlete_insert" ON estimated_1rm
  FOR INSERT WITH CHECK (athlete_id = auth.uid());

CREATE POLICY "estimated_1rm_coach_insert" ON estimated_1rm
  FOR INSERT WITH CHECK (
    athlete_id IN (SELECT athlete_id FROM coach_athletes WHERE coach_id = auth.uid())
  );

-- Bodyweight Log: Athlete manages own, coach sees their athletes'
CREATE POLICY "bodyweight_athlete_all" ON bodyweight_log
  FOR ALL USING (athlete_id = auth.uid());

CREATE POLICY "bodyweight_coach_select" ON bodyweight_log
  FOR SELECT USING (
    athlete_id IN (SELECT athlete_id FROM coach_athletes WHERE coach_id = auth.uid())
  );

-- Exercises: global catalog + own + your coach's custom exercises
CREATE POLICY "exercises_select_visible" ON exercises
  FOR SELECT USING (
    created_by IS NULL
    OR created_by = auth.uid()
    OR created_by IN (SELECT coach_id FROM coach_athletes WHERE athlete_id = auth.uid())
  );

-- Coaches can add their own exercises
CREATE POLICY "exercises_coach_insert" ON exercises
  FOR INSERT WITH CHECK (
    created_by = auth.uid()
    AND auth.uid() IN (SELECT id FROM profiles WHERE role = 'coach')
  );

-- Function to auto-create profile on signup.
-- Toda cuenta nace como alumno inactivo; las rutas server-side fijan role y active.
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

-- Trigger for new user signup
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for routines updated_at
DROP TRIGGER IF EXISTS update_routines_updated_at ON routines;
CREATE TRIGGER update_routines_updated_at
  BEFORE UPDATE ON routines
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Paso 1: admin, planes y límite de alumnos por coach.

-- 1. Campos nuevos en profiles
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS plan TEXT NOT NULL DEFAULT 'basic';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS student_limit INT DEFAULT 15; -- NULL = sin límite
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS current_period_end timestamptz;

ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_plan_check;
ALTER TABLE profiles ADD CONSTRAINT profiles_plan_check CHECK (plan IN ('basic', 'pro'));
ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_student_limit_check;
ALTER TABLE profiles ADD CONSTRAINT profiles_student_limit_check CHECK (student_limit IS NULL OR student_limit >= 0);

-- 3. Nadie cambia por su cuenta is_admin / plan / límite / activo.
--    Solo el service role (API de admin, auth.uid() NULL) puede.
CREATE OR REPLACE FUNCTION public.protect_profile_admin_fields()
RETURNS TRIGGER AS $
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
$ LANGUAGE plpgsql SET search_path = public;

DROP TRIGGER IF EXISTS profiles_protect_admin_fields ON profiles;
CREATE TRIGGER profiles_protect_admin_fields
  BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_admin_fields();

-- 4. Límite de alumnos: se aplica en la base, no solo en la pantalla
CREATE OR REPLACE FUNCTION public.enforce_student_limit()
RETURNS TRIGGER AS $
DECLARE
  max_students INT;
  current_count INT;
BEGIN
  SELECT student_limit INTO max_students FROM profiles WHERE id = NEW.coach_id;
  IF max_students IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT COUNT(*) INTO current_count FROM coach_athletes WHERE coach_id = NEW.coach_id;
  IF current_count >= max_students THEN
    RAISE EXCEPTION 'STUDENT_LIMIT_REACHED' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS coach_athletes_enforce_limit ON coach_athletes;
CREATE TRIGGER coach_athletes_enforce_limit
  BEFORE INSERT ON coach_athletes
  FOR EACH ROW EXECUTE FUNCTION public.enforce_student_limit();

-- Seed exercises
INSERT INTO exercises (name, category, muscle_groups, is_competition_lift) VALUES
  -- Competition lifts
  ('Sentadilla', 'squat', ARRAY['Cuádriceps', 'Glúteos', 'Core'], true),
  ('Press de Banca', 'bench', ARRAY['Pecho', 'Tríceps', 'Hombros'], true),
  ('Peso Muerto', 'deadlift', ARRAY['Espalda', 'Glúteos', 'Isquios', 'Core'], true),
  
  -- Squat variants
  ('Sentadilla Frontal', 'squat', ARRAY['Cuádriceps', 'Core'], false),
  ('Sentadilla con Pausa', 'squat', ARRAY['Cuádriceps', 'Glúteos'], false),
  ('Sentadilla en Caja', 'squat', ARRAY['Cuádriceps', 'Glúteos'], false),
  ('Sentadilla Búlgara', 'squat', ARRAY['Cuádriceps', 'Glúteos'], false),
  
  -- Bench variants
  ('Press Inclinado', 'bench', ARRAY['Pecho Superior', 'Tríceps', 'Hombros'], false),
  ('Press Declinado', 'bench', ARRAY['Pecho Inferior', 'Tríceps'], false),
  ('Press con Agarre Cerrado', 'bench', ARRAY['Tríceps', 'Pecho'], false),
  ('Press con Pausa', 'bench', ARRAY['Pecho', 'Tríceps'], false),
  ('Press con Mancuernas', 'bench', ARRAY['Pecho', 'Tríceps', 'Hombros'], false),
  
  -- Deadlift variants
  ('Peso Muerto Rumano', 'deadlift', ARRAY['Isquios', 'Glúteos', 'Espalda Baja'], false),
  ('Peso Muerto Sumo', 'deadlift', ARRAY['Glúteos', 'Isquios', 'Cuádriceps', 'Espalda'], false),
  ('Peso Muerto con Deficit', 'deadlift', ARRAY['Isquios', 'Glúteos', 'Espalda'], false),
  ('Peso Muerto en Bloque', 'deadlift', ARRAY['Espalda', 'Glúteos', 'Isquios'], false),
  
  -- Accessories
  ('Remo con Barra', 'accessory', ARRAY['Espalda', 'Bíceps'], false),
  ('Remo con Mancuerna', 'accessory', ARRAY['Espalda', 'Bíceps'], false),
  ('Dominadas', 'accessory', ARRAY['Espalda', 'Bíceps'], false),
  ('Jalón al Pecho', 'accessory', ARRAY['Espalda', 'Bíceps'], false),
  ('Face Pulls', 'accessory', ARRAY['Hombros Posteriores', 'Trapecio'], false),
  ('Elevaciones Laterales', 'accessory', ARRAY['Hombros Laterales'], false),
  ('Press Militar', 'accessory', ARRAY['Hombros', 'Tríceps'], false),
  ('Fondos en Paralelas', 'accessory', ARRAY['Pecho', 'Tríceps', 'Hombros'], false),
  ('Extensiones de Tríceps', 'accessory', ARRAY['Tríceps'], false),
  ('Curl de Bíceps', 'accessory', ARRAY['Bíceps'], false),
  ('Hip Thrust', 'accessory', ARRAY['Glúteos'], false),
  ('Zancadas', 'accessory', ARRAY['Cuádriceps', 'Glúteos'], false),
  ('Prensa de Piernas', 'accessory', ARRAY['Cuádriceps', 'Glúteos'], false),
  ('Curl Femoral', 'accessory', ARRAY['Isquios'], false),
  ('Extensión de Cuádriceps', 'accessory', ARRAY['Cuádriceps'], false),
  ('Plancha Abdominal', 'accessory', ARRAY['Core'], false),
  
  -- Olympic
  ('Arrancada', 'olympic', ARRAY['Cuerpo Completo'], false),
  ('Dos Tiempos', 'olympic', ARRAY['Cuerpo Completo'], false),
  ('Jerk', 'olympic', ARRAY['Hombros', 'Tríceps', 'Piernas'], false)
ON CONFLICT DO NOTHING;

-- Grant permissions
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;