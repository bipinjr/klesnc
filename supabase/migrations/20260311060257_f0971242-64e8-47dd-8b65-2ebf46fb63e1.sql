
-- Fix: All policies are RESTRICTIVE but need to be PERMISSIVE to grant access
-- Drop and recreate all policies as PERMISSIVE

-- === PARTICIPANTS ===
DROP POLICY IF EXISTS "Admin read all participants" ON participants;
DROP POLICY IF EXISTS "Admin insert parts" ON participants;
DROP POLICY IF EXISTS "Admin update parts" ON participants;
DROP POLICY IF EXISTS "Admin delete parts" ON participants;
DROP POLICY IF EXISTS "Anon register parts" ON participants;

CREATE POLICY "Admin read all participants" ON participants FOR SELECT TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admin insert parts" ON participants FOR INSERT TO authenticated WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admin update parts" ON participants FOR UPDATE TO authenticated USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admin delete parts" ON participants FOR DELETE TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Anon register parts" ON participants FOR INSERT TO anon WITH CHECK (
  name IS NOT NULL AND registration_id IS NOT NULL AND team_name IS NOT NULL AND team_member_number BETWEEN 1 AND 6
);

-- === TEAMS ===
DROP POLICY IF EXISTS "Admin insert teams" ON teams;
DROP POLICY IF EXISTS "Admin update teams" ON teams;
DROP POLICY IF EXISTS "Admin delete teams" ON teams;
DROP POLICY IF EXISTS "Anon register teams" ON teams;

-- Admin needs SELECT to read teams
CREATE POLICY "Admin read teams" ON teams FOR SELECT TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admin insert teams" ON teams FOR INSERT TO authenticated WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admin update teams" ON teams FOR UPDATE TO authenticated USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admin delete teams" ON teams FOR DELETE TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Anon register teams" ON teams FOR INSERT TO anon WITH CHECK (
  team_name IS NOT NULL AND length(team_name) > 0 AND length(team_name) < 100
);

-- === EVENT SETTINGS ===
DROP POLICY IF EXISTS "Public read settings" ON event_settings;
DROP POLICY IF EXISTS "Admin manage settings" ON event_settings;

CREATE POLICY "Public read settings" ON event_settings FOR SELECT TO public USING (true);
CREATE POLICY "Admin manage settings" ON event_settings FOR ALL TO authenticated USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- === NOTIFICATIONS ===
DROP POLICY IF EXISTS "Admin read notifications" ON notifications;
DROP POLICY IF EXISTS "Admin update notifications" ON notifications;

CREATE POLICY "Admin read notifications" ON notifications FOR SELECT TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admin update notifications" ON notifications FOR UPDATE TO authenticated USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
-- Allow trigger inserts
CREATE POLICY "System insert notifications" ON notifications FOR INSERT TO public WITH CHECK (true);

-- === USER ROLES ===
DROP POLICY IF EXISTS "Admins can read roles" ON user_roles;
CREATE POLICY "Admins can read roles" ON user_roles FOR SELECT TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));
-- Allow users to read their own role for auth checks
CREATE POLICY "Users read own role" ON user_roles FOR SELECT TO authenticated USING (user_id = auth.uid());
