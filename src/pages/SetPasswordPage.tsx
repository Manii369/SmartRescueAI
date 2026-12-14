import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'

export function SetPasswordPage() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [checkingSession, setCheckingSession] = useState(true)
  const [hasSetupSession, setHasSetupSession] = useState(false)
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [message, setMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    let active = true

    const loadSession = async () => {
      if (!supabase) {
        navigate('/login', { replace: true })
        return
      }
      const { data } = await supabase.auth.getSession()
      if (!active) return
      if (!data.session?.user) {
        navigate('/login', { replace: true })
        return
      }
      setEmail(data.session.user.email ?? '')
      setHasSetupSession(true)
      setCheckingSession(false)
    }

    void loadSession()
    return () => {
      active = false
    }
  }, [navigate])

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setMessage('')

    if (!hasSetupSession || !supabase) {
      setMessage('This setup link is invalid or expired. Contact your administrator for a new invitation.')
      return
    }
    if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{12,}$/.test(password)) {
      setMessage('Use at least 12 characters with uppercase and lowercase letters, a number, and a symbol.')
      return
    }
    if (password !== confirmPassword) {
      setMessage('The passwords do not match.')
      return
    }

    setIsSubmitting(true)
    const { error } = await supabase.auth.updateUser({ password })
    if (error) {
      setMessage(error.message)
      setIsSubmitting(false)
      return
    }

    setMessage('Your password has been set successfully. Redirecting to login...')
    await new Promise((resolve) => window.setTimeout(resolve, 1000))
    await supabase.auth.signOut()
    navigate('/login', { replace: true })
  }

  if (checkingSession || !hasSetupSession) {
    return <div className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-100">Validating invitation session...</div>
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[radial-gradient(circle_at_top,_rgba(56,189,248,0.12),_transparent_28%),linear-gradient(180deg,#061827_0%,#0d1f34_100%)] px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-cyan-300/20 bg-slate-900/85 p-7 text-slate-50 shadow-2xl shadow-cyan-950/30 backdrop-blur-sm">
        <div className="text-[10px] uppercase tracking-[0.24em] text-cyan-200/75">Account setup</div>
        <h1 className="mt-2 text-2xl font-bold text-white">Set Up Your SmartRescueAI Account</h1>
        <p className="mt-2 text-sm leading-6 text-slate-300">Use the secure invitation link sent to your official email to finish setting up your account.</p>

        <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-200" htmlFor="official-email">Official Email</label>
            <input
              id="official-email"
              type="email"
              value={email}
              readOnly
              placeholder="Open this page from your invitation email"
              className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5 text-slate-200 outline-none placeholder:text-slate-500"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-200" htmlFor="new-password">New Password</label>
            <input
              id="new-password"
              type="password"
              autoComplete="new-password"
              minLength={12}
              pattern="(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{12,}"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5 text-white outline-none focus:border-cyan-400"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-200" htmlFor="confirm-password">Confirm Password</label>
            <input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              minLength={12}
              pattern="(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{12,}"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              required
              className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5 text-white outline-none focus:border-cyan-400"
            />
          </div>

          {message ? <div role="status" className={`rounded-xl border p-3 text-sm ${message.startsWith('Your password has been set') ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-100' : 'border-red-500/30 bg-red-500/10 text-red-100'}`}>{message}</div> : null}

          <button
            type="submit"
            disabled={isSubmitting || !hasSetupSession}
            className="w-full rounded-xl bg-cyan-400 px-4 py-3 font-semibold text-slate-950 transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? 'Saving Password...' : 'Set Password'}
          </button>
        </form>

        <div className="mt-5 text-center text-sm text-slate-400">
          <Link to="/login" className="font-medium text-cyan-300 hover:text-cyan-200">Back to login</Link>
        </div>
      </div>
    </div>
  )
}
