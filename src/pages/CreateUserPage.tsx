import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, UserPlus } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { RequestableRole } from '../types/auth'

const roles: { value: RequestableRole; label: string }[] = [
  { value: 'DISASTER_AUTHORITY', label: 'Disaster Authority' },
  { value: 'POLICE', label: 'Police' },
  { value: 'FIRE', label: 'Fire Service' },
  { value: 'HOSPITAL', label: 'Hospital / Medical Team' },
  { value: 'RESCUE_OPERATOR', label: 'Rescue Operator' },
  { value: 'GOVERNMENT_OFFICIAL', label: 'Government Official' },
  { value: 'ANALYST', label: 'Analyst' },
]

type FormValues = {
  fullName: string
  email: string
  phone: string
  organization: string
  department: string
  designation: string
  district: string
  state: string
  role: RequestableRole
}

const initialForm: FormValues = {
  fullName: '',
  email: '',
  phone: '',
  organization: '',
  department: '',
  designation: '',
  district: '',
  state: '',
  role: 'DISASTER_AUTHORITY',
}

const inputClass =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100'

export function CreateUserPage() {
  const [form, setForm] = useState<FormValues>(initialForm)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [success, setSuccess] = useState(false)

  const update = <K extends keyof FormValues>(
    key: K,
    value: FormValues[K],
  ) => {
    setForm((current) => ({ ...current, [key]: value }))
  }

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setMessage('')
    setSuccess(false)
    setBusy(true)

    try {
      if (!supabase) throw new Error('Supabase is not configured. Check your environment variables.')
      const { data, error: sessionError } = await supabase.auth.getSession()

      if (sessionError) throw sessionError

      const token = data.session?.access_token
      if (!token) {
        throw new Error('Your session has expired. Please sign in again.')
      }

      const response = await fetch('/api/admin/users', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...form,
          fullName: form.fullName.trim(),
          email: form.email.trim().toLowerCase(),
          phone: form.phone.trim(),
          organization: form.organization.trim(),
          department: form.department.trim(),
          designation: form.designation.trim(),
          district: form.district.trim(),
          state: form.state.trim(),
        }),
      })

      const result = await response.json().catch(() => ({}))

      if (!response.ok) {
        throw new Error(result.error || 'Unable to create the user.')
      }

      setSuccess(true)
      setMessage(
        result.message ||
          'User created successfully. An account invitation has been sent.',
      )
      setForm(initialForm)
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'An unexpected error occurred.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6 p-4">
      <Link
        to="/admin/authorization"
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 transition hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Authorization Review
      </Link>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-blue-50 p-3 text-blue-700">
            <UserPlus className="h-6 w-6" />
          </div>
          <div>
            <div className="text-xs uppercase tracking-[0.2em] text-slate-500">
              Super Admin
            </div>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">
              Create User
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Create an approved account and send an invitation to set a password.
            </p>
          </div>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div className="grid gap-5 md:grid-cols-2">
          <label className="space-y-1.5">
            <span className="text-sm font-medium text-slate-700">Full name</span>
            <input
              className={inputClass}
              value={form.fullName}
              onChange={(e) => update('fullName', e.target.value)}
              autoComplete="name"
              required
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-sm font-medium text-slate-700">Email address</span>
            <input
              className={inputClass}
              type="email"
              value={form.email}
              onChange={(e) => update('email', e.target.value)}
              autoComplete="email"
              required
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-sm font-medium text-slate-700">Phone</span>
            <input
              className={inputClass}
              type="tel"
              value={form.phone}
              onChange={(e) => update('phone', e.target.value)}
              autoComplete="tel"
              required
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-sm font-medium text-slate-700">Role</span>
            <select
              className={inputClass}
              value={form.role}
              onChange={(e) => update('role', e.target.value as RequestableRole)}
              required
            >
              {roles.map((role) => (
                <option key={role.value} value={role.value}>
                  {role.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-sm font-medium text-slate-700">Organization</span>
            <input
              className={inputClass}
              value={form.organization}
              onChange={(e) => update('organization', e.target.value)}
              required
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-sm font-medium text-slate-700">Department</span>
            <input
              className={inputClass}
              value={form.department}
              onChange={(e) => update('department', e.target.value)}
              required
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-sm font-medium text-slate-700">Designation</span>
            <input
              className={inputClass}
              value={form.designation}
              onChange={(e) => update('designation', e.target.value)}
              required
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-sm font-medium text-slate-700">District</span>
            <input
              className={inputClass}
              value={form.district}
              onChange={(e) => update('district', e.target.value)}
              required
            />
          </label>

          <label className="space-y-1.5 md:col-span-2">
            <span className="text-sm font-medium text-slate-700">State</span>
            <input
              className={inputClass}
              value={form.state}
              onChange={(e) => update('state', e.target.value)}
              required
            />
          </label>
        </div>

        {message && (
          <div
            role="status"
            className={`flex items-start gap-2 rounded-xl border p-3 text-sm ${
              success
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-red-200 bg-red-50 text-red-800'
            }`}
          >
            {success && <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />}
            <span>{message}</span>
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-5">
          <Link
            to="/admin/authorization"
            className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <UserPlus className="h-4 w-4" />
            {busy ? 'Creating user...' : 'Create user and invite'}
          </button>
        </div>
      </form>
    </div>
  )
}
