import { useEffect, useMemo, useState } from 'react'
import { useAuth } from './AuthContext.jsx'
import { supabase } from './supabase.js'
import { applyTheme, getStoredTheme, saveTheme } from './theme.js'
import { getRoleLabel, isAdminRole } from './roleHelpers.js'
import { DEFAULT_BARANGAY_HQ } from './mapUtils.js'

const BASE_NOTIFICATION_SETTINGS = {
  email_updates: true,
  browser_alerts: true,
  emergency_only: false,
}

const BASE_APPEARANCE_SETTINGS = {
  theme: 'system',
  compact_mode: false,
  larger_text: false,
  reduced_motion: false,
}

const BASE_ADMIN_SYSTEM_SETTINGS = {
  barangay_name: 'Barangay Sugod Incident Report System',
  desk_hotline: '(02) 1234-5678',
  emergency_hotline: '911',
  office_hours: 'Mon-Fri, 8:00 AM - 5:00 PM',
  office_location_label: DEFAULT_BARANGAY_HQ.label,
  office_latitude: String(DEFAULT_BARANGAY_HQ.lat),
  office_longitude: String(DEFAULT_BARANGAY_HQ.lng),
}

const BASE_ADMIN_WORKFLOW_SETTINGS = {
  auto_archive_resolved: false,
  require_proof_before_review: true,
  notify_admin_on_new_report: true,
  critical_alert_banner: true,
}

function readStoredSettings(key, fallback) {
  if (typeof window === 'undefined') return fallback
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback
  } catch {
    return fallback
  }
}

function saveStoredSettings(key, value) {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(key, JSON.stringify(value))
}

function SettingCard({ title, caption, children }) {
  return (
    <section className="card p-6">
      <div className="mb-4">
        <h2 className="text-lg font-semibold text-white">{title}</h2>
        <p className="text-sm text-[#9E9E9E] mt-1">{caption}</p>
      </div>
      {children}
    </section>
  )
}

function ToggleRow({ label, description, checked, onChange }) {
  return (
    <label className="flex items-start justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 cursor-pointer">
      <div>
        <p className="text-sm font-medium text-white">{label}</p>
        <p className="text-xs text-[#9E9E9E] mt-1">{description}</p>
      </div>
      <span
        className={`relative inline-flex h-7 w-12 shrink-0 rounded-full border transition-colors ${
          checked ? 'bg-[#C62828] border-[#C62828]' : 'bg-[#1E1E1E] border-white/10'
        }`}
      >
        <input type="checkbox" className="sr-only" checked={checked} onChange={onChange} />
        <span
          className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-transform ${
            checked ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </span>
    </label>
  )
}

function ThemeChoice({ label, description, active, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full rounded-2xl border px-4 py-3 text-left transition-all ${
        active
          ? 'border-[#C62828]/40 bg-[#C62828]/10 text-white'
          : 'border-white/10 bg-white/[0.03] text-[#E8DFDA] hover:bg-white/[0.05]'
      }`}
    >
      <p className="text-sm font-semibold">{label}</p>
      <p className={`mt-1 text-xs ${active ? 'text-[#F4CBC6]' : 'text-[#9E9E9E]'}`}>{description}</p>
    </button>
  )
}

export default function SettingsPage() {
  const { profile } = useAuth()
  const [tab, setTab] = useState('general')
  const [notice, setNotice] = useState('')
  const [saveError, setSaveError] = useState('')
  const role = profile?.role || 'user'

  const storagePrefix = isAdminRole(role) ? 'admin' : 'user'
  const [savingSystem, setSavingSystem] = useState(false)

  const [notificationSettings, setNotificationSettings] = useState(BASE_NOTIFICATION_SETTINGS)
  const [appearanceSettings, setAppearanceSettings] = useState(BASE_APPEARANCE_SETTINGS)
  const [adminSystemSettings, setAdminSystemSettings] = useState(BASE_ADMIN_SYSTEM_SETTINGS)
  const [adminWorkflowSettings, setAdminWorkflowSettings] = useState(BASE_ADMIN_WORKFLOW_SETTINGS)

  useEffect(() => {
    setNotificationSettings(readStoredSettings(`${storagePrefix}_notification_settings`, BASE_NOTIFICATION_SETTINGS))
    const nextAppearance = readStoredSettings(`${storagePrefix}_appearance_settings`, BASE_APPEARANCE_SETTINGS)
    const nextTheme = nextAppearance.theme || getStoredTheme()
    setAppearanceSettings({ ...nextAppearance, theme: nextTheme })
    applyTheme(nextTheme)
    loadSharedSettings(role)
  }, [storagePrefix, role])

  async function loadSharedSettings(currentRole) {
    if (currentRole !== 'admin') return
    try {
      setSaveError('')
      const { data, error } = await supabase
        .from('app_settings')
        .select('setting_key, setting_value')
        .in('setting_key', ['system', 'workflow'])

      if (error) throw error

      const systemRow = data?.find(row => row.setting_key === 'system')
      const workflowRow = data?.find(row => row.setting_key === 'workflow')

      if (systemRow?.setting_value) {
        setAdminSystemSettings({ ...BASE_ADMIN_SYSTEM_SETTINGS, ...systemRow.setting_value })
      }

      if (workflowRow?.setting_value) {
        setAdminWorkflowSettings({ ...BASE_ADMIN_WORKFLOW_SETTINGS, ...workflowRow.setting_value })
      }
    } catch (err) {
      setSaveError(err.message || 'Unable to load shared settings from Supabase.')
      setAdminSystemSettings(BASE_ADMIN_SYSTEM_SETTINGS)
      setAdminWorkflowSettings(BASE_ADMIN_WORKFLOW_SETTINGS)
    }
  }

  const tabs = useMemo(() => {
    const commonTabs = [
      { id: 'general', label: 'General' },
      { id: 'notifications', label: 'Notifications' },
      { id: 'appearance', label: 'Appearance' },
    ]
    if (isAdminRole(role)) {
      return [
        ...commonTabs,
        { id: 'system', label: 'System' },
        { id: 'workflow', label: 'Workflow' },
      ]
    }
    return [
      ...commonTabs,
      { id: 'documents', label: 'Documents' },
    ]
  }, [role])

  function flashSaved(message) {
    setSaveError('')
    setNotice(message)
    window.clearTimeout(flashSaved.timer)
    flashSaved.timer = window.setTimeout(() => setNotice(''), 2200)
  }
  flashSaved.timer ??= null

  function updateNotificationSetting(key, value) {
    const next = { ...notificationSettings, [key]: value }
    setNotificationSettings(next)
    saveStoredSettings(`${storagePrefix}_notification_settings`, next)
    flashSaved('Notification settings saved.')
  }

  function updateAppearanceSetting(key, value) {
    const next = { ...appearanceSettings, [key]: value }
    setAppearanceSettings(next)
    saveStoredSettings(`${storagePrefix}_appearance_settings`, next)
    if (key === 'theme') {
      saveTheme(value)
      applyTheme(value)
    }
    flashSaved('Appearance settings saved.')
  }

  function updateAdminSystemField(key, value) {
    const next = { ...adminSystemSettings, [key]: value }
    setAdminSystemSettings(next)
  }

  function updateAdminWorkflowSetting(key, value) {
    const next = { ...adminWorkflowSettings, [key]: value }
    setAdminWorkflowSettings(next)
    saveSharedSetting('workflow', next, 'Workflow settings saved.')
  }

  async function saveSharedSetting(settingKey, settingValue, successMessage) {
    try {
      setSavingSystem(true)
      setSaveError('')
      const { error } = await supabase
        .from('app_settings')
        .upsert({
          setting_key: settingKey,
          setting_value: settingValue,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'setting_key' })

      if (error) throw error
      flashSaved(successMessage)
    } catch (err) {
      setSaveError(err.message || 'Unable to save settings right now.')
      setNotice('')
    } finally {
      setSavingSystem(false)
    }
  }

  function saveAdminSystemSettings() {
    saveSharedSetting('system', adminSystemSettings, 'System settings saved.')
  }

  return (
    <div className="relative max-w-6xl mx-auto animate-fade-in-up">
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex justify-center px-4">
          <div className="w-full max-w-md space-y-2">
            {notice && (
              <div className="pointer-events-auto rounded-xl border border-green-500/30 bg-green-500/10 px-4 py-3 text-center text-sm text-green-200 shadow-lg backdrop-blur-sm">
                {notice}
              </div>
            )}

            {saveError && (
              <div className="pointer-events-auto rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-center text-sm text-red-200 shadow-lg backdrop-blur-sm">
                {saveError}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-start gap-6">
          <aside className="w-full lg:w-72 card p-4 no-print">
            <p className="text-xs uppercase tracking-[0.24em] text-[#B1A3A0]">Settings</p>
            <h1 className="mt-2 text-2xl font-bold text-white">
              {role === 'admin' ? 'Admin Settings' : 'User Settings'}
            </h1>
            <p className="mt-2 text-sm text-[#9E9E9E]">
              Configure your {role === 'admin' ? 'system, workflow, and barangay preferences.' : 'account, document, and viewing preferences.'}
            </p>

            <div className="mt-5 space-y-2">
              {tabs.map(item => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`w-full text-left rounded-xl border px-3.5 py-3 text-sm transition-colors duration-200 ${
                    tab === item.id
                      ? 'bg-[#1E1E1E]/45 text-white border-[#1E1E1E]/70'
                      : 'text-[#B0B0B0] border-transparent hover:bg-[#1E1E1E]/60 hover:text-white hover:border-[#1E1E1E]/40'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </aside>

          <div className="flex-1 space-y-5">
            {tab === 'general' && (
              <SettingCard
                title="General Preferences"
                caption={role === 'admin' ? 'Overview of your admin environment and basic system identity.' : 'Overview of your account setup and personal access.'}
              >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <InfoBox label="Signed in as" value={profile?.full_name || profile?.email || 'User'} />
                  <InfoBox label="Role" value={getRoleLabel(role)} />
                  <InfoBox label="Status" value={profile?.status ? profile.status.replace('_', ' ') : 'pending verification'} capitalize />
                  <InfoBox label="Email" value={profile?.email || 'No email'} />
                </div>
              </SettingCard>
            )}

            {tab === 'notifications' && (
              <SettingCard
                title="Notification Settings"
                caption="Choose how updates and alerts are surfaced in your account."
              >
                <div className="space-y-3">
                  <ToggleRow
                    label="Email updates"
                    description="Receive important account or report updates through email."
                    checked={notificationSettings.email_updates}
                    onChange={e => updateNotificationSetting('email_updates', e.target.checked)}
                  />
                  <ToggleRow
                    label="Browser alerts"
                    description="Enable in-app alert behavior while using the system."
                    checked={notificationSettings.browser_alerts}
                    onChange={e => updateNotificationSetting('browser_alerts', e.target.checked)}
                  />
                  <ToggleRow
                    label="Emergency only mode"
                    description="Reduce noise and only prioritize urgent notifications."
                    checked={notificationSettings.emergency_only}
                    onChange={e => updateNotificationSetting('emergency_only', e.target.checked)}
                  />
                </div>
              </SettingCard>
            )}

            {tab === 'appearance' && (
              <SettingCard
                title="Appearance Settings"
                caption="Control the reading and comfort preferences for your dashboard."
              >
                <div className="space-y-3">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <ThemeChoice
                      label="System"
                      description="Follow your device theme automatically."
                      active={appearanceSettings.theme === 'system'}
                      onClick={() => updateAppearanceSetting('theme', 'system')}
                    />
                    <ThemeChoice
                      label="Dark"
                      description="Keep the current dark workspace style."
                      active={appearanceSettings.theme === 'dark'}
                      onClick={() => updateAppearanceSetting('theme', 'dark')}
                    />
                    <ThemeChoice
                      label="Light"
                      description="Switch to a brighter, paper-style workspace."
                      active={appearanceSettings.theme === 'light'}
                      onClick={() => updateAppearanceSetting('theme', 'light')}
                    />
                  </div>
                  <ToggleRow
                    label="Compact mode"
                    description="Use a tighter layout for tables and dashboard cards."
                    checked={appearanceSettings.compact_mode}
                    onChange={e => updateAppearanceSetting('compact_mode', e.target.checked)}
                  />
                  <ToggleRow
                    label="Larger text"
                    description="Improve readability with slightly larger text sizing."
                    checked={appearanceSettings.larger_text}
                    onChange={e => updateAppearanceSetting('larger_text', e.target.checked)}
                  />
                  <ToggleRow
                    label="Reduced motion"
                    description="Tone down animation and transitions in the interface."
                    checked={appearanceSettings.reduced_motion}
                    onChange={e => updateAppearanceSetting('reduced_motion', e.target.checked)}
                  />
                </div>
              </SettingCard>
            )}

            {role !== 'admin' && tab === 'documents' && (
              <SettingCard
                title="Document Guidance"
                caption="Quick reminders about the files needed to complete your registration."
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <InfoBox label="Required proof" value="Barangay Certificate of Residency" />
                  <InfoBox label="Accepted files" value="PDF, JPG, JPEG, PNG, WEBP, HEIC, HEIF" />
                  <InfoBox label="Maximum size" value="5MB" />
                  <InfoBox label="Where to upload" value="Profile page > Verification Documents" />
                </div>
              </SettingCard>
            )}

            {role === 'admin' && tab === 'system' && (
              <SettingCard
                title="System Settings"
                caption="Manage the barangay name, contact details, default system identity, and map dispatch origin."
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Field label="Barangay / System Name">
                    <input
                      className="input-field"
                      value={adminSystemSettings.barangay_name}
                      onChange={e => updateAdminSystemField('barangay_name', e.target.value)}
                    />
                  </Field>
                  <Field label="Barangay Desk Hotline">
                    <input
                      className="input-field"
                      value={adminSystemSettings.desk_hotline}
                      onChange={e => updateAdminSystemField('desk_hotline', e.target.value)}
                    />
                  </Field>
                  <Field label="Emergency Hotline">
                    <input
                      className="input-field"
                      value={adminSystemSettings.emergency_hotline}
                      onChange={e => updateAdminSystemField('emergency_hotline', e.target.value)}
                    />
                  </Field>
                  <Field label="Office Hours">
                    <input
                      className="input-field"
                      value={adminSystemSettings.office_hours}
                      onChange={e => updateAdminSystemField('office_hours', e.target.value)}
                    />
                  </Field>
                  <Field label="Dispatch Origin Label">
                    <input
                      className="input-field"
                      value={adminSystemSettings.office_location_label}
                      onChange={e => updateAdminSystemField('office_location_label', e.target.value)}
                      placeholder="Barangay Hall or Municipal Office"
                    />
                  </Field>
                  <Field label="Dispatch Latitude">
                    <input
                      className="input-field"
                      value={adminSystemSettings.office_latitude}
                      onChange={e => updateAdminSystemField('office_latitude', e.target.value)}
                      placeholder="7.906600"
                    />
                  </Field>
                  <Field label="Dispatch Longitude">
                    <input
                      className="input-field"
                      value={adminSystemSettings.office_longitude}
                      onChange={e => updateAdminSystemField('office_longitude', e.target.value)}
                      placeholder="125.092800"
                    />
                  </Field>
                </div>

                <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-xs leading-6 text-[#9E9E9E]">
                  These coordinates are used by the new admin incident map to generate a route from your barangay or municipal dispatch point to the selected incident.
                </div>

                <div className="mt-5 flex items-center gap-3">
                  <button type="button" className="btn-primary" onClick={saveAdminSystemSettings} disabled={savingSystem}>
                    {savingSystem ? 'Saving...' : 'Save system settings'}
                  </button>
                  <span className="text-xs text-[#9E9E9E]">These settings are shared with user pages through Supabase.</span>
                </div>
              </SettingCard>
            )}

            {role === 'admin' && tab === 'workflow' && (
              <SettingCard
                title="Workflow Settings"
                caption="Control how admin review and incident handling should behave."
              >
                <div className="space-y-3">
                  <ToggleRow
                    label="Require proof before review"
                    description="Keep document verification as part of the approval flow."
                    checked={adminWorkflowSettings.require_proof_before_review}
                    onChange={e => updateAdminWorkflowSetting('require_proof_before_review', e.target.checked)}
                  />
                  <ToggleRow
                    label="Notify admins on new report"
                    description="Surface alerts immediately when new incidents are submitted."
                    checked={adminWorkflowSettings.notify_admin_on_new_report}
                    onChange={e => updateAdminWorkflowSetting('notify_admin_on_new_report', e.target.checked)}
                  />
                  <ToggleRow
                    label="Auto archive resolved reports"
                    description="Prepare resolved reports for archival workflow after completion."
                    checked={adminWorkflowSettings.auto_archive_resolved}
                    onChange={e => updateAdminWorkflowSetting('auto_archive_resolved', e.target.checked)}
                  />
                  <ToggleRow
                    label="Critical alert banner"
                    description="Keep visual emphasis for urgent system alerts and emergency events."
                    checked={adminWorkflowSettings.critical_alert_banner}
                    onChange={e => updateAdminWorkflowSetting('critical_alert_banner', e.target.checked)}
                  />
                </div>
              </SettingCard>
            )}
          </div>
        </div>
    </div>
  )
}

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
    </label>
  )
}

function InfoBox({ label, value, capitalize = false }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
      <p className="text-[11px] uppercase tracking-wide text-[#9E9E9E]">{label}</p>
      <p className={`mt-1 text-sm text-white ${capitalize ? 'capitalize' : ''}`}>{value}</p>
    </div>
  )
}
