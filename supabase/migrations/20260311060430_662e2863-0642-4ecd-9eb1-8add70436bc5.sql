
-- Fix: Remove public INSERT on notifications, trigger uses SECURITY DEFINER so it bypasses RLS
DROP POLICY IF EXISTS "System insert notifications" ON notifications;
