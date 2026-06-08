import { Link } from 'react-router-dom'
import { format } from 'date-fns'
import { StatusBadge, PriorityBadge, IncidentTypeBadge } from './Badges.jsx'
import { buildMapLink } from './mapUtils.js'

const EDITABLE_STATUSES = ['pending', 'in_review']

export default function IncidentCard({ incident, isAdmin = false, onArchive, onRestore }) {
  const canEdit = !isAdmin && EDITABLE_STATUSES.includes(incident.status) && !incident.archived
  const canView = !isAdmin
  const mapUrl = buildMapLink(incident)
  const adminMapUrl = `/admin/map?incident=${encodeURIComponent(incident.id)}${incident.status === 'resolved' ? '&showResolved=1' : ''}`
  const createdAt = incident.created_at || incident.date
  const formattedDate = createdAt ? format(new Date(createdAt), 'MMM d, yyyy') : 'Date unavailable'
  const title = incident.title || 'Untitled incident'
  const location = incident.location || 'Location not provided'
  const description = incident.description || 'No description provided.'

  return (
    <div className="card p-5 hover:border-[#455A64]/80 transition-all group">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold text-white text-sm truncate group-hover:text-[#F4CBC6] transition-colors">
            {title}
          </h3>
          <p className="text-xs text-[#9E9E9E] mt-0.5 flex items-center gap-1.5">
            <span>{location}</span>
            <span>-</span>
            <span>{formattedDate}</span>
          </p>
          {isAdmin && (
            <div className="mt-2 flex items-center gap-2">
              {incident.users?.avatar_url ? (
                <img
                  src={incident.users.avatar_url}
                  alt={incident.users.full_name || incident.users.email}
                  className="w-8 h-8 rounded-full object-cover border border-[#1E1E1E]"
                />
          ) : (
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#C62828] to-[#1E1E1E] flex items-center justify-center text-white text-xs font-bold">
              {incident.users?.email?.[0]?.toUpperCase() || '?'}
            </div>
          )}
              <div className="min-w-0">
                <p className="text-xs text-[#F5F5F5] leading-tight truncate">
                  {incident.users?.full_name || 'Unnamed reporter'}
                </p>
                {incident.users?.email && (
                  <p className="text-[11px] text-[#9E9E9E] leading-tight truncate">
                    {incident.users.email}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
        <div className="flex items-center gap-2">
          {incident.archived && (
            <span className="px-2 py-1 rounded-lg border border-[#F9A825]/35 bg-[#F9A825]/15 text-[#F9ECA9] text-[11px] font-semibold">
              Archived
            </span>
          )}
          <StatusBadge status={incident.status} />
        </div>
      </div>

      <p className="text-[#B0B0B0] text-xs line-clamp-2 mb-4">{description}</p>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 flex-wrap">
          <IncidentTypeBadge type={incident.incident_type} />
          {incident.priority && <PriorityBadge priority={incident.priority} />}
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          {canView && (
            <Link to={`/my-incidents/${incident.id}`}
              className="text-xs text-[#8AB4F8] hover:text-white font-medium transition-colors px-3 py-1.5 rounded-lg hover:bg-[#1E1E1E]">
              View report
            </Link>
          )}
          {isAdmin ? (
            <Link
              to={adminMapUrl}
              className="text-xs text-[#C1ECCF] hover:text-[#e1f7eb] font-medium transition-colors px-3 py-1.5 rounded-lg hover:bg-green-500/10"
            >
              View map
            </Link>
          ) : mapUrl ? (
            <a
              href={mapUrl}
              target="_blank"
              rel="noreferrer"
              className="text-xs text-[#C1ECCF] hover:text-[#e1f7eb] font-medium transition-colors px-3 py-1.5 rounded-lg hover:bg-green-500/10"
            >
              View map
            </a>
          ) : null}
          {isAdmin && (
            <Link to={`/admin/incidents/${incident.id}`}
              className="text-xs text-[#F2B8B5] hover:text-[#F4CBC6] font-medium transition-colors px-3 py-1.5 rounded-lg hover:bg-[#C62828]/12">
              Manage &gt;
            </Link>
          )}
          {canEdit && (
            <Link to={`/edit-incident/${incident.id}`}
              className="text-xs text-[#B0B0B0] hover:text-white font-medium transition-colors px-3 py-1.5 rounded-lg hover:bg-[#1E1E1E]">
              Edit
            </Link>
          )}
          {onArchive && !incident.archived && (
            <button onClick={() => onArchive(incident.id)}
              className="text-xs text-[#F9E06A] hover:text-[#F9ECA9] font-medium transition-colors px-3 py-1.5 rounded-lg hover:bg-[#F9A825]/15">
              Archive
            </button>
          )}
          {onRestore && incident.archived && (
            <button onClick={() => onRestore(incident.id)}
              className="text-xs text-[#C1ECCF] hover:text-[#e1f7eb] font-medium transition-colors px-3 py-1.5 rounded-lg hover:bg-[#2E7D32]/15">
              Restore
            </button>
          )}
        </div>
      </div>

      {incident.admin_comment && (
        <div className="mt-3 pt-3 border-t border-[#1E1E1E]/60">
          <p className="text-xs text-[#9E9E9E]">
            <span className="text-[#B0B0B0] font-medium">Admin note:</span> {incident.admin_comment}
          </p>
        </div>
      )}
    </div>
  )
}



