import { Navigate } from 'react-router-dom'
import { useAuth } from './AuthContext.jsx'
import { getHomeRouteForRole, isAdminRole } from './roleHelpers.js'

export default function PublicEntryRoute({ children }) {
  const { user, profile, loading } = useAuth()

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-10 h-10 border-2 border-[#C62828] border-t-transparent rounded-full animate-spin" />
          <p className="text-[#B0B0B0] text-sm">Loading...</p>
        </div>
      </div>
    )
  }

  if (!user) return children

  const resolvedRole = profile?.role || user.user_metadata?.role || 'user'
  const isUnverifiedResident =
    !isAdminRole(resolvedRole) && profile?.status && profile.status !== 'verified'

  if (isUnverifiedResident) {
    return <Navigate to="/profile" replace />
  }

  return <Navigate to={getHomeRouteForRole(resolvedRole)} replace />
}
