import { useNavigate } from 'react-router-dom'
import IncidentForm from './IncidentForm.jsx'

export default function SubmitIncident() {
  const navigate = useNavigate()

  return (
    <div className="max-w-3xl mx-auto animate-fade-in-up">
        <div className="mb-7">
          <h1 className="text-2xl font-bold text-white">Submit Incident Report</h1>
          <p className="text-[#B0B0B0] text-sm mt-1">Fill out the form below to report an incident</p>
        </div>

        <div className="card p-7">
          <IncidentForm
            onSuccess={() => navigate('/my-incidents')}
            submitLabel="Submit Report"
          />
        </div>
    </div>
  )
}



