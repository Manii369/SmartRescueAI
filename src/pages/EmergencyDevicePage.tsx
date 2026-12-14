import { useState } from 'react'
import { AlertTriangle, Radio, Satellite, ShieldCheck } from 'lucide-react'

export function EmergencyDevicePage() {
  const [form, setForm] = useState({
    location: 'Riverside Venturi',
    severity: 'Critical',
    people: '14',
  })

  return (
    <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 text-lg font-semibold text-slate-800">
          <AlertTriangle className="h-5 w-5 text-red-500" />
          Proposed emergency device interface
        </div>

        <form className="space-y-4">
          <label className="block text-sm text-slate-600">
            Location
            <input
              value={form.location}
              onChange={(event) => setForm((current) => ({ ...current, location: event.target.value }))}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 outline-none"
            />
          </label>

          <label className="block text-sm text-slate-600">
            Reported severity
            <select
              value={form.severity}
              onChange={(event) => setForm((current) => ({ ...current, severity: event.target.value }))}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 outline-none"
            >
              <option value="Critical">Critical</option>
              <option value="High">High</option>
              <option value="Moderate">Moderate</option>
              <option value="Low">Low</option>
            </select>
          </label>

          <label className="block text-sm text-slate-600">
            People needing assistance
            <input
              type="number"
              value={form.people}
              onChange={(event) => setForm((current) => ({ ...current, people: event.target.value }))}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 outline-none"
            />
          </label>

          <button type="button" className="w-full rounded-xl bg-[#102B4E] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#0A1D35]">
            Signal emergency dispatch
          </button>
        </form>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="text-lg font-semibold text-slate-800">Concept overview</div>
        <div className="mt-4 space-y-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
              <Radio className="h-4 w-4 text-red-500" />
              Emergency-device reports
            </div>
            <div className="mt-2 text-sm text-slate-500">Prototype wall-mounted alerting interface, not a connected physical device.</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
              <ShieldCheck className="h-4 w-4 text-cyan-600" />
              Red-light signals from remote locations
            </div>
            <div className="mt-2 text-sm text-slate-500">Visual simulation for remote-area alerts; no live telemetry is connected.</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
              <Satellite className="h-4 w-4 text-indigo-500" />
              Satellite-based observation
            </div>
            <div className="mt-2 text-sm text-slate-500">Conceptual overview only; no active satellite feed is configured.</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              Drone verification
            </div>
            <div className="mt-2 text-sm text-slate-500">Illustrative drone verification step for design review only.</div>
          </div>
        </div>
      </div>
    </div>
  )
}
