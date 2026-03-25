
-- Fix existing group_id gaps by reassigning sequentially based on registration order
DO $$
DECLARE
  rec RECORD;
  seq INTEGER := 0;
BEGIN
  FOR rec IN
    SELECT team_name FROM teams ORDER BY registered_at ASC
  LOOP
    seq := seq + 1;
    UPDATE teams SET group_id = 'DEV' || LPAD(seq::text, 3, '0') WHERE team_name = rec.team_name;
  END LOOP;
END $$;
