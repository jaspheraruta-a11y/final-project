import { supabase } from './supabase.js'
import { reverseGeocode } from './mapUtils.js'

function buildLocationErrorMessage(error) {
  if (!error) return 'Location unavailable.'
  if (error.code === 1) return 'Location access was denied.'
  if (error.code === 2) return 'Location information is unavailable.'
  if (error.code === 3) return 'Location request timed out.'
  return 'Location unavailable.'
}

export function getCurrentPosition(options = {}) {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('Geolocation is not supported by this browser.'))
      return
    }

    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 60000,
      ...options,
    })
  })
}

export async function captureEmergencyLocation() {
  try {
    const position = await getCurrentPosition()
    const latitude = position.coords.latitude
    const longitude = position.coords.longitude
    const address = await reverseGeocode(latitude, longitude)

    return {
      latitude,
      longitude,
      location: address || `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`,
      location_status: 'captured',
      error_message: null,
    }
  } catch (error) {
    const unsupported = error instanceof Error && error.message === 'Geolocation is not supported by this browser.'
    return {
      latitude: null,
      longitude: null,
      location: null,
      location_status: unsupported ? 'unsupported' : 'unavailable',
      error_message: unsupported ? error.message : buildLocationErrorMessage(error),
    }
  }
}

export async function logEmergencyCall({
  userId,
  phoneNumber,
  fullName,
  email,
  locationPayload,
}) {
  const payload = {
    user_id: userId,
    phone_number_called: phoneNumber,
    latitude: locationPayload.latitude,
    longitude: locationPayload.longitude,
    location: locationPayload.location,
    location_status: locationPayload.location_status,
    call_status: 'initiated',
    response_status: 'pending',
    error_message: locationPayload.error_message,
  }

  const { data, error } = await supabase
    .from('emergency_call_logs')
    .insert(payload)
    .select()
    .single()

  if (error) throw error

  const callerLabel = fullName || email || 'A resident'
  const locationLabel = locationPayload.location || locationPayload.error_message || 'Location unavailable'

  const { error: notificationError } = await supabase
    .from('notifications')
    .insert({
      target_role: 'admin',
      type: 'emergency',
      title: 'Emergency hotline activated',
      body: `${callerLabel} called ${phoneNumber} from ${locationLabel}`,
      action_url: `/admin/map?incident=emergency-${data.id}`,
    })

  if (notificationError) {
    console.error('Unable to create emergency notification:', notificationError)
  }

  const userMessage =
    locationPayload.location_status === 'captured'
      ? 'Your emergency call was recorded and your current location was shared with responders.'
      : 'Your emergency call was recorded, but your exact location could not be captured.'

  const { error: userNotificationError } = await supabase
    .from('notifications')
    .insert({
      user_id: userId,
      target_role: 'user',
      type: 'emergency',
      title: 'Emergency alert sent',
      body: `${userMessage} Hotline: ${phoneNumber}.`,
      action_url: '/dashboard',
    })

  if (userNotificationError) {
    console.error('Unable to create user emergency notification:', userNotificationError)
  }

  return data
}
