import { ShieldAlert } from 'lucide-react'
import { Link } from 'react-router-dom'

type Props = {
  message?: string
}

export function AccessDeniedPage({ message = 'Your account is awaiting approval by an authorized administrator.' }: Props) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[radial-gradient(circle_at_top,_rgba(248,113,113,0.12),_transparent_28%),linear-gradient(180deg,#071827_0%,#0d1f34_100%)] px-4 py-10">
      <div className="w-full max-w-xl rounded-3xl border border-red-400/30 bg-slate-900/85 p-7 shadow-2xl shadow-red-950/20">
        <div className="mb-5 flex items-center justify-center text-red-300">
          <ShieldAlert className="h-12 w-12" />
        </div>
        <div className="text-center text-xs uppercase tracking-[0.24em] text-red-200/80">Access Restricted</div>
        <div className="mt-3 text-center text-3xl font-bold text-white">Access Not Authorized</div>
        <p className="mt-4 text-center text-slate-300">{message}</p>
        <div className="mt-6 flex justify-center gap-4">
          <Link to="/login" className="rounded-xl bg-cyan-400 px-5 py-3 font-semibold text-slate-950 transition hover:bg-cyan-300">
            Return to Login
          </Link>
          <Link to="/request-authorization" className="rounded-xl border border-slate-600 bg-slate-800 px-5 py-3 font-semibold text-white transition hover:bg-slate-700">
            Request Access
          </Link>
        </div>
      </div>
    </div>
  )
}
