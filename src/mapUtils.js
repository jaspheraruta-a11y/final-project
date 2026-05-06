export const DEFAULT_BARANGAY_HQ = {
  lat: 7.942128,
  lng: 125.120510,
  label: 'Barangay HQ',
}

export const DEFAULT_MAP_CENTER = { lat: DEFAULT_BARANGAY_HQ.lat, lng: DEFAULT_BARANGAY_HQ.lng }
export const DEFAULT_PICKER_CENTER = { lat: 14.5995, lng: 120.9842 }

export function toNumber(value) {
  if (value === null || value === undefined || value === '') return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

export function hasCoordinates(lat, lng) {
  return toNumber(lat) !== null && toNumber(lng) !== null
}

export async function reverseGeocode(lat, lng) {
  if (!hasCoordinates(lat, lng)) return null

  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}`,
      {
        headers: {
          Accept: 'application/json',
        },
      }
    )

    if (!response.ok) {
      throw new Error('Reverse geocoding failed.')
    }

    const data = await response.json()
    return data?.display_name || null
  } catch {
    return null
  }
}

export async function fetchDrivingRoute(origin, destination) {
  if (!hasCoordinates(origin?.lat, origin?.lng) || !hasCoordinates(destination?.lat, destination?.lng)) {
    throw new Error('Origin and destination coordinates are required.')
  }

  const url = new URL(
    `https://router.project-osrm.org/route/v1/driving/${origin.lng},${origin.lat};${destination.lng},${destination.lat}`
  )
  url.searchParams.set('overview', 'full')
  url.searchParams.set('geometries', 'geojson')
  url.searchParams.set('steps', 'true')

  const response = await fetch(url.toString(), {
    headers: {
      Accept: 'application/json',
    },
  })

  if (!response.ok) {
    throw new Error('Routing service is unavailable right now.')
  }

  const data = await response.json()
  const route = data?.routes?.[0]
  const leg = route?.legs?.[0]

  if (!route || !leg) {
    throw new Error('No driving route was found for this incident.')
  }

  return {
    distanceMeters: route.distance,
    durationSeconds: route.duration,
    coordinates: (route.geometry?.coordinates || []).map(([lng, lat]) => [lat, lng]),
    steps: (leg.steps || []).map((step, index) => ({
      id: `${index}-${step.distance}-${step.duration}`,
      instruction: formatOsrmInstruction(step),
      distance: formatDistance(step.distance),
      duration: formatDuration(step.duration),
    })),
  }
}

export function buildMapLink(target) {
  if (hasCoordinates(target?.latitude, target?.longitude)) {
    const lat = Number(target.latitude)
    const lng = Number(target.longitude)
    return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=18/${lat}/${lng}`
  }

  if (target?.location) {
    return `https://www.openstreetmap.org/search?query=${encodeURIComponent(target.location)}`
  }

  return null
}

export function buildDirectionsLink(origin, incident) {
  if (!hasCoordinates(incident?.latitude, incident?.longitude)) return null

  const destination = `${Number(incident.latitude)},${Number(incident.longitude)}`
  if (!hasCoordinates(origin?.lat, origin?.lng)) {
    return `https://www.openstreetmap.org/?mlat=${Number(incident.latitude)}&mlon=${Number(incident.longitude)}#map=18/${destination.replace(',', '/')}`
  }

  const route = `${origin.lat},${origin.lng};${destination}`
  return `https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${encodeURIComponent(route)}`
}

export function formatDistance(meters) {
  if (!Number.isFinite(meters)) return '-'
  if (meters >= 1000) return `${(meters / 1000).toFixed(1)} km`
  return `${Math.round(meters)} m`
}

export function formatDuration(seconds) {
  if (!Number.isFinite(seconds)) return '-'

  const totalMinutes = Math.round(seconds / 60)
  if (totalMinutes < 60) return `${totalMinutes} min`

  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  return minutes ? `${hours} hr ${minutes} min` : `${hours} hr`
}

function formatOsrmInstruction(step) {
  const maneuver = step?.maneuver || {}
  const type = maneuver.type || 'continue'
  const modifier = maneuver.modifier ? ` ${maneuver.modifier}` : ''
  const streetName = step?.name ? ` onto ${step.name}` : ''
  const rotaryName = step?.rotary_name ? ` toward ${step.rotary_name}` : ''

  switch (type) {
    case 'depart':
      return `Depart${streetName || ''}`.trim()
    case 'arrive':
      return 'Arrive at the destination'
    case 'turn':
      return `Turn${modifier}${streetName}`.trim()
    case 'new name':
      return `Continue${streetName}`.trim()
    case 'merge':
      return `Merge${modifier}${streetName}`.trim()
    case 'on ramp':
      return `Take the ramp${modifier}${streetName}`.trim()
    case 'off ramp':
      return `Take the exit${modifier}${streetName}`.trim()
    case 'fork':
      return `Keep${modifier}${streetName}`.trim()
    case 'roundabout':
    case 'rotary':
      return `Enter the roundabout${rotaryName}${streetName}`.trim()
    case 'end of road':
      return `At the end of the road, turn${modifier}${streetName}`.trim()
    case 'use lane':
      return `Use the indicated lane${streetName}`.trim()
    case 'continue':
    default:
      return `Continue${streetName}`.trim()
  }
}
