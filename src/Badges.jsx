export function StatusBadge({ status }) {
  const config = {
    pending:   { bg: 'bg-[#455A64]/18 border border-[#455A64]/35 text-[#C5D1D8]', dot: 'bg-[#6C7C87]',  label: 'Pending' },
    in_review:{ bg: 'bg-[#F9A825]/20 border border-[#F9A825]/35 text-[#F9E06A]', dot: 'bg-[#F9E06A]',  label: 'In Review' },
    resolved: { bg: 'bg-[#2E7D32]/20 border border-[#2E7D32]/35 text-[#B8E6C2]', dot: 'bg-[#61C27D]',  label: 'Resolved' },
    blocked:  { bg: 'bg-[#C62828]/18 border border-[#C62828]/35 text-[#F2B8B5]', dot: 'bg-[#e35c52]',  label: 'Blocked' },
  }
  const c = config[status] || config.pending
  return (
    <span className={`status-badge ${c.bg}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${c.dot}`} />
      {c.label}
    </span>
  )
}

export function PriorityBadge({ priority }) {
  const config = {
    low:      { bg: 'bg-[#1E1E1E]/70 text-[#F5F5F5]',  label: 'Low' },
    medium:   { bg: 'bg-[#F9A825]/20 text-[#F9E06A]',  label: 'Medium' },
    high:     { bg: 'bg-[#455A64]/25 text-[#C5D1D8]',   label: 'High' },
    critical: { bg: 'bg-[#C62828]/18 text-[#F2B8B5]',   label: 'Critical' },
  }
  const c = config[priority] || config.low
  return (
    <span className={`priority-badge ${c.bg}`}>
      {c.label}
    </span>
  )
}

export function IncidentTypeBadge({ type }) {
  const raw = (type || '').toString()
  const normalized = raw.toLowerCase().replace(/[^a-z]/g, '')
  const labels = {
    safety: 'Safety',
    security: 'Security',
    maintenance: 'Maintenance',
    environmental: 'Environmental',
    other: 'Other',
  }
  const styles = {
    safety: { bg: 'bg-[#C62828]/15 border-[#C62828]/40', text: 'text-[#F2B8B5]', dot: 'bg-[#C62828]' },
    security: { bg: 'bg-[#455A64]/20 border-[#455A64]/40', text: 'text-[#C5D1D8]', dot: 'bg-[#455A64]' },
    maintenance: { bg: 'bg-[#F9A825]/18 border-[#F9A825]/35', text: 'text-[#F9E06A]', dot: 'bg-[#F9A825]' },
    environmental: { bg: 'bg-[#2E7D32]/18 border-[#2E7D32]/35', text: 'text-[#B8E6C2]', dot: 'bg-[#2E7D32]' },
    other: { bg: 'bg-[#1E1E1E]/60 border-[#1E1E1E]/80', text: 'text-[#E8DFDA]', dot: 'bg-[#9E9E9E]' },
  }
  const style = styles[normalized] || styles.other
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs border ${style.bg} ${style.text}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
      {labels[normalized] || raw || 'Unlabeled'}
    </span>
  )
}
