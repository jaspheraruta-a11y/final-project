import { useState } from 'react'
import { Link } from 'react-router-dom'
import StatCard from './StatCard.jsx'
import IncidentCard from './IncidentCard.jsx'
import { useIncidents } from './useIncidents.js'
import { useAuth } from './AuthContext.jsx'
import { supabase } from './supabase.js'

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
}

export default function UserDashboard() {
  const { user, profile } = useAuth()
  const { incidents, loading, error, refetch } = useIncidents(
    user?.id ? { user_id: user.id } : {},
    { includeArchived: false }
  )
  const [actionError, setActionError] = useState('')

  const stats = {
    total: incidents.length,
    pending: incidents.filter(i => i.status === 'pending').length,
    inReview: incidents.filter(i => i.status === 'in_review').length,
    resolved: incidents.filter(i => i.status === 'resolved').length,
  }

  async function handleArchive(id) {
    if (!confirm('Archive this report? It will be hidden but an admin can restore it.')) return

    setActionError('')

    try {
      const { data } = await supabase.auth.getUser()
      const archived_by = data?.user?.id || null
      const { error: archiveError } = await supabase
        .from('incidents')
        .update({ archived: true, archived_at: new Date().toISOString(), archived_by })
        .eq('id', id)

      if (archiveError) throw archiveError
      refetch()
    } catch (archiveError) {
      setActionError(archiveError.message || 'Unable to archive this report right now.')
    }
  }

  const recent = incidents.slice(0, 5)
  const openCount = stats.pending + stats.inReview
  const resolvedRate = stats.total ? Math.round((stats.resolved / stats.total) * 100) : 0

  return (
    <div className="max-w-5xl mx-auto animate-fade-in-up">
      <div className="card mb-8 overflow-hidden p-6 md:p-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs uppercase tracking-[0.24em] text-[#B1A3A0]">Reporter workspace</p>
            <h1 className="mt-3 text-3xl font-bold text-white md:text-4xl">Dashboard</h1>
            <p className="mt-3 text-sm leading-7 text-[#B0B0B0]">
              Welcome back, <span className="text-[#F5F5F5]">{profile?.full_name || profile?.email}</span>. Track your
              active reports, review progress, and send a new incident in just a few steps.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to="/submit" className="btn-primary flex items-center gap-2">
              <span className="text-lg leading-none">+</span>
              New Report
            </Link>
            <Link to="/my-incidents" className="btn-secondary">
              Open My Reports
            </Link>
          </div>
        </div>

        <div className="mt-6 grid gap-3 md:grid-cols-3">
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <p className="text-xs uppercase tracking-[0.18em] text-[#9E9E9E]">Open queue</p>
            <p className="mt-2 text-2xl font-bold text-white">{openCount}</p>
            <p className="mt-1 text-xs leading-6 text-[#B0B0B0]">Reports still waiting for review or resolution.</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <p className="text-xs uppercase tracking-[0.18em] text-[#9E9E9E]">Resolved rate</p>
            <p className="mt-2 text-2xl font-bold text-white">{resolvedRate}%</p>
            <p className="mt-1 text-xs leading-6 text-[#B0B0B0]">Share of your submitted reports already closed.</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <p className="text-xs uppercase tracking-[0.18em] text-[#9E9E9E]">Next best action</p>
            <p className="mt-2 text-sm font-semibold text-white">
              {stats.pending ? 'Follow up on pending reports' : 'Submit details for a new concern'}
            </p>
            <p className="mt-1 text-xs leading-6 text-[#B0B0B0]">
              Keep titles, locations, and evidence complete so staff can respond faster.
            </p>
          </div>
        </div>
      </div>

      <div className="mb-8">
        <h2 className="text-xl font-semibold text-white">Report overview</h2>
        <p className="mt-1 text-sm text-[#B0B0B0]">A quick summary of your current submissions.</p>
      </div>

      {(error || actionError) && (
        <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">
          {error || actionError}
        </div>
      )}

      <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Total Reports" value={stats.total} icon={Icons.clipboard} color="red" />
        <StatCard label="Pending" value={stats.pending} icon={Icons.clock} color="amber" />
        <StatCard label="In Review" value={stats.inReview} icon={Icons.search} color="bluegray" />
        <StatCard label="Resolved" value={stats.resolved} icon={Icons.check} color="green" />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.35fr_0.65fr]">
        <div>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-semibold text-white">Recent Reports</h2>
            <Link to="/my-incidents" className="text-sm text-[#F2B8B5] transition-colors hover:text-[#F4CBC6]">
              View all
            </Link>
          </div>

          {loading ? (
            <div className="space-y-3">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="card h-28 p-5 skeleton" />
              ))}
            </div>
          ) : recent.length === 0 ? (
            <div className="card p-12 text-center">
              <p className="font-medium text-[#E8DFDA]">No reports yet</p>
              <p className="mt-1 mb-5 text-sm text-[#9E9E9E]">Submit your first incident report to start tracking updates.</p>
              <Link to="/submit" className="btn-primary inline-flex">Submit Report</Link>
            </div>
          ) : (
            <div className="space-y-3">
              {recent.map(incident => (
                <IncidentCard key={incident.id} incident={incident} onArchive={handleArchive} />
              ))}
            </div>
          )}
        </div>

        <aside className="space-y-4">
          <div className="card p-5">
            <h3 className="font-semibold text-white">How to get faster responses</h3>
            <div className="mt-4 space-y-3 text-sm text-[#B0B0B0]">
              <p>Use a clear title that explains what happened right away.</p>
              <p>Add the exact location and include photos if available.</p>
              <p>Check your report status regularly for follow-up updates.</p>
            </div>
          </div>

          <div className="card p-5">
            <h3 className="font-semibold text-white">Account status</h3>
            <p className="mt-3 text-sm leading-6 text-[#B0B0B0]">
              Your reports are linked to <span className="text-white">{profile?.email || 'your account'}</span>. Keep your
              profile details updated so staff can contact you when needed.
            </p>
            <Link to="/profile" className="mt-4 inline-flex text-sm text-[#F2B8B5] transition-colors hover:text-[#F4CBC6]">
              Review profile
            </Link>
          </div>
        </aside>
      </div>
    </div>
  )
}
