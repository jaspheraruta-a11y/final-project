import express from 'express'
import cors from 'cors'
import 'dotenv/config'
import { createClient } from '@supabase/supabase-js'

const app = express()
const port = process.env.PORT || 3000

app.use(cors())
app.use(express.json())

const supabaseUrl = process.env.SUPABASE_URL
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!supabaseUrl || !supabaseServiceRoleKey) {
  console.warn(
    'Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables. ' +
    'Backend will not be able to talk to Supabase until these are set.'
  )
}

const supabase =
  supabaseUrl && supabaseServiceRoleKey
    ? createClient(supabaseUrl, supabaseServiceRoleKey)
    : null

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'incidentiq-backend' })
})

// Example: fetch all incidents (admin-style)
app.get('/api/incidents', async (_req, res) => {
  if (!supabase) {
    return res.status(500).json({ error: 'Supabase is not configured on the backend' })
  }

  try {
    const { data, error } = await supabase
      .from('incidents')
      .select('*, users:users!incidents_user_id_fkey(email)')
      .order('created_at', { ascending: false })

    if (error) throw error
    res.json(data ?? [])
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'Failed to fetch incidents' })
  }
})

app.listen(port, () => {
  console.log(`Backend API running on http://localhost:${port}`)
})