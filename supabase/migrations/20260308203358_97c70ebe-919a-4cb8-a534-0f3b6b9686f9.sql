-- Fix 1: Remove overly permissive anon INSERT on notifications
-- The trigger notify_new_team_registration() runs as SECURITY DEFINER and bypasses RLS
DROP POLICY IF EXISTS "System insert notifications" ON public.notifications;

-- Fix 2: Remove anon read access to participant photos (biometric data)
-- Photos should only be served via signed URLs
DROP POLICY IF EXISTS "Anon read participant photos" ON storage.objects;