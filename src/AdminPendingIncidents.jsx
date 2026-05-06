import AdminIncidents from './AdminIncidents.jsx'

export default function AdminPendingIncidents() {
  return (
    <AdminIncidents
      forcedStatus="pending"
      titleOverride="Pending Incident Reports"
      descriptionOverride="Newly submitted reports waiting for review."
    />
  )
}
