-- ============================================================================
-- PIXEL PET - Simple Name-Only Users Table & RLS (No Email/Password Auth)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(btrim(name)) >= 1 AND char_length(name) <= 80),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- Preserve any existing profiles in the new users table
INSERT INTO public.users (id, name, created_at)
SELECT
  id,
  LEFT(COALESCE(NULLIF(btrim(full_name), ''), 'Pixel Friend'), 80),
  created_at
FROM public.profiles
ON CONFLICT (id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.current_pixel_user_id()
RETURNS UUID
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT CASE
    WHEN COALESCE(
      (pg_catalog.current_setting('request.headers', true)::json ->> 'x-pixel-user-id'),
      ''
    ) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    THEN (pg_catalog.current_setting('request.headers', true)::json ->> 'x-pixel-user-id')::uuid
    ELSE NULL::uuid
  END;
$$;

CREATE OR REPLACE FUNCTION public.handle_simple_user_created()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.user_preferences (user_id, theme, application_preferences)
  VALUES (
    NEW.id,
    'warm-retro',
    '{"restorePetsOnLogin": true, "autoWalk": true}'::jsonb
  )
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_simple_user_created() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_simple_user_created ON public.users;
CREATE TRIGGER on_simple_user_created
  AFTER INSERT ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_simple_user_created();

ALTER TABLE public.pets DROP CONSTRAINT IF EXISTS pets_user_id_fkey;
ALTER TABLE public.pets
  ADD CONSTRAINT pets_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE public.user_preferences DROP CONSTRAINT IF EXISTS user_preferences_user_id_fkey;
ALTER TABLE public.user_preferences
  ADD CONSTRAINT user_preferences_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.users,
  public.pets,
  public.pet_settings,
  public.user_preferences
TO anon, authenticated;

GRANT ALL ON TABLE
  public.users,
  public.pets,
  public.pet_settings,
  public.user_preferences
TO service_role;

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own user record" ON public.users;
CREATE POLICY "Users can view own user record"
  ON public.users FOR SELECT
  TO anon, authenticated
  USING ((select public.current_pixel_user_id()) = id);

DROP POLICY IF EXISTS "Users can insert own user record" ON public.users;
CREATE POLICY "Users can insert own user record"
  ON public.users FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    (select public.current_pixel_user_id()) = id
    AND char_length(btrim(name)) >= 1
  );

DROP POLICY IF EXISTS "Users can update own user record" ON public.users;
CREATE POLICY "Users can update own user record"
  ON public.users FOR UPDATE
  TO anon, authenticated
  USING ((select public.current_pixel_user_id()) = id)
  WITH CHECK (
    (select public.current_pixel_user_id()) = id
    AND char_length(btrim(name)) >= 1
  );

DROP POLICY IF EXISTS "Users can delete own user record" ON public.users;
CREATE POLICY "Users can delete own user record"
  ON public.users FOR DELETE
  TO anon, authenticated
  USING ((select public.current_pixel_user_id()) = id);

DROP POLICY IF EXISTS "Anon can view own pets" ON public.pets;
CREATE POLICY "Anon can view own pets"
  ON public.pets FOR SELECT
  TO anon
  USING ((select public.current_pixel_user_id()) = user_id);

DROP POLICY IF EXISTS "Anon can insert own pets" ON public.pets;
CREATE POLICY "Anon can insert own pets"
  ON public.pets FOR INSERT
  TO anon
  WITH CHECK ((select public.current_pixel_user_id()) = user_id);

DROP POLICY IF EXISTS "Anon can update own pets" ON public.pets;
CREATE POLICY "Anon can update own pets"
  ON public.pets FOR UPDATE
  TO anon
  USING ((select public.current_pixel_user_id()) = user_id)
  WITH CHECK ((select public.current_pixel_user_id()) = user_id);

DROP POLICY IF EXISTS "Anon can delete own pets" ON public.pets;
CREATE POLICY "Anon can delete own pets"
  ON public.pets FOR DELETE
  TO anon
  USING ((select public.current_pixel_user_id()) = user_id);

DROP POLICY IF EXISTS "Anon can view own pet settings" ON public.pet_settings;
CREATE POLICY "Anon can view own pet settings"
  ON public.pet_settings FOR SELECT
  TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.pets
      WHERE public.pets.id = public.pet_settings.pet_id
        AND public.pets.user_id = (select public.current_pixel_user_id())
    )
  );

DROP POLICY IF EXISTS "Anon can insert own pet settings" ON public.pet_settings;
CREATE POLICY "Anon can insert own pet settings"
  ON public.pet_settings FOR INSERT
  TO anon
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.pets
      WHERE public.pets.id = public.pet_settings.pet_id
        AND public.pets.user_id = (select public.current_pixel_user_id())
    )
  );

DROP POLICY IF EXISTS "Anon can update own pet settings" ON public.pet_settings;
CREATE POLICY "Anon can update own pet settings"
  ON public.pet_settings FOR UPDATE
  TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.pets
      WHERE public.pets.id = public.pet_settings.pet_id
        AND public.pets.user_id = (select public.current_pixel_user_id())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.pets
      WHERE public.pets.id = public.pet_settings.pet_id
        AND public.pets.user_id = (select public.current_pixel_user_id())
    )
  );

DROP POLICY IF EXISTS "Anon can delete own pet settings" ON public.pet_settings;
CREATE POLICY "Anon can delete own pet settings"
  ON public.pet_settings FOR DELETE
  TO anon
  USING (
    EXISTS (
      SELECT 1 FROM public.pets
      WHERE public.pets.id = public.pet_settings.pet_id
        AND public.pets.user_id = (select public.current_pixel_user_id())
    )
  );

DROP POLICY IF EXISTS "Anon can view own preferences" ON public.user_preferences;
CREATE POLICY "Anon can view own preferences"
  ON public.user_preferences FOR SELECT
  TO anon
  USING ((select public.current_pixel_user_id()) = user_id);

DROP POLICY IF EXISTS "Anon can insert own preferences" ON public.user_preferences;
CREATE POLICY "Anon can insert own preferences"
  ON public.user_preferences FOR INSERT
  TO anon
  WITH CHECK ((select public.current_pixel_user_id()) = user_id);

DROP POLICY IF EXISTS "Anon can update own preferences" ON public.user_preferences;
CREATE POLICY "Anon can update own preferences"
  ON public.user_preferences FOR UPDATE
  TO anon
  USING ((select public.current_pixel_user_id()) = user_id)
  WITH CHECK ((select public.current_pixel_user_id()) = user_id);

DROP POLICY IF EXISTS "Anon can delete own preferences" ON public.user_preferences;
CREATE POLICY "Anon can delete own preferences"
  ON public.user_preferences FOR DELETE
  TO anon
  USING ((select public.current_pixel_user_id()) = user_id);
