-- ============================================================
-- Barangay Sugod Incident Report System - Supabase SQL Schema
-- Run this in your Supabase SQL Editor
-- ============================================================

-- 1. USERS TABLE
-- (extends Supabase's auth.users)
CREATE TABLE IF NOT EXISTS public.users (
  id          UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email       TEXT NOT NULL,
  role        TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'officer', 'user')),
  full_name    TEXT,
  phone        TEXT,
  status       TEXT DEFAULT 'pending_verification',
  address      TEXT,
  avatar_url   TEXT,
  city         TEXT,
  province     TEXT,
  zip_code     TEXT,
  civil_status TEXT,
  date_of_birth DATE,
  sex          TEXT,
  citizenship  TEXT,
  purok_sitio  TEXT,
  residency_proof_url TEXT,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

-- Backfill for existing environments
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS full_name TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'pending_verification';
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS address TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS avatar_url TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS city TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS province TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS zip_code TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS civil_status TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS date_of_birth DATE;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS sex TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS citizenship TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS purok_sitio TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS residency_proof_url TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS barangay TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS resident_type TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS length_of_stay TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS valid_id_type TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS valid_id_number TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS household_number TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS last_seen TIMESTAMPTZ;

-- 2. INCIDENTS TABLE
CREATE TABLE IF NOT EXISTS public.incidents (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title          TEXT NOT NULL,
  description    TEXT NOT NULL,
  incident_type  TEXT NOT NULL CHECK (incident_type IN ('safety','security','maintenance','environmental','other')),
  location       TEXT NOT NULL,
  latitude       NUMERIC(9,6),
  longitude      NUMERIC(9,6),
  date           DATE,
  image_url      TEXT,
  status         TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','in_review','resolved','blocked')),
  priority       TEXT NOT NULL DEFAULT 'low' CHECK (priority IN ('low','medium','high','critical')),
  admin_comment  TEXT,
  featured_on_landing BOOLEAN NOT NULL DEFAULT FALSE,
  featured_summary TEXT,
  resolved_at    TIMESTAMPTZ,
  archived       BOOLEAN NOT NULL DEFAULT FALSE,
  archived_at    TIMESTAMPTZ,
  archived_by    UUID REFERENCES public.users(id),
  created_at     TIMESTAMPTZ DEFAULT NOW()
);

-- Backfill archive columns for existing environments
ALTER TABLE public.incidents ADD COLUMN IF NOT EXISTS featured_on_landing BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.incidents ADD COLUMN IF NOT EXISTS featured_summary TEXT;
ALTER TABLE public.incidents ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ;
ALTER TABLE public.incidents ADD COLUMN IF NOT EXISTS archived BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.incidents ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;
ALTER TABLE public.incidents ADD COLUMN IF NOT EXISTS archived_by UUID REFERENCES public.users(id);

-- 3. INCIDENT UPDATES TABLE
CREATE TABLE IF NOT EXISTS public.incident_updates (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id  UUID NOT NULL REFERENCES public.incidents(id) ON DELETE CASCADE,
  message      TEXT NOT NULL,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

-- 4. NOTIFICATIONS TABLE
CREATE TABLE IF NOT EXISTS public.notifications (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID REFERENCES public.users(id) ON DELETE CASCADE,
  target_role  TEXT NOT NULL CHECK (target_role IN ('admin','user')),
  type         TEXT NOT NULL DEFAULT 'info',
  title        TEXT NOT NULL,
  body         TEXT,
  incident_id  UUID REFERENCES public.incidents(id) ON DELETE CASCADE,
  action_url   TEXT,
  read_at      TIMESTAMPTZ,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

-- 5. INVENTORY TABLE
CREATE TABLE IF NOT EXISTS public.inventory_items (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_code       TEXT,
  item_name       TEXT NOT NULL,
  category        TEXT NOT NULL DEFAULT 'office' CHECK (category IN ('office','safety','medical','maintenance','technology','other')),
  quantity        INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  unit            TEXT NOT NULL DEFAULT 'pcs',
  item_condition  TEXT NOT NULL DEFAULT 'good' CHECK (item_condition IN ('new','good','fair','damaged')),
  status          TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available','low_stock','out_of_stock')),
  location        TEXT,
  notes           TEXT,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

-- 6. SHARED APP SETTINGS TABLE
CREATE TABLE IF NOT EXISTS public.app_settings (
  setting_key   TEXT PRIMARY KEY,
  setting_value JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

-- 7. EMERGENCY CALL LOGS TABLE
CREATE TABLE IF NOT EXISTS public.emergency_call_logs (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  phone_number_called TEXT NOT NULL,
  location            TEXT,
  latitude            NUMERIC(9,6),
  longitude           NUMERIC(9,6),
  location_status     TEXT NOT NULL DEFAULT 'unavailable' CHECK (location_status IN ('captured', 'unavailable', 'unsupported')),
  call_status         TEXT NOT NULL DEFAULT 'initiated' CHECK (call_status IN ('initiated', 'failed')),
  response_status     TEXT NOT NULL DEFAULT 'pending' CHECK (response_status IN ('pending', 'responding', 'rescued', 'resolved', 'cancelled')),
  error_message       TEXT,
  resolved_at         TIMESTAMPTZ,
  updated_at          TIMESTAMPTZ DEFAULT NOW(),
  created_at          TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.emergency_call_logs ADD COLUMN IF NOT EXISTS response_status TEXT NOT NULL DEFAULT 'pending';
ALTER TABLE public.emergency_call_logs ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ;
ALTER TABLE public.emergency_call_logs ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- ============================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incident_updates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.emergency_call_logs ENABLE ROW LEVEL SECURITY;

-- USERS policies
CREATE POLICY "Users can read own profile"
  ON public.users FOR SELECT
  USING (auth.uid() = id);

CREATE POLICY "Users can insert own profile"
  ON public.users FOR INSERT
  WITH CHECK (auth.uid() = id);

CREATE POLICY "Users can update own profile"
  ON public.users FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Admin checks should rely on the authoritative users table, not auth metadata.
-- This keeps admin capabilities working even if auth.user_metadata.role is stale.
CREATE POLICY "Admins can read all users"
  ON public.users FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.users u2
      WHERE u2.id = auth.uid() AND u2.role IN ('admin', 'officer')
    )
  );

CREATE POLICY "Admins can update users"
  ON public.users FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.users u2
      WHERE u2.id = auth.uid() AND u2.role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.users u2
      WHERE u2.id = auth.uid() AND u2.role = 'admin'
    )
  );

-- INCIDENTS policies
CREATE POLICY "Users can read own incidents"
  ON public.incidents FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "Admins can read all incidents"
  ON public.incidents FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.users WHERE id = auth.uid() AND role IN ('admin', 'officer')
    )
  );

CREATE POLICY "Public can read featured resolved incidents"
  ON public.incidents FOR SELECT
  USING (
    status = 'resolved'
    AND featured_on_landing = true
    AND (archived = false OR archived IS NULL)
  );

CREATE POLICY "Users can insert own incidents"
  ON public.incidents FOR INSERT
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can update own editable incidents"
  ON public.incidents FOR UPDATE
  USING (user_id = auth.uid() AND status IN ('pending','in_review'))
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Admins can update all incidents"
  ON public.incidents FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.users WHERE id = auth.uid() AND role IN ('admin', 'officer')
    )
  );

CREATE POLICY "Users can delete own pending incidents"
  ON public.incidents FOR DELETE
  USING (user_id = auth.uid() AND status = 'pending');

CREATE POLICY "Admins can delete all incidents"
  ON public.incidents FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin'
    )
  );

-- INCIDENT UPDATES policies
CREATE POLICY "Users can read updates on own incidents"
  ON public.incident_updates FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.incidents WHERE id = incident_id AND user_id = auth.uid()
    )
  );

CREATE POLICY "Admins can read all updates"
  ON public.incident_updates FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.users WHERE id = auth.uid() AND role IN ('admin', 'officer')
    )
  );

CREATE POLICY "Admins can insert updates"
  ON public.incident_updates FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.users WHERE id = auth.uid() AND role IN ('admin', 'officer')
    )
  );

-- NOTIFICATIONS policies
CREATE POLICY "Admins can read admin notifications"
  ON public.notifications FOR SELECT
  USING (
    target_role = 'admin' AND EXISTS (
      SELECT 1 FROM public.users WHERE id = auth.uid() AND role IN ('admin', 'officer')
    )
  );

CREATE POLICY "Users can read own notifications"
  ON public.notifications FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "Admins can update admin notifications"
  ON public.notifications FOR UPDATE
  USING (
    target_role = 'admin' AND EXISTS (
      SELECT 1 FROM public.users WHERE id = auth.uid() AND role IN ('admin', 'officer')
    )
  );

CREATE POLICY "Users can update own notifications"
  ON public.notifications FOR UPDATE
  USING (user_id = auth.uid());

CREATE POLICY "Admins can delete admin notifications"
  ON public.notifications FOR DELETE
  USING (
    target_role = 'admin' AND EXISTS (
      SELECT 1 FROM public.users WHERE id = auth.uid() AND role IN ('admin', 'officer')
    )
  );

CREATE POLICY "Users can delete own notifications"
  ON public.notifications FOR DELETE
  USING (user_id = auth.uid());

CREATE POLICY "Allow inserting admin or own notifications"
  ON public.notifications FOR INSERT
  WITH CHECK (target_role = 'admin' OR user_id = auth.uid());

-- Allow admins to insert notifications for any user (needed for admin notes/status updates)
CREATE POLICY "Admins can insert user notifications"
  ON public.notifications FOR INSERT
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.users WHERE id = auth.uid() AND role IN ('admin', 'officer'))
  );

-- INVENTORY policies
CREATE POLICY "Admins can read inventory"
  ON public.inventory_items FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin'
    )
  );

CREATE POLICY "Admins can insert inventory"
  ON public.inventory_items FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin'
    )
  );

CREATE POLICY "Admins can update inventory"
  ON public.inventory_items FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin'
    )
  );

CREATE POLICY "Admins can delete inventory"
  ON public.inventory_items FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin'
    )
  );

-- APP SETTINGS policies
CREATE POLICY "Authenticated users can read app settings"
  ON public.app_settings FOR SELECT
  USING (auth.role() = 'authenticated');

CREATE POLICY "Admins can insert app settings"
  ON public.app_settings FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin'
    )
  );

CREATE POLICY "Admins can update app settings"
  ON public.app_settings FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin'
    )
  );

-- EMERGENCY CALL LOG policies
CREATE POLICY "Users can insert own emergency call logs"
  ON public.emergency_call_logs FOR INSERT
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can read own emergency call logs"
  ON public.emergency_call_logs FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "Admins can read all emergency call logs"
  ON public.emergency_call_logs FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.users WHERE id = auth.uid() AND role IN ('admin', 'officer')
    )
  );

CREATE POLICY "Admins can update emergency call logs"
  ON public.emergency_call_logs FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.users WHERE id = auth.uid() AND role IN ('admin', 'officer')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.users WHERE id = auth.uid() AND role IN ('admin', 'officer')
    )
  );

INSERT INTO public.app_settings (setting_key, setting_value)
VALUES (
  'system',
  jsonb_build_object(
    'barangay_name', 'Barangay Sugod Incident Report System',
    'desk_hotline', '(02) 1234-5678',
    'emergency_hotline', '911',
    'office_hours', 'Mon-Fri, 8:00 AM - 5:00 PM',
    'office_location_label', 'Barangay HQ',
    'office_latitude', '7.9428367',
    'office_longitude', '125.1209248'
  )
)
ON CONFLICT (setting_key) DO NOTHING;

INSERT INTO public.app_settings (setting_key, setting_value)
VALUES (
  'workflow',
  jsonb_build_object(
    'auto_archive_resolved', false,
    'require_proof_before_review', true,
    'notify_admin_on_new_report', true,
    'critical_alert_banner', true
  )
)
ON CONFLICT (setting_key) DO NOTHING;

-- ============================================================
-- STORAGE BUCKET
-- ============================================================
-- Run this in the Supabase Dashboard > Storage > New Bucket
-- OR via SQL:

INSERT INTO storage.buckets (id, name, public) 
VALUES ('incident-files', 'incident-files', true)
ON CONFLICT DO NOTHING;

-- Private bucket dedicated to residency proofs (admin-only visibility)
INSERT INTO storage.buckets (id, name, public)
VALUES ('residency-proofs', 'residency-proofs', false)
ON CONFLICT DO NOTHING;

-- Ensure the residency bucket stays private even if it already exists
UPDATE storage.buckets SET public = false WHERE id = 'residency-proofs';

-- Storage policies
CREATE POLICY "Authenticated users can upload incident files"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'incident-files' AND auth.role() = 'authenticated');

-- Allow replacing own files (needed for Storage upsert)
CREATE POLICY "Authenticated users can update incident files"
  ON storage.objects FOR UPDATE
  USING (bucket_id = 'incident-files' AND auth.role() = 'authenticated')
  WITH CHECK (bucket_id = 'incident-files' AND auth.role() = 'authenticated');

-- (Optional) Allow users to delete their uploads if you expose that UI
CREATE POLICY "Authenticated users can delete incident files"
  ON storage.objects FOR DELETE
  USING (bucket_id = 'incident-files' AND auth.role() = 'authenticated');

-- Admin-only read access for residency proofs (keeps proofs hidden from the public)
CREATE POLICY "Admins can view residency proofs"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'residency-proofs' AND EXISTS (
      SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin'
    )
  );

-- Residents can upload/update only their own proof files (path must start with residency/<userId>-)
CREATE POLICY "Users can upload own residency proof"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'residency-proofs'
    AND name LIKE concat('residency/', auth.uid()::text, '-%')
    AND auth.role() = 'authenticated'
  );

CREATE POLICY "Users can update own residency proof"
  ON storage.objects FOR UPDATE
  USING (
    bucket_id = 'residency-proofs'
    AND name LIKE concat('residency/', auth.uid()::text, '-%')
    AND auth.role() = 'authenticated'
  )
  WITH CHECK (
    bucket_id = 'residency-proofs'
    AND name LIKE concat('residency/', auth.uid()::text, '-%')
    AND auth.role() = 'authenticated'
  );

CREATE POLICY "Admins can manage residency proofs"
  ON storage.objects FOR ALL
  USING (
    bucket_id = 'residency-proofs' AND EXISTS (
      SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin'
    )
  )
  WITH CHECK (
    bucket_id = 'residency-proofs' AND EXISTS (
      SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin'
    )
  );

-- ============================================================
-- INDEXES for performance
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_incidents_user_id ON public.incidents(user_id);
CREATE INDEX IF NOT EXISTS idx_incidents_status ON public.incidents(status);
CREATE INDEX IF NOT EXISTS idx_incidents_created_at ON public.incidents(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_incidents_archived ON public.incidents(archived);
CREATE INDEX IF NOT EXISTS idx_incidents_featured_resolved ON public.incidents(featured_on_landing, status, resolved_at DESC);
CREATE INDEX IF NOT EXISTS idx_incident_updates_incident_id ON public.incident_updates(incident_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user_role ON public.notifications(user_id, target_role);
CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON public.notifications(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inventory_items_name ON public.inventory_items(item_name);
CREATE INDEX IF NOT EXISTS idx_inventory_items_status ON public.inventory_items(status);
CREATE INDEX IF NOT EXISTS idx_app_settings_updated_at ON public.app_settings(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_users_last_seen ON public.users(last_seen DESC);
CREATE INDEX IF NOT EXISTS idx_emergency_call_logs_created_at ON public.emergency_call_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_emergency_call_logs_user_id ON public.emergency_call_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_emergency_call_logs_response_status ON public.emergency_call_logs(response_status);
