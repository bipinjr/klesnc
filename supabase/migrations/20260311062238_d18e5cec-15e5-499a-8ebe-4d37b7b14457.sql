
-- Fix: Tighten anon INSERT policies to prevent privilege injection

-- Participants: prevent setting is_present, face_descriptor, checked_in_at
DROP POLICY IF EXISTS "Anon register parts" ON participants;
CREATE POLICY "Anon register parts"
  ON participants FOR INSERT
  TO anon
  WITH CHECK (
    name IS NOT NULL
    AND registration_id IS NOT NULL
    AND team_name IS NOT NULL
    AND team_member_number BETWEEN 1 AND 6
    AND (is_present IS NULL OR is_present = false)
    AND checked_in_at IS NULL
    AND face_descriptor IS NULL
  );

-- Teams: prevent setting payment_verified or fully_checked_in
DROP POLICY IF EXISTS "Anon register teams" ON teams;
CREATE POLICY "Anon register teams"
  ON teams FOR INSERT
  TO anon
  WITH CHECK (
    team_name IS NOT NULL
    AND length(team_name) > 0
    AND length(team_name) < 100
    AND (payment_verified IS NULL OR payment_verified = false)
    AND (fully_checked_in IS NULL OR fully_checked_in = false)
  );
