import { useEffect, useMemo, useState } from 'react'
import { useAuth } from './AuthContext.jsx'
import { supabase } from './supabase.js'
import { notifyAdminsOfVerificationSubmission } from './notificationHelpers.js'

const STATUS_OPTIONS = [
  { value: 'pending_verification', label: 'Pending verification' },
  { value: 'verified', label: 'Verified' },
]

const MAX_RESIDENCY_PROOF_SIZE = 5 * 1024 * 1024
const MAX_AVATAR_SIZE = 3 * 1024 * 1024
const ACCEPTED_RESIDENCY_PROOF_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/heic',
  'image/heif',
]
const ACCEPTED_AVATAR_TYPES = [
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/heic',
  'image/heif',
]

const EMPTY_FORM = {
  full_name: '',
  status: 'pending_verification',
  address: '',
  avatar_url: '',
  phone: '',
  barangay: '',
  city: '',
  province: '',
  zip_code: '',
  civil_status: '',
  resident_type: '',
  length_of_stay: '',
  valid_id_type: '',
  valid_id_number: '',
  household_number: '',
  date_of_birth: '',
  sex: '',
  citizenship: '',
  purok_sitio: '',
}

function formatProofUploadError(err) {
  const message = err?.message?.trim()
  if (!message) return 'Unable to upload residency proof right now.'

  const lower = message.toLowerCase()
  if (lower.includes('row-level security policy')) {
    return 'Upload is blocked by Supabase storage permissions. The residency-proofs bucket policy still needs to allow this user to upload files.'
  }
  if (lower.includes('accepted formats') || lower.includes('mime type')) {
    return 'This photo format is not allowed yet. Try JPG, PNG, WEBP, HEIC, HEIF, or PDF.'
  }

  return message
}

function formatStatus(value = '') {
  return value
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase())
}

function PillIcon({ name }) {
  switch (name) {
    case 'status':
      return (
        <svg className="w-4.5 h-4.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="8" />
          <path d="m9.5 12.5 2 2 3-3.5" />
        </svg>
      )
    case 'address':
      return (
        <svg className="w-4.5 h-4.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 21s-6-4.5-6-10a6 6 0 1 1 12 0c0 5.5-6 10-6 10Z" />
          <circle cx="12" cy="11" r="2.5" />
        </svg>
      )
    case 'contact':
      return (
        <svg className="w-4.5 h-4.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2 15 15 0 0 1-13-13 2 2 0 0 1 2-2Z" />
        </svg>
      )
    default:
      return null
  }
}

function InfoPill({ icon, label, value, tone = 'blue', truncate = false }) {
  const tones = {
    blue: 'bg-[#1E293B] border border-[#89a1c2]/30 text-[#e2e8f0]',
    green: 'bg-[#123326] border border-[#65d6a6]/30 text-[#d8f6e8]',
    amber: 'bg-[#3a2a12] border border-[#facc6b]/28 text-[#ffe7b3]',
  }
  const toneClass = tones[tone] || tones.blue
  return (
    <div className={`px-3 py-2 rounded-xl flex items-center gap-2 min-w-[180px] ${toneClass}`}>
      <div className="w-7 h-7 rounded-lg bg-white/8 border border-white/10 flex items-center justify-center text-sm font-semibold">
        <PillIcon name={icon} />
      </div>
      <div className="min-w-0">
        <p className="text-[11px] uppercase tracking-wide text-white/70">{label}</p>
        <p className={`font-semibold text-white ${truncate ? 'truncate max-w-[180px]' : ''}`}>
          {value}
        </p>
      </div>
    </div>
  )
}

function RegistrationField({ label, value, capitalize = false }) {
  const displayValue = value === undefined || value === null || value === '' ? 'Not provided' : value
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
      <p className="text-[11px] uppercase tracking-wide text-[#9E9E9E]">{label}</p>
      <p className={`mt-1 text-sm text-white ${capitalize ? 'capitalize' : ''}`}>{displayValue}</p>
    </div>
  )
}

function RegistrationSection({ title, caption, items }) {
  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.025] p-5">
      <div className="mb-4">
        <h3 className="text-sm font-semibold text-white">{title}</h3>
        <p className="mt-1 text-xs text-[#9E9E9E]">{caption}</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {items.map(item => (
          <RegistrationField
            key={item.label}
            label={item.label}
            value={item.value}
            capitalize={item.capitalize}
          />
        ))}
      </div>
    </section>
  )
}

function isImageFile(path = '') {
  return /\.(png|jpe?g|webp|heic|heif)$/i.test(path)
}

export default function ProfilePage() {
  const { user, profile, updateProfile, refreshProfile, loading, hasPermission } = useAuth()
  const [form, setForm] = useState(EMPTY_FORM)
  const [preview, setPreview] = useState(null)
  const [viewerOpen, setViewerOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [proofUploading, setProofUploading] = useState(false)
  const [avatarUploading, setAvatarUploading] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (profile) {
      setForm({
        full_name: profile.full_name || '',
        status: profile.status || 'pending_verification',
        address: profile.address || '',
        avatar_url: profile.avatar_url || '',
        phone: profile.phone || '',
        barangay: profile.barangay || '',
        city: profile.city || '',
        province: profile.province || '',
        zip_code: profile.zip_code || '',
        civil_status: profile.civil_status || '',
        resident_type: profile.resident_type || '',
        length_of_stay: profile.length_of_stay || '',
        valid_id_type: profile.valid_id_type || '',
        valid_id_number: profile.valid_id_number || '',
        household_number: profile.household_number || '',
        date_of_birth: profile.date_of_birth || '',
        sex: profile.sex || '',
        citizenship: profile.citizenship || '',
        purok_sitio: profile.purok_sitio || '',
      })
      setPreview(profile.avatar_url || null)
    }
  }, [profile])

  useEffect(() => {
    if (!loading && user && !profile) {
      refreshProfile()
    }
  }, [loading, user, profile])

  const completion = useMemo(() => {
    const hasName = !!profile?.full_name?.trim()
    const hasAddress = !!profile?.address?.trim()
    const hasProof = !!profile?.residency_proof_url
    const isVerified = profile?.status === 'verified'
    const score = [hasName, hasAddress, hasProof, isVerified].filter(Boolean).length
    const percent = Math.round((score / 4) * 100)
    if (score === 4) return { label: 'Profile Complete', color: 'bg-[#2E7D32]/18 text-[#C1ECCF] border-[#2E7D32]/35', percent }
    if (score >= 2) return { label: 'Almost there', color: 'bg-[#F9A825]/20 text-[#e7f08a] border-[#F9A825]/30', percent }
    return { label: 'Needs update', color: 'bg-[#1E1E1E]/50 text-[#E8DFDA] border-[#455A64]', percent }
  }, [profile])

  const canEditStatus = profile?.role === 'admin' || hasPermission('can_verify_users')
  const isPendingVerification = !canEditStatus && profile?.status && profile.status !== 'verified'
  const hasResidencyProof = !!profile?.residency_proof_url

  function updateUppercaseField(key, value) {
    setForm(prev => ({ ...prev, [key]: value.toUpperCase() }))
  }

  const registrationSections = useMemo(() => ([
    {
      title: 'Account Overview',
      caption: 'Primary account and verification details.',
      items: [
        { label: 'Full name', value: profile?.full_name },
        { label: 'Email', value: profile?.email || user?.email },
        { label: 'Role', value: profile?.role || 'user', capitalize: true },
        { label: 'Status', value: formatStatus(profile?.status || 'pending_verification') },
      ],
    },
    {
      title: 'Location Details',
      caption: 'Address and local residency information.',
      items: [
        { label: 'Address', value: profile?.address },
        { label: 'Barangay', value: profile?.barangay },
        { label: 'Purok / Sitio', value: profile?.purok_sitio },
        { label: 'City', value: profile?.city },
        { label: 'Province', value: profile?.province },
        { label: 'ZIP code', value: profile?.zip_code },
      ],
    },
    {
      title: 'Personal Details',
      caption: 'Identity information captured from registration.',
      items: [
        { label: 'Phone number', value: profile?.phone },
        { label: 'Civil status', value: profile?.civil_status, capitalize: true },
        { label: 'Date of birth', value: profile?.date_of_birth },
        { label: 'Sex', value: profile?.sex, capitalize: true },
        { label: 'Citizenship', value: profile?.citizenship },
        { label: 'Household number', value: profile?.household_number },
      ],
    },
    {
      title: 'Residency Verification',
      caption: 'Supporting residency and identification fields.',
      items: [
        { label: 'Resident type', value: profile?.resident_type, capitalize: true },
        { label: 'Length of stay', value: profile?.length_of_stay },
        { label: 'Valid ID type', value: profile?.valid_id_type },
        { label: 'Valid ID number', value: profile?.valid_id_number },
        { label: 'Barangay Certificate of Residency', value: hasResidencyProof ? 'Uploaded to system' : 'Not uploaded' },
        { label: 'User ID', value: user?.id },
      ],
    },
  ]), [profile, user, hasResidencyProof])

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    setMessage('')
    setError('')
    try {
      await updateProfile(form)
      setMessage('Profile updated successfully.')
      setForm(EMPTY_FORM)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const openViewer = () => {
    if (preview) setViewerOpen(true)
  }

  useEffect(() => {
    const handleEsc = (e) => {
      if (e.key === 'Escape') setViewerOpen(false)
    }
    if (viewerOpen) {
      document.addEventListener('keydown', handleEsc)
    }
    return () => document.removeEventListener('keydown', handleEsc)
  }, [viewerOpen])

  async function handleRefresh() {
    if (!user) return
    setRefreshing(true)
    setError('')
    setMessage('')
    try {
      const latest = await refreshProfile()
      if (latest) {
        setForm({
          full_name: latest.full_name || '',
          status: latest.status || 'pending_verification',
          address: latest.address || '',
          avatar_url: latest.avatar_url || '',
          phone: latest.phone || '',
          barangay: latest.barangay || '',
          city: latest.city || '',
          province: latest.province || '',
          zip_code: latest.zip_code || '',
          civil_status: latest.civil_status || '',
          resident_type: latest.resident_type || '',
          length_of_stay: latest.length_of_stay || '',
          valid_id_type: latest.valid_id_type || '',
          valid_id_number: latest.valid_id_number || '',
          household_number: latest.household_number || '',
          date_of_birth: latest.date_of_birth || '',
          sex: latest.sex || '',
          citizenship: latest.citizenship || '',
          purok_sitio: latest.purok_sitio || '',
        })
        setPreview(latest.avatar_url || null)
        setMessage('Profile pulled from Supabase.')
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setRefreshing(false)
    }
  }

  async function handleResidencyProofUpload(e) {
    const file = e.target.files?.[0]
    if (!file || !user) return
    const replacingExistingProof = Boolean(profile?.residency_proof_url)

    setProofUploading(true)
    setError('')
    setMessage('')

    try {
      if (file.size > MAX_RESIDENCY_PROOF_SIZE) {
        throw new Error('Proof of residency must be 5MB or smaller.')
      }

      if (!ACCEPTED_RESIDENCY_PROOF_TYPES.includes(file.type)) {
        throw new Error('Accepted formats: PDF, JPG, JPEG, PNG, WEBP, HEIC, HEIF.')
      }

      const ext = file.name?.split('.').pop() || 'bin'
      const path = `residency/${user.id}-${Date.now()}.${ext}`

      const { error: uploadError } = await supabase.storage
        .from('residency-proofs')
        .upload(path, file, {
          cacheControl: '3600',
          contentType: file.type || 'application/octet-stream',
        })

      if (uploadError) throw uploadError

      await updateProfile({ residency_proof_url: path })
      await refreshProfile()
      await notifyAdminsOfVerificationSubmission({
        userId: user.id,
        email: profile?.email || user.email || '',
        fullName: profile?.full_name || '',
        proofUploaded: true,
        isReplacement: replacingExistingProof,
      })
      setMessage('Barangay Certificate of Residency uploaded. Your account is now waiting for barangay verification.')
    } catch (err) {
      setError(formatProofUploadError(err))
    } finally {
      e.target.value = ''
      setProofUploading(false)
    }
  }

  async function handleAvatarUpload(e) {
    const file = e.target.files?.[0]
    if (!file || !user) return

    setAvatarUploading(true)
    setError('')
    setMessage('')

    try {
      if (file.size > MAX_AVATAR_SIZE) {
        throw new Error('Profile picture must be 3MB or smaller.')
      }

      if (!ACCEPTED_AVATAR_TYPES.includes(file.type)) {
        throw new Error('Accepted profile picture formats: JPG, JPEG, PNG, WEBP, HEIC, HEIF.')
      }

      const ext = file.name?.split('.').pop() || 'jpg'
      const path = `avatars/${user.id}-${Date.now()}.${ext}`

      const { error: uploadError } = await supabase.storage
        .from('incident-files')
        .upload(path, file, {
          cacheControl: '3600',
          contentType: file.type || 'application/octet-stream',
        })

      if (uploadError) throw uploadError

      const { data } = supabase.storage.from('incident-files').getPublicUrl(path)
      const avatarUrl = data?.publicUrl || ''
      if (!avatarUrl) throw new Error('Unable to generate profile picture URL.')

      await updateProfile({ avatar_url: avatarUrl })
      setPreview(avatarUrl)
      await refreshProfile()
      setMessage('Profile picture updated successfully.')
    } catch (err) {
      setError(err.message || 'Unable to upload profile picture right now.')
    } finally {
      e.target.value = ''
      setAvatarUploading(false)
    }
  }

  if (loading && !profile) {
    return (
      <div className="max-w-5xl mx-auto animate-fade-in-up space-y-6">
        <div className="card p-6 md:p-7 flex items-center justify-center min-h-[300px]">
          <div className="flex items-center gap-3 text-[#B0B0B0]">
            <span className="w-5 h-5 border-2 border-white/25 border-t-white rounded-full animate-spin" />
            Loading profile...
          </div>
        </div>
      </div>
    )
  }

  return (
    <>
      <div className="max-w-5xl mx-auto animate-fade-in-up space-y-6">
        <div className="card p-6 md:p-7 relative overflow-hidden">
          <div className="absolute -left-16 -top-16 w-64 h-64 bg-[#C62828]/10 blur-3xl" />
          <div className="absolute right-0 top-0 w-72 h-72 bg-[#1E1E1E]/40 blur-3xl" />
          <div className="relative flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div className="flex items-center gap-4 md:gap-5">
              <button
                type="button"
                onClick={openViewer}
                className="relative group focus:outline-none"
                aria-label="Open profile photo viewer"
              >
                <div className="w-20 h-20 rounded-full overflow-hidden border border-[#1E1E1E]/70 bg-[#0f131b] shadow-lg shadow-black/40 flex items-center justify-center text-3xl transition-all group-hover:scale-[1.02]">
                  {preview ? (
                    <img src={preview} alt="Profile" className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-[#9E9E9E]">{profile?.email?.[0]?.toUpperCase()}</span>
                  )}
                </div>
                {preview && (
                  <span className="absolute inset-0 rounded-full bg-black/0 group-hover:bg-black/25 transition-all" />
                )}
                <span className="absolute -bottom-2 -right-2 bg-[#455A64] text-white text-[10px] px-2 py-1 rounded-lg border border-white/10">
                  View photo
                </span>
              </button>
              <div>
                <p className="text-sm text-[#B0B0B0]">Logged in as</p>
                <h1 className="text-xl font-bold text-white leading-tight">{profile?.full_name || 'Unnamed user'}</h1>
                <p className="text-[#9E9E9E] text-sm">{profile?.email}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-lg text-xs font-semibold border ${completion.color}`}>
                    <span className="w-2 h-2 rounded-full bg-current opacity-70" />
                    {completion.label}
                  </span>
                  <label className={`text-[11px] text-[#B0B0B0] bg-white/5 border border-white/10 px-2 py-1 rounded-lg cursor-pointer hover:text-white transition ${avatarUploading ? 'opacity-60 pointer-events-none' : ''}`}>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/jpg,image/webp,image/heic,image/heif"
                      className="hidden"
                      onChange={handleAvatarUpload}
                      disabled={avatarUploading}
                    />
                    {avatarUploading ? 'Uploading photo...' : 'Change profile picture'}
                  </label>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm text-[#B0B0B0]">
              <InfoPill
                tone="green"
                icon="status"
                label="Status"
                value={formatStatus(form.status || 'pending_verification')}
              />
              <InfoPill
                tone="blue"
                icon="address"
                label="Address"
                value={form.address || 'Not set'}
                truncate
              />
              <InfoPill
                tone="amber"
                icon="contact"
                label="Contact"
                value={form.phone || 'Not set'}
                truncate
              />
            </div>
          </div>
          <div className="relative mt-5 space-y-2">
            <div className="flex items-center justify-between text-[12px] text-[#B0B0B0] uppercase tracking-wide">
              <span>Profile completeness</span>
              <span className="text-white font-semibold">{completion.percent}%</span>
            </div>
            <div className="h-2 rounded-full bg-[#1E1E1E] overflow-hidden border border-white/5">
              <div
                className="h-full bg-gradient-to-r from-[#C62828] via-[#ff6b6b] to-[#F9A825]"
                style={{ width: `${Math.max(completion.percent, 8)}%` }}
              />
            </div>
            <div className="flex flex-wrap gap-2 text-[11px] text-[#B0B0B0]">
              <span className="px-2 py-1 rounded-lg bg-white/5 border border-white/10">Email: {profile?.email || user?.email || '—'}</span>
              <span className="px-2 py-1 rounded-lg bg-white/5 border border-white/10">User ID: {user?.id || '—'}</span>
              <span className="px-2 py-1 rounded-lg bg-white/5 border border-white/10 capitalize">Role: {profile?.role || 'user'}</span>
              <button
                type="button"
                onClick={handleRefresh}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1E1E1E]/70 border border-white/10 text-white hover:border-[#C62828]/40 transition disabled:opacity-60"
                disabled={refreshing}
              >
                {refreshing ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white/25 border-t-white rounded-full animate-spin" />
                    Syncing…
                  </>
                ) : (
                  <>
                    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M21 12a9 9 0 0 0-9-9" />
                      <path d="M3 12a9 9 0 0 0 9 9" />
                      <path d="M21 4v4h-4" />
                      <path d="M3 20v-4h4" />
                    </svg>
                    Refresh data
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {isPendingVerification && (
          <div className="card p-5 border border-[#F9A825]/20 bg-[#F9A825]/10">
            <p className="text-sm font-semibold text-white">
              {hasResidencyProof ? 'Verification in progress' : 'Finish your registration'}
            </p>
            <p className="text-sm text-[#F6E2B8] mt-1">
              {hasResidencyProof
                ? 'Your account is pending barangay approval. You can replace your residency proof below while you wait.'
                : 'Your account was created, but admins cannot review it until you upload your proof of residency below.'}
            </p>
          </div>
        )}

        <div className="space-y-5">
          <div className="card p-6 md:p-7 relative overflow-hidden">
            <div className="absolute -right-10 -top-12 w-44 h-44 bg-[#C62828]/8 blur-3xl" />
            <div className="relative flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6 mb-6">
              <div>
                <p className="text-xs uppercase tracking-[0.24em] text-[#B1A3A0]">Registration Dossier</p>
                <h2 className="mt-2 text-xl font-bold text-white">Structured Registration Information</h2>
                <p className="mt-2 max-w-2xl text-sm text-[#9E9E9E]">
                  Registration details are grouped into clear sections so admin and user records are easier to review without excessive scrolling.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3 min-w-full lg:min-w-[320px] lg:max-w-[360px]">
                <RegistrationField label="Role" value={profile?.role || 'user'} capitalize />
                <RegistrationField label="Status" value={formatStatus(profile?.status || 'pending_verification')} />
                <RegistrationField label="Proof" value={hasResidencyProof ? 'On file' : 'Missing'} />
                <RegistrationField label="Completion" value={`${completion.percent}%`} />
              </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {registrationSections.map(section => (
                <RegistrationSection
                  key={section.title}
                  title={section.title}
                  caption={section.caption}
                  items={section.items}
                />
              ))}
            </div>
          </div>

          <div className="card p-6 md:p-7">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-semibold text-white">Edit Registration Information</h2>
                <p className="text-sm text-[#B0B0B0]">Complete the missing details and keep the registration file neat and professional.</p>
              </div>
              {message && (
                <span className="text-xs px-3 py-1 rounded-lg bg-[#2E7D32]/15 text-[#C1ECCF] border border-[#2E7D32]/35">
                  {message}
                </span>
              )}
            </div>

            {error && (
              <div className="mb-4 p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-red-400 text-sm">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-5">
                <div className="mb-4">
                  <h3 className="text-sm font-semibold text-white">Account Information</h3>
                  <p className="mt-1 text-xs text-[#9E9E9E]">Update the main account details shown in your profile.</p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="label">Full Name</label>
                    <input
                      className="input-field"
                      placeholder="Your full name"
                      value={form.full_name}
                      onChange={e => updateUppercaseField('full_name', e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <label className="label">Profile Status</label>
                    <select
                      className={`input-field capitalize ${canEditStatus ? '' : 'bg-[#1E1E1E]/65 cursor-not-allowed'}`}
                      value={form.status}
                      onChange={e => setForm({ ...form, status: e.target.value })}
                      disabled={!canEditStatus}
                    >
                      {STATUS_OPTIONS.map(option => (
                        <option key={option.value} value={option.value} className="bg-[#1E1E1E] capitalize">
                          {option.label}
                        </option>
                      ))}
                    </select>
                    {!canEditStatus && (
                      <p className="text-xs text-[#9E9E9E] mt-1">Barangay admins manage your verification status.</p>
                    )}
                  </div>
                  <div>
                    <label className="label">Contact Number</label>
                    <input
                      type="tel"
                      className="input-field"
                      placeholder="09XXXXXXXXX"
                      value={form.phone}
                      onChange={e => setForm({ ...form, phone: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="label">Email</label>
                    <input className="input-field bg-[#1E1E1E]/65 cursor-not-allowed" value={profile?.email || ''} disabled />
                  </div>
                  <div className="md:col-span-2">
                    <label className="label">User ID</label>
                    <input className="input-field bg-[#1E1E1E]/65 cursor-not-allowed" value={user?.id || ''} disabled />
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-5">
                <div className="mb-4">
                  <h3 className="text-sm font-semibold text-white">Address Information</h3>
                  <p className="mt-1 text-xs text-[#9E9E9E]">Complete your barangay and location details.</p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="md:col-span-2">
                    <label className="label">Address</label>
                    <textarea
                      className="input-field resize-none"
                      rows={3}
                      placeholder="Street, City, Region"
                      value={form.address}
                      onChange={e => updateUppercaseField('address', e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="label">Barangay</label>
                    <input
                      className="input-field"
                      value={form.barangay}
                      onChange={e => updateUppercaseField('barangay', e.target.value)}
                      placeholder="Barangay"
                    />
                  </div>
                  <div>
                    <label className="label">Purok / Sitio</label>
                    <input
                      className="input-field"
                      value={form.purok_sitio}
                      onChange={e => updateUppercaseField('purok_sitio', e.target.value)}
                      placeholder="Purok / Sitio"
                    />
                  </div>
                  <div>
                    <label className="label">City</label>
                    <input
                      className="input-field"
                      value={form.city}
                      onChange={e => updateUppercaseField('city', e.target.value)}
                      placeholder="City"
                    />
                  </div>
                  <div>
                    <label className="label">Province</label>
                    <input
                      className="input-field"
                      value={form.province}
                      onChange={e => updateUppercaseField('province', e.target.value)}
                      placeholder="Province"
                    />
                  </div>
                  <div>
                    <label className="label">ZIP Code</label>
                    <input
                      className="input-field"
                      value={form.zip_code}
                      onChange={e => updateUppercaseField('zip_code', e.target.value)}
                      placeholder="ZIP code"
                    />
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-5">
                <div className="mb-4">
                  <h3 className="text-sm font-semibold text-white">Personal Information</h3>
                  <p className="mt-1 text-xs text-[#9E9E9E]">Fill the fields that still say not provided.</p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="label">Civil Status</label>
                    <select
                      className="input-field"
                      value={form.civil_status}
                      onChange={e => setForm({ ...form, civil_status: e.target.value })}
                    >
                      <option value="">Select civil status</option>
                      <option value="single">Single</option>
                      <option value="married">Married</option>
                      <option value="widowed">Widowed</option>
                      <option value="separated">Separated</option>
                    </select>
                  </div>
                  <div>
                    <label className="label">Date of Birth</label>
                    <input
                      type="date"
                      className="input-field"
                      value={form.date_of_birth}
                      onChange={e => setForm({ ...form, date_of_birth: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="label">Sex</label>
                    <select
                      className="input-field"
                      value={form.sex}
                      onChange={e => setForm({ ...form, sex: e.target.value })}
                    >
                      <option value="">Select sex</option>
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                    </select>
                  </div>
                  <div>
                    <label className="label">Citizenship</label>
                    <input
                      className="input-field"
                      value={form.citizenship}
                      onChange={e => updateUppercaseField('citizenship', e.target.value)}
                      placeholder="Citizenship"
                    />
                  </div>
                  <div>
                    <label className="label">Resident Type</label>
                    <input
                      className="input-field"
                      value={form.resident_type}
                      onChange={e => updateUppercaseField('resident_type', e.target.value)}
                      placeholder="Permanent / Temporary"
                    />
                  </div>
                  <div>
                    <label className="label">Length of Stay</label>
                    <input
                      className="input-field"
                      value={form.length_of_stay}
                      onChange={e => updateUppercaseField('length_of_stay', e.target.value)}
                      placeholder="e.g. 5 years"
                    />
                  </div>
                  <div>
                    <label className="label">Household Number</label>
                    <input
                      className="input-field"
                      value={form.household_number}
                      onChange={e => updateUppercaseField('household_number', e.target.value)}
                      placeholder="Household number"
                    />
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-5">
                <div className="mb-4">
                  <h3 className="text-sm font-semibold text-white">Verification Documents</h3>
                  <p className="mt-1 text-xs text-[#9E9E9E]">You can enter ID details and upload a picture or PDF for your Barangay Certificate of Residency.</p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="label">Valid ID Type</label>
                    <input
                      className="input-field"
                      value={form.valid_id_type}
                      onChange={e => updateUppercaseField('valid_id_type', e.target.value)}
                      placeholder="Passport, National ID, Driver's License"
                    />
                  </div>
                  <div>
                    <label className="label">Valid ID Number</label>
                    <input
                      className="input-field"
                      value={form.valid_id_number}
                      onChange={e => updateUppercaseField('valid_id_number', e.target.value)}
                      placeholder="ID number"
                    />
                  </div>
                </div>

                <div className="mt-5">
                  <label className="label">Barangay Certificate of Residency</label>
                  {!hasResidencyProof && (
                    <div className="mb-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3">
                      <p className="text-sm font-semibold text-red-200">Barangay Certificate of Residency is required</p>
                      <p className="mt-1 text-xs text-red-100/80">
                        Upload a barangay certificate, certificate of residency, utility bill, valid ID with address, or another official proof of address.
                      </p>
                    </div>
                  )}

                  <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                    <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                      <div className="space-y-2">
                        <p className="text-sm font-medium text-white">
                          {hasResidencyProof ? 'Barangay Certificate of Residency uploaded' : 'Upload Barangay Certificate of Residency'}
                        </p>
                        <p className="text-xs text-[#9E9E9E]">
                          Accepted formats: PDF, JPG, JPEG, PNG, WEBP, HEIC, HEIF. Maximum file size: 5MB.
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <span className={`inline-flex items-center gap-2 rounded-lg px-2.5 py-1 text-xs font-medium border ${
                            hasResidencyProof
                              ? 'border-green-500/30 bg-green-500/10 text-green-200'
                              : 'border-amber-400/30 bg-amber-400/10 text-amber-200'
                          }`}>
                            <span className={`h-2 w-2 rounded-full ${hasResidencyProof ? 'bg-green-300' : 'bg-amber-300'}`} />
                            {hasResidencyProof ? 'File on record' : 'Not uploaded'}
                          </span>
                          <span className="inline-flex items-center rounded-lg border border-white/10 bg-black/10 px-2.5 py-1 text-xs text-[#B0B0B0]">
                            Picture or PDF only
                          </span>
                        </div>
                      </div>

                      <label className={`btn-secondary cursor-pointer ${proofUploading ? 'opacity-60 pointer-events-none' : ''}`}>
                        <input
                          type="file"
                          accept="application/pdf,image/png,image/jpeg,image/webp,image/heic,image/heif"
                          className="hidden"
                          onChange={handleResidencyProofUpload}
                          disabled={proofUploading}
                        />
                        {proofUploading ? 'Uploading...' : hasResidencyProof ? 'Replace file' : 'Choose file'}
                      </label>
                    </div>

                    {hasResidencyProof && (
                      <div className="mt-4 rounded-xl border border-white/10 bg-black/10 p-3">
                        <p className="text-xs uppercase tracking-wide text-[#9E9E9E]">Current file status</p>
                        <p className="mt-1 text-sm text-white">
                          {isImageFile(profile?.residency_proof_url || '') ? 'Image file uploaded successfully.' : 'PDF or document file uploaded successfully.'}
                        </p>
                        <p className="mt-1 text-xs text-[#9E9E9E]">
                          The uploaded proof is stored in the system and can be reviewed by barangay admins.
                        </p>
                      </div>
                    )}
                  </div>

                  {(isPendingVerification || !hasResidencyProof || profile?.role === 'admin') && (
                    <div className="mt-3 rounded-xl border border-dashed border-white/10 bg-white/[0.02] p-4">
                      <p className="text-sm text-[#E8DFDA]">
                        Suggested files:
                      </p>
                      <div className="mt-2 grid grid-cols-1 md:grid-cols-2 gap-2 text-xs text-[#9E9E9E]">
                        <div className="rounded-lg border border-white/8 bg-black/10 px-3 py-2">Barangay certificate</div>
                        <div className="rounded-lg border border-white/8 bg-black/10 px-3 py-2">Certificate of residency</div>
                        <div className="rounded-lg border border-white/8 bg-black/10 px-3 py-2">Utility bill with address</div>
                        <div className="rounded-lg border border-white/8 bg-black/10 px-3 py-2">Valid ID with address</div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button type="submit" className="btn-primary" disabled={saving}>
                  {saving ? (
                    <span className="flex items-center gap-2">
                      <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      Saving...
                    </span>
                  ) : 'Save changes'}
                </button>
                <span className="text-xs text-[#9E9E9E]">Changes save to your Supabase profile and registration information.</span>
              </div>
            </form>
          </div>
        </div>
      </div>

      {viewerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm px-4"
          onClick={() => setViewerOpen(false)}
        >
          <div
            className="relative max-w-3xl w-full"
            onClick={e => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setViewerOpen(false)}
              className="absolute -top-10 right-0 text-sm text-white/80 hover:text-white"
            >
              Close (Esc)
            </button>
            <div className="relative rounded-2xl overflow-hidden bg-[#0f131b] border border-white/10 shadow-2xl">
              {preview ? (
                <img src={preview} alt="Profile full view" className="w-full max-h-[80vh] object-contain bg-black" />
              ) : (
                <div className="w-full h-72 flex items-center justify-center text-[#B0B0B0]">No photo to display</div>
              )}
              <div className="absolute top-4 left-4 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-black/60 text-xs text-white border border-white/15">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                View only
              </div>
              <div className="absolute bottom-4 right-4 text-xs text-white/80 bg-black/60 px-3 py-1.5 rounded-lg border border-white/15">
                Click outside or press Esc to close
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
