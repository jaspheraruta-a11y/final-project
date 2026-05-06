-- Officer role upgrade for existing deployments
-- Run this in Supabase SQL Editor after backing up your project.

BEGIN;

-- 1. Expand supported roles without changing existing user data.
ALTER TABLE public.users
  DROP CONSTRAINT IF EXISTS users_role_check;

ALTER TABLE public.users
  ADD CONSTRAINT users_role_check
  CHECK (role IN ('admin', 'officer', 'user'));

-- 2. Let officers read user identities needed by incident operations.
DROP POLICY IF EXISTS "Admins can read all users" ON public.users;
CREATE POLICY "Admins can read all users"
  ON public.users FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.users u2
      WHERE u2.id = auth.uid() AND u2.role IN ('admin', 'officer')
    )
  );

-- 3. Let officers manage incident operations without granting full system admin.
DROP POLICY IF EXISTS "Admins can read all incidents" ON public.incidents;
CREATE POLICY "Admins can read all incidents"
  ON public.incidents FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.users
      WHERE id = auth.uid() AND role IN ('admin', 'officer')
    )
  );

DROP POLICY IF EXISTS "Admins can update all incidents" ON public.incidents;
CREATE POLICY "Admins can update all incidents"
  ON public.incidents FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.users
      WHERE id = auth.uid() AND role IN ('admin', 'officer')
    )
  );

DROP POLICY IF EXISTS "Admins can read all updates" ON public.incident_updates;
CREATE POLICY "Admins can read all updates"
  ON public.incident_updates FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.users
      WHERE id = auth.uid() AND role IN ('admin', 'officer')
    )
  );

DROP POLICY IF EXISTS "Admins can insert updates" ON public.incident_updates;
CREATE POLICY "Admins can insert updates"
  ON public.incident_updates FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.users
      WHERE id = auth.uid() AND role IN ('admin', 'officer')
    )
  );

-- 4. Officers can receive and manage the same operational notifications as admins.
DROP POLICY IF EXISTS "Admins can read admin notifications" ON public.notifications;
CREATE POLICY "Admins can read admin notifications"
  ON public.notifications FOR SELECT
  USING (
    target_role = 'admin' AND EXISTS (
      SELECT 1 FROM public.users
      WHERE id = auth.uid() AND role IN ('admin', 'officer')
    )
  );

DROP POLICY IF EXISTS "Admins can update admin notifications" ON public.notifications;
CREATE POLICY "Admins can update admin notifications"
  ON public.notifications FOR UPDATE
  USING (
    target_role = 'admin' AND EXISTS (
      SELECT 1 FROM public.users
      WHERE id = auth.uid() AND role IN ('admin', 'officer')
    )
  );

DROP POLICY IF EXISTS "Admins can delete admin notifications" ON public.notifications;
CREATE POLICY "Admins can delete admin notifications"
  ON public.notifications FOR DELETE
  USING (
    target_role = 'admin' AND EXISTS (
      SELECT 1 FROM public.users
      WHERE id = auth.uid() AND role IN ('admin', 'officer')
    )
  );

DROP POLICY IF EXISTS "Admins can insert user notifications" ON public.notifications;
CREATE POLICY "Admins can insert user notifications"
  ON public.notifications FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.users
      WHERE id = auth.uid() AND role IN ('admin', 'officer')
    )
  );

COMMIT;

-- Optional examples:
-- UPDATE public.users SET role = 'officer' WHERE email = 'staff@barangay.gov';
