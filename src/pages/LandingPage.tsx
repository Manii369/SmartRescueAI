import { ArrowRight, Building2, ShieldCheck, Siren, Users } from 'lucide-react'
import { Link } from 'react-router-dom'

export function LandingPage() {
  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(56,189,248,0.18),_transparent_25%),linear-gradient(180deg,#061827_0%,#0c213b_100%)] px-4 py-12 text-slate-50">
      <div className="mx-auto max-w-6xl">
        <header className="mb-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-cyan-300/50 bg-cyan-500/10">
              <ShieldCheck className="h-6 w-6 text-cyan-200" />
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-[0.28em] text-cyan-200/70">Emergency Operations</div>
              <div className="text-xl font-semibold">SmartRescue AI</div>
            </div>
          </div>
          <Link
            to="/login"
            className="rounded-xl border border-cyan-300/40 bg-cyan-500/10 px-5 py-2.5 text-sm font-medium text-cyan-100 transition hover:bg-cyan-500/20"
          >
            Authority Login
          </Link>
          <Link
            to="/safe-places"
            className="rounded-xl border border-emerald-300/40 bg-emerald-500/10 px-5 py-2.5 text-sm font-medium text-emerald-100 transition hover:bg-emerald-500/20"
          >
            Find Safe Places
          </Link>
        </header>

        <div className="grid items-center gap-10 lg:grid-cols-[1.1fr_0.9fr]">
          <div>
            <div className="mb-6 inline-flex items-center rounded-full border border-cyan-300/30 bg-cyan-500/10 px-3 py-1 text-xs font-medium uppercase tracking-[0.22em] text-cyan-100">
              Authorized Access Only
            </div>
            <h1 className="max-w-xl text-4xl font-bold tracking-tight text-white md:text-5xl">
              AI-powered disaster coordination for faster, safer response.
            </h1>
            <p className="mt-5 max-w-xl text-base text-slate-200 md:text-lg">
              Early warning, disaster monitoring, emergency response, rescue coordination, hospital flow, and recovery planning for critical events across the district.
            </p>

            <div className="mt-8 flex flex-wrap gap-4">
              <Link
                to="/login"
                className="inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-5 py-3 font-semibold text-slate-950 transition hover:bg-cyan-300"
              >
                Sign In <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/request-authorization"
                className="rounded-xl border border-slate-200/30 bg-white/5 px-5 py-3 font-semibold text-white transition hover:bg-white/10"
              >
                Request Authorization
              </Link>
            </div>

            <div className="mt-10 grid gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <Siren className="mb-3 h-6 w-6 text-cyan-200" />
                <div className="text-sm font-semibold text-white">Early Warning</div>
                <div className="mt-1 text-sm text-slate-300">Real-time situational awareness</div>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <Building2 className="mb-3 h-6 w-6 text-cyan-200" />
                <div className="text-sm font-semibold text-white">Hospital Coordination</div>
                <div className="mt-1 text-sm text-slate-300">Capacity and triage visibility</div>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <Users className="mb-3 h-6 w-6 text-cyan-200" />
                <div className="text-sm font-semibold text-white">Recovery Planning</div>
                <div className="mt-1 text-sm text-slate-300">Multi-agency response oversight</div>
              </div>
            </div>
          </div>

          <div className="rounded-3xl border border-cyan-300/20 bg-slate-900/40 p-6 shadow-2xl shadow-cyan-950/30 backdrop-blur-sm">
            <div className="mb-4 text-xs uppercase tracking-[0.25em] text-cyan-200/80">Operational Coverage</div>
            <div className="space-y-4">
              {[
                { label: 'Disaster Monitoring', value: 'Live map + alerts' },
                { label: 'Rescue Coordination', value: 'Teams + routes' },
                { label: 'Medical Response', value: 'Hospitals + casualties' },
                { label: 'Recovery', value: 'Status and resource planning' },
              ].map((item) => (
                <div key={item.label} className="rounded-2xl border border-white/8 bg-slate-800/60 p-4">
                  <div className="text-sm text-slate-400">{item.label}</div>
                  <div className="mt-1 text-lg font-semibold text-white">{item.value}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
