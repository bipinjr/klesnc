-- Add group_id column
ALTER TABLE public.teams ADD COLUMN group_id text;

-- Populate existing teams based on registration order
WITH numbered AS (
  SELECT id, 'DEV' || LPAD(ROW_NUMBER() OVER (ORDER BY registered_at ASC)::text, 3, '0') AS gid
  FROM public.teams
)
UPDATE public.teams t SET group_id = n.gid FROM numbered n WHERE t.id = n.id;

-- Create a function to auto-assign group_id on new team insert
CREATE OR REPLACE FUNCTION public.auto_assign_group_id()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  next_num integer;
BEGIN
  SELECT COALESCE(MAX(NULLIF(REPLACE(group_id, 'DEV', ''), '')::integer), 0) + 1
  INTO next_num
  FROM public.teams
  WHERE group_id IS NOT NULL AND group_id LIKE 'DEV%';
  
  NEW.group_id := 'DEV' || LPAD(next_num::text, 3, '0');
  RETURN NEW;
END;
$$;

-- Create trigger
CREATE TRIGGER on_team_insert_assign_group_id
  BEFORE INSERT ON public.teams
  FOR EACH ROW
  WHEN (NEW.group_id IS NULL)
  EXECUTE FUNCTION public.auto_assign_group_id();