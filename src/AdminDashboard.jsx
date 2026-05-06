import { Link } from 'react-router-dom'
import { format, subMonths, startOfMonth, endOfMonth, differenceInCalendarDays } from 'date-fns'
import StatCard from './StatCard.jsx'
import IncidentCard from './IncidentCard.jsx'
import { useIncidents } from './useIncidents.js'
import { supabase } from './supabase.js'
import { useAuth } from './AuthContext.jsx'
import { getRoleLabel, isOfficerRole } from './roleHelpers.js'

function IconBase({ children, className }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  )
}

const Icons = {
  clipboard: <IconBase className="w-6 h-6"><path d="M9 4h6v2h3v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V6h3V4Z" /><path d="M10 2h4v2h-4Z" /></IconBase>,
  clock: <IconBase className="w-6 h-6"><circle cx="12" cy="12" r="7" /><path d="M12 8v4l2.5 1.5" /></IconBase>,
  search: <IconBase className="w-6 h-6"><circle cx="11" cy="11" r="5.5" /><path d="m15.5 15.5 3 3" /></IconBase>,
  check: <IconBase className="w-6 h-6"><circle cx="12" cy="12" r="7" /><path d="m9 12.2 2 2.3 4-4.5" /></IconBase>,
  alert: <IconBase className="w-6 h-6"><path d="M12 4 20 18H4Z" /><path d="M12 9v4" /><path d="M12 16.5h.01" /></IconBase>,
  spark: <IconBase className="w-5 h-5"><path d="M12 4v3" /><path d="m7 6.5 2.5 2" /><path d="M6 12h3" /><path d="m7 17.5 2.5-2" /><path d="M12 17v3" /><path d="m15 12-3 3-3-3 3-3Z" /></IconBase>,
  backlog: <IconBase className="w-5 h-5"><path d="M7 5h10" /><path d="M7 9.5h10" /><path d="M7 14h6" /><path d="M7 18.5h6" /><path d="M16 14v4.5" /></IconBase>,
  danger: <IconBase className="w-5 h-5"><path d="M12 5 20 18H4Z" /><path d="M12 10v4" /><path d="M12 16.8h.01" /></IconBase>,
}

function AlertIconBox({ icon, tone = 'green' }) {
  const tones = {
    green: 'bg-green-500/10 border-green-400/25 text-[#9EF3C9]',
    amber: 'bg-amber-400/12 border-amber-300/25 text-[#FFD879]',
    red: 'bg-red-500/10 border-red-400/25 text-[#FF9B9B]',
  }
  const toneClass = tones[tone] || tones.green
  return (
    <div className={`w-11 h-11 rounded-2xl flex items-center justify-center border ${toneClass} shadow-[0_8px_18px_rgba(0,0,0,0.35)]`}>
      {icon}
    </div>
  )
}

function DistributionRow({ label, count, total, gradient }) {
  const percent = total ? Math.round((count / total) * 100) : 0

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-[#B0B0B0] capitalize">{label.replace('_', ' ')}</span>
        <span className="text-[#F5F5F5] font-semibold">{count}</span>
      </div>
      <div className="h-2 rounded-full bg-[#1E1E1E] overflow-hidden">
        <div className={`h-full bg-gradient-to-r ${gradient}`} style={{ width: `${percent}%` }} />
      </div>
      <p className="text-[10px] text-[#9E9E9E]">{percent}% of total</p>
    </div>
  )
}

function TinyBarChart({ data, max }) {
  return (
    <div className="flex items-end gap-2 h-32">
      {data.map(item => {
        const heightPct = max ? Math.round((item.count / max) * 100) : 0
        const height = Math.max(heightPct, 8)
        return (
          <div key={item.label} className="flex-1 flex flex-col items-center gap-1">
            <div
              className="w-full rounded-t-xl bg-gradient-to-t from-[#C62828]/40 via-[#1E1E1E]/40 to-[#C62828]/25"
              style={{ height: `${height}%` }}
            />
            <span className="text-[11px] text-[#F5F5F5] font-semibold">{item.count}</span>
            <span className="text-[10px] text-[#9E9E9E]">{item.label}</span>
          </div>
        )
      })}
    </div>
  )
}

function AttentionItem({ incident, eyebrow, tone = 'amber' }) {
  const toneClasses = {
    amber: 'border-amber-300/20 bg-amber-400/8',
    red: 'border-red-400/20 bg-red-500/8',
  }

  return (
    <Link
      to={`/admin/incidents/${incident.id}`}
      className={`block rounded-2xl border px-4 py-3 transition-colors hover:bg-white/[0.04] ${toneClasses[tone] || toneClasses.amber}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] uppercase tracking-[0.12em] text-[#9E9E9E]">{eyebrow}</p>
          <p className="mt-1 truncate text-sm font-semibold text-white">{incident.title || 'Untitled incident'}</p>
          <p className="mt-1 text-xs text-[#B0B0B0] line-clamp-2">{incident.location || 'Location not provided'}</p>
        </div>
        <span className={`rounded-lg px-2 py-1 text-[10px] font-semibold uppercase ${
          tone === 'red' ? 'bg-red-500/15 text-red-200' : 'bg-amber-400/15 text-amber-100'
        }`}>
          {(incident.priority || incident.status || 'open').replace('_', ' ')}
        </span>
      </div>
    </Link>
  )
}

function ManagementCallout({ title, body, actionLabel, actionTo }) {
  return (
    <div className="card p-5">
      <p className="text-sm font-semibold text-white">{title}</p>
      <p className="mt-2 text-xs leading-6 text-[#9E9E9E]">{body}</p>
      <Link to={actionTo} className="mt-4 inline-flex text-xs text-[#F2B8B5] hover:text-[#F4CBC6] transition-colors">
        {actionLabel}
      </Link>
    </div>
  )
}

export default function AdminDashboard() {
  const { hasPermission, profile } = useAuth()
  // Include archived so nothing is hidden from admins by default; cap rows to avoid UI hangs
  const { incidents, loading, error, refetch, total: totalCount } = useIncidents({}, { includeArchived: true, limit: 200 })
  const canArchiveReports = hasPermission('can_archive_reports')
  const visibleTotal = incidents.length
  const overallTotal = totalCount ?? visibleTotal
  const isOfficer = isOfficerRole(profile?.role)
  const primaryCta = isOfficer
    ? { to: '/admin/incidents', label: 'Open operations queue' }
    : { to: '/admin/users', label: 'Manage users and officers' }
  const secondaryCta = isOfficer
    ? { to: '/admin/map', label: 'Open live map' }
    : { to: '/admin/inventory', label: 'Review emergency history' }
  const dashboardTitle = `${getRoleLabel(profile?.role)} Dashboard`
  const dashboardSummary = isOfficer
    ? 'Operational view for live monitoring, routing, and response coordination'
    : 'Management view for supervision, records, account oversight, and system-wide review'

  const stats = {
    total: visibleTotal,
    pending: incidents.filter(i => i.status === 'pending').length,
    inReview: incidents.filter(i => i.status === 'in_review').length,
    resolved: incidents.filter(i => i.status === 'resolved').length,
    critical: incidents.filter(i => i.priority === 'critical').length,
  }

  const now = new Date()

  const monthly = Array.from({ length: 6 }).map((_, idx) => {
    const start = startOfMonth(subMonths(now, idx))
    const end = endOfMonth(start)
    const count = incidents.filter(i => {
      const created = new Date(i.created_at || i.date || now)
      return created >= start && created <= end
    }).length
    return { label: format(start, 'MMM'), count }
  }).reverse()
  const maxMonthly = Math.max(...monthly.map(m => m.count), 1)

  const statusColors = {
    pending: 'from-[#F9A825]/80 to-[#F9A825]/60',
    in_review: 'from-[#455A64]/80 to-[#455A64]/60',
    resolved: 'from-[#2E7D32]/80 to-[#2E7D32]/60',
    blocked: 'from-[#C62828]/80 to-[#C62828]/60',
  }

  const priorityColors = {
    low: 'from-[#1E1E1E]/70 to-[#1E1E1E]/70',
    medium: 'from-[#F9A825]/80 to-[#F9A825]/60',
    high: 'from-[#455A64]/80 to-[#455A64]/60',
    critical: 'from-[#C62828]/80 to-[#C62828]/60',
  }

  const statusBreakdown = ['pending', 'in_review', 'resolved', 'blocked'].map(key => ({
    key,
    label: key.replace('_', ' '),
    count: incidents.filter(i => i.status === key).length,
  }))

  const priorityBreakdown = ['low', 'medium', 'high', 'critical'].map(key => ({
    key,
    label: key,
    count: incidents.filter(i => i.priority === key).length,
  }))

  const typeBreakdown = ['safety', 'security', 'maintenance', 'environmental', 'other']
    .map(key => ({
      key,
      label: key,
      count: incidents.filter(i => i.incident_type === key).length,
    }))
    .sort((a, b) => b.count - a.count)

  const typeGradients = [
    'from-[#C62828]/80 to-[#C62828]/60',
    'from-[#F9A825]/80 to-[#F9A825]/60',
    'from-[#455A64]/80 to-[#455A64]/60',
    'from-[#2E7D32]/80 to-[#2E7D32]/60',
    'from-[#1E1E1E]/80 to-[#1E1E1E]/60',
  ]

  const stale = incidents.filter(i =>
    ['pending', 'in_review'].includes(i.status) &&
    differenceInCalendarDays(now, new Date(i.created_at || i.date || now)) >= 7
  )

  const todayCount = incidents.filter(
    i => differenceInCalendarDays(now, new Date(i.created_at || i.date || now)) === 0
  ).length

  const highPriorityOpen = incidents.filter(
    i => ['high', 'critical'].includes(i.priority) && i.status !== 'resolved'
  ).length

  const recent = incidents.slice(0, 6)
  const urgentIncidents = incidents
    .filter(i => ['high', 'critical'].includes(i.priority) && i.status !== 'resolved')
    .slice(0, 4)
  const overdueIncidents = stale.slice(0, 4)

  async function handleArchive(id) {
    if (!confirm('Archive this incident report? You can restore it later from the Incidents page.')) return
    const { data } = await supabase.auth.getUser()
    const archived_by = data?.user?.id || null
    await supabase.from('incidents')
      .update({ archived: true, archived_at: new Date().toISOString(), archived_by })
      .eq('id', id)
    refetch()
  }

  return (
    <div className="max-w-6xl mx-auto animate-fade-in-up">
        {error && (
          <div className="mb-4 p-3 bg-[#C62828]/15 border border-[#C62828]/35 rounded-xl text-[#F2B8B5] text-sm">
            {error}
          </div>
        )}

        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-2xl font-bold text-white">{dashboardTitle}</h1>
            <p className="text-[#B0B0B0] text-sm mt-1">
              {dashboardSummary} (showing latest {visibleTotal} of {overallTotal})
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to={primaryCta.to} className="btn-secondary">
              {primaryCta.label}
            </Link>
            <Link to={secondaryCta.to} className="btn-secondary">
              {secondaryCta.label}
            </Link>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
          <StatCard label="Total" value={stats.total} icon={Icons.clipboard} color="red" />
          <StatCard label="Pending" value={stats.pending} icon={Icons.clock} color="amber" />
          <StatCard label="In Review" value={stats.inReview} icon={Icons.search} color="bluegray" />
          <StatCard label="Resolved" value={stats.resolved} icon={Icons.check} color="green" />
          <StatCard label="Critical" value={stats.critical} icon={Icons.alert} color="red" />
        </div>

        {/* Pending incidents - needs attention */}
        {isOfficer && stats.pending > 0 && (
          <div className="mb-6 p-4 bg-[#F9A825]/15 border border-[#F9A825]/30 rounded-xl flex items-center gap-3">
            <span className="text-2xl"></span>
            <div>
              <p className="text-[#F9E06A] font-medium text-sm">{stats.pending} reports need your attention</p>
              <p className="text-[#e7f08a]/80 text-xs mt-0.5">Review and update the status of pending incidents</p>
            </div>
            <Link to="/admin/incidents?status=pending" className="ml-auto text-sm text-[#e7f08a] hover:text-[#F9E06A] font-medium transition-colors">
              Review now
            </Link>
          </div>
        )}

        {!isOfficer && (
          <div className="mb-6 grid gap-4 lg:grid-cols-3">
            <ManagementCallout
              title="User and officer oversight"
              body="Review resident verification, officer accounts, and permissions so daily operations stay properly staffed."
              actionLabel="Open users"
              actionTo="/admin/users"
            />
            <ManagementCallout
              title="Emergency records and audit"
              body="Check emergency history, response outcomes, and documentation quality without staying on the live map all day."
              actionLabel="Open emergency history"
              actionTo="/admin/inventory"
            />
            <ManagementCallout
              title="System control"
              body="Update hotline numbers, dispatch origin, and workflow settings used by operational officers."
              actionLabel="Open settings"
              actionTo="/admin/settings"
            />
          </div>
        )}

        {/* Analytics & trends */}
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 mb-8">
          <div className="card p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-white">Volume (last 6 months)</h3>
              <span className="text-xs text-[#9E9E9E]">New reports</span>
            </div>
            <TinyBarChart data={monthly} max={maxMonthly} />
          </div>

          <div className="card p-5 space-y-3">
            <h3 className="font-semibold text-white">Status mix</h3>
            {statusBreakdown.map(row => (
              <DistributionRow
                key={row.key}
                label={row.label}
                count={row.count}
                total={visibleTotal}
                gradient={statusColors[row.key]}
              />
            ))}
          </div>

          <div className="card p-5 space-y-3">
            <h3 className="font-semibold text-white">Priority mix</h3>
            {priorityBreakdown.map(row => (
              <DistributionRow
                key={row.key}
                label={row.label}
                count={row.count}
                total={visibleTotal}
                gradient={priorityColors[row.key]}
              />
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-10">
          <div className="card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-white">Top incident types</h3>
              <span className="text-xs text-[#9E9E9E]">Share of total</span>
            </div>
            {typeBreakdown.map((row, idx) => (
              <DistributionRow
                key={row.key}
                label={row.label}
                count={row.count}
                total={visibleTotal}
                gradient={typeGradients[idx % typeGradients.length]}
              />
            ))}
          </div>

          <div className="card p-5 space-y-4">
                <h3 className="font-semibold text-white">{isOfficer ? 'Operational alerts' : 'Management alerts'}</h3>
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <AlertIconBox icon={Icons.spark} tone="green" />
                <div className="flex-1">
                  <p className="text-sm text-[#F5F5F5]">{isOfficer ? 'New today' : 'Daily intake'}</p>
                  <p className="text-xs text-[#9E9E9E]">
                    {isOfficer ? 'Reports created in the last 24h' : 'How many reports entered the system in the last 24h'}
                  </p>
                </div>
                <span className="text-lg font-bold text-white">{todayCount}</span>
              </div>

              <div className="flex items-center gap-3">
                <AlertIconBox icon={Icons.backlog} tone="amber" />
                <div className="flex-1">
                  <p className="text-sm text-[#F5F5F5]">{isOfficer ? 'Stale queue' : 'Cases needing supervision'}</p>
                  <p className="text-xs text-[#9E9E9E]">
                    {isOfficer ? 'Open for 7+ days and still pending / in review' : 'Open for 7+ days and still pending / in review'}
                  </p>
                </div>
                <span className="text-lg font-bold text-white">{stale.length}</span>
              </div>

              <div className="flex items-center gap-3">
                <AlertIconBox icon={Icons.danger} tone="red" />
                <div className="flex-1">
                  <p className="text-sm text-[#F5F5F5]">{isOfficer ? 'High priority open' : 'Critical cases'}</p>
                  <p className="text-xs text-[#9E9E9E]">
                    {isOfficer ? 'High / critical reports not yet resolved' : 'High / critical reports that may require admin attention'}
                  </p>
                </div>
                <span className="text-lg font-bold text-white">{highPriorityOpen}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 mb-10">
          <div className="card p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold text-white">{isOfficer ? 'Needs Attention Now' : 'Priority reports overview'}</h3>
                <p className="mt-1 text-xs text-[#9E9E9E]">
                  {isOfficer ? 'Open high-priority reports that should be reviewed first.' : 'Open high-priority reports that may need supervision or escalation.'}
                </p>
              </div>
              <Link to="/admin/incidents?priority=critical" className="text-xs text-[#F2B8B5] hover:text-[#F4CBC6] transition-colors">
                {isOfficer ? 'Open queue' : 'Review reports'}
              </Link>
            </div>

            {urgentIncidents.length ? (
              <div className="space-y-3">
                {urgentIncidents.map(incident => (
                  <AttentionItem
                    key={incident.id}
                    incident={incident}
                    tone="red"
                    eyebrow={`${(incident.status || 'pending').replace('_', ' ')} • ${format(new Date(incident.created_at || incident.date || now), 'MMM d, yyyy')}`}
                  />
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-5 text-sm text-[#B0B0B0]">
                No urgent high-priority incidents are waiting right now.
              </div>
            )}
          </div>

          <div className="card p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold text-white">{isOfficer ? 'Overdue Review Queue' : 'Backlog requiring oversight'}</h3>
                <p className="mt-1 text-xs text-[#9E9E9E]">
                  {isOfficer ? 'Reports stuck in pending or in review for 7 or more days.' : 'Cases stuck in pending or in review for 7 or more days.'}
                </p>
              </div>
              <Link to="/admin/incidents?status=pending" className="text-xs text-[#F2B8B5] hover:text-[#F4CBC6] transition-colors">
                {isOfficer ? 'Review backlog' : 'Open backlog'}
              </Link>
            </div>

            {overdueIncidents.length ? (
              <div className="space-y-3">
                {overdueIncidents.map(incident => {
                  const ageDays = differenceInCalendarDays(now, new Date(incident.created_at || incident.date || now))
                  return (
                    <AttentionItem
                      key={incident.id}
                      incident={incident}
                      tone="amber"
                      eyebrow={`${ageDays} day${ageDays === 1 ? '' : 's'} open • ${(incident.status || 'pending').replace('_', ' ')}`}
                    />
                  )
                })}
              </div>
            ) : (
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-5 text-sm text-[#B0B0B0]">
                Good news: there are no overdue reports in the review queue.
              </div>
            )}
          </div>
        </div>

        {/* Recent incidents */}
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-white">{isOfficer ? 'Recent Incidents' : 'Recent Records'}</h2>
            <Link to="/admin/incidents" className="text-sm text-[#F2B8B5] hover:text-[#F4CBC6] transition-colors">
              {isOfficer ? 'View all' : 'Open reports overview'}
            </Link>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[...Array(4)].map((_, i) => <div key={i} className="card p-5 h-32 skeleton" />)}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {recent.map(incident => (
                <IncidentCard key={incident.id} incident={incident} isAdmin onArchive={canArchiveReports ? handleArchive : undefined} />
              ))}
            </div>
          )}
        </div>
    </div>
  )
}
