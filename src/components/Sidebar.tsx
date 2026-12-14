import { useState } from 'react'
import {
  AlertTriangle,
  AudioLines,
  BellRing,
  Building2,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Gauge,
  Map,
  MapPinned,
  Navigation,
  Plane,
  Shield,
  Siren,
  Users,
  Wrench,
} from 'lucide-react'
import { NavLink } from 'react-router-dom'

const navItems = [
  { to: '/dashboard', label: 'Command Center', icon: Gauge },
  { to: '/disaster-monitoring', label: 'Disaster Monitoring', icon: Map },
  { to: '/incidents', label: 'Live Incidents', icon: Siren },
  { to: '/transcriptions', label: 'Audio Transcription', icon: AudioLines },
  { to: '/response', label: 'Rescue Operations', icon: Shield },
  { to: '/driver', label: 'Driver Portal', icon: Navigation },
  { to: '/safe-places', label: 'Find Safe Places', icon: MapPinned },
  { to: '/hospitals', label: 'Hospitals', icon: Building2 },
  { to: '/alerts', label: 'Alerts & Broadcast', icon: BellRing },
  { to: '/sensors', label: 'Sensors', icon: Crosshair },
  { to: '/evacuation', label: 'Evacuation', icon: Navigation },
  { to: '/analytics', label: 'Analytics', icon: BellRing },
  { to: '/recovery', label: 'Recovery', icon: Users },
  { to: '/settings', label: 'Settings', icon: Wrench },
]

export function Sidebar({ canManageSafePlaces = false }: { canManageSafePlaces?: boolean }) {
  const [isCollapsed, setIsCollapsed] = useState(false)
  const visibleNavItems = canManageSafePlaces
    ? [
        ...navItems.slice(0, 7),
        { to: '/admin/safe-locations', label: 'Manage Safe Places', icon: MapPinned },
        ...navItems.slice(7),
      ]
    : navItems

  return (
    <aside
      className={`relative flex flex-col border-r border-slate-700/80 bg-[#081a2d] px-3 py-4 text-slate-100 transition-all duration-300 ${
        isCollapsed ? 'lg:w-24' : 'w-full lg:w-[290px]'
      }`}
    >
      <div className="mb-6 flex items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div className="flex min-w-0 items-center gap-3 overflow-hidden">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-cyan-300/50 bg-cyan-500/10 shadow-lg shadow-cyan-500/10">
            <img src="/logo.svg" alt="Smart Rescue AI logo" className="h-8 w-8" />
          </div>
          {!isCollapsed ? (
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-[0.28em] text-cyan-200/80">Command Center</div>
              <div className="truncate text-lg font-semibold text-white">Smart Rescue AI</div>
            </div>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => setIsCollapsed((value) => !value)}
          className="hidden rounded-xl border border-white/10 bg-slate-800/60 p-1.5 text-slate-200 transition hover:border-cyan-300/40 hover:text-cyan-100 lg:inline-flex"
          aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {isCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
      </div>

      <nav className="space-y-1.5 overflow-hidden">
        {visibleNavItems.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            title={label}
            className={({ isActive }) =>
              `group flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-medium transition ${
                isActive
                  ? 'bg-cyan-500/15 text-cyan-50 ring-1 ring-cyan-300/40 shadow-[inset_0_0_0_1px_rgba(125,211,252,0.2)]'
                  : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
              } ${isCollapsed ? 'justify-center px-2' : ''}`
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            {!isCollapsed ? <span>{label}</span> : null}
          </NavLink>
        ))}
      </nav>

      <div className="mt-auto rounded-2xl border border-cyan-400/20 bg-slate-900/50 p-4">
        <div className="text-[10px] uppercase tracking-[0.24em] text-slate-300">Authority</div>
        <div className="mt-3 flex items-center gap-3 rounded-xl border border-white/10 bg-slate-800/80 p-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-cyan-500/10 text-cyan-200">
            <AlertTriangle className="h-4 w-4" />
          </div>
          {!isCollapsed ? (
            <div>
              <div className="text-sm font-semibold text-white">Regional Ops</div>
              <div className="text-xs text-slate-400">Live alert grid</div>
            </div>
          ) : null}
        </div>
      </div>

      <div className="mt-4 hidden items-center gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-100 lg:flex">
        <Plane className="h-3.5 w-3.5" />
        {!isCollapsed ? 'Air support online' : 'Air'}
      </div>
    </aside>
  )
}
