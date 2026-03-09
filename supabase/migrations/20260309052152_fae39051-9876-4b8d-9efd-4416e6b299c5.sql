-- Fix 1: Restrict participants SELECT to admins only (was exposing PII to all authenticated users)
DROP POLICY IF EXISTS "Auth read all participants" ON participants;
CREATE POLICY "Admin read all participants" ON participants
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- Fix 2: Recreate public_participants view with SECURITY INVOKER instead of SECURITY DEFINER
DROP VIEW IF EXISTS public_participants;
CREATE VIEW public_participants
  WITH (security_invoker = true)
  AS SELECT
    id, name, team_name, is_team_leader, team_member_number,
    registration_id, is_present, college, photo_url, team_id,
    checked_in_at, created_at
  FROM participants;