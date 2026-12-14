import type { ReactNode } from 'react'

type Props = {
  title: string
  value: string
  change?: string
  icon: ReactNode
  accent?: 'cyan' | 'red' | 'navy' | 'emerald'
}

export function StatCard({ title, value, change, icon, accent = 'cyan' }: Props) {
  const accentMap = {
    cyan: 'bg-cyan-50 text-cyan-700 border-cyan-200',
    red: 'bg-red-50 text-red-600 border-red-200',
    navy: 'bg-slate-100 text-slate-700 border-slate-200',
    emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  }

  return (
    <div className="app-panel rounded-2xl p-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <div className="eyebrow">{title}</div>
          <div className="mt-3 text-3xl font-semibold tracking-tight text-slate-900">{value}</div>
        </div>
        <div className={`flex h-12 w-12 items-center justify-center rounded-2xl border ${accentMap[accent]}`}>{icon}</div>
      </div>
      {change ? <div className="mt-3 text-xs font-medium text-slate-500">{change}</div> : null}
    </div>
  )
}
