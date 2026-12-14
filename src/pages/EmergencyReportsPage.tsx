import { AudioLines, Search, ShieldAlert } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { SeverityBadge } from '../components/SeverityBadge'
import { getEmergencySummary } from '../services/appData'
import type { EmergencyReport, ReportSource, Severity } from '../types'

type Props = {
  reports: EmergencyReport[]
  onAddReport: (report: EmergencyReport) => void
}

const emptyForm = {
  source: 'Call' as ReportSource,
  text: '',
  transcript: '',
  location: '',
  affectedPeople: '',
  severity: 'Moderate' as Severity,
}

export function EmergencyReportsPage({ reports, onAddReport }: Props) {
  const [searchTerm, setSearchTerm] = useState('')
  const [sourceFilter, setSourceFilter] = useState<'All' | ReportSource>('All')
  const [selectedId, setSelectedId] = useState(reports[0]?.id ?? '')
  const [form, setForm] = useState(emptyForm)

  const filteredReports = useMemo(() => {
    return reports.filter((report) => {
      const matchesSearch =
        report.location.toLowerCase().includes(searchTerm.toLowerCase()) ||
        report.text.toLowerCase().includes(searchTerm.toLowerCase()) ||
        report.id.toLowerCase().includes(searchTerm.toLowerCase())
      const matchesSource = sourceFilter === 'All' || report.source === sourceFilter
      return matchesSearch && matchesSource
    })
  }, [reports, searchTerm, sourceFilter])

  const selectedReport = filteredReports.find((report) => report.id === selectedId) ?? filteredReports[0] ?? reports[0]

  const summary = getEmergencySummary(reports)

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    if (!form.text || !form.location) {
      return
    }

    const nextReport: EmergencyReport = {
      id: `SR-${Math.floor(1000 + Math.random() * 9000)}`,
      receivedTime: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      source: form.source,
      text: form.text,
      transcript: form.transcript,
      extractedInfo: [
        form.source,
        form.location,
        form.severity,
        `${form.affectedPeople || 0} people reported affected`,
      ],
      location: form.location,
      affectedPeople: Number(form.affectedPeople || 0),
      severity: form.severity,
      status: 'New',
    }

    onAddReport(nextReport)
    setSelectedId(nextReport.id)
    setForm(emptyForm)
  }

  return (
    <div className="space-y-6">
      <Link to="/transcriptions" className="flex items-center justify-between gap-4 rounded-2xl border border-cyan-200 bg-cyan-50 p-4 text-cyan-950 hover:border-cyan-300">
        <span>
          <span className="flex items-center gap-2 font-semibold"><AudioLines className="h-5 w-5" /> Open audio transcription</span>
          <span className="mt-1 block text-sm text-cyan-900/80">Record a microphone report or securely transcribe uploaded audio.</span>
        </span>
        <span aria-hidden="true" className="text-lg">→</span>
      </Link>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs uppercase tracking-[0.2em] text-slate-400">Reports received</div>
          <div className="mt-2 text-3xl font-semibold text-slate-800">{summary.total}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs uppercase tracking-[0.2em] text-slate-400">Disasters identified</div>
          <div className="mt-2 text-3xl font-semibold text-slate-800">{summary.disasters}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs uppercase tracking-[0.2em] text-slate-400">People reported affected</div>
          <div className="mt-2 text-3xl font-semibold text-slate-800">{summary.affected}</div>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.3fr_0.9fr]">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="text-lg font-semibold text-slate-800">Incoming report queue</div>
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500">
              <Search className="h-4 w-4" />
              <input
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                placeholder="Search report or location"
                className="w-full bg-transparent outline-none placeholder:text-slate-400"
              />
            </div>
          </div>

          <div className="mb-4 flex items-center gap-2">
            <label className="text-sm text-slate-600">Source</label>
            <select
              value={sourceFilter}
              onChange={(event) => setSourceFilter(event.target.value as 'All' | ReportSource)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 outline-none"
            >
              <option value="All">All</option>
              <option value="Call">Call</option>
              <option value="Text Message">Text Message</option>
              <option value="Voice Recording">Voice Recording</option>
            </select>
          </div>

          <div className="space-y-3">
            {filteredReports.length > 0 ? (
              filteredReports.map((report) => (
                <button
                  key={report.id}
                  type="button"
                  onClick={() => setSelectedId(report.id)}
                  className={`w-full rounded-2xl border p-3 text-left transition ${selectedReport?.id === report.id ? 'border-cyan-200 bg-cyan-50' : 'border-slate-200 bg-slate-50 hover:border-slate-300'}`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="font-semibold text-slate-800">{report.id}</div>
                    <SeverityBadge severity={report.severity} />
                  </div>
                  <div className="mt-2 text-sm text-slate-500">{report.location}</div>
                  <div className="mt-2 line-clamp-2 text-sm text-slate-600">{report.text}</div>
                </button>
              ))
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-500">
                No report matches the active filters.
              </div>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-4 text-lg font-semibold text-slate-800">Report details</div>
          {selectedReport ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="text-lg font-semibold text-slate-800">{selectedReport.id}</div>
                <span className="rounded-full bg-slate-200 px-2 py-1 text-xs uppercase tracking-[0.18em] text-slate-700">{selectedReport.status}</span>
              </div>
              <div className="grid gap-2 text-sm text-slate-600">
                <div><span className="font-medium text-slate-700">Received:</span> {selectedReport.receivedTime}</div>
                <div><span className="font-medium text-slate-700">Source:</span> {selectedReport.source}</div>
                <div><span className="font-medium text-slate-700">Location:</span> {selectedReport.location}</div>
                <div><span className="font-medium text-slate-700">Affected:</span> {selectedReport.affectedPeople} people</div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="mb-2 text-xs uppercase tracking-[0.2em] text-slate-500">Summary</div>
                <ul className="space-y-1 text-sm text-slate-600">
                  {selectedReport.extractedInfo.map((item) => (
                    <li key={item}>• {item}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="mb-2 text-xs uppercase tracking-[0.2em] text-slate-500">Transcript</div>
                <p className="text-sm text-slate-600">{selectedReport.transcript}</p>
              </div>
            </div>
          ) : (
            <div className="text-sm text-slate-500">No report selected.</div>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 text-lg font-semibold text-slate-800">
          <ShieldAlert className="h-5 w-5 text-cyan-600" />
          Add report manually
        </div>

        <form onSubmit={handleSubmit} className="grid gap-4 lg:grid-cols-2">
          <label className="block text-sm text-slate-600">
            Source
            <select
              value={form.source}
              onChange={(event) => setForm((current) => ({ ...current, source: event.target.value as ReportSource }))}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 outline-none"
            >
              <option value="Call">Call</option>
              <option value="Text Message">Text Message</option>
              <option value="Voice Recording">Voice Recording</option>
            </select>
          </label>

          <label className="block text-sm text-slate-600">
            Severity
            <select
              value={form.severity}
              onChange={(event) => setForm((current) => ({ ...current, severity: event.target.value as Severity }))}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 outline-none"
            >
              <option value="Critical">Critical</option>
              <option value="High">High</option>
              <option value="Moderate">Moderate</option>
              <option value="Low">Low</option>
            </select>
          </label>

          <label className="block text-sm text-slate-600 lg:col-span-2">
            Report text
            <textarea
              value={form.text}
              onChange={(event) => setForm((current) => ({ ...current, text: event.target.value }))}
              rows={3}
              placeholder="Describe the incident, hazard, or request for assistance."
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 outline-none"
            />
          </label>

          <label className="block text-sm text-slate-600">
            Location
            <input
              value={form.location}
              onChange={(event) => setForm((current) => ({ ...current, location: event.target.value }))}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 outline-none"
              placeholder="Example: Riverside District"
            />
          </label>

          <label className="block text-sm text-slate-600">
            People reported affected
            <input
              type="number"
              min="0"
              value={form.affectedPeople}
              onChange={(event) => setForm((current) => ({ ...current, affectedPeople: event.target.value }))}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 outline-none"
              placeholder="0"
            />
          </label>

          <label className="block text-sm text-slate-600 lg:col-span-2">
            Supporting transcript or summary
            <textarea
              value={form.transcript}
              onChange={(event) => setForm((current) => ({ ...current, transcript: event.target.value }))}
              rows={2}
              placeholder="Add transcript details or a brief summary."
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 outline-none"
            />
          </label>

          <div className="lg:col-span-2 flex items-center justify-end">
            <button type="submit" className="rounded-xl bg-[#102B4E] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#0A1D35]">
              Save manual report
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
