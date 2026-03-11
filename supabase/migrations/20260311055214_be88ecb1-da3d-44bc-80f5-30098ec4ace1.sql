
-- =============================================
-- COMPREHENSIVE SECURITY FIX
-- Fixes: PII exposure, public updates, security definer views,
-- rate limiting, storage policies
-- =============================================

-- 1. DROP DANGEROUS RLS POLICIES
DROP POLICY IF EXISTS "public_select_participants" ON participants;
DROP POLICY IF EXISTS "public_update_participants" ON participants;
DROP POLICY IF EXISTS "public_insert_participants" ON participants;
DROP POLICY IF EXISTS "public_insert_teams" ON teams;
DROP POLICY IF EXISTS "public_update_teams" ON teams;
DROP POLICY IF EXISTS "public_select_teams" ON teams;
DROP POLICY IF EXISTS "Auth read all participants" ON participants;

-- 2. DROP SECURITY DEFINER VIEWS
DROP VIEW IF EXISTS public_participants CASCADE;
DROP VIEW IF EXISTS team_attendance_summary CASCADE;

-- 3. CREATE SECURE REPLACEMENT FUNCTIONS

-- 3a. Public participant data (safe columns only - NO email, phone, face_descriptor)
CREATE OR REPLACE FUNCTION get_public_participants(
  p_team_name TEXT DEFAULT NULL,
  p_registration_id TEXT DEFAULT NULL,
  p_team_id UUID DEFAULT NULL,
  p_is_present BOOLEAN DEFAULT NULL,
  p_limit INTEGER DEFAULT 100,
  p_order_by_checkin BOOLEAN DEFAULT FALSE
)
RETURNS TABLE (
  id UUID,
  name TEXT,
  team_name TEXT,
  team_id UUID,
  team_member_number INTEGER,
  is_team_leader BOOLEAN,
  is_present BOOLEAN,
  checked_in_at TIMESTAMPTZ,
  college TEXT,
  photo_url TEXT,
  registration_id TEXT,
  created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_order_by_checkin THEN
    RETURN QUERY
    SELECT p.id, p.name, p.team_name, p.team_id, p.team_member_number,
           p.is_team_leader, p.is_present, p.checked_in_at,
           p.college, p.photo_url, p.registration_id, p.created_at
    FROM participants p
    WHERE (p_team_name IS NULL OR p.team_name = p_team_name)
      AND (p_registration_id IS NULL OR UPPER(p.registration_id) = UPPER(p_registration_id))
      AND (p_team_id IS NULL OR p.team_id = p_team_id)
      AND (p_is_present IS NULL OR p.is_present = p_is_present)
    ORDER BY p.checked_in_at DESC NULLS LAST
    LIMIT p_limit;
  ELSE
    RETURN QUERY
    SELECT p.id, p.name, p.team_name, p.team_id, p.team_member_number,
           p.is_team_leader, p.is_present, p.checked_in_at,
           p.college, p.photo_url, p.registration_id, p.created_at
    FROM participants p
    WHERE (p_team_name IS NULL OR p.team_name = p_team_name)
      AND (p_registration_id IS NULL OR UPPER(p.registration_id) = UPPER(p_registration_id))
      AND (p_team_id IS NULL OR p.team_id = p_team_id)
      AND (p_is_present IS NULL OR p.is_present = p_is_present)
    ORDER BY p.team_member_number ASC
    LIMIT p_limit;
  END IF;
END;
$$;

-- 3b. Public event statistics (aggregates only)
CREATE OR REPLACE FUNCTION get_public_event_stats()
RETURNS JSON
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result JSON;
BEGIN
  SELECT json_build_object(
    'total_participants', (SELECT COUNT(*) FROM participants),
    'checked_in_count', (SELECT COUNT(*) FROM participants WHERE is_present = true),
    'total_teams', (SELECT COUNT(*) FROM teams),
    'teams_fully_done', (SELECT COUNT(*) FROM teams WHERE fully_checked_in = true)
  ) INTO result;
  RETURN result;
END;
$$;

-- 3c. Team check-in stats for multiple teams (public, no PII)
CREATE OR REPLACE FUNCTION get_team_checkin_stats(p_team_names TEXT[])
RETURNS TABLE (team_name TEXT, total BIGINT, checked_in BIGINT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.team_name,
         COUNT(*) AS total,
         COUNT(*) FILTER (WHERE p.is_present = true) AS checked_in
  FROM participants p
  WHERE p.team_name = ANY(p_team_names)
  GROUP BY p.team_name;
$$;

-- 3d. Update participant after registration (face + QR, time-limited to 2 hours)
CREATE OR REPLACE FUNCTION update_participant_after_registration(
  p_registration_id TEXT,
  p_face_descriptor JSONB DEFAULT NULL,
  p_qr_code_url TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM participants
    WHERE registration_id = p_registration_id
    AND created_at > NOW() - INTERVAL '2 hours'
  ) THEN
    RETURN FALSE;
  END IF;

  UPDATE participants SET
    face_descriptor = COALESCE(p_face_descriptor, participants.face_descriptor),
    qr_code_url = COALESCE(p_qr_code_url, participants.qr_code_url)
  WHERE registration_id = p_registration_id;
  RETURN TRUE;
END;
$$;

-- 3e. Update team payment URL (time-limited to 2 hours)
CREATE OR REPLACE FUNCTION update_team_payment_url(p_team_id UUID, p_payment_url TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM teams WHERE id = p_team_id AND registered_at > NOW() - INTERVAL '2 hours'
  ) THEN
    RETURN FALSE;
  END IF;
  UPDATE teams SET payment_screenshot_url = p_payment_url WHERE id = p_team_id;
  RETURN TRUE;
END;
$$;

-- 4. RATE LIMITING
CREATE TABLE IF NOT EXISTS rate_limits (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  identifier TEXT NOT NULL,
  action TEXT NOT NULL,
  attempt_count INTEGER DEFAULT 1,
  first_attempt TIMESTAMPTZ DEFAULT NOW(),
  last_attempt TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(identifier, action)
);

ALTER TABLE rate_limits ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Functions manage rate limits"
  ON rate_limits FOR ALL
  USING (true)
  WITH CHECK (true);

CREATE OR REPLACE FUNCTION check_registration_rate_limit(p_identifier TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INTEGER;
BEGIN
  DELETE FROM rate_limits
  WHERE action = 'registration' AND first_attempt < NOW() - INTERVAL '1 hour';

  SELECT attempt_count INTO v_count
  FROM rate_limits
  WHERE identifier = p_identifier AND action = 'registration';

  IF v_count IS NULL THEN
    INSERT INTO rate_limits (identifier, action)
    VALUES (p_identifier, 'registration')
    ON CONFLICT (identifier, action)
    DO UPDATE SET attempt_count = rate_limits.attempt_count + 1, last_attempt = NOW();
    RETURN TRUE;
  ELSIF v_count >= 5 THEN
    RETURN FALSE;
  ELSE
    UPDATE rate_limits SET attempt_count = attempt_count + 1, last_attempt = NOW()
    WHERE identifier = p_identifier AND action = 'registration';
    RETURN TRUE;
  END IF;
END;
$$;

-- 5. FIX STORAGE POLICIES
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE tablename = 'objects' AND schemaname = 'storage'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON storage.objects', pol.policyname);
  END LOOP;
END $$;

-- Public read participant photos (bucket is public)
CREATE POLICY "Public view participant photos"
  ON storage.objects FOR SELECT TO public
  USING (bucket_id = 'participant-photos');

-- Anon upload participant photos (registration)
CREATE POLICY "Anon upload participant photos"
  ON storage.objects FOR INSERT TO anon
  WITH CHECK (bucket_id = 'participant-photos');

-- Anon upload payment screenshots (registration)
CREATE POLICY "Anon upload payment screenshots"
  ON storage.objects FOR INSERT TO anon
  WITH CHECK (bucket_id = 'payment-screenshots');

-- Admin full storage access
CREATE POLICY "Admin manage all storage"
  ON storage.objects FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
