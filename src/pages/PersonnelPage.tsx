import { MapPin, Phone, ShieldCheck, Users } from 'lucide-react'

const personnel = [
  {
    name: 'Aisha Nair',
    role: 'Rescue Lead',
    skill: 'Urban search & rescue',
    location: 'North Sector',
    availability: 'Available',
    status: 'Ready',
    phone: '•••• 2011',
  },
  {
    name: 'Rafael Chen',
    role: 'Medical Coordinator',
    skill: 'Trauma response',
    location: 'Harbor District',
    availability: 'On assignment',
    status: 'Assigned',
    phone: '•••• 1048',
  },
  {
    name: 'Marta Silva',
    role: 'Driver',
    skill: 'Heavy equipment transport',
    location: 'South Yard',
    availability: 'Available',
    status: 'Ready',
    phone: '•••• 5319',
  },
  {
    name: 'Dikshant Rao',
    role: 'Volunteer Coordinator',
    skill: 'Shelter support',
    location: 'Riverfront',
    availability: 'Limited',
    status: 'Standby',
    phone: '•••• 6672',
  },
]

export function PersonnelPage() {
  return (
    <div className="space-y-6">
      <div className="app-panel rounded-2xl p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="eyebrow">Operations</div>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">Personnel & resources</h2>
          </div>
          <div className="data-pill border border-emerald-200 bg-emerald-50 text-emerald-700">
            <span className="status-dot bg-emerald-500" />
            76 staff online
          </div>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.3fr_0.9fr]">
        <div className="app-panel rounded-2xl p-5">
          <div className="mb-4 flex items-center gap-2 text-lg font-semibold text-slate-900">
            <Users className="h-5 w-5 text-cyan-600" />
            Personnel availability
          </div>
          <div className="overflow-hidden rounded-2xl border border-slate-200">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-3">Name</th>
                  <th className="px-3 py-3">Role</th>
                  <th className="px-3 py-3">Location</th>
                  <th className="px-3 py-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {personnel.map((person) => (
                  <tr key={person.name} className="border-t border-slate-200">
                    <td className="px-3 py-3 font-medium text-slate-800">{person.name}</td>
                    <td className="px-3 py-3 text-slate-600">{person.role}</td>
                    <td className="px-3 py-3 text-slate-600">
                      <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5 text-slate-400" /> {person.location}</span>
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`inline-flex rounded-full px-2 py-1 text-[11px] font-semibold ${
                          person.status === 'Ready'
                            ? 'bg-emerald-50 text-emerald-700'
                            : person.status === 'Assigned'
                              ? 'bg-cyan-50 text-cyan-700'
                              : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {person.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="app-panel rounded-2xl p-5">
          <div className="mb-4 flex items-center gap-2 text-lg font-semibold text-slate-900">
            <ShieldCheck className="h-5 w-5 text-emerald-600" />
            Staffing summary
          </div>
          <div className="space-y-3">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-xs uppercase tracking-[0.18em] text-slate-400">Rescue personnel</div>
              <div className="mt-2 text-2xl font-semibold text-slate-900">46</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-xs uppercase tracking-[0.18em] text-slate-400">Medical staff</div>
              <div className="mt-2 text-2xl font-semibold text-slate-900">19</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-xs uppercase tracking-[0.18em] text-slate-400">Volunteers</div>
              <div className="mt-2 text-2xl font-semibold text-slate-900">21</div>
            </div>
          </div>
        </div>
      </div>

      <div className="app-panel rounded-2xl p-5">
        <div className="mb-4 flex items-center gap-2 text-lg font-semibold text-slate-900">
          <Phone className="h-5 w-5 text-cyan-600" />
          Sensitive contact view
        </div>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {personnel.map((person) => (
            <div key={`${person.name}-contact`} className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
              <div className="font-medium text-slate-800">{person.name}</div>
              <div className="mt-1 text-sm text-slate-500">{person.role}</div>
              <div className="mt-3 text-sm text-slate-600">{person.skill}</div>
              <div className="mt-3 text-xs uppercase tracking-[0.14em] text-slate-400">Contact</div>
              <div className="mt-1 text-sm font-medium text-slate-700">{person.phone}</div>
            </div>
          ))}
        </div>
        <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          Private contact details are restricted to authorized personnel and are not visible to public visitors.
        </div>
      </div>
    </div>
  )
}
