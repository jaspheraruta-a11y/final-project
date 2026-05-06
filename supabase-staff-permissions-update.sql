BEGIN;

CREATE OR REPLACE FUNCTION public.is_admin_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.users
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_admin_or_officer()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.users
    WHERE id = auth.uid() AND role IN ('admin', 'officer')
  );
$$;

REVOKE ALL ON FUNCTION public.is_admin_user() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_admin_or_officer() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin_user() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin_or_officer() TO authenticated;

ALTER TABLE public.users
  DROP CONSTRAINT IF EXISTS users_role_check;

ALTER TABLE public.users
  ADD CONSTRAINT users_role_check
  CHECK (role IN ('admin', 'officer', 'user'));

CREATE TABLE IF NOT EXISTS public.staff_permissions (
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  assignment_label TEXT,
  notes TEXT,
  can_view_users BOOLEAN NOT NULL DEFAULT FALSE,
  can_verify_users BOOLEAN NOT NULL DEFAULT FALSE,
  can_manage_incidents BOOLEAN NOT NULL DEFAULT FALSE,
  can_archive_reports BOOLEAN NOT NULL DEFAULT FALSE,
  can_manage_incident_map BOOLEAN NOT NULL DEFAULT FALSE,
  can_send_notifications BOOLEAN NOT NULL DEFAULT FALSE,
  can_export_reports BOOLEAN NOT NULL DEFAULT FALSE,
  can_manage_staff BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by UUID REFERENCES public.users(id)
);

ALTER TABLE public.staff_permissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read own staff permissions" ON public.staff_permissions;
CREATE POLICY "Users can read own staff permissions"
  ON public.staff_permissions FOR SELECT
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Admins can read all staff permissions" ON public.staff_permissions;
CREATE POLICY "Admins can read all staff permissions"
  ON public.staff_permissions FOR SELECT
  USING (public.is_admin_user());

DROP POLICY IF EXISTS "Admins can insert staff permissions" ON public.staff_permissions;
CREATE POLICY "Admins can insert staff permissions"
  ON public.staff_permissions FOR INSERT
  WITH CHECK (public.is_admin_user());

DROP POLICY IF EXISTS "Admins can update staff permissions" ON public.staff_permissions;
CREATE POLICY "Admins can update staff permissions"
  ON public.staff_permissions FOR UPDATE
  USING (public.is_admin_user())
  WITH CHECK (public.is_admin_user());

DROP POLICY IF EXISTS "Admins can delete staff permissions" ON public.staff_permissions;
CREATE POLICY "Admins can delete staff permissions"
  ON public.staff_permissions FOR DELETE
  USING (public.is_admin_user());

DROP POLICY IF EXISTS "Admins can read all users" ON public.users;
CREATE POLICY "Admins can read all users"
  ON public.users FOR SELECT
  USING (public.is_admin_or_officer());

DROP POLICY IF EXISTS "Admins can update users" ON public.users;
CREATE POLICY "Admins can update users"
  ON public.users FOR UPDATE
  USING (public.is_admin_user())
  WITH CHECK (public.is_admin_user());

DROP POLICY IF EXISTS "Admins can read all incidents" ON public.incidents;
CREATE POLICY "Admins can read all incidents"
  ON public.incidents FOR SELECT
  USING (public.is_admin_or_officer());

DROP POLICY IF EXISTS "Admins can update all incidents" ON public.incidents;
CREATE POLICY "Admins can update all incidents"
  ON public.incidents FOR UPDATE
  USING (
    public.is_admin_user()
    OR EXISTS (
      SELECT 1
      FROM public.staff_permissions sp
      WHERE sp.user_id = auth.uid() AND sp.can_manage_incidents = true
    )
  );

DROP POLICY IF EXISTS "Admins can delete all incidents" ON public.incidents;
CREATE POLICY "Admins can delete all incidents"
  ON public.incidents FOR DELETE
  USING (public.is_admin_user());

DROP POLICY IF EXISTS "Admins can read all updates" ON public.incident_updates;
CREATE POLICY "Admins can read all updates"
  ON public.incident_updates FOR SELECT
  USING (public.is_admin_or_officer());

DROP POLICY IF EXISTS "Admins can insert updates" ON public.incident_updates;
CREATE POLICY "Admins can insert updates"
  ON public.incident_updates FOR INSERT
  WITH CHECK (
    public.is_admin_user()
    OR EXISTS (
      SELECT 1
      FROM public.staff_permissions sp
      WHERE sp.user_id = auth.uid() AND sp.can_manage_incidents = true
    )
  );

DROP POLICY IF EXISTS "Admins can read admin notifications" ON public.notifications;
CREATE POLICY "Admins can read admin notifications"
  ON public.notifications FOR SELECT
  USING (target_role = 'admin' AND public.is_admin_or_officer());

DROP POLICY IF EXISTS "Admins can update admin notifications" ON public.notifications;
CREATE POLICY "Admins can update admin notifications"
  ON public.notifications FOR UPDATE
  USING (target_role = 'admin' AND public.is_admin_or_officer());

DROP POLICY IF EXISTS "Admins can delete admin notifications" ON public.notifications;
CREATE POLICY "Admins can delete admin notifications"
  ON public.notifications FOR DELETE
  USING (target_role = 'admin' AND public.is_admin_or_officer());

DROP POLICY IF EXISTS "Admins can insert user notifications" ON public.notifications;
CREATE POLICY "Admins can insert user notifications"
  ON public.notifications FOR INSERT
  WITH CHECK (
    public.is_admin_user()
    OR EXISTS (
      SELECT 1
      FROM public.staff_permissions sp
      WHERE sp.user_id = auth.uid() AND sp.can_send_notifications = true
    )
  );

CREATE INDEX IF NOT EXISTS idx_staff_permissions_updated_at ON public.staff_permissions(updated_at DESC);

COMMIT;

-- Example rollback / reassignment commands:
-- UPDATE public.users SET role = 'officer' WHERE email = 'staff@barangay.gov';
-- INSERT INTO public.staff_permissions (user_id, assignment_label, can_view_users, can_verify_users)
-- VALUES ('<user-uuid>', 'Verification Desk', true, true)
-- ON CONFLICT (user_id) DO UPDATE
-- SET assignment_label = EXCLUDED.assignment_label,
--     can_view_users = EXCLUDED.can_view_users,
--     can_verify_users = EXCLUDED.can_verify_users,
--     updated_at = NOW();
