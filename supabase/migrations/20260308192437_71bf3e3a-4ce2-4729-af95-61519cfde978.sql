CREATE OR REPLACE TRIGGER on_team_registered
  AFTER INSERT ON public.teams
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_new_team_registration();