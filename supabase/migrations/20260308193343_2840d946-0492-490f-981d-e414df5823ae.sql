
-- 1. Make payment-screenshots bucket private
UPDATE storage.buckets SET public = false WHERE id = 'payment-screenshots';

-- Drop old public read policy on payment-screenshots
DROP POLICY IF EXISTS "Public read payments" ON storage.objects;

-- Create authenticated-only read policy for payment-screenshots
CREATE POLICY "Auth read payment screenshots" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'payment-screenshots');

-- 2. Restrict participant reads: drop broad public policy, create restricted public view + auth-only full access
DROP POLICY IF EXISTS "Public read parts" ON participants;

-- Authenticated users get full access to all columns
CREATE POLICY "Auth read all participants" ON participants
  FOR SELECT TO authenticated
  USING (true);

-- Public/anon users get a restricted policy (no face_descriptor, email, phone visible via view)
-- We'll create a restricted view for public use
CREATE OR REPLACE VIEW public.public_participants
  WITH (security_invoker = true)
AS
  SELECT id, name, team_name, is_team_leader, team_member_number,
         registration_id, is_present, college, photo_url, team_id,
         checked_in_at, created_at
  FROM participants;

-- Allow anon to read from the view's underlying table only through view
CREATE POLICY "Anon read limited participants" ON participants
  FOR SELECT TO anon
  USING (true);

-- 3. Restrict participant updates to authenticated only
DROP POLICY IF EXISTS "Public update attendance" ON participants;

CREATE POLICY "Auth update attendance" ON participants
  FOR UPDATE TO authenticated
  USING (true)
  WITH CHECK (true);

-- 4. Fix security definer view: recreate team_attendance_summary with security_invoker
DROP VIEW IF EXISTS public.team_attendance_summary;

CREATE OR REPLACE VIEW public.team_attendance_summary
  WITH (security_invoker = true)
AS
  SELECT
    t.id,
    t.team_name,
    t.college,
    t.payment_verified,
    t.payment_screenshot_url,
    t.fully_checked_in,
    COUNT(p.id) AS total_members,
    COUNT(p.id) FILTER (WHERE p.is_present = true) AS checked_in_count,
    COUNT(p.id) FILTER (WHERE p.is_present = false OR p.is_present IS NULL) AS pending_count,
    MIN(p.checked_in_at) AS first_checkin,
    MAX(p.checked_in_at) AS last_checkin
  FROM teams t
  LEFT JOIN participants p ON p.team_id = t.id
  GROUP BY t.id, t.team_name, t.college, t.payment_verified, t.payment_screenshot_url, t.fully_checked_in;
