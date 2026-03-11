
-- =============================================
-- FIX ERROR 1: Drop public SELECT on participants
-- (exposes PII + biometric data to anon users)
-- =============================================
DROP POLICY IF EXISTS "public_select_participants" ON participants;

-- =============================================
-- FIX ERROR 2: Drop public UPDATE on participants
-- (anyone can modify check-in status + biometrics)
-- =============================================
DROP POLICY IF EXISTS "public_update_participants" ON participants;

-- =============================================
-- CLEANUP: Drop other redundant overly-permissive policies
-- =============================================
DROP POLICY IF EXISTS "public_insert_participants" ON participants;
DROP POLICY IF EXISTS "public_insert_teams" ON teams;
DROP POLICY IF EXISTS "public_update_teams" ON teams;
DROP POLICY IF EXISTS "public_select_teams" ON teams;

-- =============================================
-- FIX ERROR 3: Recreate public_participants view
-- WITHOUT security_invoker so anon can read it
-- (view only exposes safe columns, no PII/biometrics)
-- =============================================
DROP VIEW IF EXISTS public_participants;

CREATE VIEW public_participants AS
SELECT
  id, name, team_name, team_id, team_member_number,
  is_team_leader, is_present, checked_in_at,
  college, photo_url, registration_id, created_at
FROM participants;

GRANT SELECT ON public_participants TO anon, authenticated;
