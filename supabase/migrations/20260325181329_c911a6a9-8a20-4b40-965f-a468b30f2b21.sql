
-- Fix the auto_assign_group_id trigger to use COUNT instead of MAX (prevents gaps)
CREATE OR REPLACE FUNCTION public.auto_assign_group_id()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  next_num integer;
BEGIN
  SELECT COUNT(*) + 1
  INTO next_num
  FROM public.teams;
  
  NEW.group_id := 'DEV' || LPAD(next_num::text, 3, '0');
  RETURN NEW;
END;
$function$;
