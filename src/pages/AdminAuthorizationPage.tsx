import { Link } from 'react-router-dom'
import { CheckCircle2, UserPlus, XCircle } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { AuthorizationRequest } from '../types/auth'

type Props = {
  requests: AuthorizationRequest[]
  onApprove: (requestId: string) => Promise<{ ok: boolean; message?: string }>
  onReject: (requestId: string, reason: string) => Promise<{ ok: boolean; message?: string }>
}

export function AdminAuthorizationPage({ requests, onApprove, onReject }: Props) {
  const [rejectionReasons, setRejectionReasons] = useState<Record<string, string>>({})
  const [actionMessages, setActionMessages] = useState<Record<string, string>>({})
  const [busyRequestId, setBusyRequestId] = useState('')

  const sortedRequests = useMemo(
    () => [...requests].sort((left, right) => right.createdAt.localeCompare(left.createdAt)),
    [requests],
  )

  const handleApprove = async (request: AuthorizationRequest) => {
    setBusyRequestId(request.id)
    const result = await onApprove(request.id)
    setActionMessages((current) => ({ ...current, [request.id]: result.message || (result.ok ? 'Invitation sent successfully. The applicant can now set their password.' : 'Approval failed.') }))
    setBusyRequestId('')
  }

  const handleReject = async (request: AuthorizationRequest) => {
    const reason = rejectionReasons[request.id]?.trim()
    if (!reason) {
      setActionMessages((current) => ({ ...current, [request.id]: 'Enter a rejection reason before rejecting this request.' }))
      return
    }
    setBusyRequestId(request.id)
    const result = await onReject(request.id, reason)
    setActionMessages((current) => ({ ...current, [request.id]: result.message || (result.ok ? 'Rejected.' : 'Rejection failed.') }))
    setBusyRequestId('')
  }

  return (
    <div className="space-y-6 p-4">
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="text-xs uppercase tracking-[0.22em] text-slate-500">Administration</div>
          <div className="mt-2 text-2xl font-bold text-slate-900">Authorization Review</div>
        </div>
        <Link
          to="/admin/create-user"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700"
        >
          <UserPlus className="h-4 w-4" />
          Create User
        </Link>
      </div>

      <div className="space-y-4">
        {sortedRequests.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-slate-600 shadow-sm">
            No authorization requests have been submitted.
          </div>
        ) : (
          sortedRequests.map((request) => (
            <div key={request.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="text-xl font-semibold text-slate-900">{request.fullName}</div>
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold tracking-[0.12em] ${request.status === 'APPROVED' ? 'bg-emerald-100 text-emerald-700' : request.status === 'REJECTED' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}`}>
                      {request.status}
                    </span>
                  </div>
                  <div className="mt-1 text-sm text-slate-500">{request.organization}</div>
                  <div className="mt-3 grid gap-2 text-sm text-slate-600 md:grid-cols-2">
                    <div><span className="font-medium text-slate-800">Designation:</span> {request.designation}</div>
                    <div><span className="font-medium text-slate-800">Requested role:</span> {request.requestedRole}</div>
                    <div><span className="font-medium text-slate-800">District:</span> {request.district}</div>
                    <div><span className="font-medium text-slate-800">State:</span> {request.state}</div>
                    <div><span className="font-medium text-slate-800">Email:</span> {request.officialEmail}</div>
                  </div>
                  <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
                    <div className="mb-1 font-medium text-slate-800">Reason</div>
                    {request.reason}
                  </div>
                </div>

                {request.status === 'PENDING' ? <div className="w-full max-w-sm space-y-3">
                  <input
                    value={rejectionReasons[request.id] ?? ''}
                    onChange={(event) => setRejectionReasons((current) => ({ ...current, [request.id]: event.target.value }))}
                    placeholder="Rejection reason (required for rejection)"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none"
                  />

                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => void handleApprove(request)}
                      disabled={busyRequestId === request.id}
                      className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-500"
                    >
                      <CheckCircle2 className="h-4 w-4" /> {busyRequestId === request.id ? 'Processing...' : 'Approve & Invite'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleReject(request)}
                      disabled={busyRequestId === request.id}
                      className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm font-semibold text-red-700 transition hover:bg-red-100"
                    >
                      <XCircle className="h-4 w-4" /> Reject
                    </button>
                  </div>
                </div> : <div className="text-sm text-slate-500">{request.reviewedAt ? `Reviewed ${new Date(request.reviewedAt).toLocaleString()}` : 'Request reviewed'}</div>}
              </div>
              {actionMessages[request.id] ? <div role="status" className="mt-3 text-sm text-slate-600">{actionMessages[request.id]}</div> : null}
              {request.status === 'REJECTED' && request.rejectionReason ? <div className="mt-4 rounded-xl border border-red-100 bg-red-50 p-3 text-sm text-red-800">{request.rejectionReason}</div> : null}
            </div>
          ))
        )}
      </div>
    </div>
  )
}
