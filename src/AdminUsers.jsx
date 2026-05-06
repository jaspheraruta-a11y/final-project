import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { supabase } from './supabase.js'
import { useAuth } from './AuthContext.jsx'
import { buildPermissionPayload, getDefaultPermissionsForRole, normalizeStaffPermissions, STAFF_PERMISSION_META } from './staffPermissions.js'

const RESIDENCY_BUCKET = 'residency-proofs'
const LEGACY_BUCKET = 'incident-files'
const RESIDENCY_PREFIX = 'residency'
const CORRECTION_TEMPLATES = [
  {
    label: 'Complete address',
    body: 'Please complete your full address, including house or street, barangay, city or municipality, and province.',
  },
  {
    label: 'Upload proof of residency',
    body: 'Please upload a valid proof of residency so your registration can be reviewed properly.',
  },
  {
    label: 'Update contact number',
    body: 'Please provide a valid active mobile number so the barangay can contact you if needed.',
  },
  {
    label: 'Provide valid ID details',
    body: 'Please complete your valid ID type and ID number in your profile information.',
  },
]

function isImageUrl(url) {
  if (!url) return false
  const clean = url.split('?')[0]
  return /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(clean)
}

function toStoragePath(urlOrPath = '') {
  if (!urlOrPath) return ''
  if (!urlOrPath.startsWith('http')) return urlOrPath
  // Extract bucket/path from public or signed URL
  const marker = '/storage/v1/object/'
  const idx = urlOrPath.indexOf(marker)
  if (idx === -1) return ''
  const tail = urlOrPath.slice(idx + marker.length)
  // tail format: public/<bucket>/<path> OR sign/<bucket>/<path>
  const parts = tail.split('/')
  if (parts.length < 3) return ''
  // remove leading "public" | "sign"
  const [, , ...rest] = parts
  return rest.join('/')
}

async function getSignedUrl(bucket, path) {
  if (!bucket || !path) return ''
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(path, 60 * 60) // 1 hour
  if (error) return ''
  return data?.signedUrl || ''
}

async function findFileByUserId(bucket, prefix, userId) {
  try {
    const { data: files, error } = await supabase
      .storage
      .from(bucket)
      .list(prefix, { limit: 500 })
    if (error || !files) return ''
    const hit = files.find(f => f.name?.includes(userId))
    return hit ? `${prefix}/${hit.name}` : ''
  } catch {
    return ''
  }
}

function getPresenceState(lastSeen) {
  if (!lastSeen) return { label: 'Offline', tone: 'offline', detail: 'No recent activity' }
  const diffMs = Date.now() - new Date(lastSeen).getTime()
  if (diffMs <= 2 * 60 * 1000) return { label: 'Online', tone: 'online', detail: 'Active now' }
  if (diffMs <= 10 * 60 * 1000) {
    return {
      label: 'Away',
      tone: 'away',
      detail: `Last seen ${new Date(lastSeen).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
    }
  }
  return {
    label: 'Offline',
    tone: 'offline',
    detail: `Last seen ${new Date(lastSeen).toLocaleString()}`,
  }
}

function presenceClasses(tone) {
  switch (tone) {
    case 'online':
      return 'bg-green-500/15 text-green-200 border-green-500/30'
    case 'away':
      return 'bg-amber-400/15 text-amber-200 border-amber-400/30'
    default:
      return 'bg-[#455A64]/20 text-[#E8DFDA] border-[#455A64]'
  }
}

function PresenceCell({ user }) {
  const presence = getPresenceState(user?.last_seen)
  return (
    <div className="min-w-[140px]">
      <span className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${presenceClasses(presence.tone)}`}>
        <span className={`w-2 h-2 rounded-full ${
          presence.tone === 'online'
            ? 'bg-green-300'
            : presence.tone === 'away'
              ? 'bg-amber-300'
              : 'bg-[#B0B0B0]'
        }`} />
        {presence.label}
      </span>
      <p className="mt-1 text-[11px] text-[#9E9E9E]">{presence.detail}</p>
    </div>
  )
}

function UserSummaryCard({ label, value, tone = 'default' }) {
  const tones = {
    default: 'from-white/8 to-white/[0.03]',
    green: 'from-green-500/10 to-white/[0.03]',
    amber: 'from-amber-400/10 to-white/[0.03]',
    red: 'from-red-500/10 to-white/[0.03]',
  }

  return (
    <div className={`card p-4 bg-gradient-to-br ${tones[tone] || tones.default}`}>
      <p className="text-xs uppercase tracking-wide text-[#9E9E9E]">{label}</p>
      <p className="mt-2 text-2xl font-bold text-white">{value}</p>
    </div>
  )
}

function getVerificationState(user) {
  const hasProof = Boolean(user?.residency_proof_url || user?.residency_proof_path)
  const hasAddress = Boolean(user?.address && user?.barangay && user?.city && user?.province)
  const hasIdentity = Boolean(user?.valid_id_type && user?.valid_id_number)

  if (user?.status === 'verified') {
    return {
      key: 'verified',
      label: 'Verified',
      detail: 'Ready and approved',
      tone: 'green',
    }
  }

  if (!hasProof) {
    return {
      key: 'needs_proof',
      label: 'Needs proof',
      detail: 'Missing residency upload',
      tone: 'red',
    }
  }

  if (!hasAddress || !hasIdentity) {
    return {
      key: 'needs_profile',
      label: 'Needs profile update',
      detail: 'Address or ID details incomplete',
      tone: 'amber',
    }
  }

  return {
    key: 'ready_to_verify',
    label: 'Ready to verify',
    detail: 'Proof and profile look complete',
    tone: 'blue',
  }
}

function verificationToneClasses(tone) {
  switch (tone) {
    case 'green':
      return 'bg-green-500/15 text-green-200 border-green-500/30'
    case 'red':
      return 'bg-red-500/12 text-red-200 border-red-500/30'
    case 'blue':
      return 'bg-sky-500/12 text-sky-200 border-sky-500/30'
    default:
      return 'bg-amber-400/12 text-amber-100 border-amber-400/25'
  }
}

export default function AdminUsers() {
  const { hasPermission } = useAuth()
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [savingId, setSavingId] = useState(null)
  const [permissionSavingId, setPermissionSavingId] = useState(null)
  const [rolesDraft, setRolesDraft] = useState({})
  const [permissionsDraft, setPermissionsDraft] = useState({})
  const [selectedUser, setSelectedUser] = useState(null)
  const [proofLoadingId, setProofLoadingId] = useState(null)
  const [roleFilter, setRoleFilter] = useState('reporter') // reporter | officer | admin | all
  const [verifyingId, setVerifyingId] = useState(null)
  const [correctionTemplate, setCorrectionTemplate] = useState('')
  const [correctionNote, setCorrectionNote] = useState('')
  const [sendingCorrection, setSendingCorrection] = useState(false)
  const [verificationFilter, setVerificationFilter] = useState('all')
  const location = useLocation()
  const navigate = useNavigate()
  const canManageStaff = hasPermission('can_manage_staff')
  const canViewUsers = hasPermission('can_view_users')
  const canVerifyUsers = hasPermission('can_verify_users')
  const canSendNotifications = hasPermission('can_send_notifications')

  // Auto-load proof when a user is selected (helpful when admins forget to click)
  useEffect(() => {
    if (!selectedUser) return
    loadProofIfMissing(selectedUser).then(setSelectedUser)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedUser?.id])

  async function findProofUrl(userId) {
    // Prefer the private residency bucket; fall back to legacy bucket for older uploads
    const buckets = [
      { bucket: RESIDENCY_BUCKET, prefix: RESIDENCY_PREFIX },
      { bucket: LEGACY_BUCKET, prefix: RESIDENCY_PREFIX },
    ]
    for (const { bucket, prefix } of buckets) {
      // Try search API first
      const { data: files, error: listError } = await supabase
        .storage
        .from(bucket)
        .list(prefix, { search: userId, limit: 5 })
      if (!listError && files && files.length) {
        const filePath = `${prefix}/${files[0].name}`
        const signedUrl = await getSignedUrl(bucket, filePath)
        if (signedUrl) return { signedUrl, path: filePath, bucket }
      }

      // Fallback: list and match by filename
      const fallbackPath = await findFileByUserId(bucket, prefix, userId)
      if (fallbackPath) {
        const signedUrl = await getSignedUrl(bucket, fallbackPath)
        if (signedUrl) return { signedUrl, path: fallbackPath, bucket }
      }
    }
    return { signedUrl: '', path: '', bucket: '' }
  }

  useEffect(() => {
    loadUsers()
  }, [roleFilter])

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      loadUsers()
    }, 60000)

    return () => window.clearInterval(intervalId)
  }, [roleFilter])

  useEffect(() => {
    const notificationUserId = new URLSearchParams(location.search).get('userId')
    if (!notificationUserId || !users.length || selectedUser?.id === notificationUserId) return

    const matchedUser = users.find(user => user.id === notificationUserId)
    if (matchedUser) {
      openUserDetails(matchedUser)
    }
  }, [location.search, users, selectedUser?.id])

  async function loadUsers() {
    setLoading(true)
    setError('')
    try {
      let query = supabase
        .from('users')
        .select('id, email, role, created_at, full_name, avatar_url, phone, status, address, barangay, city, province, zip_code, civil_status, resident_type, length_of_stay, valid_id_type, valid_id_number, household_number, residency_proof_url, last_seen')
        .order('created_at', { ascending: true })

      if (roleFilter === 'reporter') query = query.eq('role', 'user')
      if (roleFilter === 'officer') query = query.eq('role', 'officer')
      if (roleFilter === 'admin') query = query.eq('role', 'admin')

      const { data, error } = await query
      if (error) throw error

      const rows = data || []
      let permissionMap = {}

      try {
        const { data: permissionRows, error: permissionError } = await supabase
          .from('staff_permissions')
          .select('*')
          .in('user_id', rows.map(row => row.id))

        if (!permissionError && permissionRows) {
          permissionMap = permissionRows.reduce((acc, row) => {
            acc[row.user_id] = row
            return acc
          }, {})
        }
      } catch {
        permissionMap = {}
      }

      // Hydrate users with signed URLs for their residency proof (admin-only bucket)
      const hydrated = await Promise.all(rows.map(async (u) => {
        const pathFromDb = toStoragePath(u.residency_proof_url)
        let signedUrl = ''
        let path = pathFromDb
        let bucketUsed = ''

        if (pathFromDb) {
          for (const bucket of [RESIDENCY_BUCKET, LEGACY_BUCKET]) {
            const candidate = await getSignedUrl(bucket, pathFromDb)
            if (candidate) {
              signedUrl = candidate
              bucketUsed = bucket
              break
            }
          }
        }

        if (!signedUrl) {
          const found = await findProofUrl(u.id)
          if (found.signedUrl) {
            signedUrl = found.signedUrl
            path = found.path
            bucketUsed = found.bucket
            // Persist canonical storage path (not the signed URL)
            await supabase.from('users').update({ residency_proof_url: found.path }).eq('id', u.id)
          }
        }

        return {
          ...u,
          staff_permissions: normalizeStaffPermissions(u.role, permissionMap[u.id]),
          residency_proof_url: signedUrl || u.residency_proof_url || '',
          residency_proof_path: path || '',
          residency_proof_bucket: bucketUsed || RESIDENCY_BUCKET,
        }
      }))

      setUsers(hydrated)
      setRolesDraft(
        hydrated.reduce((acc, u) => {
          acc[u.id] = u.role
          return acc
        }, {})
      )
      setPermissionsDraft(
        hydrated.reduce((acc, u) => {
          acc[u.id] = normalizeStaffPermissions(u.role, u.staff_permissions)
          return acc
        }, {})
      )
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const roleFilteredUsers = users.filter(u => {
    const role = (u.role || '').toLowerCase()
    if (roleFilter === 'reporter') return role === 'user' || role === 'reporter'
    if (roleFilter === 'officer') return role === 'officer'
    if (roleFilter === 'admin') return role === 'admin'
    return true
  })

  const visibleUsers = roleFilteredUsers.filter(user => {
    if (verificationFilter === 'all') return true
    return getVerificationState(user).key === verificationFilter
  })

  const verificationSummary = {
    needsProof: roleFilteredUsers.filter(user => getVerificationState(user).key === 'needs_proof').length,
    needsProfile: roleFilteredUsers.filter(user => getVerificationState(user).key === 'needs_profile').length,
    readyToVerify: roleFilteredUsers.filter(user => getVerificationState(user).key === 'ready_to_verify').length,
  }

  const summary = {
    total: roleFilteredUsers.length,
    verified: roleFilteredUsers.filter(user => user.status === 'verified').length,
    pending: roleFilteredUsers.filter(user => user.status !== 'verified').length,
    online: roleFilteredUsers.filter(user => getPresenceState(user.last_seen).tone === 'online').length,
  }

  async function loadProofIfMissing(user) {
    if (!user) return user
    setProofLoadingId(user.id)
    try {
      // Try to re-sign existing path first (handles expired links)
      const candidatePath =
        user.residency_proof_path ||
        toStoragePath(user.residency_proof_url)

      const candidateBuckets = [
        user.residency_proof_bucket,
        RESIDENCY_BUCKET,
        LEGACY_BUCKET,
      ].filter(Boolean)

      let signedUrl = ''
      let path = candidatePath || ''
      let bucketUsed = ''

      if (candidatePath) {
        for (const bucket of candidateBuckets) {
          const fresh = await getSignedUrl(bucket, candidatePath)
          if (fresh) {
            signedUrl = fresh
            bucketUsed = bucket
            break
          }
        }
      }

      // Fallback: search storage by user id
      if (!signedUrl) {
        const found = await findProofUrl(user.id)
        signedUrl = found.signedUrl
        path = found.path
        bucketUsed = found.bucket
      }

      if (signedUrl) {
        // Persist canonical storage path so future loads can re-sign without searching
        if (path) {
          await supabase.from('users').update({ residency_proof_url: path }).eq('id', user.id)
        }
        const next = {
          ...user,
          residency_proof_url: signedUrl,
          residency_proof_path: path,
          residency_proof_bucket: bucketUsed || RESIDENCY_BUCKET,
        }
        setUsers(prev => prev.map(u => (u.id === user.id ? next : u)))
        return next
      }
    } catch {
      // ignore and fall back to original user object
    } finally {
      setProofLoadingId(null)
    }
    return user
  }

  async function openUserDetails(user) {
    setSelectedUser(user)
    const hydrated = await loadProofIfMissing(user)
    setSelectedUser({
      ...hydrated,
      staff_permissions: normalizeStaffPermissions(hydrated.role, hydrated.staff_permissions),
    })
  }

  async function handleRoleSave(userId) {
    if (!canManageStaff) return
    const nextRole = rolesDraft[userId]
    if (!nextRole) return
    setSavingId(userId)
    setError('')
    try {
      const { error } = await supabase
        .from('users')
        .update({ role: nextRole })
        .eq('id', userId)
      if (error) throw error
      const nextPermissions = normalizeStaffPermissions(nextRole, permissionsDraft[userId])
      setUsers(prev => prev.map(u => (
        u.id === userId
          ? { ...u, role: nextRole, staff_permissions: nextPermissions }
          : u
      )))
      setPermissionsDraft(prev => ({ ...prev, [userId]: nextPermissions }))
      if (selectedUser?.id === userId) {
        setSelectedUser(prev => prev ? { ...prev, role: nextRole, staff_permissions: nextPermissions } : prev)
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setSavingId(null)
    }
  }

  async function handleVerify(userId) {
    if (!canVerifyUsers) return
    setVerifyingId(userId)
    setError('')
    try {
      const { error } = await supabase
        .from('users')
        .update({ status: 'verified' })
        .eq('id', userId)
      if (error) throw error
      setUsers(prev => prev.map(u => (u.id === userId ? { ...u, status: 'verified' } : u)))
      if (selectedUser?.id === userId) setSelectedUser(prev => ({ ...prev, status: 'verified' }))
    } catch (err) {
      setError(err.message)
    } finally {
      setVerifyingId(null)
    }
  }

  function updatePermissionDraft(userId, key, value) {
    setPermissionsDraft(prev => {
      const currentRole = rolesDraft[userId] || users.find(u => u.id === userId)?.role || 'user'
      const base = prev[userId] || getDefaultPermissionsForRole(currentRole)
      return {
        ...prev,
        [userId]: { ...base, [key]: value },
      }
    })
  }

  async function handlePermissionSave(userId) {
    if (!canManageStaff) return
    const targetUser = users.find(user => user.id === userId)
    const nextRole = rolesDraft[userId] || targetUser?.role || 'user'
    const draft = permissionsDraft[userId] || getDefaultPermissionsForRole(nextRole)

    setPermissionSavingId(userId)
    setError('')
    try {
      if (nextRole === 'user') {
        const { error: deleteError } = await supabase
          .from('staff_permissions')
          .delete()
          .eq('user_id', userId)
        if (deleteError) throw deleteError
      } else {
        const { error: upsertError } = await supabase
          .from('staff_permissions')
          .upsert(buildPermissionPayload(userId, draft), { onConflict: 'user_id' })
        if (upsertError) throw upsertError
      }

      const normalized = normalizeStaffPermissions(nextRole, draft)
      setUsers(prev => prev.map(user => (
        user.id === userId
          ? { ...user, staff_permissions: normalized }
          : user
      )))
      setPermissionsDraft(prev => ({ ...prev, [userId]: normalized }))
      if (selectedUser?.id === userId) {
        setSelectedUser(prev => prev ? { ...prev, staff_permissions: normalized, role: nextRole } : prev)
      }
    } catch (err) {
      setError(err.message || 'Unable to save staff permissions right now.')
    } finally {
      setPermissionSavingId(null)
    }
  }

  async function handleSendCorrectionRequest() {
    if (!selectedUser?.id) return
    if (!canSendNotifications) return

    const templateText = CORRECTION_TEMPLATES.find(item => item.label === correctionTemplate)?.body || ''
    const customText = correctionNote.trim()
    const body = [templateText, customText].filter(Boolean).join(' ')

    if (!body) {
      setError('Please choose a correction template or add a custom note before sending.')
      return
    }

    setSendingCorrection(true)
    setError('')
    try {
      const { error } = await supabase.from('notifications').insert({
        user_id: selectedUser.id,
        target_role: 'user',
        type: 'correction_request',
        title: 'Please update your registration details',
        body,
        action_url: '/profile',
      })
      if (error) throw error

      setCorrectionTemplate('')
      setCorrectionNote('')
    } catch (err) {
      setError(err.message || 'Unable to send correction request right now.')
    } finally {
      setSendingCorrection(false)
    }
  }

  if (!canViewUsers) {
    return (
      <div className="max-w-3xl mx-auto animate-fade-in-up">
        <div className="card p-8 text-center">
          <h1 className="text-xl font-semibold text-white">User access is restricted</h1>
          <p className="mt-2 text-sm text-[#9E9E9E]">
            Your account can sign in as staff, but it is not assigned to user verification or profile review.
          </p>
        </div>
      </div>
    )
  }

  return (
    <>
      <div className="max-w-[96rem] w-full mx-auto animate-fade-in-up px-2 md:px-4">
        <div className="flex items-center justify-between mb-7">
          <div>
            <h1 className="text-2xl font-bold text-white">User Management</h1>
            <p className="text-[#B0B0B0] text-sm mt-1">
              Review resident accounts, proof status, presence, and approval progress in one place.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <label className="text-xs text-[#9E9E9E]">Role filter</label>
            <select
              className="input-field text-xs py-2"
              value={roleFilter}
              onChange={e => setRoleFilter(e.target.value)}
            >
              <option value="reporter">Reporter</option>
              <option value="officer">Officer</option>
              <option value="admin">Admin</option>
              <option value="all">All</option>
            </select>
            <button
              onClick={loadUsers}
              className="text-xs px-3 py-2 rounded-lg border border-[#455A64] text-[#F5F5F5] hover:bg-[#1E1E1E]/75 transition-colors"
            >
              Reload
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
          <UserSummaryCard label="Visible Users" value={summary.total} />
          <UserSummaryCard label="Verified" value={summary.verified} tone="green" />
          <UserSummaryCard label="Pending Review" value={summary.pending} tone="amber" />
          <UserSummaryCard label="Online Now" value={summary.online} tone="red" />
        </div>

        <div className="card p-5 mb-6">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-white">Verification Queue</h2>
              <p className="mt-1 text-sm text-[#9E9E9E]">
                Separate residents who still need proof, profile corrections, or are already ready for approval.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {[
                { key: 'all', label: `All (${roleFilteredUsers.length})` },
                { key: 'needs_proof', label: `Needs proof (${verificationSummary.needsProof})` },
                { key: 'needs_profile', label: `Needs profile (${verificationSummary.needsProfile})` },
                { key: 'ready_to_verify', label: `Ready to verify (${verificationSummary.readyToVerify})` },
                { key: 'verified', label: `Verified (${summary.verified})` },
              ].map(item => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setVerificationFilter(item.key)}
                  className={`rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                    verificationFilter === item.key
                      ? 'border-[#C62828]/40 bg-[#C62828]/12 text-white'
                      : 'border-white/10 bg-white/[0.03] text-[#B0B0B0] hover:bg-white/[0.06] hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="rounded-2xl border border-red-500/20 bg-red-500/8 p-4">
              <p className="text-xs uppercase tracking-[0.12em] text-red-200/80">Needs proof</p>
              <p className="mt-2 text-2xl font-bold text-white">{verificationSummary.needsProof}</p>
              <p className="mt-1 text-xs text-[#B0B0B0]">Users without a residency upload cannot be verified yet.</p>
            </div>
            <div className="rounded-2xl border border-amber-400/20 bg-amber-400/8 p-4">
              <p className="text-xs uppercase tracking-[0.12em] text-amber-100/90">Needs profile</p>
              <p className="mt-2 text-2xl font-bold text-white">{verificationSummary.needsProfile}</p>
              <p className="mt-1 text-xs text-[#B0B0B0]">Address or ID details still need correction before approval.</p>
            </div>
            <div className="rounded-2xl border border-sky-500/20 bg-sky-500/8 p-4">
              <p className="text-xs uppercase tracking-[0.12em] text-sky-100/90">Ready to verify</p>
              <p className="mt-2 text-2xl font-bold text-white">{verificationSummary.readyToVerify}</p>
              <p className="mt-1 text-xs text-[#B0B0B0]">These accounts look complete and can be reviewed now.</p>
            </div>
          </div>
        </div>

        <div className="card p-6">
          {error && (
            <div className="mb-4 p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-red-400 text-sm">
              {error}
            </div>
          )}

          {loading ? (
            <div className="space-y-3">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="h-14 skeleton rounded-xl" />
              ))}
            </div>
          ) : visibleUsers.length === 0 ? (
            <p className="text-[#B0B0B0] text-sm text-center py-8">
              No users found for this filter.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-white/8 bg-black/10">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="text-left text-[#9E9E9E] text-[11px] uppercase tracking-[0.12em] border-b border-[#1E1E1E] bg-white/[0.02]">
                    <th className="py-3 px-4">User</th>
                    <th className="py-3 px-4">Registered</th>
                    <th className="py-3 px-4">Presence</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Proof</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E1E1E]/80">
                  {visibleUsers.map(user => (
                    <tr key={user.id} className="align-top hover:bg-white/[0.02] transition-colors">
                      <td className="py-5 px-4 text-[#F5F5F5]">
                        <div className="flex items-start gap-4 min-w-[300px]">
                          {user.avatar_url ? (
                            <img
                              src={user.avatar_url}
                              alt={user.full_name || user.email}
                              className="w-14 h-14 rounded-full object-cover border border-[#1E1E1E] flex-shrink-0"
                            />
                          ) : (
                            <div className="w-14 h-14 bg-gradient-to-br from-[#C62828] to-[#1E1E1E] rounded-full flex items-center justify-center text-white text-base font-bold flex-shrink-0">
                              {user.email?.[0]?.toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="font-semibold text-base text-[#F5F5F5] truncate">
                                  {user.full_name || 'Unnamed user'}
                                </p>
                                <p className="text-sm text-[#9E9E9E] truncate">{user.email}</p>
                              </div>
                              <span className="inline-flex px-2.5 py-1 rounded-lg text-[11px] font-semibold border bg-white/[0.03] border-white/10 text-[#D8E1EC] capitalize">
                                {rolesDraft[user.id] || user.role || 'user'}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#6F7885] truncate mt-1">ID: {user.id}</p>
                            <div className="mt-3 flex flex-wrap gap-2">
                              {(() => {
                                const verification = getVerificationState(user)
                                return (
                                  <span className={`inline-flex px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${verificationToneClasses(verification.tone)}`}>
                                    {verification.label}
                                  </span>
                                )
                              })()}
                              <span className="inline-flex px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-white/10 bg-white/[0.03] text-[#B8C1CD]">
                                Joined {user.created_at ? new Date(user.created_at).toLocaleDateString() : '-'}
                              </span>
                            </div>
                            <div className="mt-4 flex flex-wrap items-center gap-2">
                              <button
                                onClick={() => navigate(`/admin/incidents?userId=${user.id}`)}
                                className="whitespace-nowrap text-[11px] px-3 py-2 rounded-lg border border-[#455A64] text-[#E8DFDA] hover:bg-[#1E1E1E]/75 transition-colors"
                              >
                                View reports
                              </button>
                              <button
                                onClick={() => openUserDetails(user)}
                                className="whitespace-nowrap text-[11px] px-3 py-2 rounded-lg border border-[#455A64] text-[#E8DFDA] hover:bg-[#1E1E1E]/75 transition-colors"
                              >
                                Details
                              </button>
                              <button
                                onClick={() => handleRoleSave(user.id)}
                                disabled={!canManageStaff || savingId === user.id}
                                className="whitespace-nowrap text-[11px] px-3 py-2 rounded-lg border border-[#C62828]/40 bg-[#C62828]/8 text-[#FFE8E1] hover:bg-[#C62828]/12 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                {savingId === user.id ? 'Saving...' : 'Save role'}
                              </button>
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-5 px-4 text-[#B0B0B0] text-xs">
                        {user.created_at ? (
                          <div className="space-y-1 min-w-[100px]">
                            <p className="text-sm font-medium text-white">{new Date(user.created_at).toLocaleDateString()}</p>
                            <p className="text-[11px] text-[#9E9E9E]">{new Date(user.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                          </div>
                        ) : '-'}
                      </td>
                      <td className="py-5 px-4 min-w-[150px]">
                        <PresenceCell user={user} />
                      </td>
                      <td className="py-5 px-4 min-w-[170px]">
                        <div className="space-y-2">
                          <p className="text-[11px] uppercase tracking-wide text-[#6F7885]">Assigned role</p>
                          <select
                            className="input-field text-xs py-2 min-w-[140px]"
                            value={rolesDraft[user.id] || user.role}
                            onChange={e =>
                              setRolesDraft(prev => ({ ...prev, [user.id]: e.target.value }))
                            }
                            disabled={!canManageStaff}
                          >
                            <option value="user">Reporter</option>
                            <option value="officer">Officer</option>
                            <option value="admin">Administrator</option>
                          </select>
                        </div>
                      </td>
                      <td className="py-5 px-4">
                        {(() => {
                          const verification = getVerificationState(user)
                          return (
                            <div className="space-y-2 min-w-[150px]">
                              <span className={`inline-flex px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${verificationToneClasses(verification.tone)}`}>
                                {verification.label}
                              </span>
                              <p className="text-[11px] text-[#9E9E9E]">{verification.detail}</p>
                            </div>
                          )
                        })()}
                      </td>
                      <td className="py-5 px-4">
                        <div className="min-w-[220px] space-y-3">
                          <div className="flex items-center gap-3">
                            {user.residency_proof_url && user.residency_proof_url.startsWith('http') && isImageUrl(user.residency_proof_url) ? (
                              <img
                                src={user.residency_proof_url}
                                alt="Residency proof"
                                className="w-12 h-12 rounded-xl object-cover border border-[#1E1E1E]"
                              />
                            ) : (
                              <div className="w-12 h-12 rounded-xl border border-dashed border-white/10 bg-white/[0.03] flex items-center justify-center text-[10px] text-[#7F8A94]">
                                Proof
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="text-xs font-medium text-white">
                                {user.residency_proof_url ? 'Residency proof found' : 'No proof linked'}
                              </p>
                              <p className="text-[11px] text-[#9E9E9E]">
                                {user.residency_proof_url ? 'Preview or refresh the access link below.' : 'Search storage or wait for upload.'}
                              </p>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            {user.residency_proof_url && user.residency_proof_url.startsWith('http') && (
                              <a
                                href={user.residency_proof_url}
                                target="_blank"
                                rel="noreferrer"
                                className="text-xs text-[#F2B8B5] underline"
                              >
                                View proof
                              </a>
                            )}
                            <button
                              onClick={() => loadProofIfMissing(user)}
                              disabled={proofLoadingId === user.id}
                              className="text-xs px-3 py-2 rounded-xl border border-[#455A64] text-[#E8DFDA] hover:bg-[#1E1E1E]/75 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              {proofLoadingId === user.id ? (user.residency_proof_url ? 'Refreshing...' : 'Searching...') : (user.residency_proof_url ? 'Refresh link' : 'Find proof')}
                            </button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* User detail modal */}
      {selectedUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setSelectedUser(null)} />
          <div className="relative w-full max-w-2xl mx-4 card animate-fade-in-up max-h-[88vh] flex flex-col overflow-hidden">
            <div className="p-6 border-b border-[#1E1E1E]/80">
              <div className="flex items-start gap-4">
                {selectedUser.avatar_url ? (
                  <img
                    src={selectedUser.avatar_url}
                    alt={selectedUser.full_name || selectedUser.email}
                    className="w-16 h-16 rounded-full object-cover border border-[#1E1E1E]"
                  />
                ) : (
                  <div className="w-16 h-16 bg-gradient-to-br from-[#C62828] to-[#1E1E1E] rounded-full flex items-center justify-center text-white text-lg font-bold">
                    {selectedUser.email?.[0]?.toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-xs text-[#9E9E9E]">Reporter</p>
                  <h3 className="text-lg font-semibold text-white truncate">
                    {selectedUser.full_name || 'Unnamed user'}
                  </h3>
                  <p className="text-sm text-[#B0B0B0] truncate">{selectedUser.email}</p>
                  <div className="mt-2 flex items-center gap-2">
                      <span className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                        selectedUser.role === 'admin'
                          ? 'bg-purple-500/15 text-purple-300 border-purple-500/30'
                        : selectedUser.role === 'officer'
                          ? 'bg-sky-500/15 text-sky-200 border-sky-500/30'
                        : 'bg-[#C62828]/15 text-[#F4CBC6] border-[#C62828]/30'
                      }`}>
                        {selectedUser.role}
                      </span>
                    <span className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border capitalize ${
                      selectedUser.status === 'verified'
                        ? 'bg-green-500/15 text-green-200 border-green-500/30'
                        : 'bg-[#455A64]/20 text-[#E8DFDA] border-[#455A64]'
                    }`}>
                      {(selectedUser.status || 'pending_verification').replace('_', ' ')}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              <div className="space-y-3 text-sm text-[#E8DFDA]">
              <div className="flex items-start gap-2">
                <span className="text-[#9E9E9E] w-16 flex-shrink-0">User ID</span>
                <span className="text-[#F5F5F5] break-all">{selectedUser.id}</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="text-[#9E9E9E] w-16 flex-shrink-0">Phone</span>
                <span className="text-[#F5F5F5]">{selectedUser.phone || 'Not set'}</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="text-[#9E9E9E] w-16 flex-shrink-0">Presence</span>
                <PresenceCell user={selectedUser} />
              </div>
              {selectedUser.role !== 'user' && (
                <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-4">
                  <div>
                    <p className="text-sm font-semibold text-white">Staff assignment and permissions</p>
                    <p className="mt-1 text-xs text-[#9E9E9E]">
                      Admin can assign exactly what this staff member handles and roll back access any time.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <label className="block md:col-span-2">
                      <span className="text-[11px] uppercase tracking-wide text-[#9E9E9E]">Assignment label</span>
                      <input
                        className="input-field mt-1"
                        value={permissionsDraft[selectedUser.id]?.assignment_label || ''}
                        onChange={e => updatePermissionDraft(selectedUser.id, 'assignment_label', e.target.value)}
                        disabled={!canManageStaff}
                        placeholder="Verification Desk, Night Shift, Incident Monitoring"
                      />
                    </label>
                    <label className="block md:col-span-2">
                      <span className="text-[11px] uppercase tracking-wide text-[#9E9E9E]">Admin notes</span>
                      <textarea
                        className="input-field mt-1 resize-none"
                        rows={2}
                        value={permissionsDraft[selectedUser.id]?.notes || ''}
                        onChange={e => updatePermissionDraft(selectedUser.id, 'notes', e.target.value)}
                        disabled={!canManageStaff}
                        placeholder="Optional notes about shift, area coverage, or restrictions."
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {STAFF_PERMISSION_META.map(item => (
                      <label
                        key={item.key}
                        className={`rounded-xl border px-3 py-3 ${
                          permissionsDraft[selectedUser.id]?.[item.key]
                            ? 'border-[#C62828]/30 bg-[#C62828]/10'
                            : 'border-white/10 bg-black/10'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-sm font-medium text-white">{item.label}</p>
                            <p className="mt-1 text-xs text-[#9E9E9E]">{item.description}</p>
                          </div>
                          <input
                            type="checkbox"
                            className="mt-1 h-4 w-4 rounded border border-[#455A64] bg-transparent accent-[#F2B8B5]"
                            checked={Boolean(permissionsDraft[selectedUser.id]?.[item.key])}
                            disabled={!canManageStaff || selectedUser.role === 'admin'}
                            onChange={e => updatePermissionDraft(selectedUser.id, item.key, e.target.checked)}
                          />
                        </div>
                      </label>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => handlePermissionSave(selectedUser.id)}
                      disabled={!canManageStaff || permissionSavingId === selectedUser.id}
                      className="text-xs px-3 py-2 rounded-lg border border-[#1565C0]/40 text-[#D8EAFF] hover:bg-[#1565C0]/12 transition-colors disabled:opacity-50"
                    >
                      {permissionSavingId === selectedUser.id ? 'Saving permissions...' : 'Save permissions'}
                    </button>
                    {!canManageStaff && (
                      <p className="text-xs text-[#9E9E9E]">Only administrators can change staff access.</p>
                    )}
                  </div>
                </div>
              )}
              <div className="flex items-start gap-2">
                <span className="text-[#9E9E9E] w-16 flex-shrink-0">Address</span>
                <span className="text-[#F5F5F5]">{selectedUser.address || 'Not set'}</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="text-[#9E9E9E] w-16 flex-shrink-0">Barangay</span>
                <span className="text-[#F5F5F5]">{selectedUser.barangay || 'Not set'}</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="text-[#9E9E9E] w-16 flex-shrink-0">City</span>
                <span className="text-[#F5F5F5]">{selectedUser.city || 'Not set'}</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="text-[#9E9E9E] w-16 flex-shrink-0">Province</span>
                <span className="text-[#F5F5F5]">{selectedUser.province || 'Not set'}</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="text-[#9E9E9E] w-16 flex-shrink-0">ZIP</span>
                <span className="text-[#F5F5F5]">{selectedUser.zip_code || 'Not set'}</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="text-[#9E9E9E] w-16 flex-shrink-0">Civil</span>
                <span className="text-[#F5F5F5] capitalize">{selectedUser.civil_status || 'Not set'}</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="text-[#9E9E9E] w-16 flex-shrink-0">Resident</span>
                <span className="text-[#F5F5F5] capitalize">{selectedUser.resident_type || 'Not set'}</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="text-[#9E9E9E] w-16 flex-shrink-0">Stay</span>
                <span className="text-[#F5F5F5]">{selectedUser.length_of_stay || 'Not set'}</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="text-[#9E9E9E] w-16 flex-shrink-0">ID Type</span>
                <span className="text-[#F5F5F5]">{selectedUser.valid_id_type || 'Not set'}</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="text-[#9E9E9E] w-16 flex-shrink-0">ID No.</span>
                <span className="text-[#F5F5F5]">{selectedUser.valid_id_number || 'Not set'}</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="text-[#9E9E9E] w-16 flex-shrink-0">Household</span>
                <span className="text-[#F5F5F5]">{selectedUser.household_number || 'Not set'}</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="text-[#9E9E9E] w-16 flex-shrink-0">Proof</span>
                <div className="text-[#F5F5F5] space-y-2">
                  {proofLoadingId === selectedUser.id ? (
                    <span className="inline-flex items-center gap-2 text-xs text-[#9E9E9E]">
                      <span className="w-3.5 h-3.5 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                      Loading proof...
                    </span>
                  ) : selectedUser.residency_proof_url ? (
                    <>
                      {isImageUrl(selectedUser.residency_proof_url) ? (
                        <img
                          src={selectedUser.residency_proof_url}
                          alt="Residency proof preview"
                          className="w-full max-h-64 object-contain rounded-xl border border-[#1E1E1E]"
                        />
                      ) : (
                        <div className="px-3 py-2 rounded-lg border border-[#455A64] text-xs text-[#E8DFDA] inline-flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-[#F9A825]" />
                          Preview not available (PDF). Open file to view.
                        </div>
                      )}
                      <a href={selectedUser.residency_proof_url} target="_blank" rel="noreferrer" className="text-[#F2B8B5] underline text-sm">
                        Open full file
                      </a>
                    </>
                  ) : (
                    <span className="text-sm text-[#9E9E9E]">Not uploaded</span>
                  )}
                  <div>
                    <button
                      onClick={() => loadProofIfMissing(selectedUser)}
                      disabled={proofLoadingId === selectedUser.id}
                      className="text-xs px-3 py-1.5 rounded-lg border border-[#455A64] text-[#E8DFDA] hover:bg-[#1E1E1E]/75 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {proofLoadingId === selectedUser.id ? 'Refreshing...' : 'Refresh link'}
                    </button>
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <span className="text-[#9E9E9E] w-16 flex-shrink-0">Joined</span>
                <span className="text-[#F5F5F5]">
                  {selectedUser.created_at
                    ? new Date(selectedUser.created_at).toLocaleDateString()
                    : '-'}
                </span>
              </div>
              <div className="mt-5 rounded-2xl border border-[#F9A825]/25 bg-[#F9A825]/8 p-4">
                <p className="text-sm font-semibold text-white">Request Correction</p>
                <p className="mt-1 text-xs text-[#B0B0B0]">
                  Send a structured follow-up message so the user knows exactly what to complete in their profile.
                </p>
                <div className="mt-3 space-y-3">
                  <select
                    className="input-field text-sm"
                    value={correctionTemplate}
                    onChange={e => setCorrectionTemplate(e.target.value)}
                  >
                    <option value="" className="bg-[#1E1E1E]">Choose quick request...</option>
                    {CORRECTION_TEMPLATES.map(template => (
                      <option key={template.label} value={template.label} className="bg-[#1E1E1E]">
                        {template.label}
                      </option>
                    ))}
                  </select>
                  <textarea
                    className="input-field text-sm resize-none"
                    rows={3}
                    placeholder="Optional custom note for this user..."
                    value={correctionNote}
                    onChange={e => setCorrectionNote(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={handleSendCorrectionRequest}
                    disabled={!canSendNotifications || sendingCorrection}
                    className="text-xs px-3 py-2 rounded-lg border border-[#F9A825]/35 text-[#FFF1CC] hover:bg-[#F9A825]/12 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {sendingCorrection ? 'Sending...' : 'Send correction request'}
                  </button>
                </div>
              </div>
            </div>
            </div>

            <div className="p-6 border-t border-[#1E1E1E]/80 bg-[#121212]/80 flex justify-end gap-2">
              <button
                onClick={() => navigate(`/admin/incidents?userId=${selectedUser.id}`)}
                className="text-xs px-3 py-2 rounded-lg border border-[#455A64] text-[#F5F5F5] hover:bg-[#1E1E1E]/75 transition-colors"
              >
                View reports
              </button>
              <button
                onClick={() => handleVerify(selectedUser.id)}
                disabled={!canVerifyUsers || verifyingId === selectedUser.id}
                className="text-xs px-3 py-2 rounded-lg border border-green-500/40 text-green-100 hover:bg-green-500/12 transition-colors disabled:opacity-50"
              >
                {verifyingId === selectedUser.id ? 'Verifying...' : 'Verify residency'}
              </button>
              <button
                onClick={() => setSelectedUser(null)}
                className="text-xs px-3 py-2 rounded-lg border border-[#C62828]/40 text-[#FFE8E1] hover:bg-[#C62828]/12 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}





