
-- Notifications table for admin alerts
CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type text NOT NULL DEFAULT 'team_registration',
  title text NOT NULL,
  message text NOT NULL,
  is_read boolean NOT NULL DEFAULT false,
  metadata jsonb DEFAULT '{}',
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- Admins (authenticated) can read/update notifications
CREATE POLICY "Auth read notifications" ON public.notifications FOR SELECT TO authenticated USING (true);
CREATE POLICY "Auth update notifications" ON public.notifications FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "System insert notifications" ON public.notifications FOR INSERT WITH CHECK (true);

-- Trigger function: auto-create notification on new team registration
CREATE OR REPLACE FUNCTION public.notify_new_team_registration()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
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
$$;

-- Attach trigger to teams table
CREATE TRIGGER on_team_registered
  AFTER INSERT ON public.teams
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_new_team_registration();
