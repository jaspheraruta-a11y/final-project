const displayValue = (value) => {
  if (value === undefined || value === null || value === '') return '—'
  return value
}

export default function ReviewSummary({ data }) {
  const personal = [
    ['Full name', `${data.firstName} ${data.middleName ? data.middleName + ' ' : ''}${data.lastName}${data.suffix ? ', ' + data.suffix : ''}`.trim()],
    ['Email', data.email],
    ['Mobile number', data.mobileNumber],
    ['Date of birth', data.dateOfBirth],
    ['Sex', data.sex],
    ['Civil status', data.civilStatus],
    ['Citizenship', data.citizenship],
  ]

  const address = [
    ['House / Street', data.houseStreetAddress],
    ['Purok / Sitio', data.purokSitio],
    ['Barangay', data.barangay],
    ['City / Municipality', data.cityMunicipality],
    ['Province', data.province],
    ['ZIP code', data.zipCode],
    ['Length of stay', data.lengthOfStay],
  ]

  const verification = [
    ['Resident type', data.residentType],
    ['Valid ID type', data.validIdType],
    ['Valid ID number', data.validIdNumber],
    ['Household number', data.householdNumber],
  ]

  return (
    <div className="space-y-4">
      <SummaryGroup title="Personal Information" rows={personal} />
      <SummaryGroup title="Address" rows={address} />
      <SummaryGroup title="Verification" rows={verification} />
      <div className="rounded-xl bg-white/5 border border-white/10 p-4 text-sm text-gray-300">
        <div className="flex items-center justify-between">
          <span>Password</span>
          <span className="font-semibold tracking-widest">••••••••</span>
        </div>
      </div>
    </div>
  )
}

function SummaryGroup({ title, rows }) {
  return (
    <div className="rounded-xl bg-white/5 border border-white/10 p-4">
      <div className="flex items-center justify-between mb-3">
        <p className="text-sm text-white font-semibold">{title}</p>
      </div>
      <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3 text-sm text-gray-300">
        {rows.map(([label, value]) => (
          <div key={label} className="space-y-0.5">
            <dt className="text-xs uppercase tracking-wide text-gray-400">{label}</dt>
            <dd className="text-white/90 font-medium">{displayValue(value)}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
