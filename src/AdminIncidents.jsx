import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import IncidentCard from './IncidentCard.jsx'
import { useIncidents } from './useIncidents.js'
import { supabase } from './supabase.js'
import { useAuth } from './AuthContext.jsx'

const STATUSES = ['', 'pending', 'in_review', 'resolved', 'blocked']
const PRIORITIES = ['', 'low', 'medium', 'high', 'critical']
const TYPES = ['', 'safety', 'security', 'maintenance', 'environmental', 'other']

export default function AdminIncidents({
  archivedMode = false,
  forcedStatus = '',
  titleOverride = '',
  descriptionOverride = '',
}) {
  const { hasPermission } = useAuth()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [priority, setPriority] = useState('')
  const [incidentType, setIncidentType] = useState('')
  const [userId, setUserId] = useState('')
  const location = useLocation()
  const canArchiveReports = hasPermission('can_archive_reports')
  const canExportReports = hasPermission('can_export_reports')

  // Allow linking from User Management page to see incidents for one specific user
  useEffect(() => {
    const params = new URLSearchParams(location.search)
    const idFromQuery = params.get('userId') || ''
    const statusFromQuery = params.get('status') || ''
    const priorityFromQuery = params.get('priority') || ''
    const typeFromQuery = params.get('type') || ''

    setUserId(idFromQuery)
    setPriority(priorityFromQuery)
    setIncidentType(typeFromQuery)

    if (!forcedStatus) {
      setStatus(statusFromQuery)
    }
  }, [location.search, forcedStatus])

  const filters = {
    ...(search && { search }),
    ...((forcedStatus || status) && { status: forcedStatus || status }),
    ...(!archivedMode && !forcedStatus && { exclude_statuses: ['resolved'] }),
    ...(priority && { priority }),
    ...(incidentType && { incident_type: incidentType }),
    ...(userId && { user_id: userId }),
  }

  const { incidents, loading, error, total, refetch } = useIncidents(
    filters,
    {
      includeArchived: false,
      onlyArchived: archivedMode,
      limit: 200,
    }
  )

  const escapeHtml = value =>
    (value || '')
      .toString()
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')

  const formatDate = value => {
    try {
      return value ? new Date(value).toLocaleDateString() : '-'
    } catch (err) {
      return '-'
    }
  }

  const buildFilterSummary = () => {
    const parts = []
    if (search) parts.push(`Search: "${search}"`)
    if (forcedStatus || status) parts.push(`Status: ${forcedStatus || status}`)
    if (priority) parts.push(`Priority: ${priority}`)
    if (incidentType) parts.push(`Type: ${incidentType}`)
    if (userId) parts.push(`User ID: ${userId}`)
    parts.push(`Archive: ${archivedMode ? 'archived only' : 'active only'}`)
    return parts.length ? parts.join(' - ') : 'All incidents (no filters applied)'
  }

  function handleDownloadPdf() {
    if (typeof window === 'undefined') return

    const logoUrl = `${window.location.origin}/barangay-logo.png`

    const rowsHtml = incidents.length
      ? incidents
          .map((incident, idx) => `
            <tr>
              <td>${idx + 1}</td>
              <td>${escapeHtml(incident.title || 'Untitled')}</td>
              <td>${escapeHtml(incident.incident_type || '-')}</td>
              <td>${escapeHtml(incident.status || '-')}</td>
              <td>${escapeHtml(incident.priority || '-')}</td>
              <td>${escapeHtml(
                incident.users?.full_name || incident.users?.email || 'Unknown reporter'
              )}</td>
              <td>${escapeHtml(formatDate(incident.created_at || incident.date))}</td>
            </tr>
          `)
          .join('')
      : '<tr><td colspan="7" style="padding:14px;text-align:center;color:#475569;font-size:12px;">No incidents found for the current filters.</td></tr>'

    const reportHtml = `<!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>${escapeHtml(pageTitle)}</title>
          <style>
            body { font-family: 'Inter', system-ui, -apple-system, sans-serif; margin: 24px; color: #0f172a; }
            .header { display: flex; align-items: center; gap: 16px; margin-bottom: 18px; padding-bottom: 14px; border-bottom: 2px solid #e2e8f0; }
            .logo-wrap { width: 72px; height: 72px; border-radius: 16px; overflow: hidden; border: 1px solid #cbd5e1; background: #fff; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
            .logo { width: 100%; height: 100%; object-fit: cover; }
            .header-copy { flex: 1; min-width: 0; }
            .eyebrow { margin: 0 0 4px; font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; color: #64748b; }
            h1 { margin: 0 0 6px; font-size: 22px; }
            .meta { color: #475569; font-size: 12px; margin-bottom: 8px; }
            table { width: 100%; border-collapse: collapse; font-size: 11px; }
            th { background: #0f172a; color: #e2e8f0; text-align: left; padding: 8px 10px; }
            td { border-bottom: 1px solid #e2e8f0; padding: 8px 10px; }
            tr:nth-child(even) td { background: #f8fafc; }
            .footer { margin-top: 12px; font-size: 11px; color: #475569; }
          </style>
        </head>
        <body>
          <div class="header">
            <div class="logo-wrap">
              <img src="${logoUrl}" alt="Barangay logo" class="logo" />
            </div>
            <div class="header-copy">
              <p class="eyebrow">Barangay Incident Management</p>
              <h1>${escapeHtml(pageTitle)}</h1>
              <div class="meta">Generated: ${new Date().toLocaleString()}</div>
            </div>
          </div>
          <div class="meta">Filters: ${escapeHtml(buildFilterSummary())}</div>
          <div class="meta">Total rows: ${incidents.length}</div>
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Title</th>
                <th>Type</th>
                <th>Status</th>
                <th>Priority</th>
                <th>Reporter</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>
          <div class="footer">Tip: In the print dialog, choose "Save as PDF" to download.</div>
          <script>
            window.onload = () => {
              window.focus();
              window.print();
              setTimeout(() => window.close(), 400);
            };
          </script>
        </body>
      </html>`

    const printWindow = window.open('', '_blank', 'width=1100,height=720')
    if (!printWindow) {
      alert('Please allow pop-ups to download the PDF report.')
      return
    }
    printWindow.document.write(reportHtml)
    printWindow.document.close()
  }

  async function handleArchive(id) {
    if (!confirm('Archive this incident? You can restore it later.')) return
    const { data } = await supabase.auth.getUser()
    const archived_by = data?.user?.id || null
    await supabase.from('incidents')
      .update({ archived: true, archived_at: new Date().toISOString(), archived_by })
      .eq('id', id)
    refetch()
  }

  async function handleRestore(id) {
    if (!confirm('Restore this archived incident?')) return
    await supabase.from('incidents')
      .update({ archived: false, archived_at: null, archived_by: null })
      .eq('id', id)
    refetch()
  }

  function clearFilters() {
    setSearch('')
    setStatus('')
    setPriority('')
    setIncidentType('')
    setUserId('')
  }

  const hasFilters = search || status || priority || incidentType || userId
  const pageTitle = titleOverride || (
    archivedMode
      ? 'Archived Incident Reports'
      : forcedStatus === 'pending'
        ? 'Pending Incident Reports'
        : forcedStatus === 'resolved'
          ? 'Resolved Incident Reports'
          : 'All Incident Reports'
  )
  const pageDescription = descriptionOverride || (
    archivedMode
      ? `Showing ${incidents.length} of ${total} archived reports`
      : forcedStatus === 'pending'
        ? `Showing ${incidents.length} of ${total} pending reports`
        : forcedStatus === 'resolved'
          ? `Showing ${incidents.length} of ${total} resolved reports`
          : `Showing ${incidents.length} of ${total} open reports`
  )
  const emptyTitle = archivedMode
    ? 'No archived incidents found'
    : forcedStatus === 'pending'
      ? 'No pending incidents found'
      : forcedStatus === 'resolved'
        ? 'No resolved incidents found'
        : 'No open incidents found'
  const emptyDescription = archivedMode
    ? 'Archived reports will appear here once incidents are archived.'
    : forcedStatus === 'resolved'
      ? 'Resolved reports will appear here once incidents are completed.'
      : 'Try adjusting your search or filters.'
  const pdfTitle = `${pageTitle} PDF`
  const pageLinks = [
    { to: '/admin/incidents', label: 'Open reports', active: !archivedMode && !forcedStatus },
    { to: '/admin/incidents/pending', label: 'Pending', active: forcedStatus === 'pending' },
    { to: '/admin/incidents/resolved', label: 'Resolved', active: forcedStatus === 'resolved' },
    { to: '/admin/archive', label: 'Archive', active: archivedMode },
  ]

  return (
    <div className="max-w-5xl mx-auto">
        <div className="mb-7 flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-2xl font-bold text-white">{pageTitle}</h1>
            <p className="text-[#B0B0B0] text-sm mt-1">
              {pageDescription}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {pageLinks.map(item => (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`px-3 py-2 rounded-xl text-xs font-medium transition-colors ${
                    item.active
                      ? 'bg-[#C62828]/18 text-[#F4CBC6] border border-[#C62828]/30'
                      : 'bg-[#1E1E1E]/70 text-[#B0B0B0] border border-[#1E1E1E] hover:text-white'
                  }`}
                >
                  {item.label}
                </Link>
              ))}
            </div>
            <button
              onClick={handleDownloadPdf}
              disabled={!canExportReports}
              className="btn-secondary text-xs px-4 py-2 flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span>{pdfTitle}</span>
            </button>
          </div>
        </div>

        {/* Search + Filters */}
        <div className="card p-5 mb-6 space-y-4">
          <div className="relative">
            <div className="absolute inset-y-0 left-3.5 flex items-center pointer-events-none">
              <svg className="w-4 h-4 text-[#9E9E9E]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
            <input className="input-field pl-10" placeholder="Search by title, description, location..."
              value={search} onChange={e => setSearch(e.target.value)} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {!forcedStatus && (
              <div>
                <label className="label text-xs">Status</label>
                <select className="input-field text-sm" value={status} onChange={e => setStatus(e.target.value)}>
                  <option value="" className="bg-[#1E1E1E]">
                    {archivedMode ? 'All statuses' : 'Open statuses'}
                  </option>
                  {STATUSES.filter(Boolean).map(s => (
                    <option key={s} value={s} className="bg-[#1E1E1E] capitalize">{s.replace('_', ' ')}</option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="label text-xs">Priority</label>
              <select className="input-field text-sm" value={priority} onChange={e => setPriority(e.target.value)}>
                <option value="" className="bg-[#1E1E1E]">All priorities</option>
                {PRIORITIES.filter(Boolean).map(p => (
                  <option key={p} value={p} className="bg-[#1E1E1E] capitalize">{p}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label text-xs">Type</label>
              <select className="input-field text-sm" value={incidentType} onChange={e => setIncidentType(e.target.value)}>
                <option value="" className="bg-[#1E1E1E]">All types</option>
                {TYPES.filter(Boolean).map(t => (
                  <option key={t} value={t} className="bg-[#1E1E1E] capitalize">{t}</option>
                ))}
              </select>
            </div>
          </div>

          {hasFilters && (
            <button onClick={clearFilters} className="text-xs text-[#B0B0B0] hover:text-white transition-colors">
              Clear filters
            </button>
          )}
        </div>

        {/* List */}
        {error && (
          <div className="mb-4 p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-red-400 text-sm">
            {error}
          </div>
        )}
        {loading ? (
          <div className="space-y-3">
            {[...Array(5)].map((_, i) => <div key={i} className="card p-5 h-28 skeleton" />)}
          </div>
        ) : incidents.length === 0 ? (
          <div className="card p-12 text-center">
            <p className="text-[#E8DFDA] font-medium">{emptyTitle}</p>
            <p className="text-[#9E9E9E] text-sm mt-1">{emptyDescription}</p>
          </div>
        ) : (
          <div className="space-y-3">
            {incidents.map(incident => (
              <IncidentCard
                key={incident.id}
                incident={incident}
                isAdmin
                onArchive={canArchiveReports ? handleArchive : undefined}
                onRestore={canArchiveReports ? handleRestore : undefined}
              />
            ))}
          </div>
        )}
    </div>
  )
}



