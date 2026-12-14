import { AlertCircle, BarChart3, BellRing, FileText, TrendingUp } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

const trendData = [
  { name: 'Mon', reports: 18 },
  { name: 'Tue', reports: 24 },
  { name: 'Wed', reports: 30 },
  { name: 'Thu', reports: 22 },
  { name: 'Fri', reports: 38 },
  { name: 'Sat', reports: 42 },
  { name: 'Sun', reports: 34 },
]

const severityData = [
  { name: 'Critical', value: 6 },
  { name: 'High', value: 11 },
  { name: 'Moderate', value: 18 },
  { name: 'Low', value: 14 },
]

const alertFeed = [
  { title: 'North river route', detail: 'Flood warnings remain active for a secondary access corridor.', time: '2 min ago' },
  { title: 'Hospital capacity', detail: 'Mercy General reports only 14 beds remaining in trauma intake.', time: '8 min ago' },
  { title: 'Vehicle dispatch', detail: 'RV-204 has reached the assigned route checkpoint.', time: '15 min ago' },
]

export function AnalyticsPage() {
  return (
    <div className="space-y-6">
      <div className="app-panel rounded-2xl p-5">
        <div className="eyebrow">Command metrics</div>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">Analytics & reports</h2>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div className="app-panel rounded-2xl p-4">
          <div className="eyebrow">Incident volume</div>
          <div className="mt-3 text-3xl font-semibold text-slate-900">349</div>
          <div className="mt-2 text-sm text-emerald-700">+12.4% vs last week</div>
        </div>
        <div className="app-panel rounded-2xl p-4">
          <div className="eyebrow">Avg response time</div>
          <div className="mt-3 text-3xl font-semibold text-slate-900">11m</div>
          <div className="mt-2 text-sm text-cyan-700">+2m improvement</div>
        </div>
        <div className="app-panel rounded-2xl p-4">
          <div className="eyebrow">Critical incidents</div>
          <div className="mt-3 text-3xl font-semibold text-slate-900">22</div>
          <div className="mt-2 text-sm text-red-700">5 under active review</div>
        </div>
        <div className="app-panel rounded-2xl p-4">
          <div className="eyebrow">Verified routes</div>
          <div className="mt-3 text-3xl font-semibold text-slate-900">184</div>
          <div className="mt-2 text-sm text-amber-700">6 flagged for review</div>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <div className="app-panel rounded-2xl p-5">
          <div className="mb-4 flex items-center gap-2 text-lg font-semibold text-slate-900">
            <TrendingUp className="h-5 w-5 text-cyan-600" />
            Reports received over time
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trendData}>
                <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" />
                <XAxis dataKey="name" stroke="#64748b" />
                <YAxis stroke="#64748b" />
                <Tooltip />
                <Bar dataKey="reports" fill="#1bb6d8" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="app-panel rounded-2xl p-5">
          <div className="mb-4 flex items-center gap-2 text-lg font-semibold text-slate-900">
            <BarChart3 className="h-5 w-5 text-cyan-600" />
            Severity distribution
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={severityData} layout="vertical" margin={{ left: 12 }}>
                <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" />
                <XAxis type="number" stroke="#64748b" />
                <YAxis dataKey="name" type="category" width={80} stroke="#64748b" />
                <Tooltip />
                <Bar dataKey="value" fill="#0f4f73" radius={[0, 8, 8, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        <div className="app-panel rounded-2xl p-5">
          <div className="mb-4 flex items-center gap-2 text-lg font-semibold text-slate-900">
            <BellRing className="h-5 w-5 text-amber-600" />
            Recent alerts
          </div>
          <div className="space-y-3">
            {alertFeed.map((alert) => (
              <div key={alert.title} className="flex gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3">
                <div className="mt-1 flex h-8 w-8 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                  <AlertCircle className="h-4 w-4" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between gap-4">
                    <div className="font-medium text-slate-800">{alert.title}</div>
                    <span className="text-[11px] uppercase tracking-[0.18em] text-slate-400">{alert.time}</span>
                  </div>
                  <div className="mt-1 text-sm text-slate-600">{alert.detail}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="app-panel rounded-2xl p-5">
          <div className="mb-4 flex items-center gap-2 text-lg font-semibold text-slate-900">
            <FileText className="h-5 w-5 text-emerald-600" />
            Operational snapshot
          </div>
          <div className="space-y-3 text-sm text-slate-600">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-slate-500">Active incidents</div>
              <div className="mt-2 text-2xl font-semibold text-slate-900">17</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-slate-500">Vehicles assigned</div>
              <div className="mt-2 text-2xl font-semibold text-slate-900">9</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-slate-500">Routes checked</div>
              <div className="mt-2 text-2xl font-semibold text-slate-900">34</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
