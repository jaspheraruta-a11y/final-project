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

  const stats = {
    total: incidents.length,
    pending: incidents.filter(i => i.status === 'pending').length,
    inReview: incidents.filter(i => i.status === 'in_review').length,
    resolved: incidents.filter(i => i.status === 'resolved').length,
  }

  async function handleArchive(id) {
    if (!confirm('Archive this report? It will be hidden but an admin can restore it.')) return
    const { data } = await supabase.auth.getUser()
    const archived_by = data?.user?.id || null
    await supabase.from('incidents')
      .update({ archived: true, archived_at: new Date().toISOString(), archived_by })
      .eq('id', id)
    refetch()
  }

  const recent = incidents.slice(0, 5)

  return (
    <div className="max-w-5xl mx-auto animate-fade-in-up">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-2xl font-bold text-white">Dashboard</h1>
            <p className="text-[#B0B0B0] text-sm mt-1">
              Welcome back,{' '}
              <span className="text-[#F5F5F5]">
                {profile?.full_name || profile?.email}
              </span>
            </p>
          </div>
          <Link to="/submit" className="btn-primary flex items-center gap-2">
            <span className="text-lg leading-none">+</span>
            New Report
          </Link>
        </div>

        {/* Stats */}
        {error && (
          <div className="mb-4 p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-red-400 text-sm">
            {error}
          </div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <StatCard label="Total Reports" value={stats.total} icon={Icons.clipboard} color="red" />
          <StatCard label="Pending" value={stats.pending} icon={Icons.clock} color="amber" />
          <StatCard label="In Review" value={stats.inReview} icon={Icons.search} color="bluegray" />
          <StatCard label="Resolved" value={stats.resolved} icon={Icons.check} color="green" />
        </div>

        {/* Recent reports */}
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-white">Recent Reports</h2>
            <Link to="/my-incidents" className="text-sm text-[#F2B8B5] hover:text-[#F4CBC6] transition-colors">
              View all
            </Link>
          </div>

          {loading ? (
            <div className="space-y-3">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="card p-5 h-28 skeleton" />
              ))}
            </div>
          ) : recent.length === 0 ? (
            <div className="card p-12 text-center">
              <div className="text-5xl mb-4"></div>
              <p className="text-[#E8DFDA] font-medium">No reports yet</p>
              <p className="text-[#9E9E9E] text-sm mt-1 mb-5">Submit your first incident report</p>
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
    </div>
  )
}




