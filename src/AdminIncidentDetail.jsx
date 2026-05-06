import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { format } from 'date-fns'
import { StatusBadge, PriorityBadge, IncidentTypeBadge } from './Badges.jsx'
import { useIncident } from './useIncidents.js'
import { supabase } from './supabase.js'
import MapPicker from './MapPicker.jsx'
import { useAuth } from './AuthContext.jsx'
import { buildMapLink } from './mapUtils.js'

const STATUSES = ['pending', 'in_review', 'resolved', 'blocked']
const PRIORITIES = ['low', 'medium', 'high', 'critical']
const ADMIN_COMMENT_TEMPLATES = [
  {
    label: 'Acknowledged report',
    value: 'Thank you for reporting this incident. We have received your report and will review it shortly.',
  },
  {
    label: 'Under review',
    value: 'Your report is now under review by the barangay admin team. We will update you once verification is complete.',
  },
  {
    label: 'Need more details',
    value: 'Thank you for your report. Please provide additional details or clearer supporting evidence so we can assess the incident properly.',
  },
  {
    label: 'Forwarded for action',
    value: 'This report has been forwarded to the appropriate barangay personnel for immediate review and action.',
  },
  {
    label: 'Resolved',
    value: 'This incident has been reviewed and marked as resolved. Thank you for helping us keep the community informed.',
  },
  {
    label: 'Blocked / invalid',
    value: 'After review, this report cannot proceed because the submitted information is incomplete, incorrect, or could not be verified.',
  },
]

export default function AdminIncidentDetail() {
  const { hasPermission } = useAuth()
  const { id } = useParams()
  const navigate = useNavigate()
  const { incident, updates, loading } = useIncident(id)

  const [status, setStatus] = useState('')
  const [priority, setPriority] = useState('')
  const [comment, setComment] = useState('')
  const [updateMsg, setUpdateMsg] = useState('')
  const [selectedTemplate, setSelectedTemplate] = useState('')
  const [updateSuccess, setUpdateSuccess] = useState('')
  const [saving, setSaving] = useState(false)
  const [success, setSuccess] = useState('')
  const [blockReason, setBlockReason] = useState('')
  const [blocking, setBlocking] = useState(false)
  const canManageIncidents = hasPermission('can_manage_incidents')
  const canArchiveReports = hasPermission('can_archive_reports')
  const canSendNotifications = hasPermission('can_send_notifications')

  useEffect(() => {
    if (!incident) return
    setComment(incident.admin_comment || '')
  }, [incident])

  async function handleUpdate(e) {
    e.preventDefault()
    if (!canManageIncidents) return
    setSaving(true)
    setSuccess('')
    setUpdateSuccess('')
    try {
      const payload = {}
      const nextStatus = status || incident.status
      if (status) payload.status = status
      if (priority) payload.priority = priority
      payload.admin_comment = comment.trim()

      if (status === 'resolved' && !incident.resolved_at) {
        payload.resolved_at = new Date().toISOString()
      }

      const { error } = await supabase.from('incidents').update(payload).eq('id', id)
      if (error) throw error

      const noteText = (updateMsg || '').trim() || comment.trim()

      if (updateMsg.trim()) {
        const { error: updateError } = await supabase.from('incident_updates').insert({
          incident_id: id,
          message: updateMsg.trim(),
        })
        if (updateError) throw updateError
      }

      const newStatus = nextStatus
      const statusChanged = status && status !== incident.status
      if (canSendNotifications && statusChanged && ['in_review', 'resolved', 'blocked'].includes(newStatus)) {
        const titleMap = {
          in_review: 'Your report is now in review',
          resolved: 'Your report was resolved',
          blocked: 'Your report was blocked',
        }
        await supabase.from('notifications').insert({
          user_id: incident.user_id,
          target_role: 'user',
          type: 'status_change',
          title: titleMap[newStatus] || 'Report update',
          body: `${incident.title} is now ${newStatus.replace('_', ' ')}`,
          incident_id: id,
          action_url: '/my-incidents',
        })
      }

      if (canSendNotifications && noteText) {
        await supabase.from('notifications').insert({
          user_id: incident.user_id,
          target_role: 'user',
          type: 'status_change',
          title: 'New admin note on your report',
          body: noteText.length > 180 ? `${noteText.slice(0, 177)}...` : noteText,
          incident_id: id,
          action_url: '/my-incidents',
        })
      }

      setUpdateSuccess('Report updated successfully')
      setTimeout(() => {
        if (newStatus === 'resolved') {
          navigate('/admin/incidents/resolved')
          return
        }
        window.location.reload()
      }, 900)
    } catch (err) {
      alert(err.message)
    } finally {
      setSaving(false)
    }
  }

  async function handleBlock() {
    if (!canManageIncidents) return
    if (!blockReason.trim() && !comment.trim()) {
      alert('Please provide a reason to block this incident.')
      return
    }
    setBlocking(true)
    setSuccess('')
    try {
      const reason = blockReason.trim() || comment.trim()
      const { error } = await supabase
        .from('incidents')
        .update({
          status: 'blocked',
          admin_comment: reason,
          featured_on_landing: false,
          featured_summary: null,
        })
        .eq('id', id)
      if (error) throw error

      const { error: updError } = await supabase.from('incident_updates').insert({
        incident_id: id,
        message: `Marked as false/blocked: ${reason}`,
      })
      if (updError) throw updError

      if (canSendNotifications) {
        await supabase.from('notifications').insert({
          user_id: incident.user_id,
          target_role: 'user',
          type: 'status_change',
          title: 'Your report was blocked',
          body: `${incident.title} was blocked. Reason: ${reason}`,
          incident_id: id,
          action_url: '/my-incidents',
        })
      }

      setSuccess('Incident blocked and reporter notified.')
      setTimeout(() => window.location.reload(), 800)
    } catch (err) {
      alert(err.message)
    } finally {
      setBlocking(false)
    }
  }

  async function handleArchive() {
    if (!canArchiveReports) return
    if (!confirm('Archive this report? You can restore it later.')) return
    try {
      const { data } = await supabase.auth.getUser()
      const archived_by = data?.user?.id || null
      const { error } = await supabase
        .from('incidents')
        .update({
          archived: true,
          archived_at: new Date().toISOString(),
          archived_by,
          featured_on_landing: false,
        })
        .eq('id', id)
      if (error) throw error
      setSuccess('Report archived.')
      setTimeout(() => navigate('/admin/incidents'), 700)
    } catch (err) {
      alert(err.message)
    }
  }

  async function handleRestore() {
    if (!canArchiveReports) return
    if (!confirm('Restore this archived report?')) return
    try {
      const { error } = await supabase
        .from('incidents')
        .update({ archived: false, archived_at: null, archived_by: null })
        .eq('id', id)
      if (error) throw error
      setSuccess('Report restored.')
      setTimeout(() => window.location.reload(), 700)
    } catch (err) {
      alert(err.message)
    } finally {
      setBlocking(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-2 border-[#C62828] border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  if (!incident) {
    return (
      <div className="text-center py-20">
        <p className="text-[#B0B0B0]">Incident not found</p>
        <button onClick={() => navigate(-1)} className="btn-secondary mt-4">Go back</button>
      </div>
    )
  }

  const mapUrl = buildMapLink(incident)

  return (
    <div className="max-w-4xl mx-auto animate-fade-in-up">
        <button onClick={() => navigate(-1)} className="text-[#B0B0B0] hover:text-white text-sm flex items-center gap-1 mb-5 transition-colors">
          Back to reports
        </button>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-5">
            <div className="card p-6">
              <div className="flex items-start justify-between gap-3 mb-4">
                <h1 className="text-xl font-bold text-white">{incident.title}</h1>
                <div className="flex items-center gap-2">
                  {incident.archived && (
                    <span className="px-2 py-1 rounded-lg border border-[#F9A825]/35 bg-[#F9A825]/15 text-[#F9ECA9] text-[11px] font-semibold">
                      Archived
                    </span>
                  )}
                  <StatusBadge status={incident.status} />
                </div>
              </div>

              <div className="flex flex-wrap gap-2 mb-5">
                <IncidentTypeBadge type={incident.incident_type} />
                <PriorityBadge priority={incident.priority} />
              </div>

              <div className="grid grid-cols-2 gap-4 mb-5 text-sm">
                <div>
                  <p className="text-[#9E9E9E] text-xs mb-1">Location</p>
                  <p className="text-[#F5F5F5] flex items-center gap-2 flex-wrap">
                    <span>{incident.location}</span>
                    {mapUrl && (
                      <a
                        href={mapUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-[#C1ECCF] hover:text-[#e1f7eb] underline decoration-dotted"
                      >
                        Open in Maps
                      </a>
                    )}
                  </p>
                </div>
                <div>
                  <p className="text-[#9E9E9E] text-xs mb-1">Reported by</p>
                  <p className="text-[#F5F5F5] truncate">
                    {incident.users?.full_name || 'Unnamed user'}
                    <span className="text-[#9E9E9E] text-xs ml-1">({incident.users?.email})</span>
                  </p>
                </div>
                <div>
                  <p className="text-[#9E9E9E] text-xs mb-1">Incident date</p>
                  <p className="text-[#F5F5F5]">{incident.date}</p>
                </div>
                <div>
                  <p className="text-[#9E9E9E] text-xs mb-1">Submitted</p>
                  <p className="text-[#F5F5F5]">{format(new Date(incident.created_at), 'MMM d, yyyy')}</p>
                </div>
              </div>

              <div>
                <p className="text-[#9E9E9E] text-xs mb-2">Description</p>
                <p className="text-[#E8DFDA] text-sm leading-relaxed">{incident.description}</p>
              </div>

              {incident.image_url && (
                <div className="mt-5">
                  <p className="text-[#9E9E9E] text-xs mb-2">Attached file</p>
                  <img
                    src={incident.image_url}
                    alt="Incident attachment"
                    className="max-h-64 rounded-xl object-cover border border-[#1E1E1E]"
                  />
                </div>
              )}

              {(incident.latitude && incident.longitude) && (
                <div className="mt-5">
                  <p className="text-[#9E9E9E] text-xs mb-2">Exact location</p>
                  <MapPicker
                    lat={incident.latitude}
                    lng={incident.longitude}
                    disabled
                    height={220}
                  />
                </div>
              )}

              {incident.admin_comment && (
                <div className="mt-5 pt-5 border-t border-[#1E1E1E]">
                  <p className="text-[#9E9E9E] text-xs mb-2">Admin Comment</p>
                  <p className="text-[#E8DFDA] text-sm bg-[#1E1E1E]/60 rounded-xl p-3">{incident.admin_comment}</p>
                </div>
              )}
            </div>

            {updates.length > 0 && (
              <div className="card p-6">
                <h3 className="font-semibold text-white mb-4 text-sm">Update History</h3>
                <div className="space-y-3">
                  {updates.map(u => (
                    <div key={u.id} className="flex gap-3">
                      <div className="w-1.5 bg-[#1E1E1E]/50 rounded-full flex-shrink-0 mt-1" />
                      <div>
                        <p className="text-[#E8DFDA] text-sm">{u.message}</p>
                        <p className="text-[#B1A3A0] text-xs mt-1">{format(new Date(u.created_at), 'MMM d, yyyy HH:mm')}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-5">
            <div className="card p-5">
              <h3 className="font-semibold text-white mb-4 text-sm">Manage Report</h3>

              {(success || updateSuccess) && (
                <div className="mb-4 p-3 bg-[#2E7D32]/15 border border-[#2E7D32]/35 rounded-xl text-[#C1ECCF] text-xs">
                  {success || updateSuccess}
                </div>
              )}

              <form onSubmit={handleUpdate} className="space-y-4">
                <div>
                  <label className="label text-xs">Update Status</label>
                  <select className="input-field text-sm" value={status} onChange={e => setStatus(e.target.value)} disabled={!canManageIncidents}>
                    <option value="" className="bg-[#1E1E1E]">Keep current ({incident.status})</option>
                    {STATUSES.map(s => (
                      <option key={s} value={s} className="bg-[#1E1E1E] capitalize">{s.replace('_', ' ')}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="label text-xs">Set Priority</label>
                  <select className="input-field text-sm" value={priority} onChange={e => setPriority(e.target.value)} disabled={!canManageIncidents}>
                    <option value="" className="bg-[#1E1E1E]">Keep current ({incident.priority})</option>
                    {PRIORITIES.map(p => (
                      <option key={p} value={p} className="bg-[#1E1E1E] capitalize">{p}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="label text-xs">Admin Comment</label>
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <select
                      className="input-field text-sm"
                      value={selectedTemplate}
                      disabled={!canManageIncidents}
                      onChange={e => {
                        const nextTemplate = e.target.value
                        setSelectedTemplate(nextTemplate)
                        if (!nextTemplate) return
                        const template = ADMIN_COMMENT_TEMPLATES.find(item => item.label === nextTemplate)
                        if (template) setComment(template.value)
                      }}
                    >
                      <option value="" className="bg-[#1E1E1E]">Choose quick comment...</option>
                      {ADMIN_COMMENT_TEMPLATES.map(template => (
                        <option key={template.label} value={template.label} className="bg-[#1E1E1E]">
                          {template.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!canManageIncidents}
                      className="text-xs px-3 py-2 rounded-lg border border-[#455A64] text-[#E8DFDA] hover:bg-[#1E1E1E]/75 transition-colors"
                      onClick={() => {
                        const template = ADMIN_COMMENT_TEMPLATES.find(item => item.label === selectedTemplate)
                        if (!template) return
                        setComment(prev => prev ? `${prev.trim()} ${template.value}` : template.value)
                      }}
                    >
                      Append template
                    </button>
                  </div>
                  <textarea
                    className="input-field text-sm resize-none"
                    rows={3}
                    placeholder="Add or update admin comment..."
                    value={comment}
                    onChange={e => setComment(e.target.value)}
                    disabled={!canManageIncidents}
                  />
                </div>

                <div>
                  <label className="label text-xs">Add Update Note</label>
                  <textarea
                    className="input-field text-sm resize-none"
                    rows={2}
                    placeholder="Log an update message..."
                    value={updateMsg}
                    onChange={e => setUpdateMsg(e.target.value)}
                    disabled={!canManageIncidents}
                  />
                </div>

                <button type="submit" className="btn-primary w-full text-sm" disabled={!canManageIncidents || saving}>
                  {saving ? (
                    <span className="flex items-center justify-center gap-2">
                      <span className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      Saving...
                    </span>
                  ) : 'Save Changes'}
                </button>
              </form>
            </div>

            <div className="card p-4 space-y-4">
              <div>
                <h3 className="font-semibold text-white mb-2 text-sm">Flag as False / Block</h3>
                <p className="text-[#9E9E9E] text-xs mb-2">Blocks the report and records your reason.</p>
                <textarea
                  className="input-field text-sm resize-none"
                  rows={2}
                  placeholder="Reason for blocking (required)"
                  value={blockReason}
                  onChange={e => setBlockReason(e.target.value)}
                />
                <button
                  onClick={handleBlock}
                  disabled={!canManageIncidents || blocking}
                  className="btn-secondary w-full text-sm mt-3 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {blocking ? 'Blocking...' : 'Block incident'}
                </button>
              </div>

              <div className="border-t border-[#1E1E1E] pt-3">
                <h3 className="font-semibold text-white mb-3 text-sm">Archive / Restore</h3>
                {incident.archived ? (
                  <button onClick={handleRestore} className="btn-primary w-full text-sm" disabled={!canArchiveReports}>
                    Restore Report
                  </button>
                ) : (
                  <button onClick={handleArchive} className="btn-secondary w-full text-sm" disabled={!canArchiveReports}>
                    Archive Report
                  </button>
                )}
                {!canArchiveReports && (
                  <p className="text-xs text-[#9E9E9E] mt-2">
                    Your staff assignment can review incidents, but archive control is restricted.
                  </p>
                )}
                <p className="text-xs text-[#9E9E9E] mt-2">
                  Archiving hides the report without deleting it. Admins can restore it at any time.
                </p>
              </div>
            </div>
          </div>
        </div>
    </div>
  )
}
