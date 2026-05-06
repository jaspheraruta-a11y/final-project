import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from './AuthContext.jsx'
import { getHomeRouteForRole, isOperationalRole } from './roleHelpers.js'
import { supabase } from './supabase.js'
import valeciaVideo from '../video/valecia.mp4'

function isUnverifiedResident(row) {
  return !isOperationalRole(row?.role) && row?.status && row.status !== 'verified'
}

export default function LoginPage() {
  const { signIn, user, profile, loading: authLoading } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [form, setForm] = useState({ email: '', password: '' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [oauthLoading, setOauthLoading] = useState(false)
  const [portalCheckPending, setPortalCheckPending] = useState(false)
  const notice = location.state?.notice || ''

  async function ensureProfileRow(authUser) {
    if (!authUser) return null

    const meta = authUser.user_metadata || {}

    const { data: existing, error: fetchError } = await supabase
      .from('users')
      .select('*')
      .eq('id', authUser.id)
      .maybeSingle()

    if (fetchError && fetchError.code !== 'PGRST116') {
      throw fetchError
    }

    if (existing) return existing

    const normalizedDateOfBirth = meta.date_of_birth || null

    const payload = {
      id: authUser.id,
      email: authUser.email,
      role: meta.role || 'user',
      status: 'pending_verification',
      full_name: meta.full_name || meta.name || '',
      phone: meta.phone || meta.phone_number || '',
      address: meta.address || '',
      barangay: meta.barangay || '',
      city: meta.city || '',
      province: meta.province || '',
      zip_code: meta.zip_code || '',
      civil_status: meta.civil_status || '',
      residency_proof_url: meta.residency_proof_url || '',
      resident_type: meta.resident_type || '',
      length_of_stay: meta.length_of_stay || '',
      valid_id_type: meta.valid_id_type || '',
      valid_id_number: meta.valid_id_number || '',
      household_number: meta.household_number || '',
      date_of_birth: normalizedDateOfBirth,
      sex: meta.sex || '',
      citizenship: meta.citizenship || '',
      purok_sitio: meta.purok_sitio || '',
    }

    const minimalPayload = {
      id: authUser.id,
      email: authUser.email,
      role: meta.role || 'user',
      status: 'pending_verification',
      full_name: meta.full_name || meta.name || '',
      phone: meta.phone || meta.phone_number || '',
      address: meta.address || '',
      city: meta.city || '',
      province: meta.province || '',
      zip_code: meta.zip_code || '',
      civil_status: meta.civil_status || '',
      date_of_birth: normalizedDateOfBirth,
    }

    const attemptUpsert = async body =>
      supabase
        .from('users')
        .upsert(body, { onConflict: 'id' })
        .select('*')
        .single()

    let { data: created, error: upsertError } = await attemptUpsert(payload)

    if (upsertError && upsertError.code === '42703') {
      const retry = await attemptUpsert(minimalPayload)
      created = retry.data
      upsertError = retry.error
    }

    if (upsertError) throw upsertError
    return created
  }

  useEffect(() => {
    if (authLoading) return
    if (!user) return
    if (portalCheckPending) return

    if (isUnverifiedResident(profile)) {
      navigate('/profile', { replace: true })
      return
    }

    const go = async () => {
      const profileRole = profile?.role
      if (profileRole) {
        navigate(getHomeRouteForRole(profileRole), { replace: true })
        return
      }

      const { data } = await supabase.auth.getUser()
      const metaRole = data?.user?.user_metadata?.role
      navigate(getHomeRouteForRole(metaRole), { replace: true })
    }

    go()
  }, [authLoading, user, profile?.role, profile?.status, portalCheckPending, navigate])

  async function handleSubmit(e) {
    e.preventDefault()
    setLoading(true)
    setPortalCheckPending(true)
    setError('')

    try {
      await signIn(form.email, form.password)

      const { data: userData } = await supabase.auth.getUser()
      const authUser = userData?.user

      if (authUser) {
        const row = await ensureProfileRow(authUser)
        const actualRole = row?.role || authUser.user_metadata?.role || 'user'

        if (isUnverifiedResident(row)) {
          setPortalCheckPending(false)
          navigate('/profile', { replace: true })
          return
        }

        setPortalCheckPending(false)
        navigate(getHomeRouteForRole(actualRole), { replace: true })
        return
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setPortalCheckPending(false)
      setLoading(false)
    }
  }

  async function handleGoogleSignIn() {
    setError('')
    setOauthLoading(true)
    try {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${window.location.origin}/login` },
      })
      if (error) throw error
      if (data?.url) window.location.href = data.url
    } catch (err) {
      setError(err.message)
      setOauthLoading(false)
    }
  }

  return (
    <div className="relative min-h-screen overflow-hidden px-4">
      <div className="absolute inset-0">
        <video
          className="h-full w-full object-cover opacity-30"
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          aria-hidden="true"
        >
          <source src={valeciaVideo} type="video/mp4" />
        </video>
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(226,59,59,0.1),transparent_36%),linear-gradient(180deg,rgba(8,11,18,0.32),rgba(8,11,18,0.62)_38%,rgba(8,11,18,0.84))]" />
        <div className="absolute inset-0 backdrop-blur-[1px]" />
      </div>

      <div className="relative flex min-h-screen items-center justify-center">
      <div className="w-full max-w-md animate-fade-in-up">
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 mb-4">
            <div className="w-12 h-12 rounded-2xl bg-[#1E1E1E] border border-[#455A64] overflow-hidden flex items-center justify-center">
              <img src="/barangay-logo.png" alt="Barangay Sugod Incident Report System" className="w-full h-full object-cover" />
            </div>
            <span className="text-xl font-bold text-white tracking-tight">Barangay Sugod Incident Report System</span>
          </div>
          <p className="text-xs text-[#9E9E9E] mb-2">Valencia City, Bukidnon</p>
          <p className="mb-3 text-xs uppercase tracking-[0.24em] text-[#B1A3A0]">
            <Link to="/" className="hover:text-white transition-colors">Back to project overview</Link>
          </p>
          <h1 className="text-2xl font-bold text-white">Sign in to your account</h1>
        </div>

        <div className="card border-white/10 bg-[rgba(12,17,26,0.82)] p-8 backdrop-blur-xl">
          {notice && (
            <div className="mb-5 p-3.5 bg-green-500/10 border border-green-500/30 rounded-xl text-green-300 text-sm">
              {notice}
            </div>
          )}

          {error && (
            <div className="mb-5 p-3.5 bg-red-500/10 border border-red-500/30 rounded-xl text-red-400 text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="label">Email address</label>
              <input
                type="email"
                className="input-field"
                placeholder="you@example.com"
                value={form.email}
                onChange={e => setForm({ ...form, email: e.target.value })}
                required
              />
            </div>
            <div>
              <label className="label">Password</label>
              <input
                type="password"
                className="input-field"
                placeholder="********"
                value={form.password}
                onChange={e => setForm({ ...form, password: e.target.value })}
                required
              />
            </div>
            <button type="submit" className="btn-primary w-full" disabled={loading}>
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Signing in...
                </span>
              ) : 'Sign in'}
            </button>
          </form>

          <div className="mt-6 flex items-center gap-3">
            <div className="flex-1 h-px bg-[#1E1E1E]" />
            <span className="text-[#9E9E9E] text-xs uppercase tracking-wide">or</span>
            <div className="flex-1 h-px bg-[#1E1E1E]" />
          </div>

          <button
            type="button"
            className="btn-secondary w-full mt-4 flex items-center justify-center gap-2"
            onClick={handleGoogleSignIn}
            disabled={oauthLoading}
          >
            {oauthLoading ? (
              <span className="flex items-center gap-2">
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Redirecting to Google...
              </span>
            ) : (
              <>
                <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#EA4335" d="M12 10.2v3.6h5.1c-.2 1.2-.9 2.2-2 2.9l3.2 2.5c1.9-1.8 3-4.4 3-7.4 0-.7-.1-1.4-.2-2H12z" />
                  <path fill="#34A853" d="M7.9 14.3 6.8 15.2l-2.5 2c1.6 3.1 5 5.3 8.7 5.3 2.6 0 4.8-.8 6.4-2.3l-3.2-2.5c-.9.6-2.1 1-3.2 1-2.5 0-4.6-1.7-5.3-4z" />
                  <path fill="#4A90E2" d="M4.3 9.9c-.3.8-.5 1.6-.5 2.4s.2 1.6.5 2.4l2.6-2c-.1-.4-.1-.8-.1-1.2s0-.8.1-1.2z" />
                  <path fill="#FBBC05" d="M12 4.7c1.4 0 2.7.5 3.7 1.5l2.8-2.8C16.8 1.7 14.6.8 12 .8 8.3.8 4.9 3 3.3 6.1l2.6 2c.7-2.3 2.8-3.4 6.1-3.4z" />
                </svg>
                Continue with Google
              </>
            )}
          </button>

          <div className="mt-6 pt-6 border-t border-[#1E1E1E] text-center">
            <p className="text-[#B0B0B0] text-sm">
              Don't have an account?{' '}
              <Link to="/register" className="text-[#F2B8B5] hover:text-[#F4CBC6] font-medium transition-colors">
                Create account
              </Link>
            </p>
          </div>
        </div>

      </div>
      </div>
    </div>
  )
}
