import { useEffect, useRef, useState } from 'react'
import {
  AudioLines,
  Check,
  ClipboardCopy,
  Download,
  FileAudio,
  LoaderCircle,
  Mic,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { DisasterIncident } from '../types'
import type { Role } from '../types/auth'

type Severity = 'Critical' | 'High' | 'Medium' | 'Low'
type SourceType = 'microphone' | 'uploaded_audio'
type ExtractedDetails = {
  emergencyCategory: string
  reportedLocation: string
  peopleAffected: number | null
  peopleInjured: number | null
  assistanceRequired: string
  severity: Severity
  keywords: string[]
  recommendedPriority: string
  classificationBasis: string
}
type TranscriptAudit = {
  id: string
  editedBy: string
  previousText: string
  correctedText: string
  editedAt: string
}
type Transcript = {
  id: string
  text: string
  sourceType: string
  incidentTimestamp: string
  emergencyCategory: string
  reportedLocation: string
  severity: Severity
  processingStatus: string
  createdBy: string
  incidentReference: string | null
  extractedDetails: ExtractedDetails
  createdAt: string
  updatedAt: string
  audit?: TranscriptAudit[]
}
type SpeechResult = { isFinal: boolean; 0: { transcript: string } }
type SpeechEvent = { resultIndex: number; results: ArrayLike<SpeechResult> }
type SpeechRecognitionInstance = {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((event: SpeechEvent) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}
type SpeechWindow = Window & {
  SpeechRecognition?: new () => SpeechRecognitionInstance
  webkitSpeechRecognition?: new () => SpeechRecognitionInstance
}
type Props = { incidents: DisasterIncident[]; role: Role }

const MAX_AUDIO_SIZE = 25_000_000
const severityClasses: Record<Severity, string> = {
  Critical: 'bg-red-100 text-red-800 ring-red-200',
  High: 'bg-orange-100 text-orange-800 ring-orange-200',
  Medium: 'bg-amber-100 text-amber-800 ring-amber-200',
  Low: 'bg-emerald-100 text-emerald-800 ring-emerald-200',
}

const getErrorMessage = (error: unknown) =>
  error instanceof Error ? error.message : 'The request could not be completed.'

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  if (!supabase) {
    throw new Error('Secure transcript access requires the configured Smart Rescue AI sign-in service.')
  }
  const { data, error } = await supabase.auth.getSession()
  if (error) throw new Error(`Unable to verify your sign-in: ${error.message}`)
  const token = data.session?.access_token
  if (!token) throw new Error('Sign in with an approved response-personnel account to manage transcripts.')

  const headers = new Headers(init?.headers)
  headers.set('Authorization', `Bearer ${token}`)
  if (init?.body && !(init.body instanceof FormData)) headers.set('Content-Type', 'application/json')
  const response = await fetch(path, { ...init, headers })
  if (response.status === 204) return undefined as T

  const result = await response.json() as T & { error?: string }
  if (!response.ok) throw new Error(result.error || `Request failed with status ${response.status}.`)
  return result
}

const formatTimestamp = (value: string) => {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
}

export function LiveTranscription({ incidents, role }: Props) {
  const [transcripts, setTranscripts] = useState<Transcript[]>([])
  const [selected, setSelected] = useState<Transcript | null>(null)
  const [extractedDetails, setExtractedDetails] = useState<ExtractedDetails | null>(null)
  const [text, setText] = useState('')
  const [transcriptionAvailable, setTranscriptionAvailable] = useState(false)
  const [incidentReference, setIncidentReference] = useState('')
  const [language, setLanguage] = useState('en-IN')
  const [sourceType, setSourceType] = useState<SourceType>('microphone')
  const [isRecording, setIsRecording] = useState(false)
  const [isStarting, setIsStarting] = useState(false)
  const [isProcessing, setIsProcessing] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [interim, setInterim] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [query, setQuery] = useState('')
  const [severityFilter, setSeverityFilter] = useState('All')
  const [categoryFilter, setCategoryFilter] = useState('All')
  const [categories, setCategories] = useState<string[]>([])
  const [incidentTimestamp, setIncidentTimestamp] = useState('')
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const audioChunksRef = useRef<Blob[]>([])
  const finalTextRef = useRef('')

  useEffect(() => {
    let active = true
    const params = new URLSearchParams()
    if (query.trim()) params.set('search', query.trim())
    if (severityFilter !== 'All') params.set('severity', severityFilter)
    if (categoryFilter !== 'All') params.set('category', categoryFilter)
    void apiRequest<Transcript[]>(`/api/transcripts?${params.toString()}`)
      .then((items) => {
        if (!active) return
        setTranscripts(items)
        setCategories([...new Set(items.map((item) => item.emergencyCategory))].sort())
      })
      .catch((requestError: unknown) => {
        if (active) setError(getErrorMessage(requestError))
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [query, severityFilter, categoryFilter])

  useEffect(() => () => {
    recognitionRef.current?.abort()
    if (recorderRef.current?.state === 'recording') {
      recorderRef.current.ondataavailable = null
      recorderRef.current.onstop = null
      recorderRef.current.stop()
    }
    streamRef.current?.getTracks().forEach((track) => track.stop())
  }, [])

  const loadTranscript = async (id: string) => {
    setError('')
    try {
      const record = await apiRequest<Transcript>(`/api/transcripts/${encodeURIComponent(id)}`)
      setSelected(record)
      setExtractedDetails(record.extractedDetails)
      setText(record.text)
      setTranscriptionAvailable(true)
      setSourceType(record.sourceType === 'uploaded_audio' ? 'uploaded_audio' : 'microphone')
      setIncidentReference(record.incidentReference ?? '')
      setIncidentTimestamp(record.incidentTimestamp)
      setNotice('')
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    }
  }

  const resetDraft = () => {
    setSelected(null)
    setExtractedDetails(null)
    setText('')
    setTranscriptionAvailable(false)
    setInterim('')
    setIncidentReference('')
    setIncidentTimestamp(new Date().toISOString())
    setSourceType('microphone')
    setError('')
    setNotice('')
    finalTextRef.current = ''
  }

  const transcribeAudio = async (blob: Blob, filename: string) => {
    if (!blob.size) throw new Error('No audio was captured. Try recording again or choose a different file.')
    if (blob.size > MAX_AUDIO_SIZE) throw new Error('Audio must be 25 MB or smaller.')
    const form = new FormData()
    form.append('audio', blob, filename)
    return apiRequest<{ text: string; extractedDetails: ExtractedDetails; processingStatus: string }>(
      '/api/transcripts/transcribe',
      { method: 'POST', body: form },
    )
  }

  const startRecording = async () => {
    if (isStarting) return
    setIsStarting(true)
    setError('')
    setNotice('')
    resetDraft()
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('This browser cannot record microphone audio. Use a current browser or upload an audio file instead.')
      setIsStarting(false)
      return
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      const supportedMime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus']
        .find((mime) => MediaRecorder.isTypeSupported(mime))
      const recorder = supportedMime ? new MediaRecorder(stream, { mimeType: supportedMime }) : new MediaRecorder(stream)
      audioChunksRef.current = []
      finalTextRef.current = ''
      setIncidentTimestamp(new Date().toISOString())
      recorder.ondataavailable = (event) => {
        if (event.data.size) audioChunksRef.current.push(event.data)
      }
      recorder.onstop = () => {
        const audio = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' })
        stream.getTracks().forEach((track) => track.stop())
        streamRef.current = null
        const extension = audio.type.includes('ogg')
          ? 'ogg'
          : audio.type.includes('mp4')
            ? 'mp4'
            : 'webm'
        setIsProcessing(true)
        void transcribeAudio(audio, `microphone-recording.${extension}`)
          .then((result) => {
            setError('')
            setText(result.text)
            setExtractedDetails(result.extractedDetails)
            setTranscriptionAvailable(true)
            finalTextRef.current = result.text
            setNotice('Recording transcribed by the configured server speech-to-text service. Review and correct before saving.')
          })
          .catch((processingError: unknown) => {
            setError(getErrorMessage(processingError))
            if (finalTextRef.current.trim()) {
              setNotice('The live browser transcript is still available to review. Server audio transcription did not complete.')
            }
          })
          .finally(() => setIsProcessing(false))
      }
      recorder.start(1000)
      recorderRef.current = recorder

      const speechWindow = window as SpeechWindow
      const SpeechAPI = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition
      if (SpeechAPI) {
        const recognition = new SpeechAPI()
        recognition.lang = language
        recognition.continuous = true
        recognition.interimResults = true
        recognition.onresult = (event) => {
          let finalChunk = ''
          let interimChunk = ''
          for (let index = event.resultIndex; index < event.results.length; index += 1) {
            const result = event.results[index]
            if (result.isFinal) finalChunk += `${result[0].transcript} `
            else interimChunk += result[0].transcript
          }
          if (finalChunk) {
            finalTextRef.current += finalChunk
            setText(finalTextRef.current)
            setTranscriptionAvailable(true)
          }
          setInterim(interimChunk)
        }
        recognition.onerror = (event) => {
          const permissionIssue = event.error === 'not-allowed' || event.error === 'service-not-allowed'
          setError(permissionIssue
            ? 'Browser speech recognition permission was denied. Audio recording continues; the configured server engine will transcribe it when you stop.'
            : `Live browser speech recognition error: ${event.error}. Audio recording continues and will be processed when stopped.`)
        }
        recognition.onend = () => setInterim('')
        recognitionRef.current = recognition
        try {
          recognition.start()
        } catch (recognitionError) {
          setNotice(`Live recognition could not start (${getErrorMessage(recognitionError)}). Audio is still recording for transcription after you stop.`)
        }
      } else {
        setNotice('Live speech recognition is not supported in this browser. Audio is recording and will be transcribed after you stop.')
      }

      setSourceType('microphone')
      setIsRecording(true)
      setNotice((current) => current || 'Microphone recording is active. Live text is browser-generated and will be finalized using the configured server engine.')
    } catch (recordingError) {
      streamRef.current?.getTracks().forEach((track) => track.stop())
      streamRef.current = null
      if (recordingError instanceof DOMException && recordingError.name === 'NotAllowedError') {
        setError('Microphone permission was denied. Allow microphone access in your browser settings or upload an audio file.')
      } else if (recordingError instanceof DOMException && recordingError.name === 'NotFoundError') {
        setError('No microphone was found. Connect an available microphone or upload an audio file.')
      } else if (recordingError instanceof DOMException && recordingError.name === 'SecurityError') {
        setError('Microphone recording requires a secure browser context (HTTPS or localhost). Open Smart Rescue AI over HTTPS or localhost and allow microphone access.')
      } else {
        setError(`Unable to start microphone recording: ${getErrorMessage(recordingError)}`)
      }
    } finally {
      setIsStarting(false)
    }
  }

  const stopRecording = () => {
    setIsRecording(false)
    setInterim('')
    try {
      recognitionRef.current?.stop()
    } catch (recognitionError) {
      setError(`Live speech recognition could not stop cleanly: ${getErrorMessage(recognitionError)}`)
    }
    recognitionRef.current = null
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop()
    else {
      streamRef.current?.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
  }

  const handleAudioFile = async (file?: File) => {
    if (!file) return
    resetDraft()
    setSourceType('uploaded_audio')
    setIncidentTimestamp(new Date().toISOString())
    const allowedExtension = /\.(wav|mp3|m4a|mp4|webm|ogg|flac)$/i.test(file.name)
    if (!allowedExtension) {
      setError('Choose a WAV, MP3, M4A, WebM, OGG, or FLAC audio file.')
      return
    }
    if (file.size > MAX_AUDIO_SIZE) {
      setError('Audio files must be 25 MB or smaller.')
      return
    }
    if (!file.size) {
      setError('The selected audio file is empty.')
      return
    }

    setIsProcessing(true)
    setError('')
    setNotice(`Transcribing ${file.name} with the configured server speech-to-text service…`)
    try {
      const result = await transcribeAudio(file, file.name)
      setError('')
      setText(result.text)
      setExtractedDetails(result.extractedDetails)
      setTranscriptionAvailable(true)
      finalTextRef.current = result.text
      setNotice('Audio transcribed. Review and correct the transcript and caller-reported details before saving.')
    } catch (processingError) {
      setError(getErrorMessage(processingError))
      setNotice('')
    } finally {
      setIsProcessing(false)
    }
  }

  const saveTranscript = async () => {
    if (!text.trim() || (!selected && !transcriptionAvailable)) {
      setError('Transcribe an actual audio recording before saving a new transcript.')
      return
    }
    setIsSaving(true)
    setError('')
    try {
      const record = selected
        ? await apiRequest<Transcript>(`/api/transcripts/${encodeURIComponent(selected.id)}`, {
            method: 'PATCH',
            body: JSON.stringify({ text, incidentReference: incidentReference || null }),
          })
        : await apiRequest<Transcript>('/api/transcripts', {
            method: 'POST',
            body: JSON.stringify({
              text,
              sourceType,
              incidentTimestamp: incidentTimestamp || new Date().toISOString(),
              incidentReference: incidentReference || null,
            }),
          })
      setSelected(record)
      setExtractedDetails(record.extractedDetails)
      setTranscriptionAvailable(true)
      setText(record.text)
      setNotice(selected ? 'Correction saved. The previous transcript is retained in the audit history.' : 'Transcript saved to the secure response database.')
      const params = new URLSearchParams()
      if (query.trim()) params.set('search', query.trim())
      if (severityFilter !== 'All') params.set('severity', severityFilter)
      if (categoryFilter !== 'All') params.set('category', categoryFilter)
      setTranscripts(await apiRequest<Transcript[]>(`/api/transcripts?${params.toString()}`))
      if (selected) await loadTranscript(record.id)
    } catch (saveError) {
      setError(getErrorMessage(saveError))
    } finally {
      setIsSaving(false)
    }
  }

  const deleteTranscript = async () => {
    if (!selected || !window.confirm('Delete this transcript and its correction history? This is allowed only after the configured retention period.')) return
    setError('')
    try {
      await apiRequest<void>(`/api/transcripts/${encodeURIComponent(selected.id)}`, { method: 'DELETE' })
      setTranscripts((current) => current.filter((item) => item.id !== selected.id))
      resetDraft()
      setNotice('Transcript deleted under the configured retention policy.')
    } catch (deleteError) {
      setError(getErrorMessage(deleteError))
    }
  }

  const copyTranscript = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setNotice('Transcript copied to the clipboard.')
    } catch {
      setError('Clipboard access is unavailable. Select and copy the transcript text manually.')
    }
  }

  const downloadTranscript = () => {
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `smart-rescue-transcript-${selected?.id ?? new Date().toISOString().slice(0, 10)}.txt`
    link.click()
    URL.revokeObjectURL(url)
  }

  const displayedDetails = extractedDetails

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="eyebrow">Response communications</div>
          <h1 className="mt-1 text-2xl font-semibold text-slate-900">Audio transcription</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-600">
            Record a report or transcribe uploaded audio. All extracted details are caller-reported and require verification.
          </p>
        </div>
        <button type="button" onClick={resetDraft} disabled={isStarting || isRecording || isProcessing || isSaving} className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
          <Plus className="h-4 w-4" /> New transcript
        </button>
      </header>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(320px,0.75fr)]">
        <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-cyan-50 p-2.5 text-cyan-700"><AudioLines className="h-5 w-5" /></div>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Capture or upload audio</h2>
              <p className="mt-1 text-sm text-slate-600">Browser speech recognition provides live text where supported. Stopped recordings and uploads are processed by the configured server engine.</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="text-sm font-medium text-slate-700" htmlFor="speech-language">Live recognition language</label>
            <select id="speech-language" value={language} onChange={(event) => setLanguage(event.target.value)} disabled={isRecording} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
              <option value="en-IN">English (India)</option>
              <option value="te-IN">Telugu</option>
              <option value="hi-IN">Hindi</option>
            </select>
            {!isRecording ? (
              <button type="button" onClick={() => void startRecording()} disabled={isProcessing || isStarting} className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50">
                <Mic className="h-4 w-4" /> {isStarting ? 'Requesting microphone…' : 'Start recording'}
              </button>
            ) : (
              <button type="button" onClick={stopRecording} className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800">
                <span className="h-2 w-2 animate-pulse rounded-full bg-red-400" /> Stop recording
              </button>
            )}
            <label className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 ${isRecording || isProcessing ? 'pointer-events-none opacity-50' : ''}`}>
              <Upload className="h-4 w-4" /> Upload audio
              <input
                type="file"
                accept=".wav,.mp3,.m4a,.mp4,.webm,.ogg,.flac,audio/wav,audio/mpeg,audio/mp4,audio/webm,audio/ogg,audio/flac"
                disabled={isStarting || isRecording || isProcessing}
                onChange={(event) => {
                  void handleAudioFile(event.target.files?.[0])
                  event.currentTarget.value = ''
                }}
                className="sr-only"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <FileAudio className="h-4 w-4" /> WAV, MP3, M4A, WebM, OGG, FLAC · 25 MB maximum
            {isRecording && <span className="font-semibold text-red-600">· Recording microphone audio</span>}
            {isProcessing && <span className="inline-flex items-center gap-1 font-semibold text-cyan-700"><LoaderCircle className="h-3.5 w-3.5 animate-spin" /> Processing audio…</span>}
          </div>

          {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>}
          {notice && !error && <div role="status" className="rounded-xl border border-cyan-200 bg-cyan-50 px-4 py-3 text-sm text-cyan-900">{notice}</div>}

          <label className="block text-sm font-medium text-slate-700" htmlFor="editable-transcript">
            {selected ? 'Correct transcript' : 'Transcript text'}
            {selected && <span className="ml-2 text-xs font-normal text-slate-500">Edits are recorded in the audit history.</span>}
          </label>
          <div className="-mt-4">
            <textarea
              id="editable-transcript"
              value={text}
              onChange={(event) => {
                setText(event.target.value)
                setExtractedDetails(null)
              }}
              readOnly={isRecording || isProcessing}
              rows={9}
              maxLength={100000}
              placeholder="Live recognized text appears here. You may also enter a corrected transcript after transcription."
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-800 outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-100"
            />
            {interim && <p aria-live="polite" className="-mt-2 mb-2 text-sm text-slate-400">{interim}</p>}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-slate-500">{text.length.toLocaleString()} / 100,000 characters</span>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => void copyTranscript()} disabled={!text} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-40"><ClipboardCopy className="h-3.5 w-3.5" /> Copy</button>
                <button type="button" onClick={downloadTranscript} disabled={!text} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-40"><Download className="h-3.5 w-3.5" /> Download</button>
                <button type="button" onClick={() => void saveTranscript()} disabled={!text.trim() || (!selected && !transcriptionAvailable) || isSaving || isProcessing || isRecording} className="inline-flex items-center gap-1.5 rounded-lg bg-[#102B4E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A1D35] disabled:cursor-not-allowed disabled:opacity-50">
                  {isSaving ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                  {selected ? 'Save correction' : 'Save transcript'}
                </button>
              </div>
            </div>
          </div>

          <div className="grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
            <label className="block text-sm text-slate-700">
              Associate with existing incident
              <select value={incidentReference} onChange={(event) => setIncidentReference(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                <option value="">No incident association</option>
                {incidents.map((incident) => <option key={incident.id} value={incident.id}>{incident.id} · {incident.name}</option>)}
              </select>
            </label>
            <div className="text-sm text-slate-700">
              Recording / incident timestamp
              <div className="mt-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600">{formatTimestamp(incidentTimestamp)}</div>
            </div>
          </div>
        </section>

        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-amber-50 p-2.5 text-amber-700"><ShieldAlert className="h-5 w-5" /></div>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Emergency information</h2>
              <p className="mt-1 text-sm text-slate-600">Rule-based indicators only; confirm with the caller or field responders.</p>
            </div>
          </div>
          {displayedDetails ? (
            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-600">Rule-based severity</span>
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${severityClasses[displayedDetails.severity]}`}>{displayedDetails.severity}</span>
              </div>
              <Detail label="Emergency type" value={displayedDetails.emergencyCategory} />
              <Detail label="Caller-reported location" value={displayedDetails.reportedLocation} />
              <Detail label="People affected (reported)" value={displayedDetails.peopleAffected ?? 'Unknown'} />
              <Detail label="People injured (reported)" value={displayedDetails.peopleInjured ?? 'Unknown'} />
              <Detail label="Assistance indicated" value={displayedDetails.assistanceRequired} />
              <Detail label="Recommended priority" value={displayedDetails.recommendedPriority} />
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Matched keywords</div>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {displayedDetails.keywords.length
                    ? displayedDetails.keywords.map((keyword) => <span key={keyword} className="rounded-full bg-slate-100 px-2 py-1 text-xs text-slate-700">{keyword}</span>)
                    : <span className="text-slate-500">None recognized</span>}
                </div>
              </div>
              <p className="rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-900">{displayedDetails.classificationBasis}</p>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-sm text-slate-500">
              Details will be extracted from a saved transcript. Unknown information will remain marked unknown; no caller details are inferred.
            </div>
          )}
          <p className="text-xs leading-5 text-slate-500">This initial classifier is explainable but not validated for dispatch decisions. Human review is required. Browser live recognition is browser-dependent and may send audio to that browser's speech service.</p>
          {selected && role === 'SUPER_ADMIN' && (
            <button type="button" onClick={() => void deleteTranscript()} className="inline-flex items-center gap-2 rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50">
              <Trash2 className="h-3.5 w-3.5" /> Delete (retention policy applies)
            </button>
          )}
        </section>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Saved transcripts</h2>
            <p className="mt-1 text-sm text-slate-500">Recent records · up to 100 results</p>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
              <Search className="h-4 w-4 text-slate-400" />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search words or location" aria-label="Search transcripts by keyword or location" className="min-w-0 text-sm outline-none" />
            </label>
            <select aria-label="Filter by severity" value={severityFilter} onChange={(event) => setSeverityFilter(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
              <option value="All">All severities</option>
              {(['Critical', 'High', 'Medium', 'Low'] as const).map((severity) => <option key={severity}>{severity}</option>)}
            </select>
            <select aria-label="Filter by emergency type" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
              <option value="All">All categories</option>
              {categories.map((category) => <option key={category}>{category}</option>)}
            </select>
          </div>
        </div>
        {isLoading ? (
          <div className="flex items-center gap-2 py-8 text-sm text-slate-500"><LoaderCircle className="h-4 w-4 animate-spin" /> Loading transcripts…</div>
        ) : transcripts.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                <tr><th className="py-3 pr-4">Reported at</th><th className="py-3 pr-4">Category / location</th><th className="py-3 pr-4">Severity</th><th className="py-3 pr-4">Source / status</th><th className="py-3">Transcript</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {transcripts.map((record) => (
                  <tr key={record.id} className="align-top">
                    <td className="py-3 pr-4 text-slate-600">{formatTimestamp(record.incidentTimestamp)}</td>
                    <td className="py-3 pr-4"><div className="font-medium text-slate-800">{record.emergencyCategory}</div><div className="text-xs text-slate-500">{record.reportedLocation}</div></td>
                    <td className="py-3 pr-4"><span className={`rounded-full px-2 py-1 text-xs font-semibold ring-1 ${severityClasses[record.severity]}`}>{record.severity}</span></td>
                    <td className="py-3 pr-4 text-slate-600"><div>{record.sourceType.replaceAll('_', ' ')}</div><div className="mt-1 text-xs capitalize text-slate-400">{record.processingStatus}</div></td>
                    <td className="py-3"><button type="button" onClick={() => void loadTranscript(record.id)} className="inline-flex items-center gap-1.5 font-semibold text-cyan-800 hover:underline"><Pencil className="h-3.5 w-3.5" /> Open / correct</button><p className="mt-1 line-clamp-2 max-w-xl text-xs text-slate-500">{record.text}</p></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-500">{error ? 'Transcript records are unavailable until the secure API connection is restored.' : 'No saved transcripts match the current filters.'}</div>
        )}
        {selected?.audit?.length ? (
          <div className="mt-5 border-t border-slate-100 pt-4">
            <h3 className="mb-3 text-sm font-semibold text-slate-800">Correction audit history</h3>
            <div className="space-y-3">
              {selected.audit.map((entry) => (
                <details key={entry.id} className="rounded-lg border border-slate-200 p-3">
                  <summary className="cursor-pointer text-xs font-medium text-slate-700">{formatTimestamp(entry.editedAt)} · Previous version retained</summary>
                  <div className="mt-3 grid gap-3 md:grid-cols-2">
                    <div><div className="text-xs font-semibold text-slate-500">Before</div><p className="mt-1 whitespace-pre-wrap text-xs text-slate-700">{entry.previousText}</p></div>
                    <div><div className="text-xs font-semibold text-slate-500">Correction</div><p className="mt-1 whitespace-pre-wrap text-xs text-slate-700">{entry.correctedText}</p></div>
                  </div>
                </details>
              ))}
            </div>
          </div>
        ) : null}
      </section>

      <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-5 text-slate-600">
        <X className="mt-0.5 h-4 w-4 shrink-0" />
        <p>Audio is processed in memory and is not retained by this application. Transcripts are restricted to approved personnel. This page records browser microphone audio only; it does not intercept telephone calls. No authorized telephony provider is currently connected.</p>
      </div>
    </div>
  )
}

function Detail({ label, value }: { label: string; value: string | number }) {
  return <div className="flex items-baseline justify-between gap-4 border-b border-slate-100 pb-2"><span className="text-slate-600">{label}</span><span className="text-right font-medium text-slate-800">{value}</span></div>
}
