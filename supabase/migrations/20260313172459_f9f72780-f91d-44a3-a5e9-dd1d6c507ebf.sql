
CREATE SEQUENCE IF NOT EXISTS public.registration_seq START 1;

CREATE OR REPLACE FUNCTION public.next_registration_id()
RETURNS text
LANGUAGE sql
VOLATILE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT 'KLEHACK_' || LPAD(nextval('public.registration_seq')::text, 3, '0');
$$;
