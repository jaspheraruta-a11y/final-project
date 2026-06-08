import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from './supabase.js'
import { notifyAdminsOfNewAccount } from './notificationHelpers.js'
import { hasStaffPermission, normalizeStaffPermissions } from './staffPermissions.js'

const AuthContext = createContext(null)

function normalizeDateInput(value) {
  return value === '' || value === undefined ? null : value
}

function buildProfilePayload({
  id,
  email,
  role,
  full_name,
  phone,
  avatar_url,
  address,
  barangay,
  city,
  province,
  zip_code,
  civil_status,
  residency_proof_url,
  resident_type,
  length_of_stay,
  valid_id_type,
  valid_id_number,
  household_number,
  date_of_birth,
  sex,
  citizenship,
  purok_sitio,
  status,
}) {
  return {
    id,
    email,
    role,
    full_name,
    phone,
    avatar_url,
    address,
    barangay,
    city,
    province,
    zip_code,
    civil_status,
    residency_proof_url,
    resident_type,
    length_of_stay,
    valid_id_type,
    valid_id_number,
    household_number,
    date_of_birth: normalizeDateInput(date_of_birth),
    sex,
    citizenship,
    purok_sitio,
    status,
  }
}

function buildMinimalProfilePayload({
  id,
  email,
  role,
  full_name,
  phone,
  avatar_url,
  address,
  city,
  province,
  zip_code,
  civil_status,
  date_of_birth,
  residency_proof_url,
  status,
}) {
  return {
    id,
    email,
    role,
    full_name,
    phone,
    avatar_url,
    address,
    city,
    province,
    zip_code,
    civil_status,
    residency_proof_url,
    status,
    date_of_birth: normalizeDateInput(date_of_birth),
  }
}

async function upsertOwnProfileRow(payload) {
  const attemptUpsert = async (body) =>
    supabase
      .from('users')
      .upsert(body, { onConflict: 'id' })
      .select('*')
      .single()

  let result = await attemptUpsert(payload)

  if (result.error?.code === '42703') {
    result = await attemptUpsert(buildMinimalProfilePayload(payload))
  }

  return result
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [permissions, setPermissions] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null)
      if (session?.user) {
        setLoading(true)
        fetchProfile(session.user.id)
      }
      else { setProfile(null); setPermissions(null); setLoading(false) }
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null)
      if (session?.user) {
        setLoading(true)
        fetchProfile(session.user.id)
      }
      else { setProfile(null); setPermissions(null); setLoading(false) }
    })

    return () => subscription.unsubscribe()
  }, [])

  async function fetchProfile(userId) {
    try {
      const { data: authData } = await supabase.auth.getUser()
      const authUser = authData?.user

      // Normalize identity data across providers (Google often uses `name`/`picture`)
      const meta = authUser?.user_metadata || {}
      const identity = authUser?.identities?.[0]?.identity_data || {}

      const email = authUser?.email || identity.email || ''
      const metaRole = meta.role || 'user'
      const full_name =
        meta.full_name ||
        meta.name ||
        identity.full_name ||
        identity.name ||
        `${identity.given_name ?? ''} ${identity.family_name ?? ''}`.trim()
      const phone = meta.phone || identity.phone || identity.phone_number || ''
      const avatar_url = meta.avatar_url || identity.avatar_url || identity.picture || ''
      const address = meta.address || ''
      const barangay = meta.barangay || ''
      const city = meta.city || ''
      const province = meta.province || ''
      const zip_code = meta.zip_code || ''
      const civil_status = meta.civil_status || ''
      const residency_proof_url = meta.residency_proof_url || ''
      const resident_type = meta.resident_type || ''
      const length_of_stay = meta.length_of_stay || ''
      const valid_id_type = meta.valid_id_type || ''
      const valid_id_number = meta.valid_id_number || ''
      const household_number = meta.household_number || ''
      const date_of_birth = meta.date_of_birth || ''
      const sex = meta.sex || ''
      const citizenship = meta.citizenship || ''
      const purok_sitio = meta.purok_sitio || ''

      // Try to read existing row; don't fail hard if it doesn't exist yet
      const { data: existing, error: existingError } = await supabase
        .from('users')
        .select('*')
        .eq('id', userId)
        .maybeSingle()

      let row = existing
      let createdProfileRow = false

      // If no row (or it was filtered out by RLS), upsert to ensure it exists
      if (!row) {
        const { data: upserted, error: upsertError } = await upsertOwnProfileRow(
          buildProfilePayload({
            id: userId,
            email,
            role: metaRole,
            full_name,
            phone,
            avatar_url,
            address,
            barangay,
            city,
            province,
            zip_code,
            civil_status,
            residency_proof_url,
            resident_type,
            length_of_stay,
            valid_id_type,
            valid_id_number,
            household_number,
            date_of_birth,
            sex,
            citizenship,
            purok_sitio,
            status: 'pending_verification',
          })
        )

        if (upsertError) throw upsertError
        row = upserted
        createdProfileRow = true
      } else if (existingError && existingError.code !== 'PGRST116') {
        // Only throw unexpected errors (PGRST116 = no rows)
        throw existingError
      } else if (row) {
        // Backfill any missing fields from auth metadata/identity data
        const updates = {}
        if (!row.phone && phone) updates.phone = phone
        if (!row.full_name && full_name) updates.full_name = full_name
        if (!row.avatar_url && avatar_url) updates.avatar_url = avatar_url
        if (!row.address && address) updates.address = address
        if (!row.barangay && barangay) updates.barangay = barangay
        if (!row.city && city) updates.city = city
        if (!row.province && province) updates.province = province
        if (!row.zip_code && zip_code) updates.zip_code = zip_code
        if (!row.civil_status && civil_status) updates.civil_status = civil_status
        if (!row.residency_proof_url && residency_proof_url) updates.residency_proof_url = residency_proof_url
        if (!row.resident_type && resident_type) updates.resident_type = resident_type
        if (!row.length_of_stay && length_of_stay) updates.length_of_stay = length_of_stay
        if (!row.valid_id_type && valid_id_type) updates.valid_id_type = valid_id_type
        if (!row.valid_id_number && valid_id_number) updates.valid_id_number = valid_id_number
        if (!row.household_number && household_number) updates.household_number = household_number
        if (!row.date_of_birth && date_of_birth) updates.date_of_birth = date_of_birth
        if (!row.sex && sex) updates.sex = sex
        if (!row.citizenship && citizenship) updates.citizenship = citizenship
        if (!row.purok_sitio && purok_sitio) updates.purok_sitio = purok_sitio

        if (Object.keys(updates).length) {
          const { data: patched, error: patchError } = await supabase
            .from('users')
            .update(updates)
            .eq('id', userId)
            .select('*')
            .single()
          if (!patchError && patched) row = patched
        }
      }

      if (createdProfileRow && row?.role !== 'admin') {
        const provider =
          authUser?.app_metadata?.provider ||
          authUser?.app_metadata?.providers?.[0] ||
          'email'

        try {
          await notifyAdminsOfNewAccount({
            userId,
            email,
            fullName: full_name,
            provider,
            status: row?.status || 'pending_verification',
          })
        } catch (notifyError) {
          console.error('Unable to notify admins about new account:', notifyError)
        }
      }

      const mergedProfile = {
        ...row,
        full_name: row.full_name || full_name,
        phone: row.phone || phone,
        status: row.status || 'pending_verification',
        address: row.address || address || '',
        barangay: row.barangay || barangay || '',
        city: row.city || city || '',
        province: row.province || province || '',
        zip_code: row.zip_code || zip_code || '',
        civil_status: row.civil_status || civil_status || '',
        residency_proof_url: row.residency_proof_url || residency_proof_url || '',
        avatar_url: row.avatar_url || avatar_url || '',
        resident_type: row.resident_type || resident_type || '',
        length_of_stay: row.length_of_stay || length_of_stay || '',
        valid_id_type: row.valid_id_type || valid_id_type || '',
        valid_id_number: row.valid_id_number || valid_id_number || '',
        household_number: row.household_number || household_number || '',
        date_of_birth: row.date_of_birth || date_of_birth || '',
        sex: row.sex || sex || '',
        citizenship: row.citizenship || citizenship || '',
        purok_sitio: row.purok_sitio || purok_sitio || '',
        last_seen: row.last_seen || null,
      }

      let nextPermissions = normalizeStaffPermissions(mergedProfile.role, null)
      if (mergedProfile.role === 'admin' || mergedProfile.role === 'officer') {
        const { data: permissionRow, error: permissionError } = await supabase
          .from('staff_permissions')
          .select('*')
          .eq('user_id', userId)
          .maybeSingle()

        if (!permissionError) {
          nextPermissions = normalizeStaffPermissions(mergedProfile.role, permissionRow)
        } else if (!['PGRST116', '42P01'].includes(permissionError.code)) {
          console.error('Unable to load staff permissions:', permissionError)
        }
      }

      setProfile(mergedProfile)
      setPermissions(nextPermissions)
      return mergedProfile
    } catch {
      setProfile(null)
      setPermissions(null)
      return null
    } finally {
      setLoading(false)
    }
  }

  async function refreshProfile() {
    if (!user) return null
    return fetchProfile(user.id)
  }

  async function updateProfile(fields) {
    if (!user) throw new Error('Not signed in')

    const safeFields = { ...fields }
    safeFields.date_of_birth = normalizeDateInput(safeFields.date_of_birth)
    if (profile?.role !== 'admin') {
      delete safeFields.status // keep verification in admin control
    }

    const base = {
      email: profile?.email || user?.email || '',
      role: profile?.role || 'user',
      status: profile?.status || 'pending_verification',
    }

    // Upsert guarantees the row exists even if initial fetch failed
    const { data: row, error: upsertError } = await supabase
      .from('users')
      .upsert({ id: user.id, ...base, ...safeFields }, { onConflict: 'id' })
      .select('*')
      .single()

    if (upsertError) throw upsertError

    // Sync selected fields back to auth metadata for consistency
    const metaUpdates = {}
    if (safeFields.full_name !== undefined) metaUpdates.full_name = safeFields.full_name
    if (safeFields.phone !== undefined) metaUpdates.phone = safeFields.phone
    if (safeFields.avatar_url !== undefined) metaUpdates.avatar_url = safeFields.avatar_url
    if (safeFields.address !== undefined) metaUpdates.address = safeFields.address
    if (safeFields.barangay !== undefined) metaUpdates.barangay = safeFields.barangay
    if (safeFields.city !== undefined) metaUpdates.city = safeFields.city
    if (safeFields.province !== undefined) metaUpdates.province = safeFields.province
    if (safeFields.zip_code !== undefined) metaUpdates.zip_code = safeFields.zip_code
    if (safeFields.civil_status !== undefined) metaUpdates.civil_status = safeFields.civil_status
    if (safeFields.residency_proof_url !== undefined) metaUpdates.residency_proof_url = safeFields.residency_proof_url
    if (safeFields.resident_type !== undefined) metaUpdates.resident_type = safeFields.resident_type
    if (safeFields.length_of_stay !== undefined) metaUpdates.length_of_stay = safeFields.length_of_stay
    if (safeFields.valid_id_type !== undefined) metaUpdates.valid_id_type = safeFields.valid_id_type
    if (safeFields.valid_id_number !== undefined) metaUpdates.valid_id_number = safeFields.valid_id_number
    if (safeFields.household_number !== undefined) metaUpdates.household_number = safeFields.household_number
    if (safeFields.date_of_birth !== undefined) metaUpdates.date_of_birth = safeFields.date_of_birth
    if (safeFields.sex !== undefined) metaUpdates.sex = safeFields.sex
    if (safeFields.citizenship !== undefined) metaUpdates.citizenship = safeFields.citizenship
    if (safeFields.purok_sitio !== undefined) metaUpdates.purok_sitio = safeFields.purok_sitio
    if (Object.keys(metaUpdates).length) {
      const { error: metaError } = await supabase.auth.updateUser({ data: metaUpdates })
      if (metaError) throw metaError
    }

    const merged = {
      ...profile,
      ...row,
      full_name: row.full_name || profile?.full_name || '',
      phone: row.phone || profile?.phone || '',
      status: row.status || profile?.status || 'pending_verification',
      address: row.address ?? profile?.address ?? '',
      barangay: row.barangay ?? profile?.barangay ?? '',
      city: row.city ?? profile?.city ?? '',
      province: row.province ?? profile?.province ?? '',
      zip_code: row.zip_code ?? profile?.zip_code ?? '',
      civil_status: row.civil_status ?? profile?.civil_status ?? '',
      residency_proof_url: row.residency_proof_url ?? profile?.residency_proof_url ?? '',
      avatar_url: row.avatar_url ?? profile?.avatar_url ?? '',
      resident_type: row.resident_type ?? profile?.resident_type ?? '',
      length_of_stay: row.length_of_stay ?? profile?.length_of_stay ?? '',
      valid_id_type: row.valid_id_type ?? profile?.valid_id_type ?? '',
      valid_id_number: row.valid_id_number ?? profile?.valid_id_number ?? '',
      household_number: row.household_number ?? profile?.household_number ?? '',
      date_of_birth: row.date_of_birth ?? profile?.date_of_birth ?? '',
      sex: row.sex ?? profile?.sex ?? '',
      citizenship: row.citizenship ?? profile?.citizenship ?? '',
      purok_sitio: row.purok_sitio ?? profile?.purok_sitio ?? '',
      last_seen: row.last_seen ?? profile?.last_seen ?? null,
    }
    setProfile(merged)
    return merged
  }

  async function signUp({
    email,
    password,
    role = 'user',
    fullName,
    phone,
    address,
    barangay,
    city,
    province,
    zipCode,
    civilStatus,
    residentType,
    lengthOfStay,
    validIdType,
    validIdNumber,
    householdNumber,
    dateOfBirth,
    sex,
    citizenship,
    purokSitio,
  }) {
    // Enforce safer default: all self-registered accounts are "user"
    const normalizedRole = 'user'
    const authOptions = {
      data: {
        full_name: fullName,
        phone,
        zip_code: zipCode,
        civil_status: civilStatus,
        address,
        barangay,
        city,
        province,
        resident_type: residentType,
        length_of_stay: lengthOfStay,
        valid_id_type: validIdType,
        valid_id_number: validIdNumber,
        household_number: householdNumber,
        date_of_birth: dateOfBirth,
        sex,
        citizenship,
        purok_sitio: purokSitio,
        role: normalizedRole,
        registration_submitted_at: new Date().toISOString(),
      },
    }

    if (typeof window !== 'undefined' && window.location?.origin) {
      authOptions.emailRedirectTo = `${window.location.origin}/login`
    }

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: authOptions,
    })
    if (error) throw error
    return data
  }

  async function signIn(email, password) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw error
    return data
  }

  async function signOut() {
    await supabase.auth.signOut()
  }

  return (
    <AuthContext.Provider value={{
      user,
      profile,
      permissions,
      loading,
      signUp,
      signIn,
      signOut,
      refreshProfile,
      updateProfile,
      hasPermission: key => hasStaffPermission(profile?.role, permissions, key),
    }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => {
  const ctx = useContext(AuthContext)
  if (!ctx || typeof ctx.signIn !== 'function') {
    throw new Error('useAuth must be used inside <AuthProvider>')
  }
  return ctx
}



