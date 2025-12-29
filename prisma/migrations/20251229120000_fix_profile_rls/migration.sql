-- Disable RLS on Profile table to allow inserts from application
-- Alternatively, you can create policies instead of disabling RLS
ALTER TABLE "Profile" DISABLE ROW LEVEL SECURITY;

-- If you prefer to keep RLS enabled, uncomment and use these policies instead:
-- CREATE POLICY "Enable insert for authenticated users" ON "Profile"
--   FOR INSERT
--   TO authenticated
--   WITH CHECK (true);
--
-- CREATE POLICY "Enable read for users based on id" ON "Profile"
--   FOR SELECT
--   TO authenticated
--   USING (auth.uid() = id);
--
-- CREATE POLICY "Enable update for users based on id" ON "Profile"
--   FOR UPDATE
--   TO authenticated
--   USING (auth.uid() = id);

