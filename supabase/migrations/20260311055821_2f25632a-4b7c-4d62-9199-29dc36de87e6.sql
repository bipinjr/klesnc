
-- 1. Fix rate_limits: Remove public ALL policy, no direct access needed
DROP POLICY IF EXISTS "Functions manage rate limits" ON rate_limits;

-- Rate limits only accessed by SECURITY DEFINER functions, no direct policy needed
-- But we need at least a policy for the functions to work via service role
-- Since all access is via SECURITY DEFINER functions, we can lock it down completely

-- 2. Fix anon INSERT policies - add basic validation instead of WITH CHECK (true)
DROP POLICY IF EXISTS "Anon register parts" ON participants;
CREATE POLICY "Anon register parts"
  ON participants FOR INSERT
  TO anon
  WITH CHECK (
    name IS NOT NULL 
    AND registration_id IS NOT NULL 
    AND team_name IS NOT NULL
    AND team_member_number BETWEEN 1 AND 6
  );

DROP POLICY IF EXISTS "Anon register teams" ON teams;
CREATE POLICY "Anon register teams"
  ON teams FOR INSERT
  TO anon
  WITH CHECK (
    team_name IS NOT NULL
    AND length(team_name) > 0
    AND length(team_name) < 100
  );

-- 3. Fix teams public SELECT - replace with restricted policy excluding payment_screenshot_url
-- We can't column-restrict via RLS, so create an RPC instead and remove public SELECT
DROP POLICY IF EXISTS "Public read teams" ON teams;

-- Admin can still read all
-- Keep existing admin policies

-- Create public RPC for team reads (no payment_screenshot_url exposed)
CREATE OR REPLACE FUNCTION get_public_team_info(p_team_name text DEFAULT NULL, p_team_id uuid DEFAULT NULL)
RETURNS TABLE (
  id uuid,
  team_name text,
  college text,
  payment_verified boolean,
  fully_checked_in boolean,
  registered_at timestamptz,
  domain text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT t.id, t.team_name, t.college, t.payment_verified, 
         t.fully_checked_in, t.registered_at, t.domain
  FROM teams t
  WHERE (p_team_name IS NULL OR t.team_name ILIKE p_team_name)
    AND (p_team_id IS NULL OR t.id = p_team_id);
$$;

GRANT EXECUTE ON FUNCTION get_public_team_info TO anon, authenticated;
