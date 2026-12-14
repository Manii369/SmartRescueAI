import { ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import type { UserProfile } from '../types/auth'

type Props = {
  onLogin: (email: string, password: string) => Promise<{ ok: boolean; message?: string; profile?: UserProfile | null }>
}

export function LoginPage({ onLogin }: Props) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    setIsSubmitting(true)

    const result = await onLogin(email, password)
    if (!result.ok) {
      setError(result.message || 'Unable to sign in. Please check your credentials.')
      setIsSubmitting(false)
      return
    }

    setIsSubmitting(false)
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[radial-gradient(circle_at_top,_rgba(56,189,248,0.12),_transparent_28%),linear-gradient(180deg,#061827_0%,#0d1f34_100%)] px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-cyan-300/20 bg-slate-900/80 p-7 shadow-2xl shadow-cyan-950/30 backdrop-blur-sm">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-cyan-300/50 bg-cyan-500/10">
            <ShieldCheck className="h-6 w-6 text-cyan-200" />
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-[0.24em] text-cyan-200/75">Authorized Access</div>
            <div className="text-2xl font-semibold text-white">SmartRescue AI</div>
          </div>
        </div>

        <div className="mb-6">
          <div className="text-xs uppercase tracking-[0.2em] text-slate-400">Emergency Operations Platform</div>
          <div className="mt-2 text-2xl font-bold text-white">Sign in</div>
        </div>

        <form className="space-y-4" onSubmit={handleSubmit}>
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-200">Official Email</label>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5 text-white outline-none ring-0 placeholder:text-slate-500 focus:border-cyan-400"
              placeholder="name@district.gov.in"
              required
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-200">Password</label>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5 text-white outline-none placeholder:text-slate-500 focus:border-cyan-400"
              placeholder="Enter your password"
              required
            />
          </div>

          {error ? <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-100">{error}</div> : null}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-xl bg-cyan-400 px-4 py-3 font-semibold text-slate-950 transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-70"
          >
            {isSubmitting ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div className="mt-5 text-center text-sm text-slate-400">
          Need authorized access?{' '}
          <Link to="/request-authorization" className="font-medium text-cyan-300 hover:text-cyan-200">
            Request Authorization
          </Link>
        </div>

      </div>
    </div>
  )
}
