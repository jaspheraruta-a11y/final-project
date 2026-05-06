import AdminIncidents from './AdminIncidents.jsx'

export default function AdminResolvedIncidents() {
  return (
    <AdminIncidents
      forcedStatus="resolved"
      titleOverride="Resolved Incident Reports"
      descriptionOverride="Completed reports automatically move here once marked resolved."
    />
  )
}
