import { useState } from 'react'
import IncidentCard from './IncidentCard.jsx'
import { useIncidents } from './useIncidents.js'
import { supabase } from './supabase.js'
import { useAuth } from './AuthContext.jsx'

const STATUS_FILTERS = ['all', 'pending', 'in_review', 'resolved']
const ARCHIVE_FILTERS = ['all', 'active', 'archived']

export default function MyIncidents() {
  const { profile, loading: authLoading } = useAuth()
  const [activeStatus, setActiveStatus] = useState('all')
  const [archiveFilter, setArchiveFilter] = useState('all')
  const [search, setSearch] = useState('')

  const filters = {
    ...(profile?.id ? { user_id: profile.id } : {}),
    ...(activeStatus !== 'all' ? { status: activeStatus } : {}),
    ...(search ? { search } : {}),
  }

  const { incidents, loading, error, refetch } = useIncidents(filters, {
    includeArchived: archiveFilter === 'all',
    onlyArchived: archiveFilter === 'archived',
  })

  async function handleArchive(id) {
    if (!confirm('Archive this report? It will be hidden but an admin can restore it.')) return
    const { data } = await supabase.auth.getUser()
    const archived_by = data?.user?.id || null
    await supabase.from('incidents')
      .update({ archived: true, archived_at: new Date().toISOString(), archived_by })
      .eq('id', id)
    refetch()
  }

  return (
    <div className="max-w-4xl mx-auto animate-fade-in-up">
        <div className="mb-7">
          <h1 className="text-2xl font-bold text-white">My Reports</h1>
          <p className="text-[#B0B0B0] text-sm mt-1">All your submitted incident reports</p>
        </div>

        {/* Search + filters */}
        <div className="card p-4 mb-6 space-y-3">
          <div className="relative">
            <div className="absolute inset-y-0 left-3.5 flex items-center pointer-events-none">
              <svg className="w-4 h-4 text-[#9E9E9E]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
            <input
              className="input-field pl-10"
              placeholder="Search by title, description, location..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {STATUS_FILTERS.map(s => (
              <button key={s} onClick={() => setActiveStatus(s)}
                className={`px-4 py-2 rounded-xl text-sm font-medium transition-all capitalize ${
                  activeStatus === s
                    ? 'bg-[#C62828]/20 text-[#F2B8B5] border border-[#C62828]/30'
                    : 'bg-[#1E1E1E]/60 text-[#B0B0B0] border border-[#455A64]/55 hover:border-[#455A64]'
                }`}>
                {s === 'in_review' ? 'In Review' : s === 'all' ? 'All' : s.charAt(0).toUpperCase() + s.slice(1)}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            {ARCHIVE_FILTERS.map(a => (
              <button key={a} onClick={() => setArchiveFilter(a)}
                className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${
                  archiveFilter === a
                    ? 'bg-[#2E7D32]/25 text-[#C1ECCF] border border-[#2E7D32]/35'
                    : 'bg-[#1E1E1E]/60 text-[#B0B0B0] border border-[#455A64]/55 hover:border-[#455A64]'
                }`}>
                {a === 'all' ? 'Active + Archived' : a.charAt(0).toUpperCase() + a.slice(1)}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-red-400 text-sm">
            {error}
          </div>
        )}

        {loading || authLoading ? (
          <div className="space-y-3">
            {[...Array(4)].map((_, i) => <div key={i} className="card p-5 h-28 skeleton" />)}
          </div>
        ) : incidents.length === 0 ? (
          <div className="card p-12 text-center">
            <p className="text-[#E8DFDA] font-medium">No reports found</p>
            <p className="text-[#9E9E9E] text-sm mt-1">
              {activeStatus !== 'all' ? 'Try a different filter' : 'Submit your first report'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {incidents.map(incident => (
              <IncidentCard key={incident.id} incident={incident} onArchive={handleArchive} />
            ))}
          </div>
        )}
    </div>
  )
}



