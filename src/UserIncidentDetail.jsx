import { useNavigate, useParams } from 'react-router-dom'
import { format } from 'date-fns'
import { StatusBadge, PriorityBadge, IncidentTypeBadge } from './Badges.jsx'
import { useIncident } from './useIncidents.js'
import { useAuth } from './AuthContext.jsx'
import MapPicker from './MapPicker.jsx'
import { buildMapLink } from './mapUtils.js'

function isImageUrl(url = '') {
  return /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(url.split('?')[0] || '')
}

export default function UserIncidentDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { profile } = useAuth()
  const { incident, updates, loading } = useIncident(id)

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-2 border-[#C62828] border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  if (!incident || (profile?.id && incident.user_id !== profile.id)) {
    return (
      <div className="text-center py-20">
        <p className="text-[#B0B0B0]">Report not found</p>
        <button onClick={() => navigate('/my-incidents')} className="btn-secondary mt-4">Back to my reports</button>
      </div>
    )
  }

  const mapUrl = buildMapLink(incident)

  return (
    <div className="max-w-4xl mx-auto animate-fade-in-up">
      <button onClick={() => navigate('/my-incidents')} className="text-[#B0B0B0] hover:text-white text-sm flex items-center gap-1 mb-5 transition-colors">
        Back to my reports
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
              {incident.priority && <PriorityBadge priority={incident.priority} />}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-5 text-sm">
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
                <p className="text-[#9E9E9E] text-xs mb-1">Incident date</p>
                <p className="text-[#F5F5F5]">{incident.date || '-'}</p>
              </div>
              <div>
                <p className="text-[#9E9E9E] text-xs mb-1">Submitted</p>
                <p className="text-[#F5F5F5]">{incident.created_at ? format(new Date(incident.created_at), 'MMM d, yyyy') : '-'}</p>
              </div>
              <div>
                <p className="text-[#9E9E9E] text-xs mb-1">Current status</p>
                <p className="text-[#F5F5F5] capitalize">{incident.status?.replace('_', ' ') || '-'}</p>
              </div>
            </div>

            <div>
              <p className="text-[#9E9E9E] text-xs mb-2">Description</p>
              <p className="text-[#E8DFDA] text-sm leading-relaxed">{incident.description}</p>
            </div>

            {incident.image_url && (
              <div className="mt-5">
                <p className="text-[#9E9E9E] text-xs mb-2">Attached file</p>
                {isImageUrl(incident.image_url) ? (
                  <img
                    src={incident.image_url}
                    alt="Incident attachment"
                    className="max-h-64 rounded-xl object-cover border border-[#1E1E1E]"
                  />
                ) : (
                  <a
                    href={incident.image_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex px-4 py-3 rounded-xl border border-[#455A64] text-sm text-[#E8DFDA] hover:bg-[#1E1E1E]/70 transition-colors"
                  >
                    Open attached file
                  </a>
                )}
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
                {updates.map(update => (
                  <div key={update.id} className="rounded-xl border border-[#1E1E1E] bg-[#121720] p-4">
                    <p className="text-sm text-[#E8DFDA]">{update.message}</p>
                    <p className="text-xs text-[#9E9E9E] mt-2">
                      {update.created_at ? format(new Date(update.created_at), 'MMM d, yyyy h:mm a') : '-'}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="space-y-5">
          <div className="card p-5">
            <h3 className="font-semibold text-white text-sm mb-3">Report Summary</h3>
            <div className="space-y-3 text-sm">
              <div>
                <p className="text-[#9E9E9E] text-xs mb-1">Reporter</p>
                <p className="text-[#F5F5F5]">{incident.users?.full_name || profile?.full_name || profile?.email || 'You'}</p>
              </div>
              <div>
                <p className="text-[#9E9E9E] text-xs mb-1">Priority</p>
                <p className="text-[#F5F5F5] capitalize">{incident.priority || '-'}</p>
              </div>
              <div>
                <p className="text-[#9E9E9E] text-xs mb-1">Type</p>
                <p className="text-[#F5F5F5] capitalize">{incident.incident_type || '-'}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
