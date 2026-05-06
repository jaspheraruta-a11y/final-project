import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from './supabase.js'
import { isOperationalRole } from './roleHelpers.js'

const ALERT_TYPES = ['emergency', 'new_report']
const RING_DURATION_MS = 3 * 60 * 1000
const COOLDOWN_DURATION_MS = 60 * 1000
const SIREN_INTERVAL_MS = 2200
const ACK_STORAGE_KEY = 'operational_alarm_acknowledged_notifications'

function readAcknowledgedAlerts() {
  if (typeof window === 'undefined') return []

  try {
    const raw = window.localStorage.getItem(ACK_STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeAcknowledgedAlerts(ids) {
  if (typeof window === 'undefined') return

  try {
    window.localStorage.setItem(ACK_STORAGE_KEY, JSON.stringify(ids.slice(-100)))
  } catch {
    // Ignore storage failures and keep the in-memory state.
  }
}

function formatCountdown(ms) {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

function compareAlerts(a, b) {
  if (a.type !== b.type) {
    return a.type === 'emergency' ? -1 : 1
  }
  return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
}

function buildFallbackActionUrl(notif) {
  if (notif?.type === 'emergency') return '/admin/map'
  if (notif?.incident_id) return `/admin/map?incident=${notif.incident_id}`
  return '/admin/incidents'
}

export default function EmergencyAlarmOverlay({ userId, role }) {
  const navigate = useNavigate()
  const [currentAlert, setCurrentAlert] = useState(null)
  const [queuedAlerts, setQueuedAlerts] = useState([])
  const [phase, setPhase] = useState('ringing')
  const [phaseEndsAt, setPhaseEndsAt] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const [soundEnabled, setSoundEnabled] = useState(false)
  const [acknowledgedIds, setAcknowledgedIds] = useState(() => readAcknowledgedAlerts())
  const [busy, setBusy] = useState(false)
  const audioContextRef = useRef(null)
  const audioUnlockAttemptedRef = useRef(false)
  const activeAlertIdRef = useRef('')

  const remainingMs = Math.max(0, phaseEndsAt - now)
  const isVisible = isOperationalRole(role) && Boolean(currentAlert)

  const persistAcknowledgedIds = useCallback(nextIds => {
    setAcknowledgedIds(nextIds)
    writeAcknowledgedAlerts(nextIds)
  }, [])

  const playSirenBurst = useCallback(() => {
    if (typeof window === 'undefined' || !soundEnabled) return

    const AudioContextClass = window.AudioContext || window.webkitAudioContext
    if (!AudioContextClass) return

    const context = audioContextRef.current || new AudioContextClass()
    audioContextRef.current = context
    if (context.state !== 'running') return

    const startAt = context.currentTime + 0.02
    const masterGain = context.createGain()
    const compressor = context.createDynamicsCompressor()

    compressor.threshold.setValueAtTime(-18, startAt)
    compressor.knee.setValueAtTime(12, startAt)
    compressor.ratio.setValueAtTime(10, startAt)
    compressor.attack.setValueAtTime(0.003, startAt)
    compressor.release.setValueAtTime(0.2, startAt)

    masterGain.gain.setValueAtTime(0.0001, startAt)
    masterGain.gain.exponentialRampToValueAtTime(0.16, startAt + 0.05)
    masterGain.gain.setValueAtTime(0.16, startAt + 1.8)
    masterGain.gain.exponentialRampToValueAtTime(0.0001, startAt + 2.14)

    masterGain.connect(compressor)
    compressor.connect(context.destination)

    const layers = [
      { type: 'square', low: 620, high: 980, detune: -4, volume: 0.62 },
      { type: 'sawtooth', low: 760, high: 1220, detune: 4, volume: 0.45 },
    ]

    layers.forEach(layer => {
      const oscillator = context.createOscillator()
      const gainNode = context.createGain()

      oscillator.type = layer.type
      oscillator.frequency.setValueAtTime(layer.low, startAt)
      oscillator.frequency.linearRampToValueAtTime(layer.high, startAt + 0.55)
      oscillator.frequency.linearRampToValueAtTime(layer.low, startAt + 1.1)
      oscillator.frequency.linearRampToValueAtTime(layer.high, startAt + 1.65)
      oscillator.frequency.linearRampToValueAtTime(layer.low, startAt + 2.1)
      oscillator.detune.setValueAtTime(layer.detune, startAt)

      gainNode.gain.setValueAtTime(0.0001, startAt)
      gainNode.gain.exponentialRampToValueAtTime(layer.volume, startAt + 0.04)
      gainNode.gain.setValueAtTime(layer.volume, startAt + 1.85)
      gainNode.gain.exponentialRampToValueAtTime(0.0001, startAt + 2.12)

      oscillator.connect(gainNode)
      gainNode.connect(masterGain)
      oscillator.start(startAt)
      oscillator.stop(startAt + 2.14)
    })
  }, [soundEnabled])

  const unlockAudio = useCallback(async () => {
    if (typeof window === 'undefined') return

    const AudioContextClass = window.AudioContext || window.webkitAudioContext
    if (!AudioContextClass) return

    const context = audioContextRef.current || new AudioContextClass()
    audioContextRef.current = context

    try {
      if (context.state !== 'running') {
        await context.resume()
      }
      if (context.state === 'running') {
        setSoundEnabled(true)
      }
    } catch {
      // The next user interaction can try again.
    }
  }, [])

  const enqueueAlert = useCallback((notif) => {
    if (!notif || !ALERT_TYPES.includes(notif.type)) return

    setCurrentAlert(prevCurrent => {
      if (prevCurrent?.id === notif.id) return prevCurrent
      if (acknowledgedIds.includes(notif.id)) return prevCurrent

      if (!prevCurrent) {
        return notif
      }

      setQueuedAlerts(prevQueue => {
        const nextQueue = [notif, ...prevQueue.filter(item => item.id !== notif.id)]
        return nextQueue.sort(compareAlerts)
      })

      return prevCurrent
    })
  }, [acknowledgedIds])

  const rotateQueue = useCallback(() => {
    setQueuedAlerts(prevQueue => {
      if (prevQueue.length === 0) {
        setCurrentAlert(null)
        return prevQueue
      }

      const [nextAlert, ...rest] = prevQueue
      setCurrentAlert(nextAlert)
      return rest
    })
  }, [])

  const acknowledgeCurrentAlert = useCallback(async (shouldNavigate) => {
    if (!currentAlert || busy) return

    setBusy(true)
    const nextAcknowledgedIds = [...acknowledgedIds, currentAlert.id]
    persistAcknowledgedIds(nextAcknowledgedIds)

    const actionUrl = currentAlert.action_url || buildFallbackActionUrl(currentAlert)

    try {
      if (!currentAlert.read_at) {
        await supabase
          .from('notifications')
          .update({ read_at: new Date().toISOString() })
          .eq('id', currentAlert.id)
      }
    } finally {
      setBusy(false)
      rotateQueue()
      if (shouldNavigate) {
        navigate(actionUrl)
      }
    }
  }, [acknowledgedIds, busy, currentAlert, navigate, persistAcknowledgedIds, rotateQueue])

  useEffect(() => {
    if (!isOperationalRole(role) || !userId) return

    async function loadPendingAlerts() {
      const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .eq('target_role', 'admin')
        .in('type', ALERT_TYPES)
        .is('read_at', null)
        .order('created_at', { ascending: false })
        .limit(10)

      if (error || !data?.length) return

      const pendingAlerts = data
        .filter(item => !acknowledgedIds.includes(item.id))
        .sort(compareAlerts)

      if (!pendingAlerts.length) return

      setCurrentAlert(prevCurrent => prevCurrent || pendingAlerts[0])
      setQueuedAlerts(prevQueue => {
        const currentId = activeAlertIdRef.current || pendingAlerts[0]?.id
        const existingIds = new Set([
          ...prevQueue.map(item => item.id),
          currentId,
        ])
        const merged = [
          ...prevQueue,
          ...pendingAlerts
            .filter(item => item.id !== currentId)
            .filter(item => !existingIds.has(item.id)),
        ]
        return merged.sort(compareAlerts)
      })
    }

    loadPendingAlerts()
  }, [acknowledgedIds, role, userId])

  useEffect(() => {
    if (!isOperationalRole(role) || !userId) return

    const channel = supabase.channel(`operational-alarms-${userId}-${role}`)
    channel.on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'notifications', filter: 'target_role=eq.admin' },
      payload => enqueueAlert(payload.new)
    )

    channel.subscribe()
    return () => supabase.removeChannel(channel)
  }, [enqueueAlert, role, userId])

  useEffect(() => {
    if (typeof window === 'undefined' || audioUnlockAttemptedRef.current) return

    const handleFirstInteraction = () => {
      audioUnlockAttemptedRef.current = true
      unlockAudio()
      window.removeEventListener('pointerdown', handleFirstInteraction)
      window.removeEventListener('keydown', handleFirstInteraction)
    }

    window.addEventListener('pointerdown', handleFirstInteraction)
    window.addEventListener('keydown', handleFirstInteraction)

    return () => {
      window.removeEventListener('pointerdown', handleFirstInteraction)
      window.removeEventListener('keydown', handleFirstInteraction)
    }
  }, [unlockAudio])

  useEffect(() => {
    if (currentAlert?.id && currentAlert.id !== activeAlertIdRef.current) {
      activeAlertIdRef.current = currentAlert.id
      setPhase('ringing')
    }

    if (!currentAlert) {
      activeAlertIdRef.current = ''
      setPhase('ringing')
      setPhaseEndsAt(0)
      return
    }

    const duration = phase === 'ringing' ? RING_DURATION_MS : COOLDOWN_DURATION_MS
    const timeoutId = window.setTimeout(() => {
      setPhase(current => (current === 'ringing' ? 'cooldown' : 'ringing'))
    }, duration)

    setPhaseEndsAt(Date.now() + duration)
    setNow(Date.now())

    return () => window.clearTimeout(timeoutId)
  }, [currentAlert, phase])

  useEffect(() => {
    if (!currentAlert) return

    const intervalId = window.setInterval(() => {
      setNow(Date.now())
    }, 1000)

    return () => window.clearInterval(intervalId)
  }, [currentAlert])

  useEffect(() => {
    if (!currentAlert || phase !== 'ringing') return

    playSirenBurst()
    const intervalId = window.setInterval(playSirenBurst, SIREN_INTERVAL_MS)
    return () => window.clearInterval(intervalId)
  }, [currentAlert, phase, playSirenBurst])

  useEffect(() => {
    return () => {
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        audioContextRef.current.close()
      }
    }
  }, [])

  const title = useMemo(() => {
    if (!currentAlert) return ''
    return currentAlert.type === 'emergency'
      ? 'Emergency siren active'
      : 'Incident alert active'
  }, [currentAlert])

  if (!isVisible) return null

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-[#120404]/78 px-4 backdrop-blur-md">
      <div
        role="button"
        tabIndex={0}
        onClick={() => acknowledgeCurrentAlert(true)}
        onKeyDown={event => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            acknowledgeCurrentAlert(true)
          }
        }}
        className={`relative w-full max-w-3xl overflow-hidden rounded-[32px] border px-6 py-7 text-left shadow-[0_0_60px_rgba(198,40,40,0.35)] transition-transform focus:outline-none focus:ring-2 focus:ring-[#ffd9d6]/60 md:px-10 md:py-9 ${
          phase === 'ringing'
            ? 'border-[#ff8a80] bg-[radial-gradient(circle_at_top,#7a1010_0%,#2b0808_48%,#140707_100%)] animate-pulse'
            : 'border-[#7a3f3f] bg-[radial-gradient(circle_at_top,#341111_0%,#1c0b0b_48%,#120707_100%)]'
        }`}
      >
        <div className="absolute inset-0 bg-[linear-gradient(135deg,rgba(255,255,255,0.08),transparent_55%)]" />
        <div className="relative">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-[11px] uppercase tracking-[0.34em] text-[#ffd4ce]">
                {phase === 'ringing' ? 'Active siren' : 'Cooldown in progress'}
              </p>
              <h2 className="mt-3 text-3xl font-bold text-white md:text-5xl">{title}</h2>
              <p className="mt-3 max-w-2xl text-sm leading-7 text-[#ffe5e1] md:text-base">
                {currentAlert.title || 'New operational alert detected.'}
              </p>
            </div>
            <div className="rounded-2xl border border-white/15 bg-black/20 px-4 py-3 text-right">
              <p className="text-[11px] uppercase tracking-[0.24em] text-[#ffb8ae]">
                {phase === 'ringing' ? 'Siren window' : 'Next siren in'}
              </p>
              <p className="mt-2 text-2xl font-semibold text-white">{formatCountdown(remainingMs)}</p>
            </div>
          </div>

          <div className="mt-6 rounded-[26px] border border-white/12 bg-black/20 p-5">
            <p className="text-[11px] uppercase tracking-[0.24em] text-[#ffb8ae]">Alert details</p>
            <p className="mt-3 text-base font-semibold text-white">
              {currentAlert.body || 'Respond immediately and open the live map.'}
            </p>
            <div className="mt-4 flex flex-wrap gap-3 text-xs text-[#ffd8d2]">
              <span className="rounded-full border border-white/12 bg-white/8 px-3 py-1.5">
                Type: {currentAlert.type === 'emergency' ? 'Emergency' : 'New report'}
              </span>
              <span className="rounded-full border border-white/12 bg-white/8 px-3 py-1.5">
                Queue: {queuedAlerts.length} waiting
              </span>
            </div>
          </div>

          {!soundEnabled && (
            <p className="mt-4 text-xs text-[#ffd8a8]">
              Tap anywhere once to allow browser siren audio.
            </p>
          )}

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={event => {
                event.stopPropagation()
                acknowledgeCurrentAlert(true)
              }}
              disabled={busy}
              className="rounded-2xl bg-white px-5 py-3 text-sm font-semibold text-[#7e1111] transition hover:bg-[#fff1ef] disabled:opacity-70"
            >
              {busy ? 'Opening...' : 'Open map and locate now'}
            </button>
            <button
              type="button"
              onClick={event => {
                event.stopPropagation()
                acknowledgeCurrentAlert(false)
              }}
              disabled={busy}
              className="rounded-2xl border border-white/18 bg-white/8 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/12 disabled:opacity-70"
            >
              Dismiss this alert
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
