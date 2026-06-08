import { useEffect, useState } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from './AuthContext.jsx'
import EmergencyAlarmOverlay from './EmergencyAlarmOverlay.jsx'
import NotificationBell from './NotificationBell.jsx'
import { supabase } from './supabase.js'
import { captureEmergencyLocation, logEmergencyCall } from './emergencyUtils.js'
import { getRoleBadgeLetter, getRoleLabel, isAdminRole, isOperationalRole } from './roleHelpers.js'

const userNav = [
  { to: '/dashboard', label: 'Dashboard', icon: 'dashboard' },
  { to: '/submit', label: 'Submit Report', icon: 'submit' },
  { to: '/my-incidents', label: 'My Reports', icon: 'reports' },
  { to: '/settings', label: 'Settings', icon: 'settings' },
  { to: '/profile', label: 'Profile', icon: 'profile' },
]

const adminNav = [
  { to: '/admin', label: 'Dashboard', icon: 'dashboard' },
  { to: '/admin/incidents', label: 'Reports Overview', icon: 'reports' },
  { to: '/admin/inventory', label: 'Emergency History', icon: 'inventory' },
  { to: '/admin/users', label: 'Users', icon: 'users' },
  { to: '/admin/settings', label: 'Settings', icon: 'settings' },
  { to: '/profile', label: 'Profile', icon: 'profile' },
]

const officerNav = [
  { to: '/admin', label: 'Dashboard', icon: 'dashboard' },
  { to: '/admin/incidents', label: 'All Reports', icon: 'reports' },
  { to: '/admin/archive', label: 'Archived Reports', icon: 'archive' },
  { to: '/admin/map', label: 'Incident Map', icon: 'map' },
  { to: '/admin/inventory', label: 'Activity Report', icon: 'inventory' },
  { to: '/admin/users', label: 'Users', icon: 'users' },
  { to: '/settings', label: 'Settings', icon: 'settings' },
  { to: '/profile', label: 'Profile', icon: 'profile' },
]

const defaultSystemSettings = {
  barangay_name: 'Barangay Sugod Incident Report System',
  desk_hotline: '(02) 1234-5678',
  emergency_hotline: '911',
  office_hours: 'Mon-Fri, 8:00 AM - 5:00 PM',
}

function NavIcon({ name, className }) {
  switch (name) {
    case 'dashboard':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4" y="4" width="7" height="7" rx="2" />
          <rect x="13" y="4" width="7" height="7" rx="2" />
          <rect x="4" y="13" width="7" height="7" rx="2" />
          <path d="M13 16h7" />
        </svg>
      )
    case 'submit':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 12h16" />
          <path d="M12 4v16" />
          <path d="m5 19 14-14" />
        </svg>
      )
    case 'reports':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M8 6h10" />
          <path d="M6 10h12" />
          <path d="M8 14h10" />
          <path d="M6 18h12" />
          <rect x="4" y="4" width="16" height="16" rx="3" />
        </svg>
      )
    case 'archive':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 7h16" />
          <path d="M6 7v10a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7" />
          <path d="M9 11h6" />
          <path d="M5 4h14l1 3H4z" />
        </svg>
      )
    case 'users':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="9" cy="8.5" r="3" />
          <path d="M3 18.5c0-2.8 2.4-5 5.5-5" />
          <circle cx="17" cy="10" r="2.5" />
          <path d="M14.5 18.5c0-1.9 1.5-3.5 3.5-3.5" />
        </svg>
      )
    case 'inventory':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 8.5 12 4l8 4.5" />
          <path d="M5 9.5h14v9a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z" />
          <path d="M9 13h6" />
          <path d="M9 16.5h4" />
        </svg>
      )
    case 'map':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 18 3 20V6l6-2 6 2 6-2v14l-6 2-6-2Z" />
          <path d="M9 4v14" />
          <path d="M15 6v14" />
        </svg>
      )
    case 'profile':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="8" r="3" />
          <path d="M6 18c0-3 2.7-5 6-5s6 2 6 5" />
        </svg>
      )
    case 'settings':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.2a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 0 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.2a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3h.1A1.6 1.6 0 0 0 10 3.2V3a2 2 0 1 1 4 0v.2a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8v.1a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.2a1.6 1.6 0 0 0-1.4 1Z" />
        </svg>
      )
    default:
      return null
  }
}

export default function Layout({ children }) {
  const { user, profile, permissions, signOut } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [sharedSystemSettings, setSharedSystemSettings] = useState(defaultSystemSettings)
  const [emergencyCalling, setEmergencyCalling] = useState(false)
  const [emergencyFeedback, setEmergencyFeedback] = useState('')

  const officerNavItems = officerNav.filter(item => {
    if (item.to === '/admin/incidents') return permissions?.can_manage_incidents
    if (item.to === '/admin/archive') return permissions?.can_manage_incidents
    if (item.to === '/admin/map') return permissions?.can_manage_incident_map
    if (item.to === '/admin/inventory') return permissions?.can_export_reports
    if (item.to === '/admin/users') return permissions?.can_view_users
    return true
  })
  const adminNavItems = adminNav.filter(item => {
    if (item.to === '/admin/incidents') return true
    if (item.to === '/admin/inventory') return true
    if (item.to === '/admin/users') return true
    if (item.to === '/admin/settings') return true
    return true
  })
  const nav = isAdminRole(profile?.role) ? adminNavItems : profile?.role === 'officer' ? officerNavItems : userNav
  const logoSrc = '/barangay-logo.png'

  useEffect(() => {
    loadSharedSystemSettings()

    const channel = supabase
      .channel('app-settings-system')
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'app_settings', filter: 'setting_key=eq.system' },
        () => loadSharedSystemSettings()
      )
      .subscribe()

    return () => supabase.removeChannel(channel)
  }, [])

  useEffect(() => {
    if (!profile?.id) return

    let cancelled = false

    async function touchLastSeen() {
      if (cancelled) return
      await supabase
        .from('users')
        .update({ last_seen: new Date().toISOString() })
        .eq('id', profile.id)
    }

    touchLastSeen()

    const intervalId = window.setInterval(touchLastSeen, 60000)
    const handleVisible = () => {
      if (document.visibilityState === 'visible') touchLastSeen()
    }

    document.addEventListener('visibilitychange', handleVisible)

    return () => {
      cancelled = true
      window.clearInterval(intervalId)
      document.removeEventListener('visibilitychange', handleVisible)
    }
  }, [profile?.id])

  async function loadSharedSystemSettings() {
    try {
      const { data, error } = await supabase
        .from('app_settings')
        .select('setting_value')
        .eq('setting_key', 'system')
        .maybeSingle()

      if (error) throw error
      if (data?.setting_value) {
        setSharedSystemSettings(prev => ({ ...prev, ...data.setting_value }))
      }
    } catch {
      // keep defaults
    }
  }

  async function handleSignOut() {
    await signOut()
    navigate('/login')
  }

  const emergencyHotline = sharedSystemSettings.emergency_hotline || '911'
  const emergencyDialHref = `tel:${String(emergencyHotline).replace(/[^\d+]/g, '')}`

  async function handleEmergencyCall() {
    if (emergencyCalling) return

    const confirmed = window.confirm(`Call emergency hotline ${emergencyHotline} now?`)
    if (!confirmed) return

    setEmergencyCalling(true)
    setEmergencyFeedback('Capturing your location and saving the emergency log...')

    try {
      const locationPayload = await captureEmergencyLocation()

      if (user?.id) {
        await logEmergencyCall({
          userId: user.id,
          phoneNumber: emergencyHotline,
          fullName: profile?.full_name,
          email: profile?.email || user.email,
          locationPayload,
        })
      }

      if (locationPayload.location_status === 'captured') {
        setEmergencyFeedback('Emergency call logged with your current location. Opening dialer...')
      } else {
        setEmergencyFeedback('Emergency call logged, but your exact location was unavailable. Opening dialer...')
      }

      window.location.href = emergencyDialHref
    } catch (error) {
      console.error('Unable to log emergency call:', error)
      setEmergencyFeedback('Could not save the emergency log, but the dialer will still open now.')
      window.location.href = emergencyDialHref
    } finally {
      window.setTimeout(() => setEmergencyCalling(false), 1500)
    }
  }

  function handleGoProfile() {
    navigate('/profile')
    setMobileOpen(false)
  }

  const Sidebar = () => (
    <aside className="no-print flex flex-col h-full bg-[#121212]/90 border-r border-[#1E1E1E]/60 backdrop-blur-md w-64">
      <div className="p-6 border-b border-[#1E1E1E]/60">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 bg-[#1E1E1E] border border-[#1E1E1E]/70 overflow-hidden">
            <img src={logoSrc} alt="Barangay Sugod Incident Report System" className="w-full h-full object-cover" />
          </div>
          <div>
            <p className="font-bold text-[#F5F5F5] text-sm tracking-tight">{sharedSystemSettings.barangay_name || 'Barangay Incident Report'}</p>
            <p className="text-xs text-[#B0B0B0]">Valencia City, Bukidnon</p>
          </div>
        </div>
      </div>

      <div className="px-4 pt-5 pb-3">
        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium ${
          isAdminRole(profile?.role)
            ? 'bg-[#455A64]/20 text-[#C5D1D8] border border-[#455A64]/35'
            : profile?.role === 'officer'
              ? 'bg-[#1565C0]/20 text-[#D8EAFF] border border-[#1565C0]/35'
            : 'bg-[#F9A825]/20 text-[#F9E06A] border border-[#F9A825]/35'
        }`}>
          <span>{getRoleBadgeLetter(profile?.role)}</span>
          {getRoleLabel(profile?.role)}
        </span>
      </div>

      <nav className="flex-1 px-3 py-2 space-y-1">
        {nav.map(item => {
          const active = location.pathname === item.to
          const iconTone = active ? 'text-[#F5F5F5]' : 'text-[#9E9E9E]'
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm font-medium transition-colors duration-200 ${
                active
                  ? 'bg-[#1E1E1E]/45 text-[#F5F5F5] border-[#1E1E1E]/70 shadow-inner shadow-[#C62828]/15'
                  : 'border-transparent text-[#B0B0B0] hover:bg-[#1E1E1E]/60 hover:text-[#F5F5F5] hover:border-[#1E1E1E]/40'
              }`}
            >
              {item.icon && <NavIcon name={item.icon} className={`w-4 h-4 ${iconTone} opacity-90`} />}
              {item.label}
            </Link>
          )
        })}
      </nav>

      <div className="p-4 border-t border-[#1E1E1E]/60">
        <button
          onClick={handleGoProfile}
          className="w-full flex items-center gap-3 mb-3 rounded-xl px-2 py-2.5 hover:bg-[#1E1E1E]/70 transition-colors text-left group"
        >
          {profile?.avatar_url ? (
            <img src={profile.avatar_url} alt="Profile" className="w-10 h-10 rounded-full object-cover border border-[#1E1E1E] flex-shrink-0" />
          ) : (
            <div className="w-10 h-10 bg-gradient-to-br from-[#C62828] to-[#1E1E1E] rounded-full flex items-center justify-center text-white text-sm font-bold flex-shrink-0">
              {profile?.email?.[0]?.toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#F5F5F5] truncate group-hover:text-white">
              {profile?.full_name || profile?.email}
            </p>
            <p className="text-[11px] text-[#9E9E9E] truncate">{profile?.email}</p>
          </div>
        </button>
        <button
          onClick={handleSignOut}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-sm text-[#B0B0B0] hover:text-[#C62828] hover:bg-[#C62828]/10 transition-all"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
          </svg>
          Sign out
        </button>
      </div>
    </aside>
  )

  return (
    <div className="min-h-screen flex">
      {profile && <EmergencyAlarmOverlay userId={profile.id} role={profile.role} />}

      <div className="hidden lg:flex lg:flex-shrink-0">
        <div className="w-64 h-screen sticky top-0">
          <Sidebar />
        </div>
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-[#121212]/70 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <div className="absolute left-0 top-0 h-full">
            <Sidebar />
          </div>
        </div>
      )}

      <div className="flex-1 flex flex-col min-h-screen overflow-x-hidden">
        <div className="no-print fixed inset-x-0 top-0 z-40 lg:hidden flex items-center gap-3 px-4 py-3 border-b border-[#1E1E1E]/60 bg-[#121212]/92 backdrop-blur-xl">
          <button onClick={() => setMobileOpen(true)} className="p-2 rounded-lg bg-[#1E1E1E] text-[#F5F5F5]">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <span className="font-bold text-[#F5F5F5] text-sm">{sharedSystemSettings.barangay_name || 'Barangay Sugod Incident Report System'}</span>
          <img src={logoSrc} alt="Barangay Sugod Incident Report System" className="w-9 h-9 rounded-lg object-cover border border-[#1E1E1E]/60 ml-auto" />
        </div>

        <main className="flex-1 p-6 pt-24 lg:p-8">
          {!isOperationalRole(profile?.role) && (
            <div className="no-print mb-6">
              <div className="flex flex-col sm:flex-row sm:items-center gap-3 px-4 py-3 rounded-xl bg-[#C62828] text-[#F5F5F5] shadow-lg shadow-[#C62828]/35">
                <button
                  type="button"
                  onClick={handleEmergencyCall}
                  disabled={emergencyCalling}
                  className="flex items-center gap-2 rounded-lg text-left transition-opacity hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-white/40 disabled:cursor-not-allowed disabled:opacity-80"
                >
                  <span className="text-xl">!</span>
                  <div>
                    <p className="text-sm font-semibold leading-tight">Emergency Hotline</p>
                    <p className="text-xs opacity-90">
                      Dial {emergencyHotline}
                    </p>
                  </div>
                </button>
                <div className="flex items-center gap-2 sm:ml-auto">
                  <button
                    type="button"
                    onClick={handleEmergencyCall}
                    disabled={emergencyCalling}
                    className="px-3 py-2 rounded-lg border border-white/30 bg-white/10 hover:bg-white/20 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-80"
                  >
                    {emergencyCalling ? 'Preparing call...' : `Call ${emergencyHotline}`}
                  </button>
                </div>
              </div>
              {emergencyFeedback && (
                <p className="mt-2 px-1 text-xs text-[#F2B8B5]">{emergencyFeedback}</p>
              )}
            </div>
          )}

          <div className="no-print flex justify-end mb-4">
            {profile && <NotificationBell userId={profile.id} role={profile.role} />}
          </div>
          {children || <Outlet />}
        </main>
      </div>
    </div>
  )
}
