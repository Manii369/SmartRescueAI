import { useState } from 'react'
import { Camera, Sparkles } from 'lucide-react'

export function DroneAnalysisPage() {
  const [imagePreview, setImagePreview] = useState<string | null>(null)
  const [imageName, setImageName] = useState('')

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return

    setImageName(file.name)
    setImagePreview(URL.createObjectURL(file))
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-4 flex items-center gap-2 text-lg font-semibold text-slate-800">
          <Camera className="h-5 w-5 text-cyan-600" />
          Drone imagery review
        </div>

        <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-slate-500 transition hover:border-cyan-300 hover:bg-cyan-50/50">
          <Sparkles className="mb-3 h-8 w-8 text-cyan-600" />
          <div className="font-medium text-slate-700">Upload aerial image</div>
          <div className="mt-1 text-sm">Demo mode only — no external drone feed or AI model is connected.</div>
          <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
        </label>

        {imagePreview ? (
          <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
            <img src={imagePreview} alt="Uploaded preview" className="h-72 w-full object-cover" />
          </div>
        ) : (
          <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-500">
            No image uploaded yet. This workspace is configured for demonstration analysis only.
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="text-lg font-semibold text-slate-800">Analysis results</div>
        <div className="mt-4 space-y-4 text-sm text-slate-600">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-xs uppercase tracking-[0.2em] text-slate-400">Status</div>
            <div className="mt-2 text-base font-semibold text-slate-800">Demo mode active</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-xs uppercase tracking-[0.2em] text-slate-400">Associated location</div>
            <div className="mt-2 text-base font-semibold text-slate-800">North Logistics Park</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-xs uppercase tracking-[0.2em] text-slate-400">Detected people</div>
            <div className="mt-2 text-base font-semibold text-slate-800">{imageName ? '12 demo detections' : 'Awaiting upload'}</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-xs uppercase tracking-[0.2em] text-slate-400">Result</div>
            <div className="mt-2 text-sm text-slate-600">
              Simulated visual assessment indicates a moderate concentration of people and smoke in the affected area. No live drone data or external AI model is connected in this prototype.
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
