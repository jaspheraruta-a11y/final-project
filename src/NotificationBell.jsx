import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { formatDistanceToNow } from 'date-fns'
import { supabase } from './supabase.js'
import { isOperationalRole } from './roleHelpers.js'

const BASE_NOTIFICATION_SETTINGS = {
  email_updates: true,
  browser_alerts: true,
  emergency_only: false,
}

function readStoredNotificationSettings(role) {
  if (typeof window === 'undefined') return BASE_NOTIFICATION_SETTINGS

  try {
    const storagePrefix = isOperationalRole(role) ? 'admin' : 'user'
    const raw = window.localStorage.getItem(`${storagePrefix}_notification_settings`)
    return raw ? { ...BASE_NOTIFICATION_SETTINGS, ...JSON.parse(raw) } : BASE_NOTIFICATION_SETTINGS
  } catch {
    return BASE_NOTIFICATION_SETTINGS
  }
}

function typeStyles(type) {
  switch (type) {
    case 'emergency':
      return 'border-[#C62828]/45 bg-[#C62828]/15 text-[#FFE8E1]'
    case 'status_change':
      return 'border-[#C62828]/40 bg-[#C62828]/12 text-[#FFF1EC]'
    case 'new_report':
      return 'border-[#2E7D32]/35 bg-[#2E7D32]/15 text-[#E6F7EB]'
    case 'new_account':
      return 'border-[#1565C0]/35 bg-[#1565C0]/15 text-[#E8F1FF]'
    case 'verification_submission':
      return 'border-[#00897B]/35 bg-[#00897B]/15 text-[#E6FFFA]'
    case 'correction_request':
      return 'border-[#F9A825]/40 bg-[#F9A825]/14 text-[#FFF6DA]'
    default:
      return 'border-[#455A64]/60 bg-[#1E1E1E]/65 text-[#F5F5F5]'
  }
}

export default function NotificationBell({ userId, role }) {
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [toast, setToast] = useState(null)
  const [actionError, setActionError] = useState('')
  const [busyAction, setBusyAction] = useState('')
  const [soundEnabled, setSoundEnabled] = useState(false)
  const audioContextRef = useRef(null)
  const audioUnlockAttemptedRef = useRef(false)

  const fetchNotifications = useCallback(async () => {
    if (!userId) return
    setLoading(true)
    setActionError('')

    let query = supabase
      .from('notifications')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50)

    if (isOperationalRole(role)) {
      query = query.eq('target_role', 'admin')
    } else {
      query = query.eq('user_id', userId)
    }

    const { data, error } = await query
    if (error) {
      setActionError(error.message || 'Unable to load notifications right now.')
    } else if (data) {
      setItems(data)
    }
    setLoading(false)
  }, [userId, role])

  const playAlertSound = useCallback((notif) => {
    if (typeof window === 'undefined') return

    const settings = readStoredNotificationSettings(role)
    const shouldAlert = settings.browser_alerts && (!settings.emergency_only || notif.type === 'emergency')

    if (!shouldAlert || !soundEnabled) return

    const AudioContextClass = window.AudioContext || window.webkitAudioContext
    if (!AudioContextClass) return

    const context = audioContextRef.current || new AudioContextClass()
    audioContextRef.current = context

    if (context.state !== 'running') return

    const duration = notif.type === 'emergency' ? 0.28 : 0.18
    const gap = notif.type === 'emergency' ? 0.16 : 0.12
    const frequencies = notif.type === 'emergency'
      ? [880, 660, 880]
      : [740, 920]

    const startAt = context.currentTime + 0.02

    frequencies.forEach((frequency, index) => {
      const oscillator = context.createOscillator()
      const gainNode = context.createGain()
      const toneStart = startAt + index * gap
      const toneEnd = toneStart + duration

      oscillator.type = notif.type === 'emergency' ? 'sawtooth' : 'sine'
      oscillator.frequency.setValueAtTime(frequency, toneStart)
      gainNode.gain.setValueAtTime(0.0001, toneStart)
      gainNode.gain.exponentialRampToValueAtTime(notif.type === 'emergency' ? 0.08 : 0.05, toneStart + 0.02)
      gainNode.gain.exponentialRampToValueAtTime(0.0001, toneEnd)

      oscillator.connect(gainNode)
      gainNode.connect(context.destination)
      oscillator.start(toneStart)
      oscillator.stop(toneEnd + 0.02)
    })
  }, [role, soundEnabled])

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
      // Ignore unlock errors. The next user interaction can try again.
    }
  }, [])

  const handleNew = useCallback((notif) => {
    setItems(prev => {
      const next = [notif, ...prev.filter(n => n.id !== notif.id)]
      return next.sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    })

    if (isOperationalRole(role) && ['new_report', 'emergency'].includes(notif.type)) {
      playAlertSound(notif)
    }

    if (isOperationalRole(role) && notif.type === 'emergency') {
      setToast(notif)
      setTimeout(() => setToast(null), 6500)
    }
  }, [playAlertSound, role])

  useEffect(() => {
    fetchNotifications()
  }, [fetchNotifications])

  useEffect(() => {
    if (!userId) return
    const channel = supabase.channel(`notifications-${userId}-${role}`)

    if (isOperationalRole(role)) {
      channel.on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: 'target_role=eq.admin' },
        payload => handleNew(payload.new)
      )
    }

    channel.on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
      payload => handleNew(payload.new)
    )

    channel.subscribe()
    return () => supabase.removeChannel(channel)
  }, [userId, role, handleNew])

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
    return () => {
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        audioContextRef.current.close()
      }
    }
  }, [])

  const unreadCount = useMemo(
    () => items.filter(n => !n.read_at).length,
    [items]
  )

  const unreadItems = useMemo(
    () => items.filter(item => !item.read_at),
    [items]
  )

  const readItems = useMemo(
    () => items.filter(item => item.read_at),
    [items]
  )

  async function markRead(id) {
    setActionError('')
    const now = new Date().toISOString()
    const { error } = await supabase
      .from('notifications')
      .update({ read_at: now })
      .eq('id', id)

    if (error) {
      setActionError(error.message || 'Unable to mark this notification as read right now.')
      return
    }

    setItems(prev => prev.map(n => n.id === id ? { ...n, read_at: now } : n))
  }

  async function markAllRead() {
    if (!items.length) return
    setActionError('')
    setBusyAction('read-all')
    const now = new Date().toISOString()

    let error = null

    if (isOperationalRole(role)) {
      const result = await supabase
        .from('notifications')
        .update({ read_at: now })
        .eq('target_role', 'admin')
      error = result.error
    } else {
      const result = await supabase
        .from('notifications')
        .update({ read_at: now })
        .eq('user_id', userId)
      error = result.error
    }

    if (error) {
      setActionError(error.message || 'Unable to mark all notifications as read right now.')
    } else {
      setItems(prev => prev.map(n => ({ ...n, read_at: now })))
    }

    setBusyAction('')
  }

  async function clearReadNotifications() {
    const readIds = readItems.map(item => item.id)
    if (!readIds.length) return

    setActionError('')
    setBusyAction('clear-read')

    const { error } = await supabase
      .from('notifications')
      .delete()
      .in('id', readIds)

    if (error) {
      setActionError(error.message || 'Unable to clear read notifications right now.')
    } else {
      setItems(prev => prev.filter(item => !item.read_at))
    }

    setBusyAction('')
  }

  async function removeNotification(id) {
    setActionError('')
    setBusyAction(id)

    const { error } = await supabase
      .from('notifications')
      .delete()
      .eq('id', id)

    if (error) {
      setActionError(error.message || 'Unable to remove this notification right now.')
    } else {
      setItems(prev => prev.filter(item => item.id !== id))
    }

    setBusyAction('')
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="relative flex items-center gap-2 px-3 py-2 rounded-xl bg-[#1E1E1E]/75 border border-[#455A64]/60 text-[#F5F5F5] hover:text-white hover:border-[#455A64] transition-all"
        aria-label="Notifications"
      >
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V4a2 2 0 10-4 0v1.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
          />
        </svg>
        {unreadCount > 0 && (
          <span className="absolute -top-2 -right-1 min-w-[22px] px-1.5 py-0.5 rounded-full bg-red-500 text-white text-xs font-semibold text-center">
            {unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-3 w-96 max-w-[90vw] card p-4 shadow-2xl z-30 border border-[#1E1E1E]/70">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-sm font-semibold text-white">Notifications</p>
              <p className="text-xs text-[#9E9E9E]">{unreadCount} unread</p>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={markAllRead}
                disabled={!items.length || busyAction === 'read-all'}
                className="text-xs text-[#F2B8B5] hover:text-[#F4CBC6] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {busyAction === 'read-all' ? 'Working...' : 'Mark all read'}
              </button>
              <button
                onClick={clearReadNotifications}
                disabled={!readItems.length || busyAction === 'clear-read'}
                className="text-xs text-[#B0B0B0] hover:text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {busyAction === 'clear-read' ? 'Clearing...' : 'Clear read'}
              </button>
            </div>
          </div>

          {actionError && (
            <div className="mb-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
              {actionError}
            </div>
          )}

          {!soundEnabled && isOperationalRole(role) && (
            <div className="mb-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-100">
              Click anywhere on the page once to enable alert sounds for new reports.
            </div>
          )}

          <div className="max-h-80 overflow-y-auto space-y-3">
            {loading && (
              <div className="space-y-2">
                {[...Array(3)].map((_, i) => (
                  <div key={i} className="h-16 rounded-xl skeleton" />
                ))}
              </div>
            )}

            {!loading && items.length === 0 && (
              <div className="text-center text-sm text-[#9E9E9E] py-8">
                No notifications yet
              </div>
            )}

            {!loading && unreadItems.length > 0 && (
              <div className="space-y-2">
                <p className="px-1 text-[11px] font-semibold uppercase tracking-[0.24em] text-[#9E9E9E]">
                  Unread
                </p>
                {unreadItems.map(notif => (
                  <div
                    key={notif.id}
                    className={`p-3 rounded-xl border ${typeStyles(notif.type)} opacity-100`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white truncate">{notif.title}</p>
                        {notif.body && (
                          <p className="text-xs text-[#F5F5F5]/80 leading-snug mt-0.5">{notif.body}</p>
                        )}
                        <p className="text-[11px] text-[#B0B0B0] mt-1">
                          {formatDistanceToNow(new Date(notif.created_at), { addSuffix: true })}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        <button
                          onClick={() => markRead(notif.id)}
                          className="text-[11px] text-[#F4CBC6] hover:text-[#FFE8E1]"
                        >
                          Mark read
                        </button>
                        <button
                          onClick={() => removeNotification(notif.id)}
                          disabled={busyAction === notif.id}
                          className="text-[11px] text-[#B0B0B0] hover:text-white disabled:opacity-50 disabled:cursor-not-allowed"
                          aria-label="Remove notification"
                        >
                          {busyAction === notif.id ? '...' : 'Remove'}
                        </button>
                      </div>
                    </div>
                    {notif.action_url && (
                      <Link
                        to={notif.action_url}
                        className="inline-flex items-center gap-1 text-xs text-[#F4CBC6] hover:text-[#FFE8E1] mt-2"
                      >
                        Open &gt;
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            )}

            {!loading && readItems.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#9E9E9E]">
                    Read
                  </p>
                  <p className="text-[11px] text-[#7F8A94]">
                    {readItems.length} saved
                  </p>
                </div>
                {readItems.map(notif => (
                  <div
                    key={notif.id}
                    className={`p-3 rounded-xl border ${typeStyles(notif.type)} opacity-80`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white truncate">{notif.title}</p>
                        {notif.body && (
                          <p className="text-xs text-[#F5F5F5]/80 leading-snug mt-0.5">{notif.body}</p>
                        )}
                        <p className="text-[11px] text-[#B0B0B0] mt-1">
                          {formatDistanceToNow(new Date(notif.created_at), { addSuffix: true })}
                        </p>
                      </div>
                      <button
                        onClick={() => removeNotification(notif.id)}
                        disabled={busyAction === notif.id}
                        className="text-[11px] text-[#B0B0B0] hover:text-white flex-shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                        aria-label="Remove notification"
                      >
                        {busyAction === notif.id ? '...' : 'Remove'}
                      </button>
                    </div>
                    {notif.action_url && (
                      <Link
                        to={notif.action_url}
                        className="inline-flex items-center gap-1 text-xs text-[#F4CBC6] hover:text-[#FFE8E1] mt-2"
                      >
                        Open &gt;
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-4 right-4 z-40 w-80 max-w-[90vw] animate-fade-in-up">
          <div className="p-4 rounded-xl bg-[#C62828]/22 border border-[#C62828]/45 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="text-2xl leading-none">!</div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-white">Emergency report</p>
                <p className="text-xs text-[#FFE8E1]/90 leading-snug">
                  {toast.body || toast.title}
                </p>
                <p className="text-[11px] text-[#FFE8E1]/85">Take immediate action</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
