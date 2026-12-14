import { BellRing, KeyRound, ShieldCheck, Wifi, WifiOff } from 'lucide-react'
import { useState } from 'react'

const integrationCards = [
  { label: 'SACHET alerts', status: 'Configured', detail: 'Ready for testing in controlled environments.' },
  { label: 'Cell broadcast gateway', status: 'Disconnected', detail: 'Awaiting telecom provider credentials.' },
  { label: 'SMS and messaging', status: 'Configured', detail: 'Demo provider stub is active for simulated dispatch updates.' },
  { label: 'Call center feed', status: 'Not configured', detail: 'Requires operator approval and a secure integration token.' },
]

export function SettingsPage() {
  const [demoMode, setDemoMode] = useState(true)
  const [notifications, setNotifications] = useState(true)

  return (
    <div className="space-y-6">
      <div className="app-panel rounded-2xl p-5">
        <div className="eyebrow">System controls</div>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">Operations settings</h2>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <div className="app-panel rounded-2xl p-5">
          <div className="mb-5 flex items-center gap-2 text-lg font-semibold text-slate-900">
            <ShieldCheck className="h-5 w-5 text-cyan-600" />
            Access & permissions
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 p-3">
              <div>
                <div className="font-medium text-slate-800">Demo mode</div>
                <div className="text-sm text-slate-500">Simulated incidents and resource inventory remain clearly labeled.</div>
              </div>
              <button
                type="button"
                onClick={() => setDemoMode((value) => !value)}
                className={`relative h-7 w-12 rounded-full transition ${demoMode ? 'bg-emerald-500' : 'bg-slate-300'}`}
                aria-label="Toggle demo mode"
              >
                <span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition ${demoMode ? 'left-6' : 'left-1'}`} />
              </button>
            </div>

            <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 p-3">
              <div>
                <div className="font-medium text-slate-800">Critical alerts</div>
                <div className="text-sm text-slate-500">Push updates to operations console and field teams.</div>
              </div>
              <button
                type="button"
                onClick={() => setNotifications((value) => !value)}
                className={`relative h-7 w-12 rounded-full transition ${notifications ? 'bg-cyan-500' : 'bg-slate-300'}`}
                aria-label="Toggle notifications"
              >
                <span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition ${notifications ? 'left-6' : 'left-1'}`} />
              </button>
            </div>
          </div>
        </div>

        <div className="app-panel rounded-2xl p-5">
          <div className="mb-5 flex items-center gap-2 text-lg font-semibold text-slate-900">
            <KeyRound className="h-5 w-5 text-cyan-600" />
            Integration status
          </div>
          <div className="space-y-3">
            {integrationCards.map((card) => (
              <div key={card.label} className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="font-medium text-slate-800">{card.label}</div>
                  <span
                    className={`data-pill ${
                      card.status === 'Configured'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : card.status === 'Disconnected'
                          ? 'border-slate-200 bg-slate-100 text-slate-700'
                          : 'border-amber-200 bg-amber-50 text-amber-700'
                    }`}
                  >
                    {card.status}
                  </span>
                </div>
                <div className="mt-2 text-sm text-slate-500">{card.detail}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="app-panel rounded-2xl p-5">
          <div className="mb-3 flex items-center gap-2 text-lg font-semibold text-slate-900">
            <BellRing className="h-5 w-5 text-cyan-600" />
            Alerts
          </div>
          <div className="space-y-2 text-sm text-slate-600">
            <div>Critical push events: 4 pending</div>
            <div>Dispatch notifications: 11 active</div>
            <div>Equipment reminders: 2 due today</div>
          </div>
        </div>

        <div className="app-panel rounded-2xl p-5">
          <div className="mb-3 flex items-center gap-2 text-lg font-semibold text-slate-900">
            <Wifi className="h-5 w-5 text-emerald-600" />
            Connectivity
          </div>
          <div className="space-y-2 text-sm text-slate-600">
            <div>Operational feed: online</div>
            <div>GIS sync: stable</div>
            <div>Last handshake: 08:42 UTC</div>
          </div>
        </div>

        <div className="app-panel rounded-2xl p-5">
          <div className="mb-3 flex items-center gap-2 text-lg font-semibold text-slate-900">
            <WifiOff className="h-5 w-5 text-slate-500" />
            Offline mode
          </div>
          <div className="space-y-2 text-sm text-slate-600">
            <div>Local cache: enabled</div>
            <div>Public route data: available</div>
            <div>Data freshness: acceptable</div>
          </div>
        </div>
      </div>
    </div>
  )
}
