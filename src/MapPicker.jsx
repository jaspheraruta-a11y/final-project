import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import { DEFAULT_PICKER_CENTER, hasCoordinates, reverseGeocode } from './mapUtils.js'

const PICKER_TONE = {
  glow: '#6ae7ff',
  core: '#b6f9ff',
  border: '#d8fbff',
}

const pickerIcon = L.divIcon({
  className: 'futuristic-marker-shell',
  html: `
    <div
      class="futuristic-origin-marker futuristic-origin-marker--picker"
      style="--marker-glow:${PICKER_TONE.glow};--marker-core:${PICKER_TONE.core};--marker-border:${PICKER_TONE.border};"
      aria-label="Selected location"
    >
      <span class="futuristic-origin-marker__ring"></span>
      <span class="futuristic-origin-marker__dot"></span>
    </div>
  `,
  iconSize: [24, 24],
  iconAnchor: [12, 12],
})

export default function MapPicker({ lat, lng, onSelect, disabled = false, height = 260 }) {
  const mapElementRef = useRef(null)
  const mapRef = useRef(null)
  const markerRef = useRef(null)
  const clickHandlerRef = useRef(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!mapElementRef.current || mapRef.current) return undefined

    const initialCenter = hasCoordinates(lat, lng)
      ? [Number(lat), Number(lng)]
      : [DEFAULT_PICKER_CENTER.lat, DEFAULT_PICKER_CENTER.lng]

    const map = L.map(mapElementRef.current, {
      center: initialCenter,
      zoom: hasCoordinates(lat, lng) ? 15 : 12,
      zoomControl: true,
      attributionControl: true,
    })

    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      subdomains: 'abcd',
      maxZoom: 20,
      attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
    }).addTo(map)

    mapRef.current = map

    if (hasCoordinates(lat, lng)) {
      placeMarker(Number(lat), Number(lng))
    }

    setTimeout(() => map.invalidateSize(), 0)

    return () => {
      map.remove()
      mapRef.current = null
      markerRef.current = null
      clickHandlerRef.current = null
    }
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    if (disabled) {
      map.dragging.disable()
      map.touchZoom.disable()
      map.doubleClickZoom.disable()
      map.scrollWheelZoom.disable()
      map.boxZoom.disable()
      map.keyboard.disable()
      if (clickHandlerRef.current) {
        map.off('click', clickHandlerRef.current)
        clickHandlerRef.current = null
      }
      return
    }

    map.dragging.enable()
    map.touchZoom.enable()
    map.doubleClickZoom.enable()
    map.scrollWheelZoom.enable()
    map.boxZoom.enable()
    map.keyboard.enable()

    if (clickHandlerRef.current) {
      map.off('click', clickHandlerRef.current)
    }

    const nextClickHandler = async event => {
      setError('')
      const nextLat = event.latlng.lat
      const nextLng = event.latlng.lng

      placeMarker(nextLat, nextLng)
      const address = await reverseGeocode(nextLat, nextLng)
      onSelect?.({ lat: nextLat, lng: nextLng, address })
    }

    clickHandlerRef.current = nextClickHandler
    map.on('click', nextClickHandler)

    return () => {
      if (clickHandlerRef.current) {
        map.off('click', clickHandlerRef.current)
      }
    }
  }, [disabled, onSelect])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !hasCoordinates(lat, lng)) return

    const nextLat = Number(lat)
    const nextLng = Number(lng)
    placeMarker(nextLat, nextLng)
    map.setView([nextLat, nextLng], Math.max(map.getZoom(), 15))
  }, [lat, lng])

  function placeMarker(nextLat, nextLng) {
    const map = mapRef.current
    if (!map) return

    if (!markerRef.current) {
      markerRef.current = L.marker([nextLat, nextLng], { icon: pickerIcon }).addTo(map)
      return
    }

    markerRef.current.setLatLng([nextLat, nextLng])
  }

  return (
    <div className="space-y-2">
      <div className="picker-map-shell">
        <div className="picker-map-overlay picker-map-overlay--top">
          <span>{disabled ? 'Preview mode' : 'Tap map to pin location'}</span>
        </div>
        <div
          ref={mapElementRef}
          style={{ height }}
          className="picker-map-canvas admin-map-canvas rounded-xl overflow-hidden border border-[#1E1E1E] bg-[#121212]"
        />
        <div className="picker-map-overlay picker-map-overlay--bottom">
          {disabled ? 'Incident coordinates preview.' : 'Select the exact incident point for better routing accuracy.'}
        </div>
      </div>
      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  )
}
