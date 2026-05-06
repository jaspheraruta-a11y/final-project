import { supabase } from './supabase.js'

function formatProviderLabel(provider = '') {
  const normalized = String(provider || '').trim().toLowerCase()
  if (normalized === 'google') return 'Google'
  if (normalized === 'email' || normalized === 'email_password' || normalized === 'password') {
    return 'Email and password'
  }
  return provider || 'Direct registration'
}

function formatStatusLabel(status = '') {
  return String(status || 'pending_verification')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, letter => letter.toUpperCase())
}

export async function notifyAdminsOfNewAccount({
  userId,
  email = '',
  fullName = '',
  provider = 'email',
  status = 'pending_verification',
} = {}) {
  if (!userId) return { skipped: true, reason: 'missing-user-id' }

  const actionUrl = `/admin/users?userId=${userId}`

  const { data: existing, error: existingError } = await supabase
    .from('notifications')
    .select('id')
    .eq('target_role', 'admin')
    .eq('type', 'new_account')
    .eq('action_url', actionUrl)
    .maybeSingle()

  if (existingError && existingError.code !== 'PGRST116') {
    throw existingError
  }

  if (existing) {
    return { skipped: true, reason: 'already-notified', id: existing.id }
  }

  const displayName = fullName?.trim() || 'New resident'
  const emailText = email?.trim() || 'No email provided'
  const body = `${displayName} (${emailText}) registered via ${formatProviderLabel(provider)}. Status: ${formatStatusLabel(status)}.`

  return supabase.from('notifications').insert({
    target_role: 'admin',
    type: 'new_account',
    title: 'New user account created',
    body,
    action_url: actionUrl,
  })
}

export async function notifyAdminsOfVerificationSubmission({
  userId,
  email = '',
  fullName = '',
  proofUploaded = true,
  isReplacement = false,
} = {}) {
  if (!userId || !proofUploaded) return { skipped: true, reason: 'missing-proof-context' }

  const actionUrl = `/admin/users?userId=${userId}`
  const displayName = fullName?.trim() || 'Resident account'
  const emailText = email?.trim() || 'No email provided'

  return supabase.from('notifications').insert({
    target_role: 'admin',
    type: 'verification_submission',
    title: isReplacement ? 'Verification proof updated' : 'Verification proof submitted',
    body: isReplacement
      ? `${displayName} (${emailText}) replaced their residency proof and may be ready for review.`
      : `${displayName} (${emailText}) submitted residency proof and may be ready for verification review.`,
    action_url: actionUrl,
  })
}
