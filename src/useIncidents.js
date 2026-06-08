import { useState, useEffect, useCallback } from 'react'
import { supabase } from './supabase.js'

export function useIncidents(filters = {}, options = {}) {
  // Default: include archived, but cap rows to avoid huge downloads that freeze the tab.
  const {
    includeArchived = true,
    onlyArchived = false,
    page = 1,
    limit = 200, // sensible ceiling for dashboards
  } = options

  const [incidents, setIncidents] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [total, setTotal] = useState(0)

  const fetchIncidents = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const safeLimit = Math.max(1, Math.min(Number(limit) || 200, 1000))
      const currentPage = Math.max(1, Number(page) || 1)
      const from = (currentPage - 1) * safeLimit
      const to = from + safeLimit - 1

      let query = supabase
        .from('incidents')
        .select(`
          *,
          users:users!incidents_user_id_fkey(email, full_name, phone, avatar_url),
          archived_by_user:users!incidents_archived_by_fkey(full_name, email, avatar_url)
        `, { count: 'exact' })

      if (filters.user_id) {
        query = query.eq('user_id', filters.user_id)
      }

      if (filters.status) query = query.eq('status', filters.status)
      if (filters.exclude_statuses?.length) {
        const values = filters.exclude_statuses
          .map(value => String(value || '').trim())
          .filter(Boolean)
        if (values.length === 1) {
          query = query.neq('status', values[0])
        } else if (values.length > 1) {
          query = query.not('status', 'in', `(${values.join(',')})`)
        }
      }
      if (filters.priority) query = query.eq('priority', filters.priority)
      if (filters.incident_type) query = query.eq('incident_type', filters.incident_type)
      if (filters.search) {
        query = query.or(`title.ilike.%${filters.search}%,description.ilike.%${filters.search}%,location.ilike.%${filters.search}%`)
      }

      if (onlyArchived) {
        query = query.eq('archived', true)
      } else if (!includeArchived) {
        // Include rows where archived is false or still null (from pre-migration data)
        query = query.or('archived.is.false,archived.is.null')
      }

      const { data, error, count } = await query
        .order('created_at', { ascending: false })
        .range(from, to)

      if (error) throw error
      setIncidents(data || [])
      setTotal(typeof count === 'number' ? count : data?.length ?? 0)
    } catch (err) {
      setIncidents([])
      setTotal(0)
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [JSON.stringify(filters), includeArchived, onlyArchived, page, limit])

  useEffect(() => {
    fetchIncidents()
  }, [fetchIncidents])

  useEffect(() => {
    const channel = supabase
      .channel(`incidents-feed-${Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'incidents' },
        () => {
          fetchIncidents()
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [fetchIncidents])

  return { incidents, loading, error, total, refetch: fetchIncidents }
}

export function useIncident(id) {
  const [incident, setIncident] = useState(null)
  const [updates, setUpdates] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!id) return
    async function fetch() {
      const [{ data: inc }, { data: upd }] = await Promise.all([
        supabase.from('incidents').select(`
          *,
          users:users!incidents_user_id_fkey(email, full_name, phone, avatar_url),
          archived_by_user:users!incidents_archived_by_fkey(full_name, email, avatar_url)
        `).eq('id', id).single(),
        supabase.from('incident_updates').select('*').eq('incident_id', id).order('created_at', { ascending: false })
      ])
      setIncident(inc)
      setUpdates(upd || [])
      setLoading(false)
    }
    fetch()
  }, [id])

  return { incident, updates, loading }
}
