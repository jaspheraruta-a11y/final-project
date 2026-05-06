import { useParams, useNavigate } from 'react-router-dom'
import IncidentForm from './IncidentForm.jsx'
import { useIncident } from './useIncidents.js'

export default function EditIncident() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { incident, loading } = useIncident(id)

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <div className="w-8 h-8 border-2 border-[#C62828] border-t-transparent rounded-full animate-spin" />
    </div>
  )

  if (!incident || incident.status !== 'pending') {
    return (
      <div className="max-w-md mx-auto text-center py-20">
        <p className="text-white font-medium">Cannot edit this report</p>
        <p className="text-[#B0B0B0] text-sm mt-1">Only pending reports can be edited</p>
        <button onClick={() => navigate(-1)} className="btn-secondary mt-5">Go back</button>
      </div>
    )
  }

  return (
    <div className="max-w-3xl mx-auto animate-fade-in-up">
        <div className="mb-7">
          <button onClick={() => navigate(-1)} className="text-[#B0B0B0] hover:text-white text-sm flex items-center gap-1 mb-4 transition-colors">
            Back
          </button>
          <h1 className="text-2xl font-bold text-white">Edit Report</h1>
          <p className="text-[#B0B0B0] text-sm mt-1">Update your incident report details</p>
        </div>

        <div className="card p-7">
          <IncidentForm
            initial={incident}
            onSuccess={() => navigate('/my-incidents')}
            submitLabel="Save Changes"
          />
        </div>
    </div>
  )
}


