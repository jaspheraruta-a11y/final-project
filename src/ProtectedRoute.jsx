import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from './AuthContext.jsx'
import { getHomeRouteForRole, isAdminRole } from './roleHelpers.js'

export default function ProtectedRoute({ children, role, permission, allowPending = false }) {
  const { user, profile, loading, hasPermission } = useAuth()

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

  if (!user) return <Navigate to="/login" replace />

  // Require barangay verification before accessing any protected route
  if (!allowPending && profile && !isAdminRole(profile.role) && profile.status && profile.status !== 'verified') {
    return <Navigate to="/profile" replace />
  }

  // Only enforce role-based access when we actually have a role loaded
  if (role && profile?.role) {
    const allowedRoles = Array.isArray(role) ? role : [role]
    if (!allowedRoles.includes(profile.role)) {
      return <Navigate to={getHomeRouteForRole(profile.role)} replace />
    }
  }

  if (permission && profile?.role) {
    const requiredPermissions = Array.isArray(permission) ? permission : [permission]
    const allowed = requiredPermissions.some(item => hasPermission(item))
    if (!allowed) {
      return <Navigate to={getHomeRouteForRole(profile.role)} replace />
    }
  }

  return children || <Outlet />
}
