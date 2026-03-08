-- 1. Drop the anon SELECT policy from participants table (direct table access)
DROP POLICY IF EXISTS "Anon read limited participants" ON participants;

-- 2. Grant SELECT on the restricted view to anon
GRANT SELECT ON public.public_participants TO anon;

-- 3. Drop any remaining public update policy (in case it wasn't dropped before)
DROP POLICY IF EXISTS "Public update attendance" ON participants;