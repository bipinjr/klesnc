
-- 1. Make participant-photos bucket private
UPDATE storage.buckets SET public = false WHERE id = 'participant-photos';

-- 2. Storage policies for participant-photos
CREATE POLICY "Auth read participant photos" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'participant-photos');
CREATE POLICY "Auth write participant photos" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'participant-photos');
CREATE POLICY "Auth update participant photos" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'participant-photos');
CREATE POLICY "Auth delete participant photos" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'participant-photos');
CREATE POLICY "Anon upload participant photos" ON storage.objects FOR INSERT TO anon WITH CHECK (bucket_id = 'participant-photos');
CREATE POLICY "Anon read participant photos" ON storage.objects FOR SELECT TO anon USING (bucket_id = 'participant-photos');

-- 3. Admin roles system
CREATE TYPE public.app_role AS ENUM ('admin', 'moderator', 'user');

CREATE TABLE public.user_roles (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    role app_role NOT NULL,
    UNIQUE (user_id, role)
);

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- has_role function (SECURITY DEFINER, fixed search_path)
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$$;

-- Only admins can read roles
CREATE POLICY "Admins can read roles" ON public.user_roles FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- Seed current admin
INSERT INTO public.user_roles (user_id, role)
SELECT id, 'admin'::app_role FROM auth.users WHERE email = 'kannadiga0414@gmail.com'
ON CONFLICT DO NOTHING;

-- 4. Replace broad authenticated write policies with admin-only

-- participants: INSERT (admin only for admin operations, anon for registration)
DROP POLICY IF EXISTS "Auth full parts" ON participants;
CREATE POLICY "Admin insert parts" ON participants FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Anon register parts" ON participants FOR INSERT TO anon
  WITH CHECK (true);

-- participants: UPDATE (admin only)
DROP POLICY IF EXISTS "Auth update attendance" ON participants;
CREATE POLICY "Admin update parts" ON participants FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- participants: DELETE (admin only)
DROP POLICY IF EXISTS "Auth delete parts" ON participants;
CREATE POLICY "Admin delete parts" ON participants FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- teams: INSERT (admin + anon for registration)
DROP POLICY IF EXISTS "Auth full teams" ON teams;
CREATE POLICY "Admin insert teams" ON teams FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Anon register teams" ON teams FOR INSERT TO anon
  WITH CHECK (true);

-- teams: UPDATE (admin only)
DROP POLICY IF EXISTS "Auth update teams" ON teams;
CREATE POLICY "Admin update teams" ON teams FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- teams: DELETE (admin only)
DROP POLICY IF EXISTS "Auth delete teams" ON teams;
CREATE POLICY "Admin delete teams" ON teams FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- event_settings: ALL (admin only, keep public read)
DROP POLICY IF EXISTS "Auth manage settings" ON event_settings;
CREATE POLICY "Admin manage settings" ON event_settings FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- notifications: read/update (admin only)
DROP POLICY IF EXISTS "Auth read notifications" ON notifications;
CREATE POLICY "Admin read notifications" ON notifications FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Auth update notifications" ON notifications;
CREATE POLICY "Admin update notifications" ON notifications FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- 5. Fix notify_new_team_registration search_path
CREATE OR REPLACE FUNCTION public.notify_new_team_registration()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
BEGIN
  INSERT INTO public.notifications (type, title, message, metadata)
  VALUES (
    'team_registration',
    'New Team Registered!',
    'Team "' || NEW.team_name || '" from ' || COALESCE(NEW.college, 'Unknown College') || ' has registered.',
    jsonb_build_object('team_id', NEW.id, 'team_name', NEW.team_name, 'college', NEW.college)
  );
  RETURN NEW;
END;
$function$;
