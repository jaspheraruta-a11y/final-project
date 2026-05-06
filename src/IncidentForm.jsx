import { useEffect, useState } from 'react'
import { supabase } from './supabase.js'
import { useAuth } from './AuthContext.jsx'
import MapPicker from './MapPicker.jsx'
import { reverseGeocode } from './mapUtils.js'

const INCIDENT_TYPES = ['safety', 'security', 'maintenance', 'environmental', 'other']
const PRIORITIES = ['low', 'medium', 'high', 'critical']
const STEP_LABELS = ['Basic info', 'Location', 'Details', 'Review']

function formatIncidentTypeLabel(value) {
  return value.charAt(0).toUpperCase() + value.slice(1)
}

function formatPriorityLabel(value) {
  return value.charAt(0).toUpperCase() + value.slice(1)
}

export default function IncidentForm({ initial = {}, onSuccess, submitLabel = 'Submit Report' }) {
  const { user } = useAuth()
  const [form, setForm] = useState({
    title: initial.title || '',
    description: initial.description || '',
    incident_type: initial.incident_type || 'safety',
    priority: initial.priority || 'low',
    location: initial.location || '',
    latitude: initial.latitude || null,
    longitude: initial.longitude || null,
    date: initial.date || new Date().toISOString().split('T')[0],
  })
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(initial.image_url || null)
  const [loading, setLoading] = useState(false)
  const [locating, setLocating] = useState(false)
  const [error, setError] = useState('')
  const [step, setStep] = useState(0)
  const [confirmedReady, setConfirmedReady] = useState(false)

  useEffect(() => {
    if (initial.latitude && initial.longitude) return
    if (typeof navigator === 'undefined' || !navigator.geolocation) return

    handleUseCurrentLocation(true)
  }, [])

  function applyPickedLocation({ lat, lng, address }) {
    setForm(prev => ({
      ...prev,
      latitude: lat,
      longitude: lng,
      location: address || prev.location || `${lat.toFixed(6)}, ${lng.toFixed(6)}`
    }))
  }

  async function reverseGeocodeCoords(lat, lng) {
    return reverseGeocode(lat, lng)
  }

  function handleUseCurrentLocation(silent = false) {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      if (!silent) setError('Geolocation is not supported by this browser.')
      return
    }

    setLocating(true)
    if (!silent) setError('')

    navigator.geolocation.getCurrentPosition(
      async position => {
        const lat = position.coords.latitude
        const lng = position.coords.longitude
        const address = await reverseGeocodeCoords(lat, lng)

        applyPickedLocation({ lat, lng, address })
        setLocating(false)
      },
      geoError => {
        if (!silent) {
          const message = geoError.code === 1
            ? 'Location access was denied. Please allow browser location access.'
            : 'Unable to get your current location right now.'
          setError(message)
        }
        setLocating(false)
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000,
      }
    )
  }

  function handleFileChange(e) {
    const f = e.target.files[0]
    if (!f) return
    if (f.size > 5 * 1024 * 1024) { setError('File must be under 5MB'); return }
    setError('')
    setFile(f)
    if (f.type.startsWith('image/')) {
      setPreview(URL.createObjectURL(f))
    } else {
      setPreview(null)
    }
  }

  function getStepError(index) {
    if (index === 0) {
      if (!form.title.trim()) return 'Please enter an incident title.'
      if (!form.incident_type) return 'Please choose an incident type.'
      if (!form.date) return 'Please select the date of incident.'
    }

    if (index === 1) {
      if (!form.latitude || !form.longitude) return 'Please pick a location on the map.'
      if (!form.location.trim()) return 'Please confirm the incident location.'
    }

    if (index === 2) {
      if (!form.description.trim()) return 'Please describe what happened.'
    }

    return ''
  }

  function goToNextStep() {
    const nextError = getStepError(step)
    if (nextError) {
      setError(nextError)
      return
    }

    setError('')
    setStep(current => Math.min(current + 1, STEP_LABELS.length - 1))
  }

  function goToPreviousStep() {
    setError('')
    setStep(current => Math.max(current - 1, 0))
  }

  function handleFormKeyDown(event) {
    if (event.key !== 'Enter') return
    if (event.target instanceof HTMLTextAreaElement) return
    if (step < STEP_LABELS.length - 1) {
      event.preventDefault()
    }
  }

  async function handleSubmit(e) {
    e.preventDefault()
    const nextError = getStepError(0) || getStepError(1) || getStepError(2)
    if (nextError) {
      setError(nextError)
      setStep(getStepError(0) ? 0 : getStepError(1) ? 1 : 2)
      return
    }
    if (!confirmedReady) {
      setError('Please confirm that your report details are correct before submitting.')
      setStep(STEP_LABELS.length - 1)
      return
    }
    setLoading(true)
    setError('')
    try {
      if (!form.latitude || !form.longitude) {
        throw new Error('Please pick a location on the map.')
      }
      let image_url = initial.image_url || null

      if (file) {
        const ext = file.name.split('.').pop()
        const filename = `${user.id}/${Date.now()}.${ext}`
        const { error: uploadError } = await supabase.storage
          .from('incident-files')
          .upload(filename, file, { upsert: true })

        if (uploadError) throw uploadError

        const { data: urlData } = supabase.storage
          .from('incident-files')
          .getPublicUrl(filename)
        image_url = urlData.publicUrl
      }

      const payload = { ...form, image_url, user_id: user.id }

      let result
      if (initial.id) {
        result = await supabase.from('incidents').update(payload).eq('id', initial.id).select().single()
      } else {
        result = await supabase.from('incidents').insert({ ...payload, status: 'pending' }).select().single()

        // Notify admins about the new report (flag critical as emergency)
        if (!result.error && result.data) {
          const isEmergency = ['high', 'critical'].includes(payload.priority)
          const title = isEmergency ? 'Emergency incident reported' : 'New incident submitted'
          const body = `${payload.title} - ${payload.location} (${payload.priority})`
          const { error: notificationError } = await supabase.from('notifications').insert({
            target_role: 'admin',
            type: isEmergency ? 'emergency' : 'new_report',
            title,
            body,
            incident_id: result.data.id,
            action_url: `/admin/map?incident=${result.data.id}`
          })

          if (notificationError) {
            console.error('Unable to create admin notification for new incident:', notificationError)
          }
        }
      }

      if (result.error) throw result.error
      onSuccess?.(result.data)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} onKeyDown={handleFormKeyDown} className="space-y-6">
      <div className="grid gap-3 md:grid-cols-4">
        {STEP_LABELS.map((label, index) => {
          const isActive = step === index
          const isComplete = step > index
          return (
            <button
              key={label}
              type="button"
              onClick={() => {
                if (index <= step) {
                  setError('')
                  setStep(index)
                }
              }}
              className={`rounded-2xl border px-4 py-3 text-left transition-colors ${
                isActive
                  ? 'border-[#C62828]/50 bg-[#C62828]/10'
                  : isComplete
                    ? 'border-[#2E7D32]/40 bg-[#2E7D32]/10'
                    : 'border-white/10 bg-white/[0.03]'
              }`}
            >
              <p className="text-[11px] uppercase tracking-[0.2em] text-[#9E9E9E]">Step {index + 1}</p>
              <p className="mt-1 text-sm font-semibold text-white">{label}</p>
            </button>
          )
        })}
      </div>

      {error && (
        <div className="p-3.5 bg-red-500/10 border border-red-500/30 rounded-xl text-red-400 text-sm">
          {error}
        </div>
      )}

      <div className="rounded-[24px] border border-white/10 bg-white/[0.03] p-5 md:p-6">
        {step === 0 && (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="md:col-span-2">
              <p className="text-sm uppercase tracking-[0.2em] text-[#9E9E9E]">Basic report info</p>
              <h2 className="mt-2 text-xl font-semibold text-white">Tell us what happened</h2>
              <p className="mt-2 text-sm text-[#B0B0B0]">
                Start with a short title, category, and date so your report is easy to review.
              </p>
            </div>

            <div className="md:col-span-2">
              <label className="label">Incident Title *</label>
              <input
                className="input-field"
                value={form.title}
                onChange={e => setForm({ ...form, title: e.target.value })}
                required
              />
            </div>

            <div>
              <label className="label">Incident Type *</label>
              <select
                className="input-field"
                value={form.incident_type}
                onChange={e => setForm({ ...form, incident_type: e.target.value })}
              >
                {INCIDENT_TYPES.map(t => (
                  <option key={t} value={t} className="bg-[#1E1E1E] capitalize">{formatIncidentTypeLabel(t)}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="label">Date of Incident *</label>
              <input
                type="date"
                className="input-field"
                value={form.date}
                onChange={e => setForm({ ...form, date: e.target.value })}
                required
              />
            </div>

            <div className="md:col-span-2">
              <label className="label">Urgency</label>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {PRIORITIES.map(priority => (
                  <button
                    key={priority}
                    type="button"
                    onClick={() => setForm({ ...form, priority })}
                    className={`rounded-2xl border px-4 py-3 text-sm font-medium transition-colors ${
                      form.priority === priority
                        ? 'border-[#C62828]/50 bg-[#C62828]/12 text-white'
                        : 'border-white/10 bg-white/[0.03] text-[#B0B0B0] hover:text-white'
                    }`}
                  >
                    {formatPriorityLabel(priority)}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-[#9E9E9E]">
                Selecting High or Critical sends an immediate alert to admins.
              </p>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <div>
              <p className="text-sm uppercase tracking-[0.2em] text-[#9E9E9E]">Location</p>
              <h2 className="mt-2 text-xl font-semibold text-white">Pin the exact place</h2>
              <p className="mt-2 text-sm text-[#B0B0B0]">
                Use your current location or tap the map to set the exact incident spot.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="label mb-0">Location *</label>
              <button
                type="button"
                onClick={() => handleUseCurrentLocation(false)}
                disabled={locating}
                className="btn-secondary !px-4 !py-2 text-xs"
              >
                {locating ? 'Getting current location...' : 'Use current location'}
              </button>
            </div>

            <input
              className="input-field cursor-default"
              placeholder="Select a point on the map below"
              value={form.location}
              readOnly
              required
            />

            <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-xs text-[#B0B0B0]">
              {form.latitude && form.longitude
                ? `Location captured: ${form.latitude.toFixed(6)}, ${form.longitude.toFixed(6)}`
                : 'No location selected yet. Tap the map or use your current location.'}
            </div>

            <p className="text-xs text-[#9E9E9E]">
              The address updates automatically based on your pinned point.
            </p>

            <MapPicker
              lat={form.latitude || undefined}
              lng={form.longitude || undefined}
              onSelect={applyPickedLocation}
            />
          </div>
        )}

        {step === 2 && (
          <div className="grid grid-cols-1 gap-5">
            <div>
              <p className="text-sm uppercase tracking-[0.2em] text-[#9E9E9E]">Description and evidence</p>
              <h2 className="mt-2 text-xl font-semibold text-white">Add helpful details</h2>
              <p className="mt-2 text-sm text-[#B0B0B0]">
                Share what happened and attach a photo or file if you have one.
              </p>
            </div>

            <div>
              <label className="label">Description *</label>
              <textarea
                className="input-field resize-none"
                rows={6}
                placeholder={'What happened?\nWhere exactly did it happen?\nIs anyone in danger right now?'}
                value={form.description}
                onChange={e => setForm({ ...form, description: e.target.value })}
                required
              />
            </div>

            <div>
              <label className="label">Attach Image / File</label>
              <div className={`relative border-2 border-dashed rounded-xl transition-all ${
                file ? 'border-[#C62828]/50 bg-[#C62828]/8' : 'border-[#455A64] hover:border-[#455A64]'
              }`}>
                <input
                  type="file"
                  className="absolute inset-0 opacity-0 cursor-pointer"
                  accept="image/*,.pdf,.doc,.docx"
                  capture="environment"
                  onChange={handleFileChange}
                />
                <div className="p-6 text-center">
                  {preview ? (
                    <img src={preview} alt="Preview" className="max-h-44 mx-auto rounded-lg object-cover" />
                  ) : (
                    <>
                      <p className="text-sm text-[#B0B0B0]">Tap to take a photo or upload a file</p>
                      <p className="text-xs text-[#B1A3A0] mt-1">Mobile users can open the camera directly. Images, PDF, DOC up to 5MB.</p>
                    </>
                  )}
                  {file && (
                    <p className="text-xs text-[#F2B8B5] mt-2">{file.name}</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-5">
            <div>
              <p className="text-sm uppercase tracking-[0.2em] text-[#9E9E9E]">Final review</p>
              <h2 className="mt-2 text-xl font-semibold text-white">Check your report before sending</h2>
              <p className="mt-2 text-sm text-[#B0B0B0]">
                Review the details below. If something is wrong, go back and update it before submitting.
              </p>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <ReviewTile label="Title" value={form.title || '-'} />
              <ReviewTile label="Type" value={formatIncidentTypeLabel(form.incident_type)} />
              <ReviewTile label="Date" value={form.date || '-'} />
              <ReviewTile label="Urgency" value={formatPriorityLabel(form.priority)} />
              <ReviewTile label="Location" value={form.location || 'No location selected'} full />
              <ReviewTile label="Coordinates" value={form.latitude && form.longitude ? `${form.latitude.toFixed(6)}, ${form.longitude.toFixed(6)}` : 'No coordinates selected'} full />
              <ReviewTile label="Description" value={form.description || '-'} full />
              <ReviewTile label="Attachment" value={file?.name || (preview ? 'Existing attachment' : 'No file attached')} full />
            </div>

            {preview && (
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <p className="text-[11px] uppercase tracking-[0.18em] text-[#9E9E9E]">Attachment preview</p>
                <img src={preview} alt="Attachment preview" className="mt-3 max-h-52 rounded-xl object-cover" />
              </div>
            )}

            <label className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-white">
              <input
                type="checkbox"
                checked={confirmedReady}
                onChange={event => setConfirmedReady(event.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border border-white/20 bg-transparent accent-[#C62828]"
              />
              <span>I confirm that the report details are correct and ready to submit.</span>
            </label>
          </div>
        )}
      </div>

      <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-between">
        <div className="flex gap-3">
          {step > 0 && (
            <button type="button" className="btn-secondary" onClick={goToPreviousStep}>
              Back
            </button>
          )}
        </div>

        <div className="flex gap-3">
          {step < STEP_LABELS.length - 1 ? (
            <button type="button" className="btn-primary" onClick={goToNextStep}>
              Continue
            </button>
          ) : (
            <button type="submit" className="btn-primary" disabled={loading || !confirmedReady}>
              {loading ? (
                <span className="flex items-center gap-2">
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Submitting...
                </span>
              ) : submitLabel}
            </button>
          )}
        </div>
      </div>
    </form>
  )
}

function ReviewTile({ label, value, full = false }) {
  return (
    <div className={`rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 ${full ? 'md:col-span-2' : ''}`}>
      <p className="text-[11px] uppercase tracking-[0.18em] text-[#9E9E9E]">{label}</p>
      <p className="mt-2 break-words text-sm text-white whitespace-pre-line">{value}</p>
    </div>
  )
}
