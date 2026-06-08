import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import L from 'leaflet'
import { supabase } from './supabase.js'
import { useIncidents } from './useIncidents.js'
import {
  DEFAULT_BARANGAY_HQ,
  DEFAULT_MAP_CENTER,
  buildDirectionsLink,
  buildMapLink,
  fetchDrivingRoute,
  formatDistance,
  formatDuration,
  hasCoordinates,
  toNumber,
} from './mapUtils.js'

const DEFAULT_SYSTEM_SETTINGS = {
  barangay_name: 'Barangay Sugod Incident Report System',
  office_location_label: DEFAULT_BARANGAY_HQ.label,
  office_latitude: String(DEFAULT_BARANGAY_HQ.lat),
  office_longitude: String(DEFAULT_BARANGAY_HQ.lng),
}

const PRIORITY_ORDER = { critical: 0, high: 1, medium: 2, low: 3 }
const STATUS_ORDER = { pending: 0, in_review: 1, blocked: 2, resolved: 3 }
const PRIORITY_LABELS = { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low' }
const STATUS_LABELS = { pending: 'Pending', in_review: 'In Review', blocked: 'Blocked', resolved: 'Resolved' }
const EMERGENCY_RESPONSE_LABELS = {
  pending: 'Awaiting response',
  responding: 'Responder en route',
  rescued: 'Rescue completed',
  resolved: 'Resolved',
  cancelled: 'Cancelled',
}
const ACTIVE_EMERGENCY_STATUSES = ['pending', 'responding']

function normalizeEmergencySignal(call) {
  return {
    id: `emergency-${call.id}`,
    sourceType: 'emergency_call',
    rawId: call.id,
    user_id: call.user_id,
    title: `Emergency caller: ${call.users?.full_name || call.users?.email || 'Resident'}`,
    description: `Hotline ${call.phone_number_called} tapped from the mobile app.`,
    incident_type: 'emergency_call',
    location: call.location || call.error_message || 'Exact location unavailable',
    latitude: call.latitude,
    longitude: call.longitude,
    status: call.response_status || 'pending',
    priority: 'critical',
    created_at: call.created_at,
    resolved_at: call.resolved_at,
    updated_at: call.updated_at,
    phone_number_called: call.phone_number_called,
    location_status: call.location_status,
    call_status: call.call_status,
    response_status: call.response_status || 'pending',
    error_message: call.error_message,
    users: call.users,
  }
}

function getSignalStatusLabel(signal) {
  if (!signal) return 'Pending'
  if (signal.sourceType === 'emergency_call') {
    return EMERGENCY_RESPONSE_LABELS[signal.response_status] || 'Emergency caller'
  }
  return STATUS_LABELS[signal.status] || 'Pending'
}

function getSignalTypeLabel(signal) {
  if (!signal) return '-'
  return signal.sourceType === 'emergency_call' ? 'Emergency hotline tap' : signal.incident_type || '-'
}

function getSignalDescription(signal) {
  if (!signal) return ''
  if (signal.sourceType === 'emergency_call') {
    return signal.error_message
      ? `${signal.description} ${signal.error_message}`
      : `${signal.description} Responders can route directly to this pinned caller location.`
  }
  return signal.description || 'No description provided.'
}

function formatDate(value) {
  if (!value) return '-'
  try {
    return new Date(value).toLocaleString()
  } catch {
    return '-'
  }
}

function buildRouteCacheKey(origin, incident) {
  return [
    Number(origin.lat).toFixed(6),
    Number(origin.lng).toFixed(6),
    Number(incident.latitude).toFixed(6),
    Number(incident.longitude).toFixed(6),
  ].join(':')
}

function compareIncidentsForDispatch(a, b) {
  const priorityDelta = (PRIORITY_ORDER[a.priority] ?? 99) - (PRIORITY_ORDER[b.priority] ?? 99)
  if (priorityDelta !== 0) return priorityDelta

  const statusDelta = (STATUS_ORDER[a.status] ?? 99) - (STATUS_ORDER[b.status] ?? 99)
  if (statusDelta !== 0) return statusDelta

  return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
}

function offsetOverlappingPoint(position, index, total) {
  if (total <= 1) return position

  const radius = 0.00008
  const angle = (Math.PI * 2 * index) / total

  return {
    lat: position.lat + Math.cos(angle) * radius,
    lng: position.lng + Math.sin(angle) * radius,
  }
}

function getPriorityTone(priority) {
  switch (priority) {
    case 'critical':
      return { glow: '#ff4fd8', core: '#ff96f8', border: '#ffd3ff' }
    case 'high':
      return { glow: '#2de2e6', core: '#8ffcff', border: '#d2ffff' }
    case 'medium':
      return { glow: '#18a0fb', core: '#79d3ff', border: '#d8f3ff' }
    default:
      return { glow: '#7bffc4', core: '#c6ffe4', border: '#e4fff4' }
  }
}

function createIncidentIcon(incident, selected) {
  const tone = getPriorityTone(incident.priority)
  const label = escapeHtml(incident.title || 'Incident report')
  const priority = escapeHtml(PRIORITY_LABELS[incident.priority] || 'Active')

  return L.divIcon({
    className: 'futuristic-marker-shell',
    html: `
      <button
        type="button"
        class="futuristic-marker ${selected ? 'is-selected' : ''}"
        aria-label="${label}"
        style="--marker-glow:${tone.glow};--marker-core:${tone.core};--marker-border:${tone.border};"
      >
        <span class="futuristic-marker__pulse"></span>
        <span class="futuristic-marker__halo"></span>
        <span class="futuristic-marker__core"></span>
        <span class="futuristic-marker__label">${priority}</span>
      </button>
    `,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    popupAnchor: [0, -18],
  })
}

function createOriginIcon({ tone = 'office', label = 'Origin' } = {}) {
  const palette = tone === 'current'
    ? { glow: '#62f5c4', core: '#b5ffe8', border: '#dcfff5' }
    : { glow: '#7a5cff', core: '#c9bfff', border: '#ece8ff' }

  return L.divIcon({
    className: 'futuristic-marker-shell',
    html: `
      <div
        class="futuristic-origin-marker futuristic-origin-marker--${tone}"
        aria-label="${escapeHtml(label)}"
        style="--marker-glow:${palette.glow};--marker-core:${palette.core};--marker-border:${palette.border};"
      >
        <span class="futuristic-origin-marker__ring"></span>
        <span class="futuristic-origin-marker__dot"></span>
      </div>
    `,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  })
}

function buildIncidentPopup(incident) {
  const isEmergency = incident.sourceType === 'emergency_call'
  const showDispatch = isEmergency && (incident.response_status || 'pending') === 'pending'
  const showResolve = isEmergency && !['resolved', 'cancelled'].includes(incident.response_status)

  return `
    <div class="futuristic-popup" data-popup-incident="${escapeHtml(incident.id)}">
      <p class="futuristic-popup__eyebrow">${escapeHtml(getSignalStatusLabel(incident))}</p>
      <p class="futuristic-popup__title">${escapeHtml(incident.title || 'Incident')}</p>
      <p class="futuristic-popup__body">${escapeHtml(incident.location || 'No address provided')}</p>
      <p class="futuristic-popup__meta">${escapeHtml(
        isEmergency
          ? `Hotline ${incident.phone_number_called || ''}`.trim()
          : PRIORITY_LABELS[incident.priority] || 'Normal priority'
      )}</p>
      ${isEmergency ? `
        <div class="futuristic-popup__actions" style="margin-top: 0.75rem; display:flex; gap:0.5rem; flex-wrap:wrap;">
          ${showDispatch ? `<button data-popup-action="dispatch" type="button" class="futuristic-popup__button">Dispatch Unit</button>` : ''}
          ${showResolve ? `<button data-popup-action="resolve" type="button" class="futuristic-popup__button">Resolve</button>` : ''}
        </div>
      ` : ''}
    </div>
  `
}

function buildOfficePopup(officeOrigin) {
  return `
    <div class="futuristic-popup">
      <p class="futuristic-popup__eyebrow">Dispatch origin</p>
      <p class="futuristic-popup__title">${escapeHtml(officeOrigin.label || DEFAULT_BARANGAY_HQ.label)}</p>
      <p class="futuristic-popup__body">Barangay HQ / operations hub</p>
      <p class="futuristic-popup__meta">${escapeHtml(`${officeOrigin.lat.toFixed(6)}, ${officeOrigin.lng.toFixed(6)}`)}</p>
    </div>
  `
}

export default function AdminIncidentMap() {
  const location = useLocation()
  const { incidents, loading, error } = useIncidents({}, { includeArchived: false, limit: 200 })
  const [emergencyCalls, setEmergencyCalls] = useState([])
  const [systemSettings, setSystemSettings] = useState(DEFAULT_SYSTEM_SETTINGS)
  const [selectedIncidentId, setSelectedIncidentId] = useState('')
  const [showResolved, setShowResolved] = useState(false)
  const [routeMode, setRouteMode] = useState('office')
  const [mapError, setMapError] = useState('')
  const [routeError, setRouteError] = useState('')
  const [routeSummary, setRouteSummary] = useState(null)
  const [routeSteps, setRouteSteps] = useState([])
  const [hqRouteMap, setHqRouteMap] = useState({})
  const [currentOrigin, setCurrentOrigin] = useState(null)
  const [locating, setLocating] = useState(false)
  const [routing, setRouting] = useState(false)
  const [systemLoading, setSystemLoading] = useState(true)
  const [hoveredIncidentId, setHoveredIncidentId] = useState('')
  const [emergencyActionLoading, setEmergencyActionLoading] = useState('')
  const [emergencyActionError, setEmergencyActionError] = useState('')

  const mapNodeRef = useRef(null)
  const mapInstanceRef = useRef(null)
  const markersRef = useRef([])
  const markerLayerRef = useRef(null)
  const dispatchLayerRef = useRef(null)
  const routeLayerRef = useRef(null)
  const routeOriginMarkerRef = useRef(null)
  const officeMarkerRef = useRef(null)
  const mapIncidentsRef = useRef([])
  const lastAutoRouteKeyRef = useRef('')
  const hasInitializedViewportRef = useRef(false)
  const hqRouteCacheRef = useRef(new Map())
  const hqRouteRequestIdRef = useRef(0)

  const resolvedHistory = incidents.filter(incident => incident.status === 'resolved')
  const emergencySignals = useMemo(
    () =>
      emergencyCalls
        .filter(
          call =>
            hasCoordinates(call.latitude, call.longitude) &&
            ACTIVE_EMERGENCY_STATUSES.includes(call.response_status || 'pending')
        )
        .map(normalizeEmergencySignal),
    [emergencyCalls]
  )
  const emergencyHistorySignals = useMemo(
    () => emergencyCalls.map(normalizeEmergencySignal),
    [emergencyCalls]
  )
  const mapIncidents = useMemo(
    () =>
      [
        ...incidents.filter(
          incident =>
            (showResolved || incident.status !== 'resolved') &&
            hasCoordinates(incident.latitude, incident.longitude)
        ),
        ...emergencySignals,
      ]
        .sort(compareIncidentsForDispatch),
    [incidents, showResolved, emergencySignals]
  )

  const selectedIncident =
    mapIncidents.find(incident => incident.id === selectedIncidentId) || mapIncidents[0] || null

  mapIncidentsRef.current = mapIncidents

  const officeOrigin = (() => {
    const lat = toNumber(systemSettings.office_latitude)
    const lng = toNumber(systemSettings.office_longitude)
    if (!hasCoordinates(lat, lng)) return null
    return {
      lat,
      lng,
      label: systemSettings.office_location_label || DEFAULT_BARANGAY_HQ.label,
    }
  })()

  const activeOrigin = routeMode === 'office' ? officeOrigin : currentOrigin
  const directionsLink = selectedIncident ? buildDirectionsLink(activeOrigin, selectedIncident) : null
  const selectedCoordinates = selectedIncident
    ? `${Number(selectedIncident.latitude).toFixed(6)}, ${Number(selectedIncident.longitude).toFixed(6)}`
    : '-'

  const signalStats = {
    live: mapIncidents.length,
    critical: mapIncidents.filter(incident => incident.priority === 'critical').length,
    emergency: emergencySignals.length,
    routed: Object.keys(hqRouteMap).length,
    resolved: resolvedHistory.length,
  }

  useEffect(() => {
    loadSystemSettings()
    loadEmergencyCalls()
  }, [])

  useEffect(() => {
    const channel = supabase
      .channel(`emergency-map-feed-${Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'emergency_call_logs' },
        () => {
          loadEmergencyCalls()
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [])

  useEffect(() => {
    const params = new URLSearchParams(location.search)
    const incidentId = params.get('incident') || ''
    const includeResolved = ['1', 'true', 'yes'].includes((params.get('showResolved') || '').toLowerCase())

    if (includeResolved && !showResolved) {
      setShowResolved(true)
    }

    if (incidentId && incidentId !== selectedIncidentId) {
      setSelectedIncidentId(incidentId)
    }
  }, [location.search, selectedIncidentId, showResolved])

  useEffect(() => {
    if (!mapNodeRef.current || mapInstanceRef.current) return undefined

    try {
      const map = L.map(mapNodeRef.current, {
        center: [DEFAULT_MAP_CENTER.lat, DEFAULT_MAP_CENTER.lng],
        zoom: 13,
        zoomControl: true,
      })

      L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
        subdomains: 'abcd',
        maxZoom: 20,
        attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
      }).addTo(map)

      markerLayerRef.current = L.layerGroup().addTo(map)
      dispatchLayerRef.current = L.layerGroup().addTo(map)
      mapInstanceRef.current = map

      document.addEventListener('click', handlePopupActionClick)

      setTimeout(() => map.invalidateSize(), 0)
    } catch (err) {
      setMapError(err.message || 'Unable to load the incident map.')
    }

    return () => {
      document.removeEventListener('click', handlePopupActionClick)

      mapInstanceRef.current?.remove()
      mapInstanceRef.current = null
      markerLayerRef.current = null
      dispatchLayerRef.current = null
      routeLayerRef.current = null
      routeOriginMarkerRef.current = null
      officeMarkerRef.current = null
      markersRef.current = []
    }
  }, [])

  useEffect(() => {
    if (!mapInstanceRef.current) return
    syncMarkers()
  }, [mapIncidents, selectedIncidentId, hoveredIncidentId, officeOrigin?.lat, officeOrigin?.lng, currentOrigin?.lat, currentOrigin?.lng, routeSummary, hqRouteMap])

  useEffect(() => {
    if (!mapInstanceRef.current || !selectedIncidentId || !selectedIncident) return
    focusIncident(selectedIncident)
  }, [selectedIncidentId, selectedIncident])

  useEffect(() => {
    if (!selectedIncident || !mapInstanceRef.current || routing) return

    const nextKey = `${routeMode}:${selectedIncident.id}:${showResolved ? 'resolved' : 'active'}`
    if (lastAutoRouteKeyRef.current === nextKey) return

    lastAutoRouteKeyRef.current = nextKey
    handleRoute({ silent: true })
  }, [selectedIncident?.id, routeMode, showResolved])

  useEffect(() => {
    let cancelled = false

    if (!officeOrigin || mapIncidents.length === 0) {
      setHqRouteMap({})
      return () => {
        cancelled = true
      }
    }

    const requestId = ++hqRouteRequestIdRef.current
    const nextRouteMap = {}
    const missingRoutes = []

    mapIncidents.forEach(incident => {
      const cacheKey = buildRouteCacheKey(officeOrigin, incident)
      const cachedRoute = hqRouteCacheRef.current.get(cacheKey)

      if (cachedRoute?.coordinates?.length) {
        nextRouteMap[incident.id] = cachedRoute
        return
      }

      if (hasCoordinates(incident.latitude, incident.longitude)) {
        missingRoutes.push({ incident, cacheKey })
      }
    })

    setHqRouteMap(nextRouteMap)

    if (missingRoutes.length === 0) {
      return () => {
        cancelled = true
      }
    }

    ;(async () => {
      for (const { incident, cacheKey } of missingRoutes) {
        if (cancelled || hqRouteRequestIdRef.current !== requestId) break

        try {
          const route = await fetchDrivingRoute(officeOrigin, {
            lat: Number(incident.latitude),
            lng: Number(incident.longitude),
          })

          if (!route.coordinates?.length) continue

          hqRouteCacheRef.current.set(cacheKey, route)

          if (!cancelled && hqRouteRequestIdRef.current === requestId) {
            setHqRouteMap(prev => ({
              ...prev,
              [incident.id]: route,
            }))
          }
        } catch {
          // Skip incidents that do not currently resolve to a drivable route.
        }
      }
    })()

    return () => {
      cancelled = true
    }
  }, [mapIncidents, officeOrigin?.lat, officeOrigin?.lng, officeOrigin?.label])

  async function loadSystemSettings() {
    try {
      setSystemLoading(true)
      const { data, error: settingsError } = await supabase
        .from('app_settings')
        .select('setting_value')
        .eq('setting_key', 'system')
        .maybeSingle()

      if (settingsError) throw settingsError

      if (data?.setting_value) {
        setSystemSettings(prev => ({ ...prev, ...data.setting_value }))
      }
    } catch {
      setSystemSettings(DEFAULT_SYSTEM_SETTINGS)
    } finally {
      setSystemLoading(false)
    }
  }

  async function loadEmergencyCalls() {
    try {
      let result = await supabase
        .from('emergency_call_logs')
        .select('id, user_id, phone_number_called, location, latitude, longitude, location_status, call_status, response_status, error_message, resolved_at, updated_at, created_at, users:users!emergency_call_logs_user_id_fkey(full_name, email)')
        .order('created_at', { ascending: false })
        .limit(100)

      if (result.error?.code === '42703') {
        result = await supabase
          .from('emergency_call_logs')
          .select('id, user_id, phone_number_called, location, latitude, longitude, location_status, call_status, error_message, created_at, users:users!emergency_call_logs_user_id_fkey(full_name, email)')
          .order('created_at', { ascending: false })
          .limit(100)
      }

      const { data, error: emergencyError } = result

      if (emergencyError) {
        if (emergencyError.code !== '42P01') throw emergencyError
        setEmergencyCalls([])
        return
      }

      setEmergencyCalls(data || [])
    } catch (err) {
      console.error('Unable to load emergency tracking signals:', err)
      setEmergencyCalls([])
    }
  }

  async function updateEmergencyResponseStatus(signal, nextStatus) {
    if (!signal?.rawId || signal.sourceType !== 'emergency_call') return

    setEmergencyActionLoading(nextStatus)
    setEmergencyActionError('')

    try {
      const now = new Date().toISOString()
      const updatePayload = {
        response_status: nextStatus,
        updated_at: now,
        resolved_at: ['rescued', 'resolved', 'cancelled'].includes(nextStatus) ? now : null,
      }

      const { error: updateError } = await supabase
        .from('emergency_call_logs')
        .update(updatePayload)
        .eq('id', signal.rawId)

      if (updateError) throw updateError

      const userMessage = {
        responding: 'Responders are on the way to your emergency location.',
        rescued: 'Your emergency request was marked as rescued.',
        resolved: 'Your emergency request has been resolved.',
        cancelled: 'Your emergency request was cancelled by the operations team.',
      }[nextStatus]

      if (userMessage && signal.user_id) {
        const { error: userNotifError } = await supabase.from('notifications').insert({
          user_id: signal.user_id,
          target_role: 'user',
          type: 'status_change',
          title: 'Emergency status updated',
          body: userMessage,
          action_url: '/dashboard',
        })

        if (userNotifError) {
          console.error('Unable to notify user about emergency status change:', userNotifError)
        }
      }

      await loadEmergencyCalls()

      if (nextStatus === 'responding') {
        handleRoute({ silent: true, useCurrentLocation: true })
      }

      if (['rescued', 'resolved', 'cancelled'].includes(nextStatus)) {
        mapInstanceRef.current?.closePopup()
        const nextAvailable = mapIncidents.find(item => item.id !== signal.id)
        setSelectedIncidentId(nextAvailable?.id || '')
        setHoveredIncidentId('')
        clearRoute()
      }
    } catch (err) {
      setEmergencyActionError(err.message || 'Unable to update emergency status right now.')
    } finally {
      setEmergencyActionLoading('')
    }
  }

  async function dispatchResponder(signal) {
    if (!signal) return
    setRouteMode('current')
    await updateEmergencyResponseStatus(signal, 'responding')
  }

  function handlePopupActionClick(event) {
    const actionButton = event.target.closest('[data-popup-action]')
    if (!actionButton) return

    const popupRoot = event.target.closest('[data-popup-incident]')
    if (!popupRoot) return

    const incidentId = popupRoot.getAttribute('data-popup-incident')
    const incident = mapIncidentsRef.current.find(item => item.id === incidentId)
    if (!incident) return

    const action = actionButton.getAttribute('data-popup-action')
    if (action === 'dispatch') {
      dispatchResponder(incident)
    } else if (action === 'resolve') {
      updateEmergencyResponseStatus(incident, 'resolved')
    }
  }

  function clearMarkers() {
    markerLayerRef.current?.clearLayers()
    dispatchLayerRef.current?.clearLayers()
    officeMarkerRef.current = null
    markersRef.current = []
  }

  function syncMarkers() {
    clearMarkers()

    if (!mapInstanceRef.current || !markerLayerRef.current || !dispatchLayerRef.current) return

    const bounds = []
    const overlapGroups = new Map()

    if (officeOrigin) {
      officeMarkerRef.current = L.marker([officeOrigin.lat, officeOrigin.lng], {
        icon: createOriginIcon({ tone: 'office', label: officeOrigin.label }),
        title: officeOrigin.label || DEFAULT_BARANGAY_HQ.label,
      })
        .addTo(dispatchLayerRef.current)
        .bindPopup(buildOfficePopup(officeOrigin), {
          className: 'futuristic-popup-wrap',
          closeButton: true,
          closeOnClick: true,
        })
      bounds.push([officeOrigin.lat, officeOrigin.lng])
    }

    mapIncidents.forEach(incident => {
      const key = `${Number(incident.latitude).toFixed(6)},${Number(incident.longitude).toFixed(6)}`
      const group = overlapGroups.get(key) || []
      group.push(incident)
      overlapGroups.set(key, group)
    })

    mapIncidents.forEach(incident => {
      const basePosition = {
        lat: Number(incident.latitude),
        lng: Number(incident.longitude),
      }
      const overlapKey = `${basePosition.lat.toFixed(6)},${basePosition.lng.toFixed(6)}`
      const group = overlapGroups.get(overlapKey) || [incident]
      const overlapIndex = group.findIndex(item => item.id === incident.id)
      const position = offsetOverlappingPoint(basePosition, Math.max(overlapIndex, 0), group.length)
      const isActive = selectedIncidentId === incident.id || (!selectedIncidentId && selectedIncident?.id === incident.id)
      const isHovered = hoveredIncidentId === incident.id

      const marker = L.marker([position.lat, position.lng], {
        icon: createIncidentIcon(incident, isActive || isHovered),
        title: incident.title || 'Incident report',
      })
        .addTo(markerLayerRef.current)
        .bindPopup(buildIncidentPopup(incident), {
          className: 'futuristic-popup-wrap',
          closeButton: true,
          closeOnClick: true,
        })

      marker.on('click', () => {
        setSelectedIncidentId(incident.id)
      })
      marker.on('mouseover', () => {
        setHoveredIncidentId(incident.id)
      })
      marker.on('mouseout', () => {
        setHoveredIncidentId(current => (current === incident.id ? '' : current))
      })

      markersRef.current.push({ incidentId: incident.id, marker, position })
      bounds.push([position.lat, position.lng])

      const hqRoute = hqRouteMap[incident.id]
      if (hqRoute?.coordinates?.length) {
        const tone = getPriorityTone(incident.priority)
        L.polyline(hqRoute.coordinates, {
          color: isActive ? tone.core : tone.glow,
          opacity: isActive ? 0.95 : 0.26,
          weight: isActive ? 4.8 : 2.4,
          dashArray: isActive ? '10 4' : '4 10',
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(dispatchLayerRef.current)
      }
    })

    if (routeLayerRef.current) {
      const routeBounds = routeLayerRef.current.getBounds()
      if (routeBounds.isValid()) {
        bounds.push(routeBounds.getSouthWest())
        bounds.push(routeBounds.getNorthEast())
      }
    }

    if (routeOriginMarkerRef.current && routeMode !== 'office') {
      bounds.push(routeOriginMarkerRef.current.getLatLng())
    }

    if (!hasInitializedViewportRef.current && bounds.length) {
      mapInstanceRef.current.fitBounds(bounds, { padding: [64, 64] })
      hasInitializedViewportRef.current = true
    } else if (!hasInitializedViewportRef.current) {
      mapInstanceRef.current.setView([DEFAULT_MAP_CENTER.lat, DEFAULT_MAP_CENTER.lng], 13)
      hasInitializedViewportRef.current = true
    }
  }

  function focusIncident(incident) {
    if (!incident || !mapInstanceRef.current) return

    const fallbackPosition = [Number(incident.latitude), Number(incident.longitude)]
    const markerEntry = markersRef.current.find(entry => entry.incidentId === incident.id)
    const focusPosition = markerEntry
      ? [markerEntry.position.lat, markerEntry.position.lng]
      : fallbackPosition

    mapInstanceRef.current.setView(focusPosition, 16, { animate: true })
    markerEntry?.marker?.openPopup()
  }

  async function handleRoute({ silent = false, useCurrentLocation = false } = {}) {
    if (!selectedIncident) {
      if (!silent) setRouteError('Choose an incident first.')
      return
    }

    if (!mapInstanceRef.current) {
      if (!silent) setRouteError('Map is still loading. Please try again.')
      return
    }

    let origin = null
    setRouteError('')
    setRouteSummary(null)
    setRouteSteps([])

    if (useCurrentLocation || routeMode === 'current') {
      try {
        origin = await getCurrentLocation()
      } catch (err) {
        if (!silent) setRouteError(err.message || 'Unable to get your current location.')
        return
      }
    } else {
      if (!officeOrigin) {
        if (!silent) setRouteError('Set your dispatch origin coordinates in Admin Settings first.')
        return
      }
      origin = officeOrigin
    }

    setRouting(true)

    try {
      const destination = {
        lat: Number(selectedIncident.latitude),
        lng: Number(selectedIncident.longitude),
      }
      const route = await fetchDrivingRoute(origin, destination)

      if (routeLayerRef.current) {
        routeLayerRef.current.remove()
      }

      routeLayerRef.current = L.polyline(route.coordinates, {
        color: '#6ae7ff',
        opacity: 0.96,
        weight: 5.5,
        dashArray: '16 10',
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(mapInstanceRef.current)

      setRouteSummary({
        distance: formatDistance(route.distanceMeters),
        duration: formatDuration(route.durationSeconds),
        startAddress: origin.label || (useCurrentLocation || routeMode === 'current' ? 'Your current location' : 'Dispatch origin'),
        endAddress: selectedIncident.location || 'Destination',
      })
      setRouteSteps(route.steps)

      setCurrentOrigin({
        lat: origin.lat,
        lng: origin.lng,
        label: origin.label || (routeMode === 'office' ? 'Dispatch origin' : 'Your current location'),
      })

      if (routeMode === 'office') {
        routeOriginMarkerRef.current?.remove()
        routeOriginMarkerRef.current = null
      } else {
        showRouteOriginMarker(origin)
      }

      syncMarkers()
    } catch (err) {
      if (!silent) setRouteError(err.message || 'Unable to compute the route.')
    } finally {
      setRouting(false)
    }
  }

  function clearRoute() {
    routeLayerRef.current?.remove()
    routeLayerRef.current = null
    routeOriginMarkerRef.current?.remove()
    routeOriginMarkerRef.current = null
    setRouteSummary(null)
    setRouteSteps([])
    setRouteError('')
    syncMarkers()
  }

  function showRouteOriginMarker(origin) {
    if (!mapInstanceRef.current) return

    routeOriginMarkerRef.current?.remove()
    routeOriginMarkerRef.current = L.marker([origin.lat, origin.lng], {
      title: origin.label || 'Route origin',
      icon: createOriginIcon({ tone: 'current', label: origin.label || 'Current location' }),
    }).addTo(mapInstanceRef.current)
  }

  function getCurrentLocation() {
    return new Promise((resolve, reject) => {
      if (currentOrigin?.lat && currentOrigin?.lng) {
        resolve(currentOrigin)
        return
      }

      if (!navigator.geolocation) {
        reject(new Error('This browser does not support location access.'))
        return
      }

      setLocating(true)
      navigator.geolocation.getCurrentPosition(
        position => {
          setLocating(false)
          resolve({
            lat: position.coords.latitude,
            lng: position.coords.longitude,
            label: 'Your current location',
          })
        },
        () => {
          setLocating(false)
          reject(new Error('Please allow location access so the app can route from your current position.'))
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
      )
    })
  }

  return (
    <div className="admin-map-shell max-w-[92rem] mx-auto animate-fade-in-up">
      <div className="admin-map-hero mb-6 overflow-hidden rounded-[32px] border border-white/10 p-6 md:p-8">
        <div className="admin-map-hero__grid">
          <div className="max-w-3xl">
            <p className="admin-map-kicker">Geo command interface</p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight text-white md:text-5xl">
              Futuristic incident and emergency tracking dashboard
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-7 text-[#c4ccd8] md:text-base">
              Monitor live reports and emergency callers on one dark neon grid, inspect pin telemetry instantly, and
              generate dispatch routes from HQ or your current location without leaving the system.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link to="/admin/incidents" className="btn-secondary text-sm">Open incident list</Link>
            <Link to="/admin/settings" className="btn-secondary text-sm">Edit dispatch origin</Link>
          </div>
        </div>

        <div className="mt-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <SignalCard label="Live pins" value={signalStats.live} hint="Reports currently rendered on-grid" />
          <SignalCard label="Critical" value={signalStats.critical} hint="Highest priority map alerts" />
          <SignalCard label="Emergency callers" value={signalStats.emergency} hint="Tracked hotline taps with GPS" />
          <SignalCard label="HQ routes cached" value={signalStats.routed} hint="Precomputed dispatch paths" />
        </div>
      </div>

      {(error || mapError) && (
        <div className="mb-5 rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error || mapError}
        </div>
      )}

      <div className="admin-map-stage grid items-start gap-6 xl:grid-cols-[minmax(0,1.45fr)_minmax(320px,0.82fr)]">
        <section className="admin-map-panel admin-map-primary self-start overflow-hidden rounded-[30px] border border-white/10">
          <div className="admin-map-toolbar">
            <div>
              <p className="text-sm font-semibold text-white">Neon incident field</p>
              <p className="mt-1 text-xs text-[#9ba7b7]">
                {loading ? 'Synchronizing signals and caller coordinates...' : `${mapIncidents.length} mapped signals online`}
              </p>
              {officeOrigin && (
                <p className="mt-2 text-[11px] uppercase tracking-[0.22em] text-[#f19b96]">
                  HQ uplink: {officeOrigin.label}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="admin-map-toggle">
                <input
                  type="checkbox"
                  checked={showResolved}
                  onChange={event => setShowResolved(event.target.checked)}
                  className="h-4 w-4 rounded border border-[#e23b3b]/35 bg-transparent accent-[#e23b3b]"
                />
                Include resolved
              </label>

              {routeSummary && (
                <div className="admin-map-chip">
                  {routeSummary.distance} · {routeSummary.duration}
                </div>
              )}
            </div>
          </div>

          <div className="admin-map-canvas-wrap">
            <div ref={mapNodeRef} className="admin-map-canvas h-[32rem] lg:h-[38rem]" />
          </div>
          <div className="border-t border-white/8 bg-[#07101b]/72 px-4 py-4 md:px-5">
            <div className="rounded-[20px] border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-[#c4ccd8]">
              {!selectedIncident ? (
                'Click a live pin to focus the map.'
              ) : (
                <>
                  <strong className="block text-white">{selectedIncident.title || 'Untitled incident'}</strong>
                  <span className="block mt-1">{selectedIncident.location || 'No address label available.'}</span>
                  <span className="block mt-1 text-[11px] uppercase tracking-[0.18em] text-[#f19b96]">
                    {getSignalStatusLabel(selectedIncident)} · {selectedCoordinates}
                  </span>
                </>
              )}
            </div>
          </div>
        </section>

        <aside className="admin-map-sidebar space-y-6">
          <section className="admin-map-glass-panel p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="admin-map-kicker text-[10px]">Location telemetry</p>
                <h2 className="mt-2 text-xl font-semibold text-white">Clicked pin details</h2>
                <p className="mt-1 text-xs text-[#9ba7b7]">
                  Glassmorphism console for the active incident or emergency caller marker.
                </p>
              </div>
              {selectedIncident?.sourceType !== 'emergency_call' && selectedIncident && (
                <Link to={`/admin/incidents/${selectedIncident.id}`} className="text-xs text-[#f19b96] transition hover:text-white">
                  Open full report
                </Link>
              )}
            </div>

            {!selectedIncident ? (
              <div className="admin-map-empty-state mt-5 rounded-2xl border border-dashed border-white/10 bg-white/[0.03] px-4 py-8 text-sm text-[#9ba7b7]">
                No mapped incident is available yet.
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                <div className="rounded-[24px] border border-white/10 bg-white/[0.04] p-4 shadow-[0_24px_60px_rgba(0,0,0,0.28)]">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-lg font-semibold text-white">{selectedIncident.title || 'Untitled incident'}</p>
                      <p className="mt-1 text-[11px] uppercase tracking-[0.22em] text-[#f19b96]">
                        {getSignalStatusLabel(selectedIncident)}
                      </p>
                    </div>
                    <PriorityPill priority={selectedIncident.priority} />
                  </div>

                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <TelemetryTile label="Latitude" value={Number(selectedIncident.latitude).toFixed(6)} />
                    <TelemetryTile label="Longitude" value={Number(selectedIncident.longitude).toFixed(6)} />
                    <TelemetryTile label="Type" value={getSignalTypeLabel(selectedIncident)} />
                    <TelemetryTile label="Reported" value={formatDate(selectedIncident.created_at)} />
                    {selectedIncident.sourceType === 'emergency_call' && (
                      <>
                        <TelemetryTile label="Caller" value={selectedIncident.users?.full_name || selectedIncident.users?.email || 'Resident'} />
                        <TelemetryTile label="Hotline" value={selectedIncident.phone_number_called || '-'} />
                      </>
                    )}
                  </div>
                </div>

                <div className="rounded-[24px] border border-[#e23b3b]/20 bg-[linear-gradient(135deg,rgba(10,18,32,0.82),rgba(44,18,24,0.52))] p-4">
                  <p className="text-[11px] uppercase tracking-[0.22em] text-[#f19b96]">Address packet</p>
                  <p className="mt-2 text-sm leading-7 text-white">
                    {selectedIncident.location || 'No address label available.'}
                  </p>
                  <p className="mt-3 text-xs text-[#9ba7b7]">Coordinates: {selectedCoordinates}</p>
                </div>

                <div className="rounded-[24px] border border-white/10 bg-white/[0.04] p-4">
                  <p className="text-[11px] uppercase tracking-[0.22em] text-[#9ba7b7]">
                    {selectedIncident.sourceType === 'emergency_call' ? 'Emergency tracking details' : 'Incident description'}
                  </p>
                  <p className="mt-2 text-sm leading-7 text-[#d7dde7]">
                    {getSignalDescription(selectedIncident)}
                  </p>
                  {selectedIncident.sourceType === 'emergency_call' && (
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      <TelemetryTile label="Response status" value={EMERGENCY_RESPONSE_LABELS[selectedIncident.response_status] || 'Awaiting response'} compact />
                      <TelemetryTile label="Last update" value={formatDate(selectedIncident.updated_at || selectedIncident.created_at)} compact />
                    </div>
                  )}
                </div>

                {selectedIncident.sourceType === 'emergency_call' && (
                  <div className="rounded-[24px] border border-[#e23b3b]/22 bg-[#e23b3b]/10 p-4">
                    <p className="text-sm font-semibold text-white">Emergency response actions</p>
                    <p className="mt-2 text-xs leading-6 text-[#ffd1ca]">
                      Update the caller status so resolved emergencies disappear from the live map and stay only in history.
                    </p>
                    <div className="mt-4 flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={() => dispatchResponder(selectedIncident)}
                        disabled={emergencyActionLoading === 'responding' || selectedIncident.response_status === 'responding'}
                        className="btn-secondary text-sm disabled:opacity-60"
                      >
                        {emergencyActionLoading === 'responding' ? 'Dispatching...' : 'Dispatch responder'}
                      </button>
                      <button
                        type="button"
                        onClick={() => updateEmergencyResponseStatus(selectedIncident, 'rescued')}
                        disabled={emergencyActionLoading === 'rescued'}
                        className="btn-secondary text-sm disabled:opacity-60"
                      >
                        {emergencyActionLoading === 'rescued' ? 'Saving...' : 'Rescue'}
                      </button>
                      <button
                        type="button"
                        onClick={() => updateEmergencyResponseStatus(selectedIncident, 'resolved')}
                        disabled={emergencyActionLoading === 'resolved'}
                        className="btn-secondary text-sm disabled:opacity-60"
                      >
                        {emergencyActionLoading === 'resolved' ? 'Saving...' : 'Resolve'}
                      </button>
                      <button
                        type="button"
                        onClick={() => updateEmergencyResponseStatus(selectedIncident, 'cancelled')}
                        disabled={emergencyActionLoading === 'cancelled'}
                        className="btn-secondary text-sm disabled:opacity-60"
                      >
                        {emergencyActionLoading === 'cancelled' ? 'Saving...' : 'Cancel alert'}
                      </button>
                    </div>
                    {emergencyActionError && (
                      <div className="mt-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                        {emergencyActionError}
                      </div>
                    )}
                  </div>
                )}

                {routeSummary && (
                  <div className="rounded-[24px] border border-[#e23b3b]/22 bg-[#e23b3b]/10 p-4 text-sm text-[#ffe4df]">
                    <p className="font-semibold text-white">Route summary</p>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <TelemetryTile label="Distance" value={routeSummary.distance} compact />
                      <TelemetryTile label="ETA" value={routeSummary.duration} compact />
                    </div>
                    <p className="mt-3 text-xs text-[#ffd1ca]">From: {routeSummary.startAddress}</p>
                    <p className="mt-1 text-xs text-[#ffd1ca]">To: {routeSummary.endAddress}</p>
                  </div>
                )}

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => focusIncident(selectedIncident)}
                    className="btn-secondary text-sm"
                  >
                    Focus on live map
                  </button>
                  {directionsLink && (
                    <a
                      href={directionsLink}
                      className="btn-secondary text-sm"
                    >
                      Open turn-by-turn
                    </a>
                  )}
                </div>
              </div>
            )}
          </section>

          <section className="admin-map-glass-panel p-5">
            <h2 className="text-sm font-semibold text-white">Routing controls</h2>
            <p className="mt-2 text-xs leading-6 text-[#9ba7b7]">
              Generate a drivable route from headquarters or your current GPS position to the selected pin.
            </p>

            <div className="mt-4 space-y-4">
              <label className="block">
                <span className="label text-xs">Destination signal</span>
                <select
                  className="input-field text-sm"
                  value={selectedIncident?.id || ''}
                  onChange={event => setSelectedIncidentId(event.target.value)}
                  disabled={!mapIncidents.length}
                >
                  {mapIncidents.length === 0 ? (
                    <option value="" className="bg-[#09111d]">No tracked signals with coordinates</option>
                  ) : (
                    mapIncidents.map(incident => (
                      <option key={incident.id} value={incident.id} className="bg-[#09111d]">
                        {incident.title || 'Untitled incident'}
                      </option>
                    ))
                  )}
                </select>
              </label>

              <label className="block">
                <span className="label text-xs">Route starts from</span>
                <select
                  className="input-field text-sm"
                  value={routeMode}
                  onChange={event => setRouteMode(event.target.value)}
                >
                  <option value="office" className="bg-[#09111d]">
                    {officeOrigin?.label || 'Dispatch origin in settings'}
                  </option>
                  <option value="current" className="bg-[#09111d]">My current location</option>
                </select>
              </label>

              <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-xs leading-6 text-[#bcc6d3]">
                {routeMode === 'office' ? (
                  officeOrigin
                    ? `Dispatch origin: ${officeOrigin.label} (${officeOrigin.lat.toFixed(6)}, ${officeOrigin.lng.toFixed(6)})`
                    : 'No dispatch origin coordinates saved yet. Add office latitude and longitude in Admin Settings.'
                ) : (
                  'Current location uses browser GPS permission and works best on mobile or a location-enabled device.'
                )}
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  className="btn-primary text-sm"
                  onClick={() => handleRoute()}
                  disabled={!selectedIncident || routing || locating}
                >
                  {routing ? 'Calculating route...' : locating ? 'Locating...' : 'Generate route'}
                </button>
                <button type="button" className="btn-secondary text-sm" onClick={clearRoute}>
                  Clear route
                </button>
              </div>

              {routeError && (
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                  {routeError}
                </div>
              )}
            </div>
          </section>
        </aside>
      </div>

      <div className="admin-map-secondary mt-6 grid gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <section className="admin-map-panel rounded-[28px] border border-white/10 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-white">Signal roster</h2>
              <p className="mt-1 text-xs text-[#9ba7b7]">Hover cards or click them to focus the matching incident or emergency caller pin.</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-[#bcc6d3]">
              {mapIncidents.length} active entries
            </div>
          </div>

          {mapIncidents.length === 0 ? (
            <div className="admin-map-empty-state mt-4 rounded-2xl border border-dashed border-white/10 px-4 py-6 text-sm text-[#9ba7b7]">
              No mapped incidents are available.
            </div>
          ) : (
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {mapIncidents.slice(0, 10).map(incident => {
                const active = selectedIncident?.id === incident.id
                return (
                  <button
                    key={incident.id}
                    type="button"
                    onClick={() => setSelectedIncidentId(incident.id)}
                    onMouseEnter={() => setHoveredIncidentId(incident.id)}
                    onMouseLeave={() => setHoveredIncidentId(current => (current === incident.id ? '' : current))}
                    className={`admin-map-list-item text-left ${active ? 'is-active' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white">{incident.title || 'Untitled incident'}</p>
                        <p className="mt-1 line-clamp-2 text-xs leading-6 text-[#b7c1cf]">
                          {incident.location || 'No address provided'}
                        </p>
                      </div>
                      <PriorityPill priority={incident.priority} compact />
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] uppercase tracking-[0.18em] text-[#f19b96]">
                      <span>{getSignalStatusLabel(incident)}</span>
                      <span>{Number(incident.latitude).toFixed(4)}</span>
                      <span>{Number(incident.longitude).toFixed(4)}</span>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </section>

        <section className="admin-map-panel rounded-[28px] border border-white/10 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-white">Route guidance feed</h2>
              <p className="mt-1 text-xs text-[#9ba7b7]">Step-by-step instructions generated from the active route.</p>
            </div>
            {routeSteps.length > 0 && (
              <div className="rounded-xl border border-[#e23b3b]/22 bg-[#e23b3b]/10 px-3 py-2 text-xs text-[#ffe4df]">
                {routeSteps.length} step{routeSteps.length === 1 ? '' : 's'}
              </div>
            )}
          </div>

          {routeSteps.length === 0 ? (
            <div className="admin-map-empty-state mt-4 rounded-2xl border border-dashed border-white/10 px-4 py-6 text-sm text-[#9ba7b7]">
              Generate a route to show driving instructions here.
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {routeSteps.map((step, index) => (
                <div key={step.id} className="admin-map-step-card">
                  <p className="font-medium text-white">
                    {index + 1}. {step.instruction}
                  </p>
                  {(step.distance || step.duration) && (
                    <p className="mt-1 text-xs text-[#b7c1cf]">
                      {[step.distance, step.duration].filter(Boolean).join(' · ')}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="admin-map-panel rounded-[28px] border border-white/10 p-5 xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-white">Emergency tracker feed</h2>
              <p className="mt-1 text-xs text-[#9ba7b7]">
                Officers can review recent hotline taps here without opening a separate map tab.
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-[#bcc6d3]">
              {emergencySignals.length} emergency caller{emergencySignals.length === 1 ? '' : 's'}
            </div>
          </div>

          {emergencySignals.length === 0 ? (
            <div className="admin-map-empty-state mt-4 rounded-2xl border border-dashed border-white/10 px-4 py-6 text-sm text-[#9ba7b7]">
              No emergency callers with captured coordinates yet.
            </div>
          ) : (
            <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {emergencyHistorySignals.slice(0, 12).map(signal => (
                <article key={signal.id} className="admin-map-history-card">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white">{signal.title || 'Emergency caller'}</p>
                      <p className="mt-1 text-[11px] uppercase tracking-[0.22em] text-[#f19b96]">
                        {getSignalStatusLabel(signal)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedIncidentId(signal.id)}
                      className="text-xs text-[#f19b96] transition hover:text-white"
                    >
                      Track
                    </button>
                  </div>
                  <p className="mt-3 text-xs leading-6 text-[#b7c1cf]">{signal.location || 'No address label'}</p>
                  <p className="mt-2 text-xs text-[#9ba7b7]">Caller: {signal.users?.full_name || signal.users?.email || 'Resident'}</p>
                  <p className="mt-1 text-xs text-[#9ba7b7]">Logged: {formatDate(signal.created_at)}</p>
                  {signal.resolved_at && (
                    <p className="mt-1 text-xs text-[#9ba7b7]">Closed: {formatDate(signal.resolved_at)}</p>
                  )}
                  <div className="mt-4 flex flex-wrap gap-3">
                    {hasCoordinates(signal.latitude, signal.longitude) && (
                      <button
                        type="button"
                        onClick={() => setSelectedIncidentId(signal.id)}
                        className="text-xs text-[#f19b96] transition hover:text-white"
                      >
                        View on map
                      </button>
                    )}
                    {signal.response_status === 'pending' && (
                      <button
                        type="button"
                        onClick={() => dispatchResponder(signal)}
                        disabled={emergencyActionLoading === 'responding'}
                        className="text-xs rounded-lg border border-[#F9A825]/35 px-3 py-1.5 text-[#F9E06A] hover:bg-[#F9A825]/10 disabled:opacity-50"
                      >
                        {emergencyActionLoading === 'responding' ? 'Dispatching...' : 'Dispatch Unit'}
                      </button>
                    )}
                    {signal.response_status !== 'resolved' && signal.response_status !== 'cancelled' && (
                      <button
                        type="button"
                        onClick={() => updateEmergencyResponseStatus(signal, 'resolved')}
                        disabled={emergencyActionLoading === 'resolved'}
                        className="text-xs rounded-lg border border-[#2E7D32]/35 px-3 py-1.5 text-[#C1ECCF] hover:bg-[#2E7D32]/10 disabled:opacity-50"
                      >
                        {emergencyActionLoading === 'resolved' ? 'Saving...' : 'Resolved'}
                      </button>
                    )}
                    {!ACTIVE_EMERGENCY_STATUSES.includes(signal.response_status || 'pending') && (
                      <span className="text-xs text-[#9ba7b7]">
                        Hidden from live map
                      </span>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}

          <div className="mt-6 border-t border-white/10 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-white">Resolved history</h2>
                <p className="mt-1 text-xs text-[#9ba7b7]">
                  Completed incidents remain searchable even when hidden from the live field.
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-[#bcc6d3]">
                {resolvedHistory.length} resolved report{resolvedHistory.length === 1 ? '' : 's'}
              </div>
            </div>

            {resolvedHistory.length === 0 ? (
              <div className="admin-map-empty-state mt-4 rounded-2xl border border-dashed border-white/10 px-4 py-6 text-sm text-[#9ba7b7]">
                No resolved incidents yet.
              </div>
            ) : (
              <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {resolvedHistory.slice(0, 12).map(incident => (
                  <article key={incident.id} className="admin-map-history-card">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white">{incident.title || 'Resolved incident'}</p>
                        <p className="mt-1 text-[11px] uppercase tracking-[0.22em] text-[#f19b96]">Resolved</p>
                      </div>
                      <Link to={`/admin/incidents/${incident.id}`} className="text-xs text-[#f19b96] transition hover:text-white">
                        Open
                      </Link>
                    </div>
                    <p className="mt-3 text-xs leading-6 text-[#b7c1cf]">{incident.location || 'No address label'}</p>
                    <p className="mt-2 text-xs text-[#9ba7b7]">Reported: {formatDate(incident.created_at)}</p>
                    {incident.resolved_at && (
                      <p className="mt-1 text-xs text-[#9ba7b7]">Resolved: {formatDate(incident.resolved_at)}</p>
                    )}
                    <div className="mt-4 flex flex-wrap gap-3">
                      {hasCoordinates(incident.latitude, incident.longitude) && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowResolved(true)
                            setSelectedIncidentId(incident.id)
                          }}
                          className="text-xs text-[#f19b96] transition hover:text-white"
                        >
                          Show on map
                        </button>
                      )}
                      {buildMapLink(incident) && (
                        <a
                          href={buildMapLink(incident)}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs text-[#bcc6d3] transition hover:text-white"
                        >
                          Open in Maps
                        </a>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>

          {!systemLoading && !officeOrigin && (
            <div className="mt-4 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-[#f4e8a8]">
              Dispatch origin is not configured yet.
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

function SignalCard({ label, value, hint }) {
  return (
    <div className="admin-map-signal-card">
      <p className="text-[11px] uppercase tracking-[0.22em] text-[#f19b96]">{label}</p>
      <p className="mt-3 text-3xl font-semibold text-white">{value}</p>
      <p className="mt-2 text-xs leading-6 text-[#b7c1cf]">{hint}</p>
    </div>
  )
}

function PriorityPill({ priority, compact = false }) {
  const palette = {
    critical: 'border-[#ff9c95]/35 bg-[#e23b3b]/16 text-[#ffe5e0] shadow-[0_0_24px_rgba(226,59,59,0.22)]',
    high: 'border-[#d27b7e]/30 bg-[#8f3942]/16 text-[#ffe3df] shadow-[0_0_24px_rgba(143,57,66,0.16)]',
    medium: 'border-[#758aa4]/28 bg-[#334a67]/18 text-[#ebf0f6] shadow-[0_0_24px_rgba(51,74,103,0.18)]',
    low: 'border-[#61758f]/24 bg-[#24354b]/18 text-[#d9e2ec] shadow-[0_0_24px_rgba(36,53,75,0.16)]',
  }

  return (
    <span
      className={`inline-flex items-center rounded-full border px-3 py-1 text-[11px] font-medium uppercase tracking-[0.18em] ${palette[priority] || palette.medium} ${compact ? 'whitespace-nowrap' : ''}`}
    >
      {PRIORITY_LABELS[priority] || 'Normal'}
    </span>
  )
}

function TelemetryTile({ label, value, compact = false }) {
  return (
    <div className={`rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 ${compact ? 'min-h-0' : ''}`}>
      <p className="text-[11px] uppercase tracking-[0.18em] text-[#9ba7b7]">{label}</p>
      <p className="mt-2 break-words text-sm text-white">{value}</p>
    </div>
  )
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}
