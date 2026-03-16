CREATE OR REPLACE FUNCTION public.reset_registration_sequence()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;
  ALTER SEQUENCE public.registration_seq RESTART WITH 1;
END;
$$;