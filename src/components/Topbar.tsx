import { Bell, ChevronDown, LogOut, Search, ShieldCheck } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'

const pageMap: Record<string, string> = {
  '/': 'Command Center',
  '/dashboard': 'Command Center',
  '/disaster-monitoring': 'Disaster Monitoring',
  '/incidents': 'Live Incidents',
  '/response': 'Rescue Operations',
  '/hospitals': 'Hospitals',
  '/alerts': 'Alerts & Broadcast',
  '/sensors': 'Sensors',
  '/evacuation': 'Evacuation',
  '/analytics': 'Analytics',
  '/recovery': 'Recovery',
  '/settings': 'Settings',
  '/reports': 'Incident Reports',
  '/map': 'Disaster Intelligence',
  '/rescue-teams': 'Rescue Team Allocation',
  '/relief': 'Relief & Resource Allocation',
  '/vehicles': 'Vehicle Fleet',
  '/safe-routes': 'Safe Route Finder',
  '/personnel': 'Personnel & Resources',
}

export function Topbar() {
  const location = useLocation()
  const navigate = useNavigate()
  const pageTitle = pageMap[location.pathname] ?? 'Overview Dashboard'

  const handleLogout = async () => {
    if (supabase) {
      await supabase.auth.signOut()
    }

    localStorage.removeItem('smartrescue-profile')
    navigate('/', { replace: true })
  }

  return (
    <header className="flex items-center justify-between gap-4 border-b border-slate-200/80 bg-white/75 px-4 py-3 backdrop-blur-md lg:px-6">
      <div>
        <div className="eyebrow">Rescue ops</div>
        <div className="mt-1 flex items-center gap-2 text-xl font-semibold text-slate-800">
          <span>{pageTitle}</span>
          <span className="text-sm font-medium text-slate-400">/ command view</span>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <div className="hidden items-center rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500 md:flex">
          <Search className="mr-2 h-4 w-4" />
          Search incidents
        </div>
        <button
          className="relative rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-slate-600 transition hover:border-cyan-200 hover:text-cyan-600"
          aria-label="Notifications"
        >
          <Bell className="h-4 w-4" />
          <span className="absolute -right-0.5 -top-0.5 inline-flex h-2.5 w-2.5 rounded-full bg-red-500" />
        </button>
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-sm font-medium text-emerald-700">
          <span className="inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
          Secure mode active
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700 shadow-sm transition hover:bg-red-100"
        >
          <LogOut className="h-4 w-4" />
          Logout
        </button>
        <button className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-sm font-medium text-slate-700 shadow-sm">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-cyan-100 text-cyan-700">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <span>Authority</span>
          <ChevronDown className="h-4 w-4 text-slate-500" />
        </button>
      </div>
    </header>
  )
}
