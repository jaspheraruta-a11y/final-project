export const ROLE_USER = 'user'
export const ROLE_OFFICER = 'officer'
export const ROLE_ADMIN = 'admin'

export function isAdminRole(role) {
  return role === ROLE_ADMIN
}

export function isOfficerRole(role) {
  return role === ROLE_OFFICER
}

export function isOperationalRole(role) {
  return role === ROLE_ADMIN || role === ROLE_OFFICER
}

export function isResidentRole(role) {
  return !isOperationalRole(role)
}

export function getHomeRouteForRole(role) {
  return isOperationalRole(role) ? '/admin' : '/dashboard'
}

export function getRoleLabel(role) {
  if (role === ROLE_ADMIN) return 'Administrator'
  if (role === ROLE_OFFICER) return 'Officer'
  return 'Reporter'
}

export function getRoleBadgeLetter(role) {
  if (role === ROLE_ADMIN) return 'A'
  if (role === ROLE_OFFICER) return 'O'
  return 'R'
}
