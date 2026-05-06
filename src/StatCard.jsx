export default function StatCard({ label, value, icon, color = 'red', trend }) {
  const colors = {
    red:       'from-[#C62828]/25 to-[#C62828]/5 border-[#C62828]/40 text-[#F2B8B5]',
    amber:     'from-[#F9A825]/25 to-[#F9A825]/5 border-[#F9A825]/35 text-[#F9E06A]',
    bluegray:  'from-[#455A64]/25 to-[#455A64]/5 border-[#455A64]/35 text-[#C5D1D8]',
    green:     'from-[#2E7D32]/25 to-[#2E7D32]/5 border-[#2E7D32]/35 text-[#B8E6C2]',
    neutral:   'from-[#1E1E1E]/25 to-[#1E1E1E]/5 border-[#1E1E1E]/40 text-[#B0B0B0]',
  }

  return (
    <div className={`card p-6 bg-gradient-to-br ${colors[color]} border`}>
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm text-[#B0B0B0] font-medium mb-1">{label}</p>
          <p className="text-3xl font-bold text-[#F5F5F5]">{value ?? '-'}</p>
          {trend && <p className="text-xs text-[#9E9E9E] mt-1.5">{trend}</p>}
        </div>
        {icon && <div className="text-2xl opacity-80">{icon}</div>}
      </div>
    </div>
  )
}
