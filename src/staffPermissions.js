import { ROLE_ADMIN, ROLE_OFFICER } from './roleHelpers.js'

export const STAFF_PERMISSION_FIELDS = [
  'can_view_users',
  'can_verify_users',
  'can_manage_incidents',
  'can_archive_reports',
  'can_manage_incident_map',
  'can_send_notifications',
  'can_export_reports',
  'can_manage_staff',
]

export const STAFF_PERMISSION_META = [
  {
    key: 'can_view_users',
    label: 'View user records',
    description: 'Open resident accounts and review submitted profile details.',
  },
  {
    key: 'can_verify_users',
    label: 'Verify residents',
    description: 'Approve residency documents and update verification status.',
  },
  {
    key: 'can_manage_incidents',
    label: 'Manage incidents',
    description: 'Review reports, change status, set priority, and add update notes.',
  },
  {
    key: 'can_archive_reports',
    label: 'Archive reports',
    description: 'Archive or restore incident reports after review.',
  },
  {
    key: 'can_manage_incident_map',
    label: 'Use routing map',
    description: 'Access the incident map and route planning tools.',
  },
  {
    key: 'can_send_notifications',
    label: 'Send notifications',
    description: 'Send follow-up notes or correction requests to residents.',
  },
  {
    key: 'can_export_reports',
    label: 'Export reports',
    description: 'Generate PDF exports or printable operational reports.',
  },
  {
    key: 'can_manage_staff',
    label: 'Manage staff access',
    description: 'Change staff roles, assignments, and permission checkboxes.',
  },
]

const EMPTY_STAFF_PERMISSIONS = Object.freeze({
  assignment_label: '',
  notes: '',
  can_view_users: false,
  can_verify_users: false,
  can_manage_incidents: false,
  can_archive_reports: false,
  can_manage_incident_map: false,
  can_send_notifications: false,
  can_export_reports: false,
  can_manage_staff: false,
})

const ADMIN_STAFF_PERMISSIONS = Object.freeze({
  assignment_label: 'Full administration',
  notes: '',
  can_view_users: true,
  can_verify_users: true,
  can_manage_incidents: true,
  can_archive_reports: true,
  can_manage_incident_map: true,
  can_send_notifications: true,
  can_export_reports: true,
  can_manage_staff: true,
})

export function getDefaultPermissionsForRole(role) {
  if (role === ROLE_ADMIN) return { ...ADMIN_STAFF_PERMISSIONS }
  if (role === ROLE_OFFICER) {
    return {
      ...EMPTY_STAFF_PERMISSIONS,
      assignment_label: 'Unassigned officer',
    }
  }
  return { ...EMPTY_STAFF_PERMISSIONS }
}

export function normalizeStaffPermissions(role, row = null) {
  const base = getDefaultPermissionsForRole(role)
  if (!row) return base

  const normalized = {
    ...base,
    assignment_label: row.assignment_label || base.assignment_label || '',
    notes: row.notes || '',
  }

  for (const key of STAFF_PERMISSION_FIELDS) {
    if (typeof row[key] === 'boolean') {
      normalized[key] = row[key]
    }
  }

  if (role === ROLE_ADMIN) {
    for (const key of STAFF_PERMISSION_FIELDS) {
      normalized[key] = true
    }
  }

  return normalized
}

export function buildPermissionPayload(userId, permissions) {
  const payload = {
    user_id: userId,
    assignment_label: permissions.assignment_label?.trim() || null,
    notes: permissions.notes?.trim() || null,
  }

  for (const key of STAFF_PERMISSION_FIELDS) {
    payload[key] = Boolean(permissions[key])
  }

  return payload
}

export function hasStaffPermission(role, permissions, key) {
  if (role === ROLE_ADMIN) return true
  if (role !== ROLE_OFFICER) return false
  return Boolean(permissions?.[key])
}
