import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import type { RequestableRole } from '../types/auth'

export type AuthorizationRequestPayload = {
  fullName: string
  officialEmail: string
  phone: string
  organization: string
  department: string
  designation: string
  requestedRole: RequestableRole
  employeeId: string
  district: string
  state: string
  reason: string
}

type Props = {
  onSubmit: (payload: AuthorizationRequestPayload) => Promise<{ ok: boolean; message?: string }>
}

const defaultForm: AuthorizationRequestPayload = {
  fullName: '',
  officialEmail: '',
  phone: '',
  organization: '',
  department: '',
  designation: '',
  requestedRole: 'DISASTER_AUTHORITY',
  employeeId: '',
  district: '',
  state: 'Andhra Pradesh',
  reason: '',
}

export function AuthorizationRequestPage({ onSubmit }: Props) {
  const [form, setForm] = useState(defaultForm)
  const [status, setStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleChange = (key: keyof AuthorizationRequestPayload, value: string) => {
    setForm((current) => ({ ...current, [key]: value }))
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setStatus(null)
    setIsSubmitting(true)

    const result = await onSubmit(form)
    setStatus({
      type: result.ok ? 'success' : 'error',
      text: result.message || 'Your authorization request has been submitted.',
    })
    setIsSubmitting(false)

    if (result.ok) {
      setForm(defaultForm)
    }
  }

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(56,189,248,0.12),_transparent_26%),linear-gradient(180deg,#061827_0%,#0f1d2d_100%)] px-4 py-10 text-slate-50">
      <div className="mx-auto max-w-3xl rounded-3xl border border-cyan-300/20 bg-slate-900/85 p-6 shadow-2xl shadow-cyan-950/30 backdrop-blur-sm">
        <div className="mb-6 flex items-center justify-between gap-3">
          <div>
            <div className="text-[10px] uppercase tracking-[0.24em] text-cyan-200/75">Request Access</div>
            <div className="mt-2 text-3xl font-bold text-white">Authorization Request</div>
          </div>
          <Link to="/login" className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-medium text-slate-100">
            Back to Login
          </Link>
        </div>

        <form className="grid gap-4 md:grid-cols-2" onSubmit={handleSubmit}>
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-200">Full Name</label>
            <input required value={form.fullName} onChange={(event) => handleChange('fullName', event.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5 text-white outline-none focus:border-cyan-400" />
          </div>
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-200">Official Email</label>
            <input required type="email" value={form.officialEmail} onChange={(event) => handleChange('officialEmail', event.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5 text-white outline-none focus:border-cyan-400" />
          </div>
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-200">Phone Number</label>
            <input required value={form.phone} onChange={(event) => handleChange('phone', event.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5 text-white outline-none focus:border-cyan-400" />
          </div>
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-200">Organization</label>
            <input required value={form.organization} onChange={(event) => handleChange('organization', event.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5 text-white outline-none focus:border-cyan-400" />
          </div>
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-200">Department</label>
            <input required value={form.department} onChange={(event) => handleChange('department', event.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5 text-white outline-none focus:border-cyan-400" />
          </div>
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-200">Designation</label>
            <input required value={form.designation} onChange={(event) => handleChange('designation', event.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5 text-white outline-none focus:border-cyan-400" />
          </div>
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-200">Requested Role</label>
            <select required value={form.requestedRole} onChange={(event) => handleChange('requestedRole', event.target.value as RequestableRole)} className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5 text-white outline-none focus:border-cyan-400">
              <option value="DISASTER_AUTHORITY">Disaster Authority</option>
              <option value="POLICE">Police</option>
              <option value="FIRE">Fire</option>
              <option value="HOSPITAL">Hospital</option>
              <option value="RESCUE_OPERATOR">Rescue Operator</option>
              <option value="GOVERNMENT_OFFICIAL">Government Official</option>
              <option value="ANALYST">Analyst</option>
            </select>
          </div>
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-200">Employee / Officer ID</label>
            <input value={form.employeeId} onChange={(event) => handleChange('employeeId', event.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5 text-white outline-none focus:border-cyan-400" />
          </div>
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-200">District</label>
            <input required value={form.district} onChange={(event) => handleChange('district', event.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5 text-white outline-none focus:border-cyan-400" />
          </div>
          <div className="md:col-span-2">
            <label className="mb-2 block text-sm font-medium text-slate-200">State</label>
            <input required value={form.state} onChange={(event) => handleChange('state', event.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5 text-white outline-none focus:border-cyan-400" />
          </div>
          <div className="md:col-span-2">
            <label className="mb-2 block text-sm font-medium text-slate-200">Reason for Access</label>
            <textarea required rows={4} value={form.reason} onChange={(event) => handleChange('reason', event.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5 text-white outline-none focus:border-cyan-400" />
          </div>

          {status ? (
            <div className={`md:col-span-2 rounded-xl border p-3 text-sm ${status.type === 'success' ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-100' : 'border-red-500/30 bg-red-500/10 text-red-100'}`}>
              {status.text}
            </div>
          ) : null}

          <div className="md:col-span-2">
            <button type="submit" disabled={isSubmitting} className="w-full rounded-xl bg-cyan-400 px-4 py-3 font-semibold text-slate-950 transition hover:bg-cyan-300 disabled:opacity-60">
              {isSubmitting ? 'Submitting Request...' : 'Submit Authorization Request'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
