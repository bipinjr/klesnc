ALTER TABLE public.teams ADD COLUMN IF NOT EXISTS domain text;
ALTER TABLE public.participants ADD COLUMN IF NOT EXISTS domain text;