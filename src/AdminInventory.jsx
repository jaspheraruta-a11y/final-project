import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from './supabase.js'

function formatDate(value) {
  if (!value) return '-'
  return new Date(value).toLocaleDateString()
}

function formatTime(value) {
  if (!value) return '-'
  return new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function toInputDate(value) {
  const date = value ? new Date(value) : new Date()
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function isSameDay(value, selectedDate) {
  if (!value) return false
  return toInputDate(value) === selectedDate
}

function statusBadge(status) {
  return status === 'verified'
    ? 'bg-green-500/15 text-green-200 border-green-500/30'
    : 'bg-amber-400/15 text-amber-200 border-amber-400/30'
}

export default function AdminInventory() {
  const [users, setUsers] = useState([])
  const [updates, setUpdates] = useState([])
  const [emergencyCalls, setEmergencyCalls] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [selectedDate, setSelectedDate] = useState(() => toInputDate())

  useEffect(() => {
    loadActivityReport()
  }, [])

  async function loadActivityReport() {
    setLoading(true)
    setError('')
    try {
      const [
        { data: usersData, error: usersError },
        { data: updatesData, error: updatesError },
        { data: emergencyData, error: emergencyError },
      ] = await Promise.all([
        supabase
          .from('users')
          .select('id, email, full_name, role, status, created_at')
          .order('created_at', { ascending: false }),
        supabase
          .from('incident_updates')
          .select('id, created_at, message, incident_id')
          .order('created_at', { ascending: false }),
        supabase
          .from('emergency_call_logs')
          .select('id, created_at, phone_number_called, location, latitude, longitude, location_status, call_status, error_message, users:users!emergency_call_logs_user_id_fkey(full_name, email)')
          .order('created_at', { ascending: false }),
      ])

      if (usersError) throw usersError
      if (updatesError) throw updatesError
      if (emergencyError && emergencyError.code !== '42P01') throw emergencyError

      setUsers(usersData || [])
      setUpdates(updatesData || [])
      setEmergencyCalls(emergencyData || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const filteredUsers = useMemo(() => {
    const term = query.trim().toLowerCase()

    return users.filter(user => {
      const haystack = [
        user.full_name,
        user.email,
        user.role,
        user.status,
      ].join(' ').toLowerCase()

      const matchesQuery = haystack.includes(term)
      const matchesStatus = statusFilter === 'all' || (user.status || 'pending_verification') === statusFilter
      return matchesQuery && matchesStatus
    })
  }, [users, query, statusFilter])

  const createdTodayUsers = useMemo(
    () => users.filter(user => isSameDay(user.created_at, selectedDate)),
    [users, selectedDate]
  )

  const responsesOnDay = useMemo(
    () => updates.filter(update => isSameDay(update.created_at, selectedDate)),
    [updates, selectedDate]
  )

  const emergencyCallsOnDay = useMemo(
    () => emergencyCalls.filter(call => isSameDay(call.created_at, selectedDate)),
    [emergencyCalls, selectedDate]
  )

  const stats = useMemo(() => ({
    totalUsers: users.length,
    createdOnDay: createdTodayUsers.length,
    approvedUsers: users.filter(user => user.status === 'verified').length,
    responsesOnDay: responsesOnDay.length,
    emergencyCalls: emergencyCalls.length,
    emergencyOnDay: emergencyCallsOnDay.length,
  }), [users, createdTodayUsers, responsesOnDay, emergencyCalls, emergencyCallsOnDay])

  function handlePrint() {
    window.print()
  }

  return (
    <div className="max-w-7xl mx-auto animate-fade-in-up inventory-print-area">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between mb-8 no-print">
          <div>
            <h1 className="text-2xl font-bold text-white">User Activity Report</h1>
            <p className="text-[#B0B0B0] text-sm mt-1">
              View all user creation dates and times, current approved users, and daily response activity.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button onClick={loadActivityReport} className="btn-secondary" type="button">
              Reload
            </button>
            <button onClick={handlePrint} className="btn-primary" type="button">
              Print report
            </button>
          </div>
        </div>

        <div className="print-only hidden mb-6">
          <div className="border-b border-black/20 pb-4">
            <h1 className="text-2xl font-bold text-black">Barangay User Activity Report</h1>
            <p className="text-sm text-black/70">
              Report date: {formatDate(selectedDate)}
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-5 p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-red-300 text-sm no-print">
            {error}
          </div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
          <SummaryCard label="Total Users" value={stats.totalUsers} />
          <SummaryCard label="Created On Day" value={stats.createdOnDay} tone="blue" />
          <SummaryCard label="Approved Users" value={stats.approvedUsers} tone="green" />
          <SummaryCard label="Responses On Day" value={stats.responsesOnDay} tone="amber" />
          <SummaryCard label="Emergency Calls" value={stats.emergencyCalls} tone="red" />
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-[0.78fr_1.22fr] gap-6">
          <section className="card p-6">
            <div className="flex items-center justify-between mb-5 no-print">
              <div>
                <h2 className="text-lg font-semibold text-white">Daily Summary</h2>
                <p className="text-sm text-[#9E9E9E] mt-1">
                  Pick a date to see registrations and responses for that day.
                </p>
              </div>
            </div>

            <div className="no-print mb-5">
              <label className="label">Selected date</label>
              <input
                type="date"
                className="input-field"
                value={selectedDate}
                onChange={e => setSelectedDate(e.target.value)}
              />
            </div>

            <div className="space-y-4">
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <p className="text-sm text-[#9E9E9E]">User accounts created</p>
                <p className="mt-2 text-3xl font-bold text-white">{stats.createdOnDay}</p>
                <p className="mt-2 text-xs text-[#B0B0B0]">Based on account registration date for {formatDate(selectedDate)}</p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <p className="text-sm text-[#9E9E9E]">Responses recorded</p>
                <p className="mt-2 text-3xl font-bold text-white">{stats.responsesOnDay}</p>
                <p className="mt-2 text-xs text-[#B0B0B0]">Counted from incident update entries on {formatDate(selectedDate)}</p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <p className="text-sm text-[#9E9E9E]">Approved users</p>
                <p className="mt-2 text-3xl font-bold text-white">{stats.approvedUsers}</p>
                <p className="mt-2 text-xs text-[#B0B0B0]">Current total with verified status</p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <p className="text-sm text-[#9E9E9E]">Emergency calls on day</p>
                <p className="mt-2 text-3xl font-bold text-white">{stats.emergencyOnDay}</p>
                <p className="mt-2 text-xs text-[#B0B0B0]">Captured from hotline taps on {formatDate(selectedDate)}</p>
              </div>
            </div>

            <div className="mt-6">
              <h3 className="text-sm font-semibold text-white mb-3">Responses for selected day</h3>
              {responsesOnDay.length === 0 ? (
                <p className="text-sm text-[#9E9E9E]">No responses recorded on this date.</p>
              ) : (
                <div className="space-y-3">
                  {responsesOnDay.slice(0, 8).map(update => (
                    <div key={update.id} className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
                      <p className="text-sm text-white">{update.message}</p>
                      <p className="mt-1 text-xs text-[#9E9E9E]">
                        {formatDate(update.created_at)} at {formatTime(update.created_at)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-6">
              <h3 className="text-sm font-semibold text-white mb-3">Emergency calls for selected day</h3>
              {emergencyCallsOnDay.length === 0 ? (
                <p className="text-sm text-[#9E9E9E]">No emergency calls recorded on this date.</p>
              ) : (
                <div className="space-y-3">
                  {emergencyCallsOnDay.slice(0, 6).map(call => (
                    <div key={call.id} className="rounded-xl border border-red-500/20 bg-red-500/5 px-4 py-3">
                      <p className="text-sm font-medium text-white">
                        {call.users?.full_name || call.users?.email || 'Resident'} called {call.phone_number_called}
                      </p>
                      <p className="mt-1 text-xs text-[#F2B8B5]">
                        {call.location || call.error_message || 'Exact location unavailable'}
                      </p>
                      <p className="mt-1 text-xs text-[#9E9E9E]">
                        {formatDate(call.created_at)} at {formatTime(call.created_at)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          <section className="card p-6">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between mb-5 no-print">
              <div>
                <h2 className="text-lg font-semibold text-white">All Users</h2>
                <p className="text-sm text-[#9E9E9E] mt-1">
                  Shows who created an account and the exact date and time.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <input
                  className="input-field w-full md:w-60"
                  placeholder="Search name, email, role..."
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                />
                <select
                  className="input-field md:w-52"
                  value={statusFilter}
                  onChange={e => setStatusFilter(e.target.value)}
                >
                  <option value="all">All approval statuses</option>
                  <option value="verified">Approved</option>
                  <option value="pending_verification">Pending</option>
                </select>
              </div>
            </div>

            {loading ? (
              <div className="space-y-3">
                {[...Array(6)].map((_, index) => (
                  <div key={index} className="h-14 rounded-xl skeleton" />
                ))}
              </div>
            ) : filteredUsers.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-8 text-center text-sm text-[#B0B0B0]">
                No users found for the current filters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm inventory-table">
                  <thead>
                    <tr className="text-left text-[#9E9E9E] text-xs border-b border-[#1E1E1E]">
                      <th className="py-3 pr-4">User</th>
                      <th className="py-3 pr-4">Role</th>
                      <th className="py-3 pr-4">Approval</th>
                      <th className="py-3 pr-4">Created Date</th>
                      <th className="py-3 pr-4">Created Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E1E1E]/80">
                    {filteredUsers.map(user => (
                      <tr key={user.id}>
                        <td className="py-3 pr-4">
                          <div>
                            <p className="font-medium text-white">{user.full_name || 'Unnamed user'}</p>
                            <p className="text-xs text-[#9E9E9E] mt-1">{user.email}</p>
                          </div>
                        </td>
                        <td className="py-3 pr-4 text-[#E8DFDA] capitalize">{user.role || 'user'}</td>
                        <td className="py-3 pr-4">
                          <span className={`inline-flex px-2.5 py-1 rounded-lg text-[11px] font-semibold border capitalize ${statusBadge(user.status)}`}>
                            {String(user.status || 'pending_verification').replace('_', ' ')}
                          </span>
                        </td>
                        <td className="py-3 pr-4 text-[#F5F5F5]">{formatDate(user.created_at)}</td>
                        <td className="py-3 pr-4 text-[#B0B0B0]">{formatTime(user.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        <section className="card p-6 mt-6">
          <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between mb-5">
            <div>
              <h2 className="text-lg font-semibold text-white">Emergency Call History</h2>
              <p className="text-sm text-[#9E9E9E] mt-1">
                Every hotline tap is saved here with timestamp, caller, and exact location when available.
              </p>
            </div>
          </div>

          {loading ? (
            <div className="space-y-3">
              {[...Array(4)].map((_, index) => (
                <div key={index} className="h-16 rounded-xl skeleton" />
              ))}
            </div>
          ) : emergencyCalls.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-8 text-center text-sm text-[#B0B0B0]">
              No emergency calls have been logged yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm inventory-table">
                <thead>
                  <tr className="text-left text-[#9E9E9E] text-xs border-b border-[#1E1E1E]">
                    <th className="py-3 pr-4">Caller</th>
                    <th className="py-3 pr-4">Hotline</th>
                    <th className="py-3 pr-4">Location</th>
                    <th className="py-3 pr-4">Status</th>
                    <th className="py-3 pr-4">Date</th>
                    <th className="py-3 pr-4">Time</th>
                    <th className="py-3 pr-4">Map</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E1E1E]/80">
                  {emergencyCalls.map(call => {
                    return (
                      <tr key={call.id}>
                        <td className="py-3 pr-4">
                          <div>
                            <p className="font-medium text-white">{call.users?.full_name || 'Unnamed resident'}</p>
                            <p className="text-xs text-[#9E9E9E] mt-1">{call.users?.email || '-'}</p>
                          </div>
                        </td>
                        <td className="py-3 pr-4 text-[#F5F5F5]">{call.phone_number_called}</td>
                        <td className="py-3 pr-4">
                          <p className="text-[#E8DFDA] max-w-md">{call.location || call.error_message || 'Location unavailable'}</p>
                          {call.latitude && call.longitude && (
                            <p className="text-xs text-[#9E9E9E] mt-1">
                              {Number(call.latitude).toFixed(6)}, {Number(call.longitude).toFixed(6)}
                            </p>
                          )}
                        </td>
                        <td className="py-3 pr-4">
                          <span className="inline-flex px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-red-500/30 bg-red-500/10 text-red-200 capitalize">
                            {call.location_status === 'captured' ? call.call_status : call.location_status}
                          </span>
                        </td>
                        <td className="py-3 pr-4 text-[#F5F5F5]">{formatDate(call.created_at)}</td>
                        <td className="py-3 pr-4 text-[#B0B0B0]">{formatTime(call.created_at)}</td>
                        <td className="py-3 pr-4">
                          {call.latitude && call.longitude ? (
                            <Link
                              to={`/admin/map?incident=emergency-${call.id}`}
                              className="text-[#F2B8B5] hover:text-white"
                            >
                              Track inside system
                            </Link>
                          ) : (
                            <span className="text-[#6b7280]">-</span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
    </div>
  )
}

function SummaryCard({ label, value, tone = 'default' }) {
  const toneClass = {
    default: 'from-white/8 to-white/[0.03]',
    blue: 'from-sky-500/10 to-white/[0.03]',
    green: 'from-green-500/10 to-white/[0.03]',
    amber: 'from-amber-400/10 to-white/[0.03]',
    red: 'from-red-500/10 to-white/[0.03]',
  }[tone]

  return (
    <div className={`card p-5 bg-gradient-to-br ${toneClass}`}>
      <p className="text-sm text-[#9E9E9E]">{label}</p>
      <p className="mt-2 text-3xl font-bold text-white">{value}</p>
    </div>
  )
}
